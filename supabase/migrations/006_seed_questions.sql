-- =====================================================================
-- OPTIONAL: sample interview questions for the sample topics from 003.
-- Run after 005_interview.sql. Skips itself if already present.
-- =====================================================================
do $$
declare t1 uuid; t2 uuid;
begin
  select id into t1 from public.topics where slug = 'what-is-an-llm';
  select id into t2 from public.topics where slug = 'tokens-and-embeddings';
  if t1 is null or t2 is null then raise notice 'Sample topics not found — run 003 first.'; return; end if;
  if exists (select 1 from public.interview_questions where topic_id = t1) then raise notice 'Already seeded.'; return; end if;

  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t1, 'Explain how a large language model generates text, in simple terms.',
$a$An LLM generates text **one token at a time**. Given the tokens so far, it predicts a probability for every possible next token, picks one (using a decoding strategy like greedy, temperature or top-p sampling), appends it, and repeats.

It learned these predictions during **pre-training** on huge amounts of text, then was **fine-tuned** (instruction tuning + RLHF) to behave like a helpful assistant.$a$,
   'beginner', 'concept', '{llm,basics}', 'Very common opening question.', 1, true),
  (t1, 'Why do LLMs hallucinate, and how would you reduce hallucinations in a product?',
$a$**Why:** the model is trained to produce *plausible* text, not verified facts. When it lacks knowledge, it still produces a confident-sounding answer.

**Reduce it by:**
- **RAG** — ground answers in retrieved documents and ask the model to cite them
- Clear instructions: "If you don't know, say so"
- Lower temperature for factual tasks
- Output validation / guardrails, and evaluation sets to measure hallucination rate
- Human review for high-risk use cases$a$,
   'intermediate', 'scenario', '{hallucination,rag}', null, 2, true),
  (t2, 'What is an embedding and where would you use one?',
$a$An **embedding** is a vector (list of numbers) that represents the meaning of text (or images). Similar meanings produce vectors that are close together (e.g. by cosine similarity).

**Uses:** semantic search, RAG retrieval, recommendations, clustering, deduplication and classification.$a$,
   'beginner', 'concept', '{embeddings,rag}', null, 1, true);
end $$;
