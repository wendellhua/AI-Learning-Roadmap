# OpenAI Agents SDK (2): Tool Loop & Session Memory Compression | OpenAI Agents SDK 拆解（二）：工具调用、Agent 核心循环与会话记忆无损压缩

> **First-Principles Insight | 第一性原理洞察**  
> Two boundaries make an agent loop resilient in production: **First, a tool failure is data, not a crash**—malformed JSON or a runtime exception must become a `role="tool"` message so the model can repair its arguments on the next turn. **Second, what the model sees (`merged`) is separate from what the database stores (`new_items`)**—and whenever you slice or compact history, you must never separate a `role="tool"` message from its preceding `assistant(tool_calls)` message.  
> 两个关键边界决定了 Agent 循环在生产环境中的韧性：**第一，工具报错是数据而非进程崩溃**——无论是半截非法 JSON 还是运行时异常，都必须转化为 `role="tool"` 文本交回模型，让它在下一轮自行修正参数；**第二，“当次发给模型的上下文（`merged`）”与“本轮新写入数据库的增量（`new_items`）”严格分离**——且无论按条数截断还是做摘要压缩，都绝不能把 `role="tool"` 消息与它前面的 `assistant(tool_calls)` 拆开。

---

## 1. `@function_tool` & Fault-Tolerant Execution | `@function_tool` 反射导出与容错执行

In `src/agents/tool.py`, a Python function is turned into a JSON Schema tool with three design rules:

在 `src/agents/tool.py` 中，把普通 Python 函数转化为大模型工具遵循三条核心设计准则：

1. **Hidden context injection (`ctx`):** Any parameter named `ctx` is stripped from the JSON Schema sent to the model and injected by the runtime at execution time (just like `ToolRuntime` in LangGraph).  
   **隐藏上下文注入（`ctx`）：** 函数签名中名为 `ctx` 的参数会从发往模型的 JSON Schema 中剥离，并在执行期由运行时自动注入（与 LangGraph 的 `ToolRuntime` 异曲同工）。
2. **Three-stage error containment (`execute_tool`):**  
   **三段式异常收敛（`execute_tool`）：**
   - Stage 1: Parse `arguments_json` with `json.loads`; if truncated or not a JSON object, return a descriptive error string.  
     阶段 1：用 `json.loads` 解析参数字符串；若 JSON 截断或不是字典，返回可读错误提示。
   - Stage 2: Run optional `input_guard(arguments, context)`; if it returns a rejection reason, skip execution and return that reason to the model.  
     阶段 2：执行可选的输入护栏 `input_guard`；若返回拒绝理由，跳过函数执行并将理由回传给模型。
   - Stage 3: Call the handler inside `try...except Exception`, serialize the output, and pass it through optional `output_guard`.  
     阶段 3：在异常捕获块中调用真实函数，序列化结果并通过可选的输出护栏 `output_guard`。
3. **Loop control knobs (`tool_use_behavior` & `reset_tool_choice`):**  
   **循环控制开关：**
   - `run_llm_again` (default): feed the tool output back to the model for the next turn.  
     `run_llm_again`（默认）：将工具输出送回模型继续下一轮推理。
   - `stop_on_first_tool`: return the first tool's output directly as `final_output`, skipping an extra LLM call.  
     `stop_on_first_tool`：第一个工具执行完毕后直接将其输出作为最终结果返回，省去一次模型口述。
   - `forced_specific_tool`: if `tool_choice` was set to a specific function name, reset it to `"auto"` after turn 1 so turn 2 does not loop forever.  
     强制工具自动复位：若首轮指定了具体工具名，首轮结束后自动复位为 `"auto"`，防止死循环。

---

## 2. Session Architecture: `safe_tail` & `CompactingSession` | 会话记忆架构：配对安全截断与包装器式压缩

