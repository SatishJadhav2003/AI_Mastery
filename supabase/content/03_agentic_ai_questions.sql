-- =====================================================================
-- Interview questions: Phase 3 — Agentic AI & Generative AI
-- Run AFTER 03_agentic_ai.sql (needs the topics) and 005_interview.sql.
-- Safe to re-run: a topic that already has questions is skipped.
-- =====================================================================

do $$
declare t uuid;
begin
  -- ===================== 3.1 LangChain =====================
  select id into t from public.topics where slug = 'langchain-basics';
  if t is null then raise notice 'Topic langchain-basics not found — run 03_agentic_ai.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'langchain-basics already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'What is LangChain and why would you use it?',
$a$**LangChain** is a Python framework with **ready-made building blocks** for LLM apps: models, prompt templates, output parsers, retrievers, memory and tools. You connect them into **chains**.

**Why use it:**
- 🔁 **Switch providers in one line** (OpenAI, Azure, Anthropic, Ollama)
- 🧱 Ready parts for RAG (loaders, splitters, vector stores, retrievers)
- 🔍 Easy tracing with LangSmith

💡 It's **LEGO for AI apps**.$a$,
   'beginner', 'concept', '{langchain,basics}', null, 1, true),

  (t, 'What does the | (pipe) operator do in LangChain?',
$a$It **connects blocks in order** (LCEL — LangChain Expression Language). The **output of one block becomes the input of the next**.

```python
chain = prompt | llm | StrOutputParser()
chain.invoke({"topic": "RAG"})
```

Filled prompt → model → parser → plain text.$a$,
   'beginner', 'concept', '{langchain,lcel}', null, 2, true),

  (t, 'How do you get structured output (a Python object) from a model in LangChain?',
$a$Define a **Pydantic** class and use `with_structured_output()`:

```python
class Defect(BaseModel):
    part: str
    severity: str
    action: str

structured = llm.with_structured_output(Defect)
result = structured.invoke("Oil leaking from engine gasket")
print(result.severity)
```

No manual JSON parsing — you get a typed object, and bad replies raise an error.$a$,
   'intermediate', 'coding', '{langchain,pydantic,structured-output}', null, 3, true),

  (t, 'What is the difference between LangChain and LangGraph?',
$a$- **LangChain** — building blocks and **straight-line chains** (A → B → C).
- **LangGraph** — builds flows as a **graph** with **state**, **nodes** and **edges**, including **conditional edges and loops**.

Use **LangChain** for simple pipelines (summarise → translate, basic RAG). Use **LangGraph** for **agents**, multi-agent systems, retries, reviewer loops and human approval steps.$a$,
   'intermediate', 'concept', '{langchain,langgraph}', 'Common follow-up question.', 4, true),

  (t, 'Explain state, nodes and edges in LangGraph with a small example.',
$a$- **State** — a shared dict (TypedDict) all steps read and write, e.g. `{question, kind, answer}`
- **Nodes** — Python functions that take the state and **return updates**
- **Edges** — which node runs next; **conditional edges** choose based on the state

Example: a `classify` node sets `kind = "maths"` or `"general"`; a conditional edge sends maths questions to a calculator node and others to the LLM node; both go to `END`.$a$,
   'intermediate', 'concept', '{langgraph}', null, 5, true);
  end if;

  -- ===================== 3.2 Generative vs Agentic =====================
  select id into t from public.topics where slug = 'generative-vs-agentic-ai';
  if t is null then raise notice 'Topic generative-vs-agentic-ai not found — run 03_agentic_ai.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'generative-vs-agentic-ai already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'What is the difference between Generative AI and Agentic AI?',
$a$- **Generative AI** — **creates** content when asked. One question → one answer. ✍️ Like a writer.
- **Agentic AI** — gets a **goal**, plans the steps, **uses tools**, checks results and repeats until done. 🧑‍💼 Like a personal assistant.

**Generative = create. Agentic = decide + act.**

