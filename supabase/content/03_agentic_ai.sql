-- =====================================================================
-- Content: Phase 3 — Agentic AI & Generative AI  (module + 4 topics + blocks)
-- Source: "AI Engineer Study Guide — Detailed Edition"
-- Run in Supabase → SQL Editor. Needs 002_topics.sql.
-- Safe to re-run: skips if the module's first topic already exists.
-- =====================================================================

do $$
declare
  m_id uuid;
  t_id uuid;
begin
  if exists (select 1 from public.topics where slug = 'langchain-basics') then
    raise notice 'Phase 3 content already present — skipping.';
    return;
  end if;

  insert into public.modules (title, description, sort_order, is_published)
  values ('Phase 3 · Agentic AI & Generative AI',
          'Move from answering questions to taking actions. 🎯 Outcome: you can build agents that use tools, follow multi-step plans, and work together with other agents.',
          3, true)
  returning id into m_id;

  -- ===================================================================
  -- 3.1 LangChain Framework Basics
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'langchain-basics', 'LangChain Framework Basics',
          'Models, prompt templates, parsers, chains, RAG in LangChain and LangGraph basics.',
          'intermediate', 40, 1, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$**LangChain** is a Python framework that gives you **ready-made building blocks** for LLM apps — models, prompts, retrievers, memory, tools — and lets you connect them into a pipeline called a **chain**.

