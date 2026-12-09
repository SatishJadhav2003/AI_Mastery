-- =====================================================================
-- Interview questions: Phase 2 — RAG Systems
-- Run AFTER 02_rag_systems.sql (needs the topics) and 005_interview.sql.
-- Safe to re-run: a topic that already has questions is skipped.
-- =====================================================================

do $$
declare t uuid;
begin
  -- ===================== 2.1 Vector DBs & Embeddings =====================
  select id into t from public.topics where slug = 'vector-databases-embeddings';
  if t is null then raise notice 'Topic vector-databases-embeddings not found — run 02_rag_systems.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'vector-databases-embeddings already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'What is an embedding? Explain it to a non-technical person.',
$a$An **embedding** is a **list of numbers that represents the meaning of a text**.

Think of a map 🗺️: every sentence gets coordinates on a "meaning map". Sentences with similar meaning land **close together** — "car" and "vehicle" are neighbours, "car" and "banana" are far apart.

This lets computers search by **meaning**, not just exact words.$a$,
   'beginner', 'concept', '{embeddings,basics}', 'Very common.', 1, true),

  (t, 'What is cosine similarity and why is it used for embeddings?',
$a$**Cosine similarity** measures the **angle** between two vectors:
- **1** → same direction (very similar meaning)
- **0** → unrelated
- **-1** → opposite

```python
sim = a @ b / (norm(a) * norm(b))
```

It's used because it compares the **direction** (meaning) of vectors, not their length, so short and long texts can be compared fairly.

💡 Some vector DBs (like Chroma) return **distance** instead — there, **smaller = more similar**.$a$,
   'beginner', 'concept', '{embeddings,similarity}', null, 2, true),

  (t, 'Why do we need a vector database? Why not just use SQL LIKE search?',
$a$`LIKE '%password%'` only finds **exact words**. A user who types *"forgot my login"* will not find *"How to reset password"*.

A **vector database**:
- Searches by **meaning** (nearest vectors)
- Is built to find the nearest vectors among **millions** quickly (approximate nearest-neighbour indexes)
- Stores **metadata** (file, page, date, department) for filtering and showing sources

Examples: **Chroma, Qdrant, Pinecone, Weaviate, pgvector**.$a$,
   'beginner', 'concept', '{vector-db}', null, 3, true),

  (t, 'Keyword (BM25) vs semantic vs hybrid search — when would you use each?',
$a$| Search | Finds | Best for |
|---|---|---|
| **Keyword (BM25)** | Exact words | IDs, part numbers, error codes, names |
| **Semantic (vector)** | Same meaning | Natural questions with different wording |
| **Hybrid** | Both, scores combined | **Most real projects** |

Example: *"PN-4471"* → keyword wins. *"car not starting"* → semantic also finds *"battery is dead"*. Hybrid gets both right, usually merged with **Reciprocal Rank Fusion (RRF)**.$a$,
   'intermediate', 'scenario', '{search,bm25,hybrid}', 'Frequently asked in RAG interviews.', 4, true),

  (t, 'What is metadata in a vector database and how does it help?',
$a$**Metadata** = extra fields stored with each vector, e.g. `{"source": "hr_policy.pdf", "page": 2, "dept": "HR", "year": 2026}`.

It helps to:
- 🔍 **Filter** before searching (only HR docs, only the latest version)
- 📄 **Show sources** (file and page) with every answer
- 🔐 **Control access** (only return documents the user is allowed to see)
- 🧹 **Delete or update** all chunks of one document$a$,
   'intermediate', 'concept', '{vector-db,metadata}', null, 5, true),

  (t, 'Your company already runs PostgreSQL. A new team wants Pinecone for a RAG project. What would you suggest?',
$a$Start with **pgvector** inside the existing PostgreSQL, unless there's a clear reason not to.

**Why pgvector first:**
- No new service to run, pay for or secure
- Vectors live next to the business data — easy joins and filters
- Existing backups, access control and team skills

**Move to a dedicated vector DB (Pinecone, Qdrant, Weaviate) when:**
- You have **tens of millions** of vectors or very high query volume
- You need built-in hybrid search or features pgvector lacks
- Search latency becomes a problem

Decide with a small benchmark on your real data, not by trend.$a$,
   'advanced', 'system-design', '{vector-db,pgvector,architecture}', null, 6, true);
  end if;

  -- ===================== 2.2 RAG System =====================
  select id into t from public.topics where slug = 'rag-system';
  if t is null then raise notice 'Topic rag-system not found — run 02_rag_systems.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'rag-system already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'What is RAG and what problems does it solve?',
$a$**RAG = Retrieval-Augmented Generation.**

1. **Retrieve** the most relevant pieces of your documents
2. **Augment** the prompt with them
3. **Generate** the answer from that context