Example: "Summarise this report" is generative. "Find this week's top 5 defects in the DB and email the summary to the quality head" is agentic.$a$,
   'beginner', 'concept', '{agents,genai}', 'Very common in 2025–26 interviews.', 1, true),

  (t, 'What are the building blocks of an AI agent?',
$a$| Part | Job |
|---|---|
| 🧠 **LLM (brain)** | Understands the goal, plans, decides the next step |
| 🛠️ **Tools (hands)** | Do real actions — SQL, APIs, email, search |
| 📒 **Memory** | Remembers steps done and results |
| 🔁 **Loop (control)** | Repeats think → act → observe until done |$a$,
   'beginner', 'concept', '{agents}', null, 2, true),

  (t, 'Explain the ReAct pattern.',
$a$**ReAct = Reason + Act.** The agent loops:

1. 🤔 **Think** — what do I need next?
2. 🛠️ **Act** — call a tool, e.g. `get_weather("Pune")`
3. 👀 **Observe** — read the tool result
4. Repeat until it has enough information, then **answer**.

In LangGraph you can use `create_react_agent(llm, tools)` to get this loop ready-made.$a$,
   'intermediate', 'concept', '{agents,react}', null, 3, true),

  (t, 'What is human-in-the-loop and when is it required?',
$a$**Human-in-the-loop** = the agent **pauses and asks a person to approve** before a risky action.

Required for actions that are **costly, visible or hard to undo**:
- 💸 Payments, refunds, orders
- 📧 Sending emails or messages to customers
- 🗑️ Deleting or changing data

Simple way: the tool asks for approval first. In web apps, use LangGraph's **interrupt** feature.$a$,
   'intermediate', 'scenario', '{agents,safety,human-in-the-loop}', null, 4, true),

  (t, 'Your agent sometimes gets stuck in a loop and burns tokens. How do you fix it?',
$a$1. **Set a step limit** — e.g. `config={"recursion_limit": 10}` in LangGraph, or `max_steps` in your own loop. Catch the error and stop safely.
2. **Log every tool call** to see where it repeats.
3. **Improve tool descriptions** and error messages so the model knows what went wrong.
4. **Return clear tool results** — e.g. "No orders found", not an empty string.
5. Set a **token/cost budget** per task.
6. Ask: does this task even need an agent? A fixed workflow may be better.$a$,
   'advanced', 'scenario', '{agents,debugging,cost}', null, 5, true);
  end if;

  -- ===================== 3.3 Tools & Function Calling =====================
  select id into t from public.topics where slug = 'tools-and-function-calling';
  if t is null then raise notice 'Topic tools-and-function-calling not found — run 03_agentic_ai.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'tools-and-function-calling already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'How does function calling work? Who actually runs the function?',
$a$1. You send the question + a **list of tools** (name, description, JSON parameters).
2. The model replies with a **tool call**: name + arguments as JSON, e.g. `get_order_status({"order_id": "A123"})`.
3. **Your code runs the function.**
4. You send the result back as a `tool` message.
5. The model writes the final answer.

