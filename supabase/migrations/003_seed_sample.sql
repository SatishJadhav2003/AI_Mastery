-- =====================================================================
-- OPTIONAL: sample content so you can see Phase 2 working right away.
-- Safe to skip, and you can delete it all later from the Admin panel.
-- Run after 002_topics.sql.
-- =====================================================================

do $$
declare
  m_id  uuid;
  t1_id uuid;
  t2_id uuid;
begin
  if exists (select 1 from public.topics where slug = 'what-is-an-llm') then
    raise notice 'Sample content already present — skipping.';
    return;
  end if;

  insert into public.modules (title, description, sort_order, is_published)
  values ('LLM Fundamentals', 'How large language models work — the base for everything else.', 1, true)
  returning id into m_id;

  -- Topic 1
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'what-is-an-llm', 'What is a Large Language Model?',
          'The core idea behind ChatGPT, Claude and friends — in plain words.', 'beginner', 15, 1, true)
  returning id into t1_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t1_id, 'text', null,
$md$A **Large Language Model (LLM)** is a neural network trained to **predict the next token** in a piece of text.

Do that well enough, on enough text, and the model picks up grammar, facts, reasoning patterns and even coding skills.

### The 3 stages
1. **Pre-training** — read a huge chunk of the internet, learn to predict the next token.
2. **Fine-tuning** — train on curated Q&A examples so it behaves like an assistant.
3. **RLHF / preference tuning** — humans rank answers; the model learns what "good" looks like.

```python
# The whole idea in one loop
while not done:
    next_token = model.predict(tokens)
    tokens.append(next_token)
```
$md$, 1),
  (t1_id, 'video', 'Intro to Large Language Models — Andrej Karpathy', 'zjkBMFhNj_g', 2),
  (t1_id, 'notes', 'Quick revision',
$md$- LLM = next-token predictor at massive scale
- Pre-training → Fine-tuning → RLHF
- It does not "look things up" — it generates from learned patterns
- Can **hallucinate**: sound confident and be wrong$md$, 3);

  -- Topic 2
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'tokens-and-embeddings', 'Tokens & Embeddings',
          'How text becomes numbers a model can work with.', 'beginner', 20, 2, true)
  returning id into t2_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t2_id, 'text', null,
$md$Models can't read letters. Text is split into **tokens** (word pieces), and each token becomes a vector called an **embedding**.

| Text | Tokens |
|---|---|
| `unbelievable` | `un` · `believ` · `able` |
| `ChatGPT` | `Chat` · `G` · `PT` |

Words with similar meaning end up with **similar vectors** — that's what makes semantic search and RAG possible.$md$, 1),
  (t2_id, 'video', 'Large Language Models explained briefly — 3Blue1Brown', 'LPZh9BOjkQs', 2),
  (t2_id, 'notes', 'Quick revision',
$md$- ~1 token ≈ 4 characters of English
- Pricing & context limits are counted in **tokens**
- Embedding = list of numbers representing meaning
- Similar meaning → close vectors (cosine similarity)$md$, 3);
end $$;