It solves two problems:
- The LLM **doesn't know your private data** (policies, manuals)
- The LLM's knowledge is **out of date**

Bonus: you can **show sources**, which builds trust. 💡 It's an **open-book exam** for the model.$a$,
   'beginner', 'concept', '{rag,basics}', 'Asked in almost every GenAI interview.', 1, true),

  (t, 'Walk through the full RAG pipeline, from documents to answer.',
$a$**Indexing (once, when documents are added):**
1. **Load** — read PDFs, docs, web pages, DB rows
2. **Chunk** — split into pieces (~300–800 tokens) with overlap
3. **Embed** — turn each chunk into a vector
4. **Store** — save vector + text + metadata in a vector DB

**Answering (every question):**
5. **Retrieve** — embed the question, find the top-k closest chunks (optionally hybrid + rerank)
6. **Augment** — put chunks in the prompt as numbered sources
7. **Generate** — the LLM answers **only from the context**, with citations$a$,
   'intermediate', 'concept', '{rag,pipeline}', null, 2, true),

  (t, 'How do you choose chunk size and overlap? What goes wrong if they are bad?',
$a$- **Too big** → chunks bring in noise, cost more tokens, and the right sentence gets diluted.
- **Too small** → chunks lose meaning; answers miss lines that were split.
- **No overlap** → sentences at chunk edges are cut in half.

**Good start:** ~500–800 tokens with **10–15% overlap**, splitting on paragraphs/headings first (e.g. `RecursiveCharacterTextSplitter`).

Then **test with real questions** on a golden set and tune — the best value depends on your documents.$a$,
   'intermediate', 'scenario', '{rag,chunking}', null, 3, true),

  (t, 'What is reranking and when would you add it?',
$a$A **reranker** (cross-encoder) reads the **question and each chunk together** and gives a more accurate relevance score than plain vector search.

**Typical flow:** retrieve **top 20** fast → rerank → keep the **best 3–5**.

Add it when:
- The right chunk is retrieved but **not at the top**
- Answers are wrong because of **close-but-wrong** chunks

Trade-off: a little extra latency and cost for noticeably better answers.$a$,
   'intermediate', 'concept', '{rag,reranking}', null, 4, true),

  (t, 'Your RAG bot gives confident but wrong answers. How do you debug it?',
$a$**Most RAG problems are retrieval problems — check retrieval first.**

1. 🔍 **Print the retrieved chunks** for the failing question. Is the right text there?
2. If **not retrieved** → check text extraction (scanned PDF needs OCR), chunk size/overlap, add **hybrid search** for codes/names, add **reranking**, check metadata filters and old document versions.
3. If **retrieved but answer still wrong** → strengthen the prompt: *"Answer only from the sources; if not there, say I don't know"*, number the sources and ask for citations, use temperature 0.
4. Add a **relevance cut-off** so far-away chunks are dropped.
5. Add the question to your **golden test set** so it never breaks again.$a$,
   'advanced', 'scenario', '{rag,debugging,hallucination}', 'Great question to show real experience.', 5, true),

  (t, 'Design a RAG system for 10,000 internal HR and IT documents used by 2,000 employees.',
$a$**Ingestion**
- Connectors for SharePoint / file shares; **OCR** for scanned PDFs
- Chunk by headings (~600 tokens, overlap), store **metadata**: source, page, department, version, date, **access group**
- Re-index on document change; remove old versions

**Retrieval**
- **Hybrid search** (BM25 + vectors) → **reranker** → top 4
- **Filter by user's access group** so people never see documents they can't open

**Generation**
- System prompt: answer only from sources, cite `[1]`, say "I don't know"
- Short-term chat history for follow-ups

**Production**
- **Guardrails** (prompt injection, PII masking)
- **Semantic cache** for common questions (leave policy, WFH)
- **Golden test set + LLM-as-judge**, logging of latency, tokens, cost
- Feedback buttons (👍/👎) to find bad answers$a$,
   'advanced', 'system-design', '{rag,architecture}', null, 6, true);
  end if;

  -- ===================== 2.3 Memory =====================
  select id into t from public.topics where slug = 'short-and-long-term-memory';
  if t is null then raise notice 'Topic short-and-long-term-memory not found — run 02_rag_systems.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'short-and-long-term-memory already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'What is the difference between short-term and long-term memory in a chatbot?',
$a$- **Short-term memory** = the **chat history** (`messages` list) sent with every call in the current conversation. 📝 Like a sticky note.
- **Long-term memory** = **facts saved in a database** (name, role, preferences) and loaded when a **new** chat starts. 📔 Like a diary.