⚠️ **The model never runs anything itself** — it only asks.$a$,
   'beginner', 'concept', '{tools,function-calling}', 'Very common.', 1, true),

  (t, 'Why are tool descriptions so important? Give a bad and a good example.',
$a$The model picks tools **only from their name, description and parameters**. Vague descriptions → wrong or missed tool calls.

- ❌ `name: "data"`, `description: "gets data"`, `params: x`
- ✅ `name: "get_defects_by_date"`, `description: "Return all quality defects logged on a given date, with part name and severity. Use for questions about defects on a specific day."`, `params: date (YYYY-MM-DD)`

Say **what it returns**, **when to use it**, and the **format of each parameter**.$a$,
   'intermediate', 'concept', '{tools,prompting}', null, 2, true),

  (t, 'A tool throws an exception in the middle of an agent run. How should you handle it?',
$a$**Catch the error and return it as text** instead of crashing:

```python
try:
    rows = db.execute(query).fetchall()
    return str(rows[:20])
except Exception as e:
    return f"SQL error: {e}. Check table and column names and try again."
```

The model reads the error and can **retry with better inputs**. Also limit output size, and keep a step limit so retries don't loop forever.$a$,
   'intermediate', 'coding', '{tools,error-handling}', null, 3, true),

  (t, 'What is MCP (Model Context Protocol) and why does it matter?',
$a$**MCP** is an open **standard for sharing tools and data with AI apps**. You write a **tool server once**, and **any MCP-compatible app** (Claude Desktop, IDEs, agent frameworks) can connect and use it.

💡 Like **USB-C for AI tools** — no need to rewrite the same tool for every app or framework.

```python
mcp = FastMCP("orders")

@mcp.tool()
def get_order_status(order_id: str) -> str: ...
```$a$,
   'intermediate', 'concept', '{tools,mcp}', 'Hot topic right now.', 4, true),

  (t, 'You give an agent a SQL tool on the production database. What safety measures do you add?',
$a$1. 🔐 **Read-only DB login** — the most important layer
2. Allow **SELECT only**; block INSERT/UPDATE/DELETE/DROP
3. **Allow-list tables**; hide sensitive columns (salary, personal data) with views
4. **Limit rows** returned (e.g. 50) and add query timeouts
5. Run against a **replica**, not the main production DB
6. **Log every query** for audit
7. Human approval for anything that changes data

**Least privilege:** the model can't leak or break what it can't reach.$a$,
   'advanced', 'scenario', '{tools,security,sql}', null, 5, true);
  end if;

  -- ===================== 3.4 Multi-Agent =====================
  select id into t from public.topics where slug = 'multi-agent-systems';
  if t is null then raise notice 'Topic multi-agent-systems not found — run 03_agentic_ai.sql first.';
  elsif exists (select 1 from public.interview_questions where topic_id = t) then raise notice 'multi-agent-systems already has questions — skipped.';
  else
  insert into public.interview_questions (topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published) values
  (t, 'What is a multi-agent system? When is one agent better?',
$a$A **multi-agent system** uses **several agents, each with one clear job** (own prompt, own tools), working together — like a team: manager, researcher, writer, reviewer.

**One agent is better when** the task is simple and needs one skill — it's **simpler, faster and cheaper**.

**Split into multiple agents when** one prompt gets too long and confused, or the task clearly needs **different skills, tools or instructions**.$a$,
   'beginner', 'concept', '{multi-agent}', null, 1, true),

  (t, 'Explain the supervisor, sequential and reviewer patterns.',
$a$| Pattern | How it works | Example |
|---|---|---|
| **Supervisor** | A manager agent routes each request to the right specialist | Support: billing / technical / sales |
| **Sequential** | Agents work in a fixed order, like an assembly line | Research → write → review |
| **Reviewer** | One agent creates, another checks and sends it back with fixes | Writer ↔ reviewer loop |

These can be combined.$a$,
   'intermediate', 'concept', '{multi-agent,patterns}', 'Common design question.', 2, true),

  (t, 'How do agents share information in LangGraph?',
$a$Through a **shared state** object (a `TypedDict`) — the team's notebook 📒.

```python
class ReportState(TypedDict):
    topic: str      # set by user
    notes: str      # researcher
    draft: str      # writer
    feedback: str   # reviewer
    revisions: int  # loop counter
```

Each node **returns only the keys it is responsible for**, and LangGraph merges them into the state.$a$,
   'intermediate', 'concept', '{multi-agent,langgraph,state}', null, 3, true),

  (t, 'In a writer–reviewer loop, how do you stop it from running forever?',
$a$Add a **revision counter** to the state and check it in the conditional edge:

```python
def next_step(s):
    if "APPROVED" in s["feedback"] or s["revisions"] >= 3:
        return "done"
    return "rewrite"
```

Also set LangGraph's `recursion_limit` as a second safety net.$a$,
   'intermediate', 'coding', '{multi-agent,langgraph}', null, 4, true),

  (t, 'Design a multi-agent customer support system for billing, technical and sales questions.',
$a$**Supervisor pattern:**

1. **Supervisor** — classifies the question with **structured output** (`Literal["billing","technical","sales"]`) and routes it. It never answers itself.
2. **Specialist agents**, each with its own prompt and **least-privilege tools**:
   - 💳 Billing — invoices, refund status (refunds need **human approval**)
   - 🛠️ Technical — knowledge-base RAG, ticket creation
   - 💼 Sales — plans and pricing RAG
3. **Shared state** — question, customer ID, route, answer, history
4. **Fallback** — unclear or angry customer → hand over to a human
5. **Production** — step limits, logging/tracing (LangSmith), evals per agent, guardrails for PII$a$,
   'advanced', 'system-design', '{multi-agent,architecture}', null, 5, true);
  end if;
end $$;
