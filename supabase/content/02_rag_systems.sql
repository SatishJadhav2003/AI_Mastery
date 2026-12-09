-- =====================================================================
-- Content: Phase 2 — RAG Systems  (module + 4 topics + blocks)
-- Source: "AI Engineer Study Guide — Detailed Edition"
-- Run in Supabase → SQL Editor. Needs 002_topics.sql.
-- Safe to re-run: skips if the module's first topic already exists.
-- =====================================================================

do $$
declare
  m_id uuid;
  t_id uuid;
begin
  if exists (select 1 from public.topics where slug = 'vector-databases-embeddings') then
    raise notice 'Phase 2 content already present — skipping.';
    return;
  end if;

  insert into public.modules (title, description, sort_order, is_published)
  values ('Phase 2 · RAG Systems',
          'Teach the model to answer from your own data — documents, policies, manuals. 🎯 Outcome: you can build a working RAG app that answers questions from private documents and shows its sources.',
          2, true)
  returning id into m_id;

  -- ===================================================================
  -- 2.1 Vector Databases, Embeddings & Search
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'vector-databases-embeddings', 'Vector Databases, Embeddings & Search',
          'How text becomes numbers, how similarity works, and keyword vs semantic vs hybrid search.',
          'intermediate', 40, 1, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$An **embedding** is a list of numbers that represents the meaning of a text. Texts with similar meaning get similar numbers. A **vector database** stores these number lists and quickly finds the ones closest to your question.

> 💡 **Think of it like this**
> Think of a map. Every place has coordinates. Places that are close on the map are near each other. Embeddings put every sentence on a “meaning map” — **“car”** and **“vehicle”** land close together, **“car”** and **“banana”** land far apart.

### 🔍 Types of search

| Type | How it finds results | Best for |
|---|---|---|
| **Keyword (BM25)** | Matches the exact words | IDs, part numbers, names, error codes |
| **Semantic (vector)** | Matches the meaning | Natural questions, different wording |
| **Hybrid** | Runs both and combines the scores | **Most real projects** — best of both |