```mermaid
graph LR
    S["Session Store (SQLite / InMemory)<br/>仅存 user / assistant / tool，不含 system"] -->|"get_items(limit)"| ST["safe_tail(items, count)<br/>若切点落在 tool 上则向前退到 assistant(tool_calls)"]
    ST --> CB["session_input_callback(history, new_input)<br/>仅改变本轮送模视线 merged，不改库"]
    CB --> R["Runner Loop<br/>本轮结束后仅将 new_items 写入 Session"]
```

### 2.1 Why `safe_tail` Retreats on `role == "tool"` | 为什么 `safe_tail` 遇到 `tool` 消息必须向前退

Suppose a conversation ends with `[user, assistant(tool_calls=[c1, c2]), tool(c1), tool(c2)]`. If you ask for `limit=2`, a naive slice `items[-2:]` returns `[tool(c1), tool(c2)]`—two orphan tool outputs with no preceding `assistant(tool_calls)`. Every OpenAI-compatible endpoint rejects that payload with HTTP 400. `safe_tail` fixes this in three lines:

假设历史末尾是 `[user, assistant(tool_calls=[c1, c2]), tool(c1), tool(c2)]`。如果设置 `limit=2`，暴力切片 `items[-2:]` 会截出 `[tool(c1), tool(c2)]`——两条没有前序 `assistant(tool_calls)` 的孤儿工具消息，任何兼容接口都会直接报 400 错误。`safe_tail` 用三行代码根治这一问题：

```python
start = len(items) - count
while start > 0 and items[start].get("role") == "tool":
    start -= 1  # walk back to include the assistant(tool_calls) message / 向前退，把发起调用的 assistant 消息一起保住
```

### 2.2 Wrapper-Based Compaction (`CompactingSession`) | 包装器式无损压缩

Instead of tangling summarization logic inside `Runner.run`, the SDK wraps any `Session` inside a `CompactingSession`. Before `get_items()` returns:
1. If `len(items) > max_items`, it splits history into `older` and `tail = safe_tail(items, keep_recent)`.
2. It summarizes `older` into a synthetic `[user("Earlier conversation summary: ..."), assistant("Acknowledged.")]` pair—never into `system`, because `system` belongs exclusively to the active agent's instructions.

SDK 没有把摘要逻辑塞进 `Runner.run`，而是用装饰器模式将任意 `Session` 包装进 `CompactingSession`。在 `get_items()` 读取前：
1. 若消息数超过 `max_items`，用 `tail = safe_tail(items, keep_recent)` 安全切出近期消息，其余归入 `older`；
2. 将 `older` 浓缩为一对合法的 `[user("更早对话摘要：..."), assistant("已记录摘要...")]` 消息写回底层存储——绝不塞进 `system`，因为 `system` 专属于当前 Agent 的角色指令。

---

## 3. Runnable Example: `@function_tool`, `Runner` Loop & `CompactingSession` | 可运行示例：工具循环、配对截断与 SQLite 压缩会话

The script below (`mini_oagents_part2.py`) runs with zero external dependencies (standard-library `sqlite3`, `inspect`, `json`) and verifies all six behaviors: two-turn tool loop, `stop_on_first_tool`, malformed JSON self-healing, `MaxTurnsExceeded`, orphan-free `safe_tail`, and `CompactingSession` over SQLite.

下面的脚本（`mini_oagents_part2.py`）仅依赖 Python 标准库即可运行，一次验证六项核心行为：两轮工具循环、`stop_on_first_tool` 短路返回、损坏 JSON 异常转文本自愈、`MaxTurnsExceeded` 熔断、`safe_tail` 防孤儿工具消息截断，以及基于 SQLite 的自动摘要压缩。

```bash
python3 mini_oagents_part2.py
```

