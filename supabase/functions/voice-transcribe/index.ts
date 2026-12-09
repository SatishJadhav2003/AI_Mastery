// Supabase Edge Function: turns a learner's spoken answer into text with Grok speech-to-text (xAI).
//
// POST multipart/form-data { audio: <file> }  (Authorization: Bearer <user access token>)
// → 200 { text, duration } | 4xx/5xx { error }
//
// Secrets (Supabase → Edge Functions → Secrets):
//   XAI_API_KEY        required — same xAI key as the other functions
//   XAI_STT_MODEL      optional — default "grok-voice-transcribe-2.0"
//   VOICE_DAILY_LIMIT  optional — recordings per learner per day, default 60 (admins unlimited)
//   SERVICE_ROLE_KEY   optional — only if SUPABASE_SERVICE_ROLE_KEY isn't provided automatically
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODEL = Deno.env.get('XAI_STT_MODEL') ?? 'grok-voice-transcribe-2.0';
const DAILY_LIMIT = Number(Deno.env.get('VOICE_DAILY_LIMIT') ?? '60');
/** ~3 minutes of compressed browser audio is well under 5 MB. */
const MAX_BYTES = 8 * 1024 * 1024;

/** Technical words the transcriber should spell correctly. */
const KEYTERMS = [
  'AI', 'ML', 'LLM', 'RAG', 'GPT', 'Grok', 'LangChain', 'LlamaIndex', 'embeddings', 'vector database',
  'transformer', 'attention', 'fine-tuning', 'LoRA', 'prompt engineering', 'tokenizer', 'tokens',
  'Python', 'NumPy', 'pandas', 'PyTorch', 'TensorFlow', 'scikit-learn', 'Hugging Face', 'API', 'JSON',
  'FastAPI', 'Docker', 'Kubernetes', 'SQL', 'Postgres', 'Supabase', 'agent', 'MCP', 'hallucination',
  'overfitting', 'gradient descent', 'backpropagation', 'neural network', 'CNN', 'RNN', 'LSTM', 'BERT',
];

const AUDIO_EXT: Record<string, string> = {
  'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/aac': 'aac',
  'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-m4a': 'm4a', 'video/webm': 'webm', 'video/mp4': 'mp4',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function serviceKey(): string | undefined {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === 'string' ? parsed : (parsed.default ?? Object.values(parsed)[0]) as string;
    } catch {
      return raw;
    }
  }
  return undefined;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const apiKey = Deno.env.get('XAI_API_KEY');
  const key = serviceKey();
  if (!apiKey || !key) return json({ error: 'Voice answers are not configured on the server.' }, 500);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false } });

  // --- Who is calling? ---
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } };
  const user = auth?.user;
  if (!user) return json({ error: 'Please log in again.' }, 401);

  // --- Read the recording ---
  let audio: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get('audio');
    audio = f instanceof File ? f : null;
  } catch { /* handled below */ }
  if (!audio || audio.size === 0) return json({ error: 'No recording received.' }, 400);
  if (audio.size > MAX_BYTES) return json({ error: 'That recording is too long. Keep it under 3 minutes.' }, 413);
  if (audio.size < 1500) return json({ error: 'The recording was too short. Hold on a moment longer and try again.' }, 400);
  const baseType = (audio.type || 'audio/webm').split(';')[0].toLowerCase();
  const ext = AUDIO_EXT[baseType];
  if (!ext) return json({ error: 'This audio format is not supported.' }, 400);

  // --- Daily limit (admins unlimited) ---
  const { data: profile } = await db.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
  const limited = !profile?.is_admin;
  if (limited) {
    const { data: allowed, error } = await db.rpc('consume_voice_quota', { p_user_id: user.id, p_limit: DAILY_LIMIT });
    if (error) return json({ error: 'Could not check your voice limit.' }, 500);
    if (!allowed) return json({ error: `You've used all ${DAILY_LIMIT} voice answers for today. You can still type, or try again tomorrow.` }, 429);
  }
  const finish = (ok: boolean, seconds = 0) =>
    limited ? db.rpc('finish_voice_usage', { p_user_id: user.id, p_ok: ok, p_seconds: seconds }) : Promise.resolve();

  // --- Ask Grok speech-to-text ---
  const body = new FormData();
  body.append('model', MODEL);
  body.append('language', 'en');
  body.append('format', 'true');
  for (const term of KEYTERMS) body.append('keyterm', term);
  body.append('file', new File([await audio.arrayBuffer()], `answer.${ext}`, { type: baseType })); // must be last

  try {
    const res = await fetch('https://api.x.ai/v1/stt', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body,
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      console.error('xAI STT error', res.status, await res.text());
      await finish(false);
      const busy = res.status === 429 || res.status === 503;
      return json({ error: busy ? 'The voice service is busy. Please try again in a moment.' : 'Could not understand the recording. Please try again.' }, 502);
    }
    const data = await res.json();
    const text = String(data?.text ?? '').trim();
    const duration = Number(data?.duration) || 0;
    await finish(true, duration);
    return json({ text, duration });
  } catch (err) {
    console.error('Transcription failed', err);
    await finish(false);
    return json({ error: 'The voice service is unavailable right now. Please try again.' }, 502);
  }
});