*Example question:* **“car not starting”** → Keyword finds docs containing “starting”. Semantic also finds “engine won't turn on” and “battery is dead”.$md$, 1),

  (t_id, 'notes', '⭐ Key points',
$md$- **Why do we need it?** A normal database searches exact words. **A vector database searches by meaning.** “Forgot my login” can find “How to reset password”.
- **How it works:** text → embedding model → vector (e.g. 1,536 numbers) → stored. At search time, the question is also embedded and the **nearest vectors** are returned.
- **Similarity** is usually measured with **cosine similarity** (close to 1 = very similar).
- Each vector is stored with **metadata** (file name, page, date) so you can filter and show sources.
- Popular tools: **Chroma** (easy, local), **Qdrant**, **Pinecone**, **Weaviate**, **pgvector** (inside PostgreSQL).$md$, 2),

  (t_id, 'text', '🧪 Quick example — See embeddings in action',
$md$```python
import numpy as np
from openai import OpenAI
client = OpenAI()

def embed(text):
    r = client.embeddings.create(model="text-embedding-3-small", input=text)
    return np.array(r.data[0].embedding)

def similarity(a, b):
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))

q  = embed("How do I reset my password?")
d1 = embed("I forgot my login password")
d2 = embed("Best biryani places in Pune")

print(round(similarity(q, d1), 2))   # high  -> similar meaning
print(round(similarity(q, d2), 2))   # low   -> different meaning
```

**▶ Output**

```text
0.71
0.08
```

> 💡 Exact numbers will vary — what matters is that the related sentence scores **much higher**.$md$, 3),

  (t_id, 'text', '🪜 Step 1 — What a vector looks like',
$md$An embedding model turns any text into a fixed-length list of numbers. Short or long text — the list is always the same length. You can't read the numbers, but **their position in space carries the meaning**.

```python
r = client.embeddings.create(model="text-embedding-3-small", input="Brake noise in car")
vector = r.data[0].embedding

print(len(vector))        # always the same size for this model
print(vector[:5])         # first 5 numbers
```

**▶ Output**

```text
1536
[0.0123, -0.0456, 0.0789, 0.0021, -0.0334]
```$md$, 4),

  (t_id, 'text', '🪜 Step 2 — Cosine similarity with tiny vectors',
$md$Imagine vectors with only 2 numbers so we can picture them as arrows. Cosine similarity measures the **angle** between arrows: **same direction = 1, unrelated = 0, opposite = -1**.

```python
import numpy as np

def cosine(a, b):
    a, b = np.array(a), np.array(b)
    return round(float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b))), 2)

car     = [0.9, 0.1]
vehicle = [0.85, 0.2]
banana  = [0.1, 0.95]

print("car vs vehicle:", cosine(car, vehicle))
print("car vs banana :", cosine(car, banana))
```

**▶ Output**

```text
car vs vehicle: 0.99
car vs banana : 0.21
```$md$, 5),

  (t_id, 'text', '🪜 Step 3 — Store and search with metadata filters',
$md$Metadata lets you narrow the search — for example, only HR documents, or only documents from 2026. The vector DB first filters, then finds the nearest vectors.

```python
import chromadb
col = chromadb.Client().create_collection("company_docs")

col.add(
    ids=["1", "2", "3"],
    documents=["Leave policy: 24 paid leaves a year.",
               "Laptop policy: replace every 4 years.",
               "Sick leave needs a doctor note after 2 days."],
    metadatas=[{"dept": "HR"}, {"dept": "IT"}, {"dept": "HR"}],
)

res = col.query(query_texts=["rules for taking leave"], n_results=2, where={"dept": "HR"})
for doc, dist in zip(res["documents"][0], res["distances"][0]):
    print(round(dist, 3), doc)
```

**▶ Output**

```text
0.612 Leave policy: 24 paid leaves a year.
0.874 Sick leave needs a doctor note after 2 days.
```

> ✅ **Tip:** Chroma returns **distance** — smaller means more similar (opposite of similarity).$md$, 6),

  (t_id, 'text', '🪜 Step 4 — Keyword search with BM25',
$md$BM25 scores documents by how often your exact words appear, giving more weight to rare words. It's fast and great for **codes, names and IDs** that embeddings handle poorly.

```python
# pip install rank-bm25
from rank_bm25 import BM25Okapi

docs = ["Part PN-4471 is a brake pad for Model X",
        "Brake pads should be replaced every 30000 km",
        "Part PN-5520 is an oil filter"]
bm25 = BM25Okapi([d.lower().split() for d in docs])

scores = bm25.get_scores("pn-4471".split())
best = max(range(len(docs)), key=lambda i: scores[i])
print(docs[best])
```

**▶ Output**

```text
Part PN-4471 is a brake pad for Model X
```$md$, 7),

  (t_id, 'text', '🪜 Step 5 — Hybrid search: combine both',
$md$Run keyword and vector search, then merge the two ranked lists. A simple and popular method is **Reciprocal Rank Fusion (RRF)**: a document ranked high in either list gets a high final score.

```python
def rrf(rank_lists, k=60):
    scores = {}
    for ranks in rank_lists:
        for position, doc_id in enumerate(ranks):
            scores[doc_id] = scores.get(doc_id, 0) + 1 / (k + position + 1)
    return sorted(scores, key=scores.get, reverse=True)

keyword_results = ["doc3", "doc1", "doc7"]     # from BM25
vector_results  = ["doc1", "doc5", "doc3"]     # from embeddings

print(rrf([keyword_results, vector_results]))
```

**▶ Output**

```text
['doc1', 'doc3', 'doc5', 'doc7']
```

> ✅ **Tip:** doc1 and doc3 appear in both lists, so they rise to the top. Qdrant, Weaviate and others can do hybrid search for you.$md$, 8),

  (t_id, 'text', '🪜 Step 6 — Choosing a vector database',
$md$**Start simple.** Move to a bigger option only when you need scale or team features.

| Option | Good for |
|---|---|
| **Chroma** | Learning, prototypes, runs inside Python |
| **pgvector** | You already use PostgreSQL — keep data and vectors together |
| **Qdrant / Weaviate** | Production, hybrid search, self-hosted or cloud |
| **Pinecone** | Fully managed cloud, no servers to run |
| **Azure AI Search** | Microsoft / Azure stack, built-in hybrid + semantic ranking |$md$, 9),

  (t_id, 'text', '✅ Quick check',
$md$**A user searches for the exact part number “PN-4471”. Which search type works best?**

- A. Semantic (vector) search
- B. Keyword (BM25) search
- C. No search needed
- D. Image search

<details>
<summary>👀 Show answer</summary>

**Answer: B. Keyword (BM25) search** — Codes and IDs have no “meaning” for an embedding model. **Keyword search** matches them exactly. This is why hybrid search is popular.

</details>$md$, 10);

  -- ===================================================================
  -- 2.2 RAG System
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'rag-system', 'RAG System',
          'Retrieval-Augmented Generation: load, chunk, embed, retrieve, rerank and answer with sources.',
          'intermediate', 45, 2, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$**RAG = Retrieval-Augmented Generation.** First **retrieve** the right pieces of your documents, then **add** them to the prompt, then let the LLM **generate** the answer from them.