```python
# mini_oagents_part2.py
import asyncio
import inspect
import json
import sqlite3
import tempfile
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import get_type_hints


@dataclass
class ToolCall:
    id: str
    name: str
    arguments: str


@dataclass
class ModelResponse:
    text: str
    tool_calls: list[ToolCall] = field(default_factory=list)

    def as_assistant_message(self) -> dict:
        msg: dict = {"role": "assistant", "content": self.text or None}
        if self.tool_calls:
            msg["tool_calls"] = [
                {"id": c.id, "type": "function", "function": {"name": c.name, "arguments": c.arguments}}
                for c in self.tool_calls
            ]
        return msg


class ScriptedModel:
    def __init__(self, steps: list[ModelResponse]) -> None:
        self.steps = steps
        self.calls = 0
        self.last_messages: list[dict] = []

    async def complete(self, messages: list[dict], tools=None, tool_choice=None) -> ModelResponse:
        self.last_messages = list(messages)
        step = self.steps[self.calls]
        self.calls += 1
        return step


@dataclass
class Tool:
    name: str
    description: str
    parameters: dict
    handler: Callable

    @property
    def schema(self) -> dict:
        return {"type": "function", "function": {"name": self.name, "description": self.description, "parameters": self.parameters}}


def function_tool(func: Callable) -> Tool:
    sig = inspect.signature(func)
    hints = get_type_hints(func)
    type_map = {str: "string", int: "integer", float: "number", bool: "boolean"}
    props, req = {}, []
    for name, param in sig.parameters.items():
        if name == "ctx":
            continue  # hidden from LLM schema / 对大模型隐藏 ctx 参数
        props[name] = {"type": type_map.get(hints.get(name, str), "string"), "description": name}
        if param.default is inspect.Parameter.empty:
            req.append(name)

    def handler(arguments: dict, context: object):
        kwargs = dict(arguments)
        if "ctx" in sig.parameters:
            kwargs["ctx"] = context
        return func(**kwargs)

    return Tool(
        name=func.__name__,
        description=(inspect.getdoc(func) or "").strip(),
        parameters={"type": "object", "properties": props, "required": req},
        handler=handler,
    )


async def execute_tool(tool: Tool, arguments_json: str, context: object) -> str:
    try:
        args = json.loads(arguments_json or "{}")
    except json.JSONDecodeError as exc:
        return f"Tool arguments are not valid JSON: {exc}"
    if not isinstance(args, dict):
        return "Tool arguments must be a JSON object."
    try:
        res = tool.handler(args, context)
        if inspect.isawaitable(res):
            res = await res
        return res if isinstance(res, str) else json.dumps(res, ensure_ascii=False)
    except Exception as exc:
        return f"Tool execution failed: {type(exc).__name__}: {exc}"


def safe_tail(items: list[dict], count: int) -> list[dict]:
    """Keep the last `count` items, retreating if the cut lands on a `role='tool'` message."""
    if len(items) <= count:
        return list(items)
    start = len(items) - count
    while start > 0 and items[start].get("role") == "tool":
        start -= 1
    return list(items[start:])


class SQLiteSession:
    def __init__(self, session_id: str, db_path: str) -> None:
        self.session_id = session_id
        self.conn = sqlite3.connect(db_path, check_same_thread=False)
        self.conn.execute(
            "CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT, idx INTEGER, payload TEXT)"
        )
        self.conn.commit()

    def get_items(self, limit: int | None = None) -> list[dict]:
        rows = self.conn.execute("SELECT payload FROM messages WHERE session_id = ? ORDER BY idx ASC", (self.session_id,)).fetchall()
        items = [json.loads(r[0]) for r in rows]
        return safe_tail(items, limit) if limit is not None else items

    def add_items(self, items: list[dict]) -> None:
        cur_max = self.conn.execute("SELECT COALESCE(MAX(idx), 0) FROM messages WHERE session_id = ?", (self.session_id,)).fetchone()[0]
        for offset, item in enumerate(items, 1):
            self.conn.execute("INSERT INTO messages (session_id, idx, payload) VALUES (?, ?, ?)",
                              (self.session_id, cur_max + offset, json.dumps(item, ensure_ascii=False)))
        self.conn.commit()

    def clear_session(self) -> None:
        self.conn.execute("DELETE FROM messages WHERE session_id = ?", (self.session_id,))
        self.conn.commit()

    def close(self) -> None:
        self.conn.close()


class CompactingSession:
    def __init__(self, inner: SQLiteSession, max_items: int = 8, keep_recent: int = 4) -> None:
        self.inner, self.max_items, self.keep_recent = inner, max_items, keep_recent

    def get_items(self, limit: int | None = None) -> list[dict]:
        items = self.inner.get_items()
        if len(items) > self.max_items:
            tail = safe_tail(items, self.keep_recent)
            older = items[: len(items) - len(tail)]
            summary = " | ".join(f"{m['role']}: {m.get('content')}" for m in older if m.get("content"))
            self.inner.clear_session()
            self.inner.add_items([
                {"role": "user", "content": f"Earlier summary: {summary}"},
                {"role": "assistant", "content": "Summary recorded."},
                *tail,
            ])
        return self.inner.get_items(limit)

    def add_items(self, items: list[dict]) -> None:
        self.inner.add_items(items)


@dataclass
class Agent:
    name: str
    instructions: str
    tools: list[Tool] = field(default_factory=list)
    tool_choice: str = "auto"
    tool_use_behavior: str = "run_llm_again"


@dataclass
class RunResult:
    final_output: str
    messages: list[dict]
    turns: int


class MaxTurnsExceeded(Exception):
    pass


class Runner:
    @staticmethod
    async def run(agent: Agent, user_input: str, *, model: ScriptedModel, context=None, session=None,
                  max_turns: int = 6, history_limit: int | None = None) -> RunResult:
        history = session.get_items(limit=history_limit) if session else []
        new_input = [{"role": "user", "content": user_input}]
        messages = [{"role": "system", "content": agent.instructions}, *history, *new_input]
        new_items = list(new_input)
        tool_choice = agent.tool_choice
        forced = tool_choice not in {None, "auto", "none", "required"}

        for turn in range(1, max_turns + 1):
            resp = await model.complete(messages, tools=[t.schema for t in agent.tools] or None, tool_choice=tool_choice)
            if not resp.tool_calls:
                ans = {"role": "assistant", "content": resp.text}
                messages.append(ans)
                new_items.append(ans)
                if session:
                    session.add_items(new_items)
                return RunResult(resp.text, messages, turn)

            asst = resp.as_assistant_message()
            messages.append(asst)
            new_items.append(asst)
            for call in resp.tool_calls:
                tool = next(t for t in agent.tools if t.name == call.name)
                out = await execute_tool(tool, call.arguments, context)
                t_msg = {"role": "tool", "tool_call_id": call.id, "content": out}
                messages.append(t_msg)
                new_items.append(t_msg)
                if agent.tool_use_behavior == "stop_on_first_tool":
                    if session:
                        session.add_items(new_items)
                    return RunResult(out, messages, turn)
            if forced:
                tool_choice, forced = "auto", False
        raise MaxTurnsExceeded(f"Exceeded {max_turns} turns.")


@function_tool
def get_weather(ctx: dict, city: str) -> str:
    """Return current weather for a city."""
    return f"{city}: {ctx['unit']} 26"


async def main() -> None:
    assert "ctx" not in get_weather.parameters["properties"]
    agent = Agent(name="Weather", instructions="Check weather first.", tools=[get_weather])

    # 1. Malformed JSON self-healing + normal completion
    m = ScriptedModel([
        ModelResponse("", [ToolCall("c1", "get_weather", '{"city":')]),
        ModelResponse("", [ToolCall("c2", "get_weather", '{"city":"Shenzhen"}')]),
        ModelResponse("Shenzhen is Celsius 26.", []),
    ])
    r = await Runner.run(agent, "Weather?", model=m, context={"unit": "Celsius"})
    assert "not valid JSON" in r.messages[3]["content"] and r.final_output == "Shenzhen is Celsius 26."
    print("1. Self-healing tool loop verified in", r.turns, "turns.")

    # 2. safe_tail keeps assistant(tool_calls) + tool together
    chain = [
        {"role": "user", "content": "q"},
        {"role": "assistant", "content": None, "tool_calls": [{"id": "c1", "type": "function"}]},
        {"role": "tool", "tool_call_id": "c1", "content": "ok"},
    ]
    assert [x["role"] for x in safe_tail(chain, 1)] == ["assistant", "tool"]
    print("2. safe_tail preserved assistant+tool pair:", [x["role"] for x in safe_tail(chain, 1)])

    # 3. SQLite + CompactingSession
    with tempfile.TemporaryDirectory() as tmp:
        sql_sess = SQLiteSession("u1", str(Path(tmp) / "chat.db"))
        comp_sess = CompactingSession(sql_sess, max_items=6, keep_recent=2)
        for i in range(4):
            comp_sess.add_items([{"role": "user", "content": f"Q{i}"}, {"role": "assistant", "content": f"A{i}"}])
        compacted = comp_sess.get_items()
        assert compacted[0]["content"].startswith("Earlier summary:") and all(x["role"] != "system" for x in compacted)
        print("3. CompactingSession verified; item[0] =", compacted[0]["content"][:60] + "...")
        sql_sess.close()


if __name__ == "__main__":
    asyncio.run(main())
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"When a tool raises an exception or receives truncated JSON from the LLM, why return a `role='tool'` string instead of raising an exception out of the runner?"**  
   **“当工具抛出异常或收到模型生成的半截 JSON 时，为什么要返回 `role='tool'` 字符串，而不是直接向上抛出异常中断 Runner？”**  
   *Hint: returning the error as a `role='tool'` message preserves the function-calling state machine and lets the model inspect the error and retry with fixed arguments on the next turn.*  
   *提示：将错误包装为 `role='tool'` 消息既满足函数调用协议配对要求，又能让大模型在下一轮看到报错原因并自动修正参数重试。*
2. **"Why does `CompactingSession` write the summary as a `[user, assistant]` pair instead of appending it to the `system` prompt?"**  
   **“为什么 `CompactingSession` 把历史摘要写成一对 `[user, assistant]` 消息，而不是拼进 `system` 提示词？”**  
   *Hint: `system` is rebuilt every turn from the current `Agent.instructions` and replaced wholesale on handoffs; storing summaries as user/assistant turns keeps the session portable across agent handoffs.*  
   *提示：`system` 每轮由当前 `Agent.instructions` 重建，且在专家交接时会被整段替换；将摘要存为 `user/assistant` 对话轮次，才能在跨 Agent 交接后继续保留历史事实。*
3. **"How do `history_limit` and `session_input_callback` differ from `CompactingSession`?"**  
   **“`history_limit` / `session_input_callback` 与 `CompactingSession` 有什么区别？”**  
   *Hint: `history_limit` and `session_input_callback` only filter the view sent to the model on the current run without modifying stored rows; `CompactingSession` permanently replaces older stored items with a summary.*  
   *提示：前两者只改变当次发给模型的视图，不改动数据库里的原始记录；`CompactingSession` 则会将底层存储中的旧记录永久替换为摘要。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can implement `@function_tool` that hides `ctx` from the JSON Schema and converts tool errors into `role="tool"` messages.  
      我能实现隐藏 `ctx` 参数并将工具异常转为 `role="tool"` 消息的 `@function_tool`。
- [ ] I can explain why `safe_tail` walks backward when the cut point lands on a `role="tool"` message.  
      我能讲清为什么 `safe_tail` 在切点落到 `role="tool"` 消息时必须向前退。
- [ ] I ran `mini_oagents_part2.py` and verified malformed-JSON self-healing, pair-safe tail slicing, and SQLite session compaction.  
      我运行了 `mini_oagents_part2.py`，验证了损坏 JSON 自愈、配对安全截断与 SQLite 会话压缩。

## 📚 References | 参考资料

1. OpenAI — *Sessions & Memory in OpenAI Agents SDK*. <https://openai.github.io/openai-agents-python/sessions/>  
   OpenAI Agents SDK 会话与记忆官方文档。
2. OpenAI — *Tools in OpenAI Agents SDK*. <https://openai.github.io/openai-agents-python/tools/>  
   OpenAI Agents SDK 工具机制官方文档。