> 💡 **Think of it like this**
> LangChain is like **LEGO for AI apps**. Each block does one job. You snap blocks together instead of writing everything from scratch.$md$, 1),

  (t_id, 'notes', '⭐ Key points',
$md$- **Model** — a wrapper for any LLM (OpenAI, Azure, Anthropic, Ollama). **Change the provider with one line.**
- **Prompt template** — a prompt with blanks like `{topic}` that you fill in later.
- **Output parser** — turns the model's reply into a string, JSON, or a Python object.
- **Chain** — blocks joined with `|`. **The output of one block becomes the input of the next.**
- **Retriever** — the RAG search step as a block.
- **LangGraph** — built by the same team, for flows with loops, decisions and state (used for agents).$md$, 2),

  (t_id, 'text', '🧪 Quick example — Your first chain',
$md$```python
# pip install langchain langchain-openai
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

prompt = ChatPromptTemplate.from_messages([
    ("system", "You are a teacher. Explain in very simple English."),
    ("user", "Explain {topic} in 3 short lines."),
])
llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)

chain = prompt | llm | StrOutputParser()     # prompt -> model -> text

print(chain.invoke({"topic": "vector database"}))
```

**▶ Output**

```text
A vector database stores data as lists of numbers.
These numbers capture the meaning of text.
It helps find information that is similar in meaning, not just matching words.
```$md$, 3),

  (t_id, 'text', '🪜 Step 1 — Models: switch providers in one line',
$md$LangChain gives every provider the same interface: `.invoke()`. Your app code stays the same when you move from OpenAI to Azure or a local model.

```python
# pip install langchain-openai langchain-ollama
from langchain_openai import ChatOpenAI
from langchain_ollama import ChatOllama

cloud = ChatOpenAI(model="gpt-4o-mini", temperature=0)
local = ChatOllama(model="llama3.2", temperature=0)

for llm in [cloud, local]:
    print(llm.invoke("Say hello in Marathi.").content)
```

**▶ Output**

```text
नमस्कार!
नमस्कार!
```$md$, 4),

  (t_id, 'text', '🪜 Step 2 — Prompt templates',
$md$A template is a prompt with blanks. Fill the blanks with `.invoke()` or `.format_messages()`. **One template can be reused for thousands of inputs.**

```python
from langchain_core.prompts import ChatPromptTemplate

template = ChatPromptTemplate.from_messages([
    ("system", "You are an expert in {domain}. Answer in {lines} lines."),
    ("user", "{question}"),
])

msgs = template.format_messages(domain="Power BI", lines=2, question="What is DAX?")
for m in msgs:
    print(m.type, ":", m.content)
```

**▶ Output**

```text
system : You are an expert in Power BI. Answer in 2 lines.
human : What is DAX?
```$md$, 5),

  (t_id, 'text', '🪜 Step 3 — Structured output with Pydantic',
$md$`with_structured_output()` makes the model return a Python object that matches your class. **No manual JSON parsing.**

```python
from pydantic import BaseModel, Field

class Defect(BaseModel):
    part: str = Field(description="Name of the part")
    severity: str = Field(description="Minor, Major or Critical")
    action: str = Field(description="Recommended next action")

llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
structured = llm.with_structured_output(Defect)

result = structured.invoke("Oil is leaking from the engine gasket on vehicle 2231.")
print(result.part, "|", result.severity, "|", result.action)
```

**▶ Output**

```text
Engine gasket | Critical | Stop the vehicle and replace the gasket
```$md$, 6),

  (t_id, 'text', '🪜 Step 4 — Multi-step chains',
$md$Chains can feed one LLM step into the next. Here: summarise a text, then translate the summary. **Each step is small and easy to test.**

```python
from langchain_core.output_parsers import StrOutputParser

summarise = ChatPromptTemplate.from_template("Summarise in one line:\n{text}") | llm | StrOutputParser()
translate = ChatPromptTemplate.from_template("Translate to Hindi:\n{summary}") | llm | StrOutputParser()

chain = {"summary": summarise} | translate

report = "Line 3 stopped for 40 minutes due to a conveyor belt failure. Maintenance replaced the motor."
print(chain.invoke({"text": report}))
```

**▶ Output**

```text
कन्वेयर बेल्ट की खराबी से लाइन 3 चालीस मिनट रुकी; मोटर बदली गई।
```$md$, 7),

  (t_id, 'text', '🪜 Step 5 — RAG in LangChain',
$md$LangChain has ready parts for every RAG step: loaders, text splitters, vector stores and retrievers. This is the **same pipeline as Phase 2, in fewer lines**.

```python
# pip install langchain-community langchain-chroma langchain-text-splitters pypdf
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_chroma import Chroma
from langchain_openai import OpenAIEmbeddings

pages = PyPDFLoader("hr_policy.pdf").load()
chunks = RecursiveCharacterTextSplitter(chunk_size=800, chunk_overlap=100).split_documents(pages)
store = Chroma.from_documents(chunks, OpenAIEmbeddings(model="text-embedding-3-small"))
retriever = store.as_retriever(search_kwargs={"k": 4})

prompt = ChatPromptTemplate.from_template(
    "Answer only from the context.\nContext:\n{context}\n\nQuestion: {question}")

def join_docs(docs):
    return "\n\n".join(d.page_content for d in docs)

rag_chain = {"context": retriever | join_docs, "question": lambda q: q} | prompt | llm | StrOutputParser()
print(rag_chain.invoke("How many paid leaves?"))
```

**▶ Output**

```text
Employees get 24 paid leaves per year.
```$md$, 8),

  (t_id, 'text', '🪜 Step 6 — LangGraph basics: state, nodes, edges',
$md$LangGraph builds flows as a graph:

- **State** = shared data
- **Nodes** = functions that update the state
- **Edges** = which node runs next — and they can be **conditional**, which is what makes agents possible.

```python
from typing import TypedDict
from langgraph.graph import StateGraph, START, END

class State(TypedDict):
    question: str
    kind: str
    answer: str

def classify(state):
    kind = "maths" if any(c.isdigit() for c in state["question"]) else "general"
    return {"kind": kind}

def maths(state):   return {"answer": "Sending to the calculator tool..."}
def general(state): return {"answer": llm.invoke(state["question"]).content}

g = StateGraph(State)
g.add_node("classify", classify)
g.add_node("maths", maths)
g.add_node("general", general)
g.add_edge(START, "classify")
g.add_conditional_edges("classify", lambda s: s["kind"], {"maths": "maths", "general": "general"})
g.add_edge("maths", END)
g.add_edge("general", END)
app = g.compile()

print(app.invoke({"question": "What is 25 * 4?"})["answer"])
```

**▶ Output**

```text
Sending to the calculator tool...
```$md$, 9),

  (t_id, 'text', '✅ Quick check',
$md$**In LangChain, what does the `|` symbol do in `prompt | llm | parser`?**

- A. Runs the blocks in parallel
- B. Passes the output of one block into the next
- C. Compares two models
- D. Comments out code

<details>
<summary>👀 Show answer</summary>

**Answer: B. Passes the output of one block into the next** — The pipe **connects blocks in order**: the filled prompt goes to the model, and the model's reply goes to the parser.

</details>$md$, 10);

  -- ===================================================================
  -- 3.2 Generative AI vs Agentic AI
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'generative-vs-agentic-ai', 'Generative AI vs Agentic AI',
          'Create vs decide + act: the agent loop, ReAct agents, human approval and safe limits.',
          'intermediate', 35, 2, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$**Generative AI** creates content when you ask — text, code, images. One question, one answer.

