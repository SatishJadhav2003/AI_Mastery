-- =====================================================================
-- Interview questions: Hands-on Projects
-- Run AFTER 05_projects.sql (needs the topics) and 005_interview.sql.
-- Safe to re-run: a topic that already has questions is skipped.
-- =====================================================================

do $$
declare t uuid;
begin
  -- ===================== Project 1: Ticket Classifier =====================
  select id into t from public.topics where slug = 'project-support-ticket-classifier';
  if t is null then raise notice 'Topic project-support-ticket-classifier not found — run 05_projects.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'project-support-ticket-classifier already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'Walk me through how your support ticket classifier works.',
$a$1. Reads tickets from **`tickets.csv`**.
2. For each ticket, calls the LLM with a **system prompt** that defines the categories, priorities and a 10-word summary, using **JSON mode** and **temperature 0**.
3. **Validates** the reply with a **Pydantic** model (`Literal` values for category and priority).
4. If validation fails, **retries once**, then falls back to a safe default.
5. Writes results to **`tickets_classified.csv`** for Excel / Power BI.$a$,
   'beginner', 'system-design', '{project,classification}', 'Be ready to explain your own project.', 1, true),

  (t, 'Why did you use Pydantic with Literal types instead of just json.loads()?',
$a$`json.loads()` only checks that the text is **valid JSON**. It doesn't check that:
- all keys exist
- `priority` is one of `low / medium / high`
- `category` is one of the allowed values

**Pydantic** checks the **shape and the allowed values**, and raises a `ValidationError` if the model invents something like `"urgent"` — so bad data never reaches the CSV or dashboard.$a$,
   'intermediate', 'concept', '{project,pydantic,validation}', null, 2, true),

  (t, 'How would you measure and improve the classifier''s accuracy?',
$a$**Measure:** hand-label 50–100 real tickets → run the classifier → compare → **accuracy per category** and a confusion table (which categories get mixed up).

**Improve:**
- Clearer category definitions in the prompt
- **Few-shot examples**, especially for confusing cases
- Better priority rules ("high = blocks work or payroll")
- Try a bigger model, or **fine-tune a small model** if volume is high

Re-run the same labelled set after each change.$a$,
   'intermediate', 'scenario', '{project,evaluation}', null, 3, true),

  (t, 'The company now has 50,000 tickets a day. What would you change?',
$a$- ⚡ **Parallel / async calls** with rate-limit handling and retries
- 💰 Use the provider's **batch API** for non-urgent tickets (cheaper)
- 🧠 **Small model** (or fine-tuned small model) instead of a big one
- 🗄️ Read from / write to a **database or queue**, not CSV
- 💾 Cache duplicates (same text → same result)
- 📊 Log tokens, cost, failures; monitor accuracy with a weekly sample
- 🔐 Mask PII before sending tickets to an external API$a$,
   'advanced', 'system-design', '{project,scaling}', null, 4, true);
  end if;

  -- ===================== Project 2: SQL Agent =====================
  select id into t from public.topics where slug = 'project-sql-agent';
  if t is null then raise notice 'Topic project-sql-agent not found — run 05_projects.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'project-sql-agent already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'Explain how your "Talk to Your Database" agent answers a question.',
$a$1. The system prompt gives the model the **database schema** and the rule *"always use the run_sql tool"*.
2. The model returns a **tool call** with a SQL `SELECT`.
3. My code runs it through **`run_sql`** on a **read-only** SQLite connection and returns columns + rows as JSON.
4. The result goes back as a `tool` message; the model may run another query or write the **final answer**.
5. A **`max_steps`** limit (5) stops endless loops.$a$,
   'intermediate', 'system-design', '{project,agents,sql}', 'Be ready to explain your own project.', 1, true),

  (t, 'Why does the model need the database schema in the prompt?',
$a$Without the schema the model **guesses** table and column names (`salez`, `amount`) and the SQL fails.

With it, the model knows the **tables, columns, types, date format** and business rules (e.g. *Revenue = qty * price*), so it writes correct queries on the first try.

For big databases, include only the **relevant tables** (or retrieve schema parts with RAG) to save tokens.$a$,
   'beginner', 'concept', '{project,sql,prompting}', null, 2, true),

  (t, 'How did you make sure the agent cannot delete or change data?',
$a$Two layers:

1. 🔐 **Read-only connection** — `sqlite3.connect("file:shop.db?mode=ro", uri=True)`. Even if a `DELETE` gets through, the database refuses it. **This is the main protection.**
2. 🛂 **Code check** — `run_sql` rejects anything that doesn't start with `SELECT`.

Plus: row limit (`fetchmany(50)`), and errors returned as text so the agent doesn't crash.$a$,
   'intermediate', 'scenario', '{project,security}', null, 3, true),

  (t, 'How would you connect this agent to a real SQL Server database in a company?',
$a$- Use **`pyodbc`** with a dedicated **read-only SQL login**
- Point it to a **replica / reporting DB**, not the live OLTP database
- Expose only **allowed views** (hide salary, personal data)
- Add **query timeouts** and row limits
- Give the model the schema of those views + example queries (few-shot)
- **Log every generated query** for audit
- Add an eval set of business questions with known correct results$a$,
   'advanced', 'system-design', '{project,sql-server,production}', null, 4, true);
  end if;

  -- ===================== Project 3: Multi-Agent Report Writer =====================
  select id into t from public.topics where slug = 'project-multi-agent-report-writer';
  if t is null then raise notice 'Topic project-multi-agent-report-writer not found — run 05_projects.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'project-multi-agent-report-writer already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'Describe the agents in your report writer and how they work together.',
$a$- 🔎 **Researcher** — lists 6 key facts about the topic
- ✍️ **Writer** — writes a 150-word report from the facts (and fixes reviewer feedback)
- 🧐 **Reviewer** — replies **APPROVED** or gives **one specific fix**

They share a **LangGraph state** (`topic, facts, report, feedback, rounds`). Edges: START → researcher → writer → reviewer → (conditional) writer again or END. The final report is saved as `report.md`.$a$,
   'intermediate', 'system-design', '{project,multi-agent,langgraph}', 'Be ready to explain your own project.', 1, true),

  (t, 'Why did you use a conditional edge and a rounds counter?',
$a$- The **conditional edge** (`decide`) lets the flow **branch**: approved → `END`, not approved → back to the `writer`.
- The **rounds counter** stops it after **3 rounds** even if the reviewer never approves, so it can't loop forever and burn tokens.

Same idea as a `while` loop with a maximum number of tries.$a$,
   'intermediate', 'concept', '{project,langgraph}', null, 2, true),

  (t, 'The researcher sometimes writes facts that are not true. How would you fix that?',
$a$- Give the researcher a **web-search or RAG tool** so facts come from real sources, and ask for **source links** with each fact
- Add a **fact-checker** step/agent that verifies each claim against the sources
- Lower the temperature for the researcher
- Ask the reviewer to reject claims without a source
- Keep a small **eval set** of topics with known facts to measure improvement$a$,
   'advanced', 'scenario', '{project,hallucination,multi-agent}', null, 3, true),

  (t, 'How would you monitor and debug this multi-agent flow?',
$a$- 🔍 **LangSmith tracing** (just environment variables) — see every node, prompt, output, tokens and time as a tree
- Log **rounds per report** and the reviewer's reasons — many rounds means the writer prompt needs work
- Track **cost per report**
- Save a few runs as test cases and re-run them after prompt changes$a$,
   'intermediate', 'scenario', '{project,observability}', null, 4, true);
  end if;
end $$;
