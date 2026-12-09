-- =====================================================================
-- Content: Hands-on Projects  (module + 3 topics + blocks)
-- Source: "AI Engineer Study Guide — Detailed Edition"
-- Run in Supabase → SQL Editor. Needs 002_topics.sql.
-- Safe to re-run: skips if the module's first topic already exists.
-- =====================================================================

do $$
declare
  m_id uuid;
  t_id uuid;
begin
  if exists (select 1 from public.topics where slug = 'project-support-ticket-classifier') then
    raise notice 'Projects content already present — skipping.';
    return;
  end if;

  insert into public.modules (title, description, sort_order, is_published)
  values ('★ Hands-on Projects',
          'Build it yourself. Three small, complete projects — copy each file, run the commands, and compare your output. Start with the beginner one. (Also see the Doc Chat mini project in Phase 2.4.)',
          5, true)
  returning id into m_id;

  -- ===================================================================
  -- Project 1: Support Ticket Classifier
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'project-support-ticket-classifier', 'Project 1: Support Ticket Classifier',
          'Beginner · Phase 1 skills — classify tickets from a CSV with JSON output and Pydantic checks.',
          'beginner', 60, 1, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$🟢 **Level:** Beginner  ·  📚 **Uses:** Phase 1 · Prompts + JSON

A script that reads support tickets from a CSV file, asks the LLM to classify each one (**category, priority, summary**), checks the JSON, and saves the results to a new CSV you can open in Excel or Power BI.

### 🎓 What you will learn

- ✓ System prompts and structured JSON output
- ✓ Validating replies with Pydantic
- ✓ Processing many rows in a loop
- ✓ Saving results for reporting$md$, 1),

  (t_id, 'text', '📄 requirements.txt',
$md$```text
openai
pydantic
python-dotenv
```$md$, 2),

  (t_id, 'text', '📄 tickets.csv',
$md$```text
id,text
1,My laptop screen is flickering since yesterday
2,I cannot log in to the HR portal - urgent payroll issue
3,Please add me to the Power BI workspace
4,Printer on 2nd floor is out of toner
```$md$, 3),

  (t_id, 'text', '📄 classify.py',
$md$```python
import csv, json
from typing import Literal
from pydantic import BaseModel, ValidationError
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()
client = OpenAI()

class Result(BaseModel):
    category: Literal["Hardware", "Software", "Access", "Other"]
    priority: Literal["low", "medium", "high"]
    summary: str

SYSTEM = """You classify IT support tickets.
Return JSON with keys:
- category: Hardware, Software, Access or Other
- priority: low, medium or high (high = blocks work or payroll)
- summary: max 10 words"""

def classify(text):
    for attempt in range(2):                        # one retry if JSON is bad
        r = client.chat.completions.create(
            model="gpt-4o-mini", temperature=0,
            response_format={"type": "json_object"},
            messages=[{"role": "system", "content": SYSTEM},
                      {"role": "user", "content": text}],
        )
        try:
            return Result.model_validate_json(r.choices[0].message.content)
        except ValidationError:
            continue
    return Result(category="Other", priority="medium", summary="Could not classify")

with open("tickets.csv") as f_in, open("tickets_classified.csv", "w", newline="") as f_out:
    writer = csv.writer(f_out)
    writer.writerow(["id", "text", "category", "priority", "summary"])
    for row in csv.DictReader(f_in):
        res = classify(row["text"])
        writer.writerow([row["id"], row["text"], res.category, res.priority, res.summary])
        print(row["id"], res.category, res.priority, "-", res.summary)

print("Saved: tickets_classified.csv")
```$md$, 4),

  (t_id, 'text', '▶️ Run it',
$md$```bash
python classify.py
```

**▶ Sample output**

```text
1 Hardware medium - Laptop screen flickering since yesterday
2 Access high - Cannot log in to HR portal, payroll
3 Access low - Requests Power BI workspace access
4 Hardware low - 2nd floor printer out of toner
Saved: tickets_classified.csv
```$md$, 5),

  (t_id, 'notes', '🚀 Take it further',
$md$- [ ] Load the result CSV into **Power BI** and build a ticket dashboard
- [ ] Add **few-shot examples** to improve accuracy
- [ ] Try the same script with a local **Ollama** model and compare$md$, 6);

  -- ===================================================================
  -- Project 2: Talk to Your Database (SQL Agent)
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'project-sql-agent', 'Project 2: Talk to Your Database (SQL Agent)',
          'Intermediate · Phase 3 skills — an agent that writes and runs safe, read-only SQL to answer questions.',
          'intermediate', 75, 2, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$🟡 **Level:** Intermediate  ·  📚 **Uses:** Phase 3 · Tools + Agent loop + Guardrails