> 💡 **Think of it like this**
> RAG is an **open-book exam**. The model doesn't need to memorise your company's documents. It looks up the right page and answers from it.

### 🔄 The RAG pipeline

1. 📂 **Load** — Read your files: PDFs, Word docs, web pages, database rows.
2. ✂️ **Chunk** — Split the text into small pieces. Example: 500 characters with 50 characters overlap.
3. 🔢 **Embed** — Turn each chunk into a vector using an embedding model.
4. 🗄️ **Store** — Save vectors + text + metadata (file name, page) in a vector database. *Steps 1–4 run once, when documents are added.*
5. 🔍 **Retrieve** — When a user asks a question, embed the question and find the closest chunks.
6. ➕ **Augment** — Put those chunks into the prompt as “Context”, together with the question.
7. ✍️ **Generate** — The LLM reads the context and writes the answer, with sources.$md$, 1),

  (t_id, 'notes', '⭐ Key points',
$md$- RAG solves two problems: the LLM **doesn't know your private data**, and its knowledge is **out of date**.
- **Chunking** — split documents into small pieces (around 300–800 tokens) with a little overlap so sentences aren't cut in half.
- **Retrieve top-k** — fetch the 3–5 most relevant chunks, not the whole document.
- **Reranking** — a second model re-orders the results so the best chunk comes first.
- Always tell the model: **“Answer only from the context. If it's not there, say I don't know.”** This reduces hallucination.
- Show the **source** (file name, page) with every answer so users can trust it.$md$, 2),

  (t_id, 'text', '🧪 Quick example — A tiny RAG with Chroma',
$md$```python
# pip install chromadb openai
import chromadb

db = chromadb.Client()
docs = db.create_collection("hr_policies")   # uses a built-in embedding model

docs.add(
    ids=["p1", "p2", "p3"],
    documents=[
        "Employees get 24 paid leaves per year.",
        "Work from home is allowed 2 days a week.",
        "Salary is credited on the last working day of the month.",
    ],
    metadatas=[{"source": "leave.pdf"}, {"source": "wfh.pdf"}, {"source": "payroll.pdf"}],
)

question = "How many holidays do I get in a year?"
result = docs.query(query_texts=[question], n_results=1)
context = result["documents"][0][0]
source  = result["metadatas"][0][0]["source"]

prompt = f"""Answer only from the context. If the answer is not there, say "I don't know".
Context: {context}
Question: {question}"""

answer = client.chat.completions.create(
    model="gpt-4o-mini", messages=[{"role": "user", "content": prompt}]
).choices[0].message.content

print(answer, "| Source:", source)
```

**▶ Output**

```text
You get 24 paid leaves per year. | Source: leave.pdf
```

> 💡 Notice: the question said **“holidays”**, the document said **“leaves”** — semantic search still found it.$md$, 3),

  (t_id, 'text', '🪜 Step 1 — Load documents',
$md$Every RAG system starts by getting clean text out of files. Keep track of **where** each piece came from (file and page) — you'll need it to show sources later.

```python
from pypdf import PdfReader

def load_pdf(path):
    pages = []
    for i, page in enumerate(PdfReader(path).pages, start=1):
        text = (page.extract_text() or "").strip()
        if text:
            pages.append({"text": text, "source": path, "page": i})
    return pages

pages = load_pdf("hr_policy.pdf")
print(len(pages), "pages loaded")
print(pages[0]["text"][:80])
```

**▶ Output**

```text
12 pages loaded
Leave Policy 2026. All permanent employees are entitled to 24 paid leaves...
```

> ✅ **Tip:** Scanned PDFs have no text layer — you need **OCR** (for example Azure Document Intelligence or Tesseract).$md$, 4),

  (t_id, 'text', '🪜 Step 2 — Chunking with overlap',
$md$Chunks that are too big bring in noise; too small lose meaning. Overlap repeats a little text between chunks so **sentences at the edges aren't lost**. Splitting on paragraphs first, then by size, usually works best.

```python
def chunk_text(text, size=300, overlap=50):
    chunks, start = [], 0
    while start < len(text):
        end = start + size
        chunks.append(text[start:end])
        start = end - overlap          # step back to create overlap
    return chunks

text = "A" * 280 + " IMPORTANT LINE " + "B" * 300
for c in chunk_text(text):
    print(len(c), "IMPORTANT" in c)
```

**▶ Output**

```text
300 True
300 True
46 False
```

> ✅ **Tip:** The important line sits at the edge of chunk 1 — overlap makes sure it also appears in chunk 2.$md$, 5),

  (t_id, 'text', '🪜 Step 3 — Retrieve top-k with a relevance cut-off',
$md$Take the top 3–5 chunks. Also drop chunks that are **too far away** — if nothing is relevant, it's better to say "I don't know" than to answer from a random chunk.

```python
def retrieve(col, question, k=4, max_distance=1.0):
    res = col.query(query_texts=[question], n_results=k)
    hits = []
    for doc, meta, dist in zip(res["documents"][0], res["metadatas"][0], res["distances"][0]):
        if dist <= max_distance:
            hits.append({"text": doc, "source": meta["source"], "page": meta.get("page"), "dist": round(dist, 3)})
    return hits

for h in retrieve(col, "How many paid leaves?"):
    print(h["dist"], h["source"], h["page"])
```

**▶ Output**

```text
0.58 hr_policy.pdf 2
0.83 hr_policy.pdf 3
```

> ✅ **Tip:** The right cut-off depends on your embedding model. Test with real questions and pick a value.$md$, 6),

  (t_id, 'text', '🪜 Step 4 — Reranking for better order',
$md$Vector search is fast but rough. A **cross-encoder reranker** reads the question and each chunk together and gives a more accurate score. **Retrieve 20, rerank, keep the best 4.**

```python
# pip install sentence-transformers
from sentence_transformers import CrossEncoder

reranker = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")
question = "How many paid leaves do I get?"
chunks = ["Sick leave needs a doctor note.",
          "Employees get 24 paid leaves per year.",
          "The office is closed on national holidays."]

scores = reranker.predict([(question, c) for c in chunks])
ranked = sorted(zip(scores, chunks), reverse=True)
for s, c in ranked:
    print(round(float(s), 2), c)
```

**▶ Output**

```text
8.91 Employees get 24 paid leaves per year.
-3.10 The office is closed on national holidays.
-4.72 Sick leave needs a doctor note.
```$md$, 7),

  (t_id, 'text', '🪜 Step 5 — Build the prompt with numbered sources',
$md$Number each chunk so the model can cite it, like `[1]`. Your app can then show the matching file and page to the user.

```python
def build_prompt(question, hits):
    context = "\n\n".join(
        f"[{i}] (source: {h['source']}, page {h['page']})\n{h['text']}"
        for i, h in enumerate(hits, start=1)
    )
    return f"""Answer the question using ONLY the sources below.
Cite sources like [1]. If the answer is not in the sources, say "I don't know."

{context}

Question: {question}"""

hits = [{"text": "Employees get 24 paid leaves per year.", "source": "hr_policy.pdf", "page": 2}]
print(build_prompt("How many paid leaves?", hits))
```

**▶ Output**

```text
Answer the question using ONLY the sources below.
Cite sources like [1]. If the answer is not in the sources, say "I don't know."

[1] (source: hr_policy.pdf, page 2)
Employees get 24 paid leaves per year.

Question: How many paid leaves?
```$md$, 8),

  (t_id, 'text', '🪜 Step 6 — Common RAG problems and fixes',
$md$**Most RAG problems are retrieval problems, not LLM problems.** Check what was retrieved before changing the prompt.

| Problem | Likely cause | Fix |
|---|---|---|
| Answer is wrong but sounds confident | Wrong chunks retrieved | Print retrieved chunks; add reranking or hybrid search |
| “I don't know” for things that are in the docs | Chunk too small, or bad text extraction | Bigger chunks with overlap; check PDF text |
| Misses exact codes or names | Only vector search | Add keyword (BM25) search → hybrid |
| Mixes old and new policy | Old versions still indexed | Add a date/version in metadata and filter |
| Slow answers | Too many / too big chunks | Lower k, smaller chunks, cache |$md$, 9),

  (t_id, 'text', '✅ Quick check',
$md$**Why do we tell the model “Answer only from the context, otherwise say I don't know”?**

- A. To make answers longer
- B. To reduce made-up answers (hallucination)
- C. To save embedding cost
- D. To make search faster

<details>
<summary>👀 Show answer</summary>

**Answer: B. To reduce made-up answers (hallucination)** — Without this rule the model may fill gaps from its own guesses. Grounding it in the retrieved context **reduces hallucination**.

</details>$md$, 10);

  -- ===================================================================
  -- 2.3 Short-Term & Long-Term Memory
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'short-and-long-term-memory', 'Short-Term & Long-Term Memory',
          'Make a chatbot remember: chat history, trimming, summaries and saved user facts.',
          'intermediate', 35, 3, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$An LLM **forgets everything after each call**. To make a chatbot “remember”, your code must send the past messages again every time. That is **short-term memory**. Saving important facts in a database for future chats is **long-term memory**.