The LLM itself remembers nothing — **your code** manages both.$a$,
   'beginner', 'concept', '{memory,chatbot}', null, 1, true),

  (t, 'Chat history keeps growing. What problems does that cause and how do you handle it?',
$a$**Problems:** every turn adds messages, so **cost and delay grow**, and eventually the **context window overflows**.

**Fixes:**
1. **Keep the last N messages** — simple
2. **Trim by token budget** — keep newest messages until a token limit
3. **Summarise older messages** into a few lines and keep summary + recent messages

✅ Always **keep the system prompt** when trimming.$a$,
   'intermediate', 'scenario', '{memory,context-window}', null, 2, true),

  (t, 'How would you decide what to store in long-term memory?',
$a$Store only **stable, useful facts** about the user:
- ✅ Role, team, goals, preferences ("prefers short answers", "uses SQL Server")
- ❌ One-time questions ("what is 2 + 2?"), temporary data, sensitive data you don't need

**How:** ask a small model to **extract lasting facts as JSON** from each message, and save only those. Let users **see and delete** their memories (privacy).$a$,
   'intermediate', 'concept', '{memory,privacy}', null, 3, true),

  (t, 'A user has hundreds of saved memories. How do you use them without filling the prompt?',
$a$Don't load them all. Store memories in a **vector DB** and **retrieve only the few that relate to the current question** — it's **RAG over memories**.

```python
res = mem.query(query_texts=[question], n_results=3, where={"user": user_id})
```

Add those few facts to the system prompt. Always **filter by user ID** so one user's memories never leak to another.$a$,
   'advanced', 'system-design', '{memory,vector-db}', null, 4, true),

  (t, 'Write a simple chat function that remembers the conversation but keeps only the last 10 messages.',
$a$```python
history = [{"role": "system", "content": "You are a friendly tutor."}]

def chat(user_message):
    history.append({"role": "user", "content": user_message})
    messages = [history[0]] + history[1:][-10:]   # system + last 10
    reply = client.chat.completions.create(
        model="gpt-4o-mini", messages=messages
    ).choices[0].message.content
    history.append({"role": "assistant", "content": reply})
    return reply
```

**Key points:** system prompt always kept, assistant replies are added back to history, older messages are dropped from what is sent.$a$,
   'beginner', 'coding', '{memory,python}', null, 5, true);
  end if;

  -- ===================== 2.4 Mini Project: Doc Chat =====================
  select id into t from public.topics where slug = 'project-chat-with-documents';
  if t is null then raise notice 'Topic project-chat-with-documents not found — run 02_rag_systems.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'project-chat-with-documents already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'Explain the architecture of your "Chat with Documents" project.',
$a$Three parts:

1. **`ingest.py`** — reads PDFs with `pypdf`, chunks each page (with overlap), stores chunks + `{source, page}` metadata in a **persistent Chroma** collection. Runs when documents change.
2. **`rag.py`** — `answer(question, history)`: retrieves top-k chunks, builds a prompt with **numbered sources** and the "only from sources" rule, adds the last few messages for follow-ups, returns **answer + sources**.
3. **`app.py`** — **Streamlit** chat UI; `st.session_state` keeps the history; sources shown in an expander.$a$,
   'intermediate', 'system-design', '{project,rag,streamlit}', 'Be ready to explain your own project.', 1, true),

  (t, 'How did you test that the bot does not make up answers?',
$a$- Asked questions with **known answers** and checked the cited file/page.
- Asked a **follow-up** ("and for sick leave?") to test history.
- Asked something **not in the documents** ("CEO's favourite cricket team?") → it must say **"I don't know"**.

If it still answered, I made the "only from sources" rule stronger, used temperature 0 and reduced the number of chunks. Next step: turn these into a **golden test set** that runs after every change.$a$,
   'intermediate', 'scenario', '{project,testing,hallucination}', null, 2, true),

  (t, 'Why store page numbers and file names with each chunk?',
$a$So the app can **show sources** with every answer (e.g. `hr_policy.pdf p.2`).

- Users can **check** the answer → more trust
- You can **debug** wrong answers by seeing what was retrieved
- You can **filter** or **delete** chunks of one file when it changes$a$,
   'beginner', 'concept', '{project,rag,metadata}', null, 3, true),

  (t, 'How would you take this project from a demo to something a team can use?',
$a$- 🔐 **Login + access control** — filter chunks by the user's permissions
- 📄 **Better ingestion** — OCR for scanned PDFs, Word/HTML support, re-index on change, remove old versions
- 🔍 **Better retrieval** — hybrid search + reranker
- 🛡️ **Guardrails** — prompt-injection checks, PII masking
- 📊 **Evals + logging** — golden set, latency/token/cost tracking, 👍/👎 feedback
- ⚡ **Caching** for common questions
- 🚀 **Deploy** as an API (FastAPI) + web UI, with a managed vector DB$a$,
   'advanced', 'system-design', '{project,production}', null, 4, true);
  end if;
end $$;
