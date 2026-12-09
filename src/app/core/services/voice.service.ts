import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

/** Speech-to-text for spoken answers (Grok STT via the voice-transcribe Edge Function). */
@Injectable({ providedIn: 'root' })
export class VoiceService {
  private readonly db = inject(SupabaseService).client;

  /** Can this browser record audio at all? */
  readonly supported =
    typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

  /** Best recording format this browser offers (webm/opus on Android/Chrome, mp4 on iPhone). */
  pickMimeType(): string {
    const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/aac'];
    return options.find((t) => MediaRecorder.isTypeSupported?.(t)) ?? '';
  }

  async transcribe(audio: Blob): Promise<string> {
    const form = new FormData();
    const type = (audio.type || 'audio/webm').split(';')[0];
    form.append('audio', new File([audio], 'answer', { type }));
    const { data, error } = await this.db.functions.invoke('voice-transcribe', { body: form });
    if (error) {
      let message = error.message;
      try {
        const body = await (error as { context?: Response }).context?.json();
        if (body?.error) message = body.error;
      } catch { /* keep generic message */ }
      throw new Error(message);
    }
    return String((data as { text?: string })?.text ?? '').trim();
  }
}

/** Adds spoken text after what is already typed. */
export function appendSpoken(existing: string, spoken: string): string {
  const base = existing.trimEnd();
  return base ? `${base}${/[.!?]$/.test(base) ? ' ' : '. '}${spoken}` : spoken;
}