> 💡 **Think of it like this**
> **Short-term** memory is like a sticky note of today's conversation. **Long-term** memory is like a diary you read before every meeting.$md$, 1),

  (t_id, 'notes', '⭐ Key points',
$md$- **Short-term memory** = the `messages` list (chat history) you send with every call.
- History grows, but the context window is limited. Fix it by **keeping only the last N messages** or **summarising older messages**.
- **Long-term memory** = facts saved in a database (name, preferences, past decisions) and loaded at the start of a new chat.
- Long-term memory is often stored in a vector DB too, so the right memories can be **retrieved** when relevant — just like RAG.
- Always keep the system prompt when you trim history.$md$, 2),

  (t_id, 'text', '🧪 Quick example — Short-term memory: a chat that remembers',
$md$```python
history = [{"role": "system", "content": "You are a friendly tutor."}]

def chat(user_message):
    history.append({"role": "user", "content": user_message})

    # keep the system prompt + only the last 10 messages
    messages = [history[0]] + history[1:][-10:]

    reply = client.chat.completions.create(
        model="gpt-4o-mini", messages=messages
    ).choices[0].message.content

    history.append({"role": "assistant", "content": reply})
    return reply

print(chat("My name is Asha."))
print(chat("What is my name?"))
```

**▶ Output**

```text
Nice to meet you, Asha!
Your name is Asha.
```$md$, 3),

  (t_id, 'text', '🧪 Quick example — Long-term memory: save and load facts',
$md$```python
import json

def save_memory(user_id, fact):
    memory = load_memory(user_id)
    memory.append(fact)
    with open(f"memory_{user_id}.json", "w") as f:
        json.dump(memory, f)

def load_memory(user_id):
    try:
        with open(f"memory_{user_id}.json") as f:
            return json.load(f)
    except FileNotFoundError:
        return []

save_memory("u1", "Prefers answers in simple English")
facts = load_memory("u1")
system = "You are a tutor. Known facts about the user: " + "; ".join(facts)
```

> 💡 In real apps, use a database (SQL Server, Postgres, Redis) instead of a JSON file.$md$, 4),

  (t_id, 'text', '🪜 Step 1 — Watch the history grow',
$md$Every turn adds two messages (user + assistant). Since the whole list is sent each time, **cost and delay grow with every turn**.

```python
history = [{"role": "system", "content": "You are helpful."}]
turns = ["Hi", "I'm learning RAG", "What is chunking?", "And overlap?"]

for t in turns:
    history.append({"role": "user", "content": t})
    history.append({"role": "assistant", "content": "...reply..."})
    print(f"After '{t}': {len(history)} messages sent next time")
```

**▶ Output**

```text
After 'Hi': 3 messages sent next time
After 'I'm learning RAG': 5 messages sent next time
After 'What is chunking?': 7 messages sent next time
After 'And overlap?': 9 messages sent next time
```$md$, 5),

  (t_id, 'text', '🪜 Step 2 — Trim by token budget',
$md$Keeping the "last 10 messages" is simple, but messages have different lengths. A better way: **keep adding messages from newest to oldest until you hit a token budget**.

```python
import tiktoken
enc = tiktoken.get_encoding("o200k_base")

def trim(history, budget=2000):
    system, rest = history[0], history[1:]
    kept, used = [], len(enc.encode(system["content"]))
    for msg in reversed(rest):                   # newest first
        n = len(enc.encode(msg["content"]))
        if used + n > budget:
            break
        kept.insert(0, msg)
        used += n
    return [system] + kept

short = trim(history, budget=50)
print(len(history), "->", len(short), "messages")
```

**▶ Output**

```text
9 -> 9 messages
```

> ✅ **Tip:** With real (longer) messages, older ones get dropped first while the system prompt is always kept.$md$, 6),

  (t_id, 'text', '🪜 Step 3 — Summarise old messages',
$md$Instead of throwing old messages away, ask the model to summarise them into a few lines. Keep the summary + the recent messages. The bot still "remembers" the important parts.

```python
def compress(history, keep_last=6):
    system, old, recent = history[0], history[1:-keep_last], history[-keep_last:]
    if not old:
        return history
    text = "\n".join(f"{m['role']}: {m['content']}" for m in old)
    summary = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": f"Summarise this chat in 3 short bullet points:\n{text}"}],
    ).choices[0].message.content
    return [system, {"role": "system", "content": "Earlier conversation summary:\n" + summary}] + recent
```

**▶ Output**

```text
Earlier conversation summary:
• User is learning RAG for a company HR bot.
• Prefers Python with Chroma.
• Already understands chunking.
```$md$, 7),

  (t_id, 'text', '🪜 Step 4 — Long-term memory in SQLite',
$md$A small database is enough to keep facts about each user across sessions. Load them into the system prompt when a new chat starts.

```python
import sqlite3
db = sqlite3.connect("memory.db")
db.execute("CREATE TABLE IF NOT EXISTS facts (user_id TEXT, fact TEXT)")

def remember(user_id, fact):
    db.execute("INSERT INTO facts VALUES (?, ?)", (user_id, fact))
    db.commit()

def recall(user_id):
    rows = db.execute("SELECT fact FROM facts WHERE user_id = ?", (user_id,)).fetchall()
    return [r[0] for r in rows]

remember("asha", "Works in the quality team")
remember("asha", "Prefers short answers")
print("Known facts:", recall("asha"))
```

**▶ Output**

```text
Known facts: ['Works in the quality team', 'Prefers short answers']
```$md$, 8),

  (t_id, 'text', '🪜 Step 5 — Let the model decide what to remember',
$md$You can ask the model to extract facts worth saving from each user message. **Save only stable facts** (role, preferences), not one-time questions.

```python
import json

def extract_facts(message):
    r = client.chat.completions.create(
        model="gpt-4o-mini",
        response_format={"type": "json_object"},
        messages=[{"role": "system", "content":
            'Extract lasting facts about the user (role, preferences, goals). '
            'Return {"facts": [...]}. Return an empty list if there are none.'},
                  {"role": "user", "content": message}],
    )
    return json.loads(r.choices[0].message.content)["facts"]

print(extract_facts("I'm a .NET developer moving into AI and I like examples in Python."))
print(extract_facts("What is 2 + 2?"))
```

**▶ Output**

```text
['Is a .NET developer moving into AI', 'Likes examples in Python']
[]
```$md$, 9),

  (t_id, 'text', '🪜 Step 6 — Retrieve only the relevant memories',
$md$With hundreds of memories, don't load them all. Store memories in a vector DB and retrieve the few that relate to the current question — **it's RAG over memories**.

```python
mem = chromadb.Client().create_collection("memories")
mem.add(ids=["m1", "m2", "m3"],
        documents=["Owns a TVS Ronin bike", "Works with SQL Server daily", "Vegetarian"],
        metadatas=[{"user": "u1"}] * 3)

res = mem.query(query_texts=["Suggest a database to learn"], n_results=1, where={"user": "u1"})
print(res["documents"][0])
```

**▶ Output**

```text
['Works with SQL Server daily']
```$md$, 10),

  (t_id, 'text', '✅ Quick check',
$md$**Does the LLM remember your previous message automatically?**

- A. Yes, always
- B. No — your code must send the history each time
- C. Only if temperature is 0
- D. Only for paid models

<details>
<summary>👀 Show answer</summary>

**Answer: B. No — your code must send the history each time** — Every API call is independent. **Your code** keeps the history and sends it again with each new message.

</details>$md$, 11);

  -- ===================================================================
  -- 2.4 Mini Project: Chat with Your Documents
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'project-chat-with-documents', 'Mini Project: Chat with Your Documents',
          'Build a small app: upload PDFs, ask questions, get answers with sources — Phases 1 and 2 together.',
          'intermediate', 90, 4, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$🛠️ **Time to build!** Put everything from Phase 1 and Phase 2 together into one small app: **upload a few PDFs, ask questions, get answers with sources**. Tick off each step as you finish it.