**Agentic AI** is given a **goal**; it plans the steps, uses tools, checks the results, and keeps going until the goal is done.

> 💡 **Think of it like this**
> Generative AI is a **writer**: “write me an email” → you get an email. An agent is a **personal assistant**: “book me a train to Mumbai on Friday” → it checks trains, compares times, books the ticket and sends you the confirmation.

### ⚖️ Side by side

| | Generative AI | Agentic AI |
|---|---|---|
| **Input** | A question / instruction | A goal |
| **Steps** | One | Many, decided by the model |
| **Uses tools** | Usually no | Yes — APIs, DB, search, code |
| **Example** | “Summarise this report” | “Find this week's top 5 defects in the DB and email the summary to the quality head” |

### 🔁 The agent loop — an example

*Goal:* **“Should I carry an umbrella in Pune today?”**

1. 🤔 **Think** — I need today's weather in Pune. I have a weather tool.
2. 🛠️ **Act** — Call tool: `get_weather(city="Pune")`
3. 👀 **Observe** — Tool result: 80% chance of rain, 26°C
4. 🤔 **Think** — 80% rain is high. I have enough information now.
5. 💬 **Answer** — “Yes — there's an 80% chance of rain in Pune today, so carry an umbrella.”$md$, 1),

  (t_id, 'notes', '⭐ Key points',
$md$- **Generative = create. Agentic = decide + act.**
- An agent = **LLM (brain) + tools (hands) + memory + a loop**.
- The agent loop is often called **ReAct**: Think → Act → Observe → repeat.
- **Human-in-the-loop**: for risky actions (payments, sending emails, deleting data), **the agent should ask a human to approve first**.
- Agents are powerful but slower and costlier. Use them when the task really needs several steps or decisions.$md$, 2),

  (t_id, 'text', '🪜 Step 1 — What Generative AI can create',
$md$Generative AI creates new content from a prompt: text, code, images, audio, video. It's the foundation agents are built on — an agent uses generation to **think and decide**.

```python
r = client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content":
        "Write a Python function that returns the average of a list. Code only."}],
)
print(r.choices[0].message.content)
```

**▶ Output**

```text
def average(numbers):
    return sum(numbers) / len(numbers) if numbers else 0
```$md$, 3),

  (t_id, 'text', '🪜 Step 2 — The 4 building blocks of an agent',
$md$Every agent, simple or complex, is made of the same parts.

| Part | Job | Example |
|---|---|---|
| 🧠 **LLM (brain)** | Understands the goal, plans, decides the next step | gpt-4o-mini, Llama, Claude |
| 🛠️ **Tools (hands)** | Do real actions | SQL query, send email, web search |
| 📒 **Memory** | Remembers steps done and results | Message history, state, database |
| 🔁 **Loop (control)** | Repeats think → act → observe until done | LangGraph, your own while-loop |$md$, 4),

  (t_id, 'text', '🪜 Step 3 — A ready-made ReAct agent',
$md$LangGraph has a prebuilt agent. Give it a model and tools; it runs the **think → act → observe** loop for you.

```python
from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

@tool
def get_weather(city: str) -> str:
    """Get today's weather for a city."""
    return f"{city}: 80% chance of rain, 26°C"      # fake data for learning

agent = create_react_agent(llm, [get_weather])
result = agent.invoke({"messages": [("user", "Should I carry an umbrella in Pune today?")]})

for m in result["messages"]:
    print(m.type, "->", (m.content or str(m.tool_calls))[:70])
```

**▶ Output**

```text
human -> Should I carry an umbrella in Pune today?
ai -> [{'name': 'get_weather', 'args': {'city': 'Pune'}, ...}]
tool -> Pune: 80% chance of rain, 26°C
ai -> Yes, carry an umbrella — there's an 80% chance of rain in Pune today.
```$md$, 5),

  (t_id, 'text', '🪜 Step 4 — Human-in-the-loop approval',
$md$For risky actions, the agent should **pause and ask a person**. The simplest way: the tool itself asks for approval before doing anything.

```python
@tool
def send_email(to: str, subject: str, body: str) -> str:
    """Send an email. Requires human approval."""
    print(f"\nAgent wants to email {to}\nSubject: {subject}\n{body}\n")
    if input("Approve? (y/n): ").strip().lower() != "y":
        return "Human rejected this email. Do not send it."
    # real sending code goes here
    return "Email sent."

agent = create_react_agent(llm, [send_email])
agent.invoke({"messages": [("user", "Email ravi@example.com that the review meeting moved to 4 PM.")]})
```

**▶ Output**

```text
Agent wants to email ravi@example.com
Subject: Review meeting moved to 4 PM
Hi Ravi, the review meeting has moved to 4 PM today.

Approve? (y/n): y
```

> ✅ **Tip:** LangGraph also has built-in "interrupt" support for approvals in web apps, where `input()` isn't possible.$md$, 6),

  (t_id, 'text', '🪜 Step 5 — Put limits on the agent',
$md$Agents can get stuck in loops and burn tokens. **Always set a maximum number of steps**, and log every tool call.

```python
from langgraph.errors import GraphRecursionError

try:
    result = agent.invoke(
        {"messages": [("user", "Plan my full week of study")]},
        config={"recursion_limit": 10},      # stop after 10 steps
    )
except GraphRecursionError:
    print("Agent took too many steps — stopping safely.")
```

**▶ Output**

```text
(normal answer, or)
Agent took too many steps — stopping safely.
```$md$, 7),

  (t_id, 'text', '✅ Quick check',
$md$**Which of these is an agentic task, not just generative?**

- A. Write a poem about rain
- B. Translate a paragraph to Marathi
- C. Check the stock in the database, reorder low items, and email the supplier
- D. Summarise a PDF

<details>
<summary>👀 Show answer</summary>

**Answer: C** — It needs **several steps, tools (DB, ordering, email) and decisions** — that's agentic. The others are one-step content creation.

</details>$md$, 8);

  -- ===================================================================
  -- 3.3 Tools & Function Calling
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'tools-and-function-calling', 'Tools & Function Calling',
          'Let the model use your code: tool descriptions, @tool, error handling and MCP servers.',
          'intermediate', 40, 3, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$**Function calling** lets the model use your code. You describe a function (name, what it does, its inputs). The model **decides when to use it and with which values**. **Your code runs the function** and gives the result back to the model.

> 💡 **Think of it like this**
> The model is a manager who can't use a computer. It writes a note: “Please run *get_order_status* for order A123.” Your code does the work and hands back the result. Then the manager writes the reply to the customer.

### 🔄 The flow

1. 📋 **Describe** — You send the user question + a list of tools (name, description, parameters).
2. 🤔 **Model decides** — The model replies: call `get_order_status` with `{"order_id": "A123"}`
3. ⚙️ **You run it** — Your Python code runs `get_order_status("A123")` → `{"status": "Out for delivery"}`
4. 📨 **Send result** — You add the tool result to the messages and call the model again.
5. 💬 **Final answer** — Model: “Your order A123 is out for delivery and should reach you today.”$md$, 1),

  (t_id, 'notes', '⭐ Key points',
$md$- **The model never runs the tool itself.** It only returns the tool name + arguments as JSON.
- A good **description** is very important — the model reads it to decide when to use the tool.
- Common tools: call an API, run a SQL query, search the web, read a file, run Python code.
- **MCP (Model Context Protocol)** is a standard way to share tools. Write a tool server once, and **any MCP-compatible app can use it** — like USB-C for AI tools.
- Give tools only the access they need (read-only DB user, limited API keys).$md$, 2),

  (t_id, 'text', '🧪 Quick example — Function calling with the OpenAI SDK',
$md$```python
import json

tools = [{
    "type": "function",
    "function": {
        "name": "get_order_status",
        "description": "Get the delivery status of an order using its order ID",
        "parameters": {
            "type": "object",
            "properties": {"order_id": {"type": "string"}},
            "required": ["order_id"],
        },
    },
}]

def get_order_status(order_id):
    return {"order_id": order_id, "status": "Out for delivery"}   # normally a DB/API call

messages = [{"role": "user", "content": "Where is my order A123?"}]

# 1) model decides to call the tool
first = client.chat.completions.create(model="gpt-4o-mini", messages=messages, tools=tools)
msg = first.choices[0].message
call = msg.tool_calls[0]
args = json.loads(call.function.arguments)        # {"order_id": "A123"}

# 2) our code runs the tool
result = get_order_status(**args)

# 3) send the result back for the final answer
messages += [msg, {"role": "tool", "tool_call_id": call.id, "content": json.dumps(result)}]
final = client.chat.completions.create(model="gpt-4o-mini", messages=messages, tools=tools)
print(final.choices[0].message.content)
```

**▶ Output**

```text
Your order A123 is out for delivery.
```$md$, 3),

  (t_id, 'text', '🪜 Step 1 — Write tool descriptions the model understands',
$md$The model chooses tools **only from their name, description and parameters**. A vague description means wrong or missed tool calls.

| | ❌ Vague | ✅ Clear |
|---|---|---|
| **name** | `data` | `get_defects_by_date` |
| **description** | `gets data` | `Return all quality defects logged on a given date, with part name and severity. Use for questions about defects on a specific day.` |
| **params** | `x (string)` | `date (string, YYYY-MM-DD)` |$md$, 4),

  (t_id, 'text', '🪜 Step 2 — Tools the easy way with @tool',
$md$In LangChain, the `@tool` decorator turns a normal Python function into a tool. **The docstring becomes the description** and the type hints become the parameters.

```python
from langchain_core.tools import tool

@tool
def convert_currency(amount: float, rate: float) -> float:
    """Convert an amount using an exchange rate. Example: 100 USD at rate 84 -> 8400 INR."""
    return round(amount * rate, 2)

print(convert_currency.name)
print(convert_currency.description)
print(convert_currency.invoke({"amount": 100, "rate": 84.2}))
```

**▶ Output**

```text
convert_currency
Convert an amount using an exchange rate. Example: 100 USD at rate 84 -> 8400 INR.
8420.0
```$md$, 5),

  (t_id, 'text', '🪜 Step 3 — Handle several tool calls',
$md$The model can ask for more than one tool in a single reply (for example, weather in two cities). **Loop over every tool call**, run each, and send all results back.

```python
TOOLS = {"get_weather": lambda city: f"{city}: 30°C, sunny"}

msg = first.choices[0].message          # model reply that contains tool_calls
messages.append(msg)

for call in msg.tool_calls:
    args = json.loads(call.function.arguments)
    result = TOOLS[call.function.name](**args)
    messages.append({"role": "tool", "tool_call_id": call.id, "content": result})
    print("Ran", call.function.name, args)

final = client.chat.completions.create(model="gpt-4o-mini", messages=messages, tools=tools)
```

**▶ Output**

```text
Ran get_weather {'city': 'Pune'}
Ran get_weather {'city': 'Nashik'}
```$md$, 6),

  (t_id, 'text', '🪜 Step 4 — Handle errors inside tools',
$md$If a tool crashes, the whole agent crashes. Instead, catch the error and **return it as text**. The model can read the error and try again with better inputs.

```python
@tool
def run_sql(query: str) -> str:
    """Run a read-only SQL SELECT query on the sales database and return the rows."""
    if not query.strip().lower().startswith("select"):
        return "Error: only SELECT queries are allowed."
    try:
        rows = db.execute(query).fetchall()
        return str(rows[:20])                     # limit output size
    except Exception as e:
        return f"SQL error: {e}. Check table and column names and try again."

print(run_sql.invoke({"query": "SELECT * FROM salez"}))
```

**▶ Output**

```text
SQL error: no such table: salez. Check table and column names and try again.
```$md$, 7),

  (t_id, 'text', '🪜 Step 5 — Build your own MCP server',
$md$MCP lets you package tools as a **server**. Any MCP-compatible app (Claude Desktop, IDEs, agent frameworks) can connect and use them — **you don't rewrite tools for each app**.

```python
# pip install mcp
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("orders")

@mcp.tool()
def get_order_status(order_id: str) -> str:
    """Get the delivery status of an order by its ID."""
    fake_db = {"A123": "Out for delivery", "B456": "Delivered"}
    return fake_db.get(order_id, "Order not found")

if __name__ == "__main__":
    mcp.run()          # runs the server (stdio by default)
```

> ✅ **Tip:** Then add this server in an MCP client's settings (for example Claude Desktop) and ask “Where is order A123?”.$md$, 8),

  (t_id, 'text', '✅ Quick check',
$md$**In function calling, who actually runs the function?**

- A. The LLM
- B. Your code
- C. The vector database
- D. The user

<details>
<summary>👀 Show answer</summary>

**Answer: B. Your code** — The model only **asks** for the function by returning its name and arguments. **Your code** runs it and sends back the result.

</details>$md$, 9);

  -- ===================================================================
  -- 3.4 Multi-Agent Systems
  -- ===================================================================
  insert into public.topics (module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published)
  values (m_id, 'multi-agent-systems', 'Multi-Agent Systems',
          'Several agents, one job each: supervisor, sequential and reviewer patterns with LangGraph and CrewAI.',
          'advanced', 40, 4, true)
  returning id into t_id;

  insert into public.topic_blocks (topic_id, type, title, content, sort_order) values
  (t_id, 'text', null,
$md$Instead of one agent doing everything, you create **several agents, each with one clear job**, and let them work together. Each agent has its own prompt and its own tools.

> 💡 **Think of it like this**
> Think of a small team: a **manager** gives out work, a **researcher** collects facts, a **writer** writes the draft, and a **reviewer** checks it. Each person is good at one thing.$md$, 1),

  (t_id, 'notes', '⭐ Key points',
$md$- **Supervisor pattern** — one manager agent decides which worker agent handles each step.
- **Sequential pattern** — agents work in a fixed order, like an assembly line (research → write → review).
- **Reviewer pattern** — one agent creates, another checks and asks for fixes.
- **Use multi-agent only when the task really has different skills.** One agent is simpler, faster and cheaper.
- Tools: **LangGraph**, **CrewAI**, **AutoGen**.$md$, 2),

  (t_id, 'text', '🧪 Quick example — Two agents in sequence with LangGraph',
$md$```python
# pip install langgraph langchain-openai
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langchain_openai import ChatOpenAI

llm = ChatOpenAI(model="gpt-4o-mini")

class State(TypedDict):       # shared notebook all agents read and write
    topic: str
    notes: str
    post: str

def researcher(state):
    notes = llm.invoke(f"List 5 key facts about {state['topic']}.").content
    return {"notes": notes}

def writer(state):
    post = llm.invoke(f"Write a short LinkedIn post using these facts:\n{state['notes']}").content
    return {"post": post}

graph = StateGraph(State)
graph.add_node("researcher", researcher)
graph.add_node("writer", writer)
graph.add_edge(START, "researcher")
graph.add_edge("researcher", "writer")
graph.add_edge("writer", END)

app = graph.compile()
print(app.invoke({"topic": "RAG in manufacturing"})["post"])
```

> 💡 **Next step:** add a “reviewer” node and a conditional edge that sends the post back to the writer if it needs changes.$md$, 3),

  (t_id, 'text', '🪜 Step 1 — When to split into multiple agents',
$md$Ask: does the task need **clearly different skills, tools or instructions**? If one prompt becomes too long and confused, split it.

| Task | Agents? |
|---|---|
| Answer HR questions from documents | One agent (RAG) |
| Check stock and reorder | One agent with 2–3 tools |
| Research a topic, write a report, check facts | **Multi-agent:** researcher → writer → reviewer |
| Customer support for billing, tech and sales | **Supervisor + 3 specialist agents** |$md$, 4),

  (t_id, 'text', '🪜 Step 2 — Shared state: the team''s notebook',
$md$All agents read and write the same state object. **Each agent only updates the keys it is responsible for.**

```python
from typing import TypedDict

class ReportState(TypedDict):
    topic: str          # set by the user
    notes: str          # written by researcher
    draft: str          # written by writer
    feedback: str       # written by reviewer
    revisions: int      # counter, to stop endless loops

start = {"topic": "AI in quality inspection", "notes": "", "draft": "", "feedback": "", "revisions": 0}
```$md$, 5),

  (t_id, 'text', '🪜 Step 3 — Reviewer loop with a conditional edge',
$md$The reviewer either approves or sends the draft back to the writer. **A revision counter makes sure it doesn't loop forever.**

```python
def writer(s):
    prompt = f"Write a 120-word report on {s['topic']}.\nNotes: {s['notes']}\nFix this feedback: {s['feedback']}"
    return {"draft": llm.invoke(prompt).content, "revisions": s["revisions"] + 1}

def reviewer(s):
    verdict = llm.invoke(f"Review this report. Reply APPROVED or give one fix.\n\n{s['draft']}").content
    return {"feedback": verdict}

def next_step(s):
    if "APPROVED" in s["feedback"] or s["revisions"] >= 3:
        return "done"
    return "rewrite"

g.add_conditional_edges("reviewer", next_step, {"rewrite": "writer", "done": END})
```

**▶ Output**

```text
writer -> reviewer (fix: add a real example) -> writer -> reviewer (APPROVED) -> END
```$md$, 6),

  (t_id, 'text', '🪜 Step 4 — Supervisor pattern',
$md$A supervisor agent reads the request and routes it to the right specialist. **Specialists do the work; the supervisor never does it itself.**

```python
from typing import Literal
from pydantic import BaseModel

class Route(BaseModel):
    agent: Literal["billing", "technical", "sales"]

router = llm.with_structured_output(Route)

def supervisor(state):
    choice = router.invoke(f"Which team should handle this? {state['question']}")
    return {"route": choice.agent}

def billing(state):   return {"answer": "Billing agent: your refund is being processed."}
def technical(state): return {"answer": "Tech agent: please restart the router."}
def sales(state):     return {"answer": "Sales agent: the Pro plan costs 999/month."}

g.add_conditional_edges("supervisor", lambda s: s["route"],
                        {"billing": "billing", "technical": "technical", "sales": "sales"})
```

**▶ Output**

```text
Question: "I was charged twice this month"
-> supervisor routes to: billing
-> Billing agent: your refund is being processed.
```$md$, 7),

  (t_id, 'text', '🪜 Step 5 — Quick look at CrewAI',
$md$CrewAI describes agents like team members — **role, goal, backstory** — and tasks with expected outputs. Less control than LangGraph, but very fast to start.

```python
# pip install crewai
from crewai import Agent, Task, Crew

researcher = Agent(role="Researcher", goal="Find key facts about the topic",
                   backstory="A careful analyst who checks facts.")
writer = Agent(role="Writer", goal="Write a clear, short article",
               backstory="Writes in simple English for beginners.")

research = Task(description="Collect 5 key facts about vector databases.",
                expected_output="5 bullet points", agent=researcher)
write = Task(description="Write a 150-word article using the research.",
             expected_output="A short article", agent=writer)

crew = Crew(agents=[researcher, writer], tasks=[research, write])
print(crew.kickoff())
```$md$, 8),

  (t_id, 'text', '✅ Quick check',
$md$**When is a single agent usually better than a multi-agent system?**

- A. When the task is simple and needs one skill
- B. Never
- C. When you have many tools
- D. When the user is impatient

<details>
<summary>👀 Show answer</summary>

**Answer: A. When the task is simple and needs one skill** — Multi-agent systems add cost, delay and complexity. **Start with one agent**; split only when the task clearly needs different roles.

</details>$md$, 9);

end $$;