Ask questions in plain English like *“Which product sold the most in March?”*. The agent writes a SQL query, runs it through a **safe, read-only tool**, reads the result, and answers in a sentence. Uses **SQLite** so it runs anywhere.

### 🎓 What you will learn

- ✓ Function calling with a real tool
- ✓ A full agent loop (think → act → observe)
- ✓ Giving the model the database schema
- ✓ Read-only safety for tools$md$, 1),

  (t_id, 'text', '📄 setup_db.py',
$md$```python
import sqlite3

db = sqlite3.connect("shop.db")
db.executescript("""
DROP TABLE IF EXISTS sales;
CREATE TABLE sales (id INTEGER PRIMARY KEY, product TEXT, city TEXT, qty INTEGER, price REAL, sale_date TEXT);
INSERT INTO sales (product, city, qty, price, sale_date) VALUES
 ('Helmet', 'Nashik', 5, 1500, '2026-03-02'),
 ('Gloves', 'Pune',   12, 400, '2026-03-05'),
 ('Helmet', 'Pune',    3, 1500, '2026-03-18'),
 ('Jacket', 'Mumbai',  2, 4200, '2026-03-21'),
 ('Gloves', 'Nashik',  8, 400, '2026-04-01');
""")
db.commit()
print("shop.db ready")
```$md$, 2),

  (t_id, 'text', '📄 sql_agent.py',
$md$```python
import json, sqlite3
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()
client = OpenAI()
db = sqlite3.connect("file:shop.db?mode=ro", uri=True)     # read-only connection

SCHEMA = "Table sales(id, product, city, qty, price, sale_date 'YYYY-MM-DD'). Revenue = qty * price."

def run_sql(query):
    if not query.strip().lower().startswith("select"):
        return "Error: only SELECT queries are allowed."
    try:
        cur = db.execute(query)
        cols = [c[0] for c in cur.description]
        return json.dumps({"columns": cols, "rows": cur.fetchmany(50)})
    except Exception as e:
        return f"SQL error: {e}"

tools = [{
    "type": "function",
    "function": {
        "name": "run_sql",
        "description": "Run a SQLite SELECT query on the shop database and get the rows back.",
        "parameters": {"type": "object",
                       "properties": {"query": {"type": "string", "description": "A SQLite SELECT query"}},
                       "required": ["query"]},
    },
}]

def ask(question, max_steps=5):
    messages = [
        {"role": "system", "content": f"You answer business questions using the database.\n{SCHEMA}\n"
                                      "Always use the run_sql tool to get facts. Answer in one or two sentences."},
        {"role": "user", "content": question},
    ]
    for step in range(max_steps):
        r = client.chat.completions.create(model="gpt-4o-mini", messages=messages, tools=tools, temperature=0)
        msg = r.choices[0].message
        if not msg.tool_calls:                       # no more tools needed -> final answer
            return msg.content
        messages.append(msg)
        for call in msg.tool_calls:
            query = json.loads(call.function.arguments)["query"]
            print("  SQL:", query)
            messages.append({"role": "tool", "tool_call_id": call.id, "content": run_sql(query)})
    return "Sorry, I couldn't finish within the step limit."

if __name__ == "__main__":
    while True:
        q = input("\nAsk (or 'exit'): ")
        if q.lower() == "exit":
            break
        print("Answer:", ask(q))
```$md$, 3),

  (t_id, 'text', '▶️ Run it',
$md$```bash
python setup_db.py
python sql_agent.py
```

**▶ Sample output**

```text
Ask (or 'exit'): Which product made the most revenue in March 2026?
  SQL: SELECT product, SUM(qty*price) AS revenue FROM sales WHERE sale_date LIKE '2026-03%' GROUP BY product ORDER BY revenue DESC LIMIT 1
Answer: Helmet made the most revenue in March 2026, with ₹12,000.

Ask (or 'exit'): delete all sales
Answer: I can only read data — I can't delete anything.
```$md$, 4),

  (t_id, 'notes', '🚀 Take it further',
$md$- [ ] Point it at a copy of a **SQL Server** database using `pyodbc` (**read-only login!**)
- [ ] Add a second tool that draws a chart with `matplotlib`
- [ ] Wrap it in a **Streamlit** chat UI$md$, 5);

  -- ===================================================================
  -- Project 3: Multi-Agent Report Writer
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'project-multi-agent-report-writer', 'Project 3: Multi-Agent Report Writer',
          'Intermediate · Phase 3 skills — researcher, writer and reviewer agents working together in LangGraph.',
          'intermediate', 75, 3, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$🟡 **Level:** Intermediate  ·  📚 **Uses:** Phase 3 · LangGraph + Multi-agent