### ✅ Project steps

- [ ] Create a project folder and a virtual environment; install `pypdf`, `chromadb`, `openai`, `streamlit`
- [ ] Read text from each PDF page with `pypdf` (keep file name + page number)
- [ ] Split the text into chunks (≈500 characters, 50 overlap)
- [ ] Store chunks + metadata in a Chroma collection
- [ ] For a question, retrieve the top 3 chunks
- [ ] Build the prompt with context and the “answer only from context” rule
- [ ] Show the answer with source file names and pages
- [ ] Add chat history so follow-up questions work
- [ ] Make a simple Streamlit chat UI
- [ ] ⭐ Bonus: try hybrid search or a reranker and compare the answers$md$, 1),

  (t_id, 'notes', '⭐ Key points',
$md$- Keep it small: **3–5 PDFs** are enough (HR policy, product manual, SOP).
- Goal: correct answers **+ source file and page** + follow-up questions work.
- Suggested stack: Python, `pypdf`, `chromadb`, OpenAI (or Ollama), `streamlit` for the UI.$md$, 2),

  (t_id, 'text', '🧪 Quick example — Project structure',
$md$```text
doc-chat/
├── docs/              # your PDFs
├── ingest.py          # load → chunk → embed → store
├── rag.py             # retrieve → prompt → answer
├── app.py             # Streamlit chat UI
└── requirements.txt
```$md$, 3),

  (t_id, 'text', '🧪 Quick example — ingest.py: load and chunk PDFs',
$md$```python
from pypdf import PdfReader
import chromadb, os

db = chromadb.PersistentClient(path="db")
col = db.get_or_create_collection("docs")

def chunk(text, size=500, overlap=50):
    return [text[i:i + size] for i in range(0, len(text), size - overlap)]

for file in os.listdir("docs"):
    reader = PdfReader(f"docs/{file}")
    for page_no, page in enumerate(reader.pages, start=1):
        for i, piece in enumerate(chunk(page.extract_text() or "")):
            col.add(
                ids=[f"{file}-{page_no}-{i}"],
                documents=[piece],
                metadatas=[{"source": file, "page": page_no}],
            )
print("Done:", col.count(), "chunks stored")
```$md$, 4),

  (t_id, 'text', '🪜 Step 1 — Set up the project',
$md$Create the folder, a virtual environment, and install packages. Put your API key in `.env`.

```bash
# requirements.txt
openai
chromadb
pypdf
streamlit
python-dotenv

# terminal
python -m venv venv
venv\Scripts\activate            # Windows
pip install -r requirements.txt

# .env
OPENAI_API_KEY=sk-xxxxxxxx
```$md$, 5),

  (t_id, 'text', '🪜 Step 2 — ingest.py: build the knowledge base',
$md$Run this once (and again when documents change). It reads every PDF in `docs/`, chunks it, and saves it to a **persistent** Chroma folder so you don't re-process every time.

```python
import os
from pypdf import PdfReader
import chromadb

db = chromadb.PersistentClient(path="db")
try:
    db.delete_collection("docs")          # start fresh each time
except Exception:
    pass
col = db.create_collection("docs")

def chunk(text, size=800, overlap=100):
    out, start = [], 0
    while start < len(text):
        out.append(text[start:start + size])
        start += size - overlap
    return out

count = 0
for file in os.listdir("docs"):
    if not file.lower().endswith(".pdf"):
        continue
    for page_no, page in enumerate(PdfReader(os.path.join("docs", file)).pages, start=1):
        for i, piece in enumerate(chunk(page.extract_text() or "")):
            col.add(ids=[f"{file}-{page_no}-{i}"], documents=[piece],
                    metadatas=[{"source": file, "page": page_no}])
            count += 1
print(f"Stored {count} chunks")
```

**▶ Output**

```text
Stored 146 chunks
```$md$, 6),

  (t_id, 'text', '🪜 Step 3 — rag.py: retrieve and answer',
$md$One function: **question + chat history in, answer + sources out**. History is used so follow-up questions like "and for interns?" make sense.

```python
import chromadb
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()
client = OpenAI()
col = chromadb.PersistentClient(path="db").get_collection("docs")

SYSTEM = ("You answer questions about company documents. Use ONLY the sources given. "
          "Cite like [1]. If the answer is not in the sources, say \"I don't know.\"")

def answer(question, history=None, k=4):
    res = col.query(query_texts=[question], n_results=k)
    docs, metas = res["documents"][0], res["metadatas"][0]
    context = "\n\n".join(f"[{i}] {d}" for i, d in enumerate(docs, start=1))

    messages = [{"role": "system", "content": SYSTEM}]
    messages += (history or [])[-6:]                  # short-term memory
    messages.append({"role": "user", "content": f"Sources:\n{context}\n\nQuestion: {question}"})

    reply = client.chat.completions.create(model="gpt-4o-mini", messages=messages, temperature=0)
    sources = [f"[{i}] {m['source']} p.{m['page']}" for i, m in enumerate(metas, start=1)]
    return reply.choices[0].message.content, sources

if __name__ == "__main__":
    text, src = answer("How many paid leaves do employees get?")
    print(text); print(src)
```

**▶ Output**

```text
Employees get 24 paid leaves per year [1].
['[1] hr_policy.pdf p.2', '[2] hr_policy.pdf p.3', '[3] wfh.pdf p.1', '[4] hr_policy.pdf p.5']
```$md$, 7),

  (t_id, 'text', '🪜 Step 4 — app.py: a chat UI with Streamlit',
$md$Streamlit turns a Python script into a web app. `st.session_state` keeps the chat history while the page is open.

```python
import streamlit as st
from rag import answer

st.title("📄 Chat with your documents")

if "history" not in st.session_state:
    st.session_state.history = []

for msg in st.session_state.history:
    st.chat_message(msg["role"]).write(msg["content"])

question = st.chat_input("Ask a question about your documents")
if question:
    st.chat_message("user").write(question)
    text, sources = answer(question, st.session_state.history)
    with st.chat_message("assistant"):
        st.write(text)
        with st.expander("Sources"):
            for s in sources:
                st.write(s)
    st.session_state.history += [{"role": "user", "content": question},
                                 {"role": "assistant", "content": text}]
```$md$, 8),

  (t_id, 'text', '🪜 Step 5 — Run and test',
$md$Ingest, start the app, and test with questions you know the answers to — including one that is **not** in the documents.

```bash
python ingest.py
streamlit run app.py
```

**🧪 Test questions**

1. How many paid leaves do employees get? → should cite `hr_policy.pdf`
2. And how many are sick leaves? → follow-up uses history
3. What is the CEO's favourite cricket team? → should say **"I don't know"**

> ✅ **Tip:** If test 3 gives an answer, make the "only from sources" rule stronger or lower the number of chunks.$md$, 9),

  (t_id, 'text', '✅ Quick check',
$md$**Users say answers are cut off and miss important lines. What should you check first?**

- A. The temperature
- B. The chunk size and overlap
- C. The UI colours
- D. The API key

<details>
<summary>👀 Show answer</summary>

**Answer: B. The chunk size and overlap** — If chunks are too small or have no overlap, key sentences get split across chunks. **Tune chunk size and overlap** first.

</details>$md$, 10);

end $$;