Give a topic; three agents work as a team:

- 🔎 The **Researcher** lists key facts
- ✍️ The **Writer** turns them into a short report
- 🧐 The **Reviewer** approves it or sends it back with one fix (max 2 rewrites)

The final report is saved as a Markdown file.

### 🎓 What you will learn

- ✓ Shared state between agents
- ✓ Nodes and edges in LangGraph
- ✓ A reviewer loop with a conditional edge
- ✓ Stopping loops safely$md$, 1),

  (t_id, 'text', '📄 requirements.txt',
$md$```text
langgraph
langchain-openai
python-dotenv
```$md$, 2),

  (t_id, 'text', '📄 report_team.py',
$md$```python
from typing import TypedDict
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from langgraph.graph import StateGraph, START, END

load_dotenv()
llm = ChatOpenAI(model="gpt-4o-mini", temperature=0.3)

class State(TypedDict):
    topic: str
    facts: str
    report: str
    feedback: str
    rounds: int

def researcher(s):
    print("🔎 Researcher working...")
    facts = llm.invoke(f"List 6 important, accurate facts about: {s['topic']}. Bullet points only.").content
    return {"facts": facts}

def writer(s):
    print(f"✍️  Writer drafting (round {s['rounds'] + 1})...")
    prompt = (f"Write a clear 150-word report in simple English about {s['topic']}.\n"
              f"Use these facts:\n{s['facts']}\n")
    if s["feedback"]:
        prompt += f"\nImprove it using this reviewer feedback: {s['feedback']}"
    return {"report": llm.invoke(prompt).content, "rounds": s["rounds"] + 1}

def reviewer(s):
    print("🧐 Reviewer checking...")
    verdict = llm.invoke(
        "You are a strict editor. If this report is clear, accurate and about 150 words, reply only APPROVED. "
        f"Otherwise reply with ONE specific fix.\n\n{s['report']}").content
    print("   ->", verdict[:80])
    return {"feedback": verdict}

def decide(s):
    return "done" if "APPROVED" in s["feedback"].upper() or s["rounds"] >= 3 else "rewrite"

g = StateGraph(State)
g.add_node("researcher", researcher)
g.add_node("writer", writer)
g.add_node("reviewer", reviewer)
g.add_edge(START, "researcher")
g.add_edge("researcher", "writer")
g.add_edge("writer", "reviewer")
g.add_conditional_edges("reviewer", decide, {"rewrite": "writer", "done": END})
app = g.compile()

if __name__ == "__main__":
    topic = input("Report topic: ")
    final = app.invoke({"topic": topic, "facts": "", "report": "", "feedback": "", "rounds": 0})
    with open("report.md", "w", encoding="utf-8") as f:
        f.write(f"# {topic}\n\n{final['report']}\n")
    print(f"\n✅ Done in {final['rounds']} round(s). Saved to report.md\n")
    print(final["report"])
```$md$, 3),

  (t_id, 'text', '▶️ Run it',
$md$```bash
python report_team.py
```

**▶ Sample output**

```text
Report topic: AI for visual quality inspection
🔎 Researcher working...
✍️  Writer drafting (round 1)...
🧐 Reviewer checking...
   -> Add one real-world example from car manufacturing.
✍️  Writer drafting (round 2)...
🧐 Reviewer checking...
   -> APPROVED

✅ Done in 2 round(s). Saved to report.md
```$md$, 4),

  (t_id, 'notes', '🚀 Take it further',
$md$- [ ] Give the Researcher a **web-search tool** so facts are current
- [ ] Add a **'Translator' agent** that outputs Hindi and Marathi versions
- [ ] Add **LangSmith tracing** to watch each agent's steps$md$, 5);

end $$;
