# Async Engineering, Model Invocation & Structured Output | 异步工程底座、模型调用与强类型结构化输出

> **First-Principles Insight | 第一性原理洞察**  
> An agent spends almost all of its time **waiting on the network**—for the model, for tools, for databases. Async code lets one process serve many users during those waits. And because the model's output is probabilistic text, every boundary where that text becomes program data needs a **validated schema**; Pydantic provides both the JSON Schema the model sees and the runtime checks your code relies on.  
> Agent 几乎所有时间都在**等待网络**：等模型、等工具、等数据库。异步代码让一个进程在这些等待期间同时服务许多用户。而由于模型输出的是概率性文本，凡是文本要变成程序数据的边界，都需要**经过校验的数据结构**；Pydantic 同时提供了模型看到的 JSON Schema 和代码依赖的运行时校验。

---

## 1. Why Agents Are Built with async/await | 为什么 Agent 普遍使用异步

### 1.1 Where the Time Goes | 时间都花在哪里

| Step in one agent turn | Typical time | Nature |
| :--- | :--- | :--- |
| Build state, validate data<br>组装状态、校验数据 | a few ms<br>几毫秒 | CPU<br>计算 |
| Read memory from the database<br>从数据库读取记忆 | ~15 ms | Network wait<br>网络等待 |
| First model call (decide tools)<br>第一次模型调用（决定工具） | ~0.9 s | Network wait<br>网络等待 |
| Run three tools<br>执行三个工具 | ~0.8 s | Network wait<br>网络等待 |
| Second model call (final answer)<br>第二次模型调用（最终回答） | ~1.5 s | Network wait<br>网络等待 |

With synchronous code, a thread is blocked for the whole three seconds; eight worker threads serve only eight users at a time while the CPU sits almost idle. With async code, each `await` hands control back to the event loop, so one thread can serve hundreds of concurrent conversations.

同步代码会让一个线程在整整三秒内被阻塞；8 个工作线程同一时间只能服务 8 个用户，而 CPU 几乎空闲。异步代码在每次 `await` 时把控制权交还事件循环，因此一个线程可以同时服务数百个对话。

### 1.2 Three Concrete Benefits | 三个具体收益

1. **Parallel tool calls.** When the model requests three tools at once, LangGraph runs them concurrently, so the step takes as long as the slowest tool rather than the sum of all three.  
   **工具并行执行。** 当模型一次请求三个工具时，LangGraph 会并发执行，这一步的耗时取决于最慢的那个工具，而不是三者之和。
2. **Streaming.** `astream()` yields tokens and step updates as they arrive, which is what makes typewriter-style UIs and live "calling tool…" indicators possible.  
   **流式输出。** `astream()` 会在数据到达时立即产出 Token 和步骤更新，这正是打字机效果和实时“正在调用工具…”提示的基础。
3. **Cancellation.** When a user clicks "stop", the server can cancel the coroutine and stop spending tokens; a blocked synchronous thread cannot be stopped safely from outside.  
   **可取消。** 用户点击“停止”时，服务端可以取消协程、立即停止消耗 Token；而被阻塞的同步线程无法从外部安全终止。

> **The one rule you must not break | 一条绝不能违反的规则**  
> Never call blocking I/O such as `time.sleep()` or `requests.get()` inside `async def`. It freezes the event loop for every user. Use async libraries (`asyncio.sleep`, `httpx.AsyncClient`, async database drivers), or wrap legacy code with `await asyncio.to_thread(func, ...)`.  
> 绝不要在 `async def` 中调用 `time.sleep()`、`requests.get()` 这类阻塞 I/O，它会冻结所有用户共享的事件循环。请使用异步库（`asyncio.sleep`、`httpx.AsyncClient`、异步数据库驱动），或用 `await asyncio.to_thread(func, ...)` 包装遗留代码。

---

## 2. Calling Models | 模型调用方式

### 2.1 Two Ways to Create a Model | 两种创建模型的方式

```python
# Option A: one factory for many providers / 方式 A：统一工厂，便于切换厂商
from langchain.chat_models import init_chat_model
model = init_chat_model("openai:gpt-4.1-mini", temperature=0)

# Option B: explicit class with a custom endpoint / 方式 B：显式实例化，自定义接口地址
from langchain_openai import ChatOpenAI
model = ChatOpenAI(model="deepseek-chat", api_key="sk-...", base_url="https://api.deepseek.com/v1")
```

Option B is used throughout this module because any OpenAI-compatible endpoint (DeepSeek, Bailian, vLLM, Ollama) works with the same class.

本模块统一使用方式 B，因为任何 OpenAI 兼容接口（DeepSeek、百炼、vLLM、Ollama）都可以用同一个类调用。

### 2.2 Four Calling Patterns | 四种调用方式

| Need | Async method | Notes |
| :--- | :--- | :--- |
| One complete reply<br>一次完整回复 | `await model.ainvoke(x)` | Returns an `AIMessage` after generation finishes.<br>生成结束后返回 `AIMessage`。 |
| Token streaming<br>逐 Token 流式 | `async for c in model.astream(x)` | Yields `AIMessageChunk`; chunks can be added with `+`.<br>产出可用 `+` 累加的消息块。 |
| Batch with a concurrency cap<br>限流批量调用 | `await model.abatch(xs, config={"max_concurrency": 5})` | Good for evaluations and data cleaning.<br>适合评测与数据清洗。 |
| Fine-grained events<br>细粒度事件 | `model.astream_events(x, version="v2")` | Start, stream, and end events for tracing UIs.<br>用于追踪界面的开始、流式与结束事件。 |

### 2.3 Reading Token Usage and Cache Hits | 读取 Token 用量与缓存命中

`response.usage_metadata` gives standardized input and output token counts. Provider-specific details, such as DeepSeek's `prompt_cache_hit_tokens`, appear in `response.response_metadata["token_usage"]`.

`response.usage_metadata` 提供标准化的输入、输出 Token 数。厂商特有的字段，例如 DeepSeek 的 `prompt_cache_hit_tokens`，可在 `response.response_metadata["token_usage"]` 中查看。

---

## 3. Why Pydantic for Data Contracts | 为什么数据契约首选 Pydantic

### 3.1 The Model Only Understands JSON Schema | 模型只认识 JSON Schema

```mermaid
graph TD
    A["Pydantic class<br/>Pydantic 类"] -->|"model_json_schema()"| B["JSON Schema with descriptions and limits<br/>带描述与约束的 JSON Schema"]
    B -->|"sent as tools / response_format<br/>作为工具或输出格式发送"| C["Model generates JSON text<br/>模型生成 JSON 文本"]
    C -->|"model_validate_json()"| D["Validated Python object, or a precise error<br/>校验后的对象，或精确报错"]
```

1. **One definition, two audiences.** `Field(description=..., ge=..., le=...)` documents the field for developers and becomes instructions and limits in the schema the model sees.  
   **一次定义，两类读者。** `Field(description=..., ge=..., le=...)` 既是给开发者看的类型说明，也会成为模型看到的 Schema 中的指令与约束。
2. **Runtime validation against probabilistic output.** Models sometimes return `"150"` instead of `150`, invent enum values, or skip required fields. Pydantic converts safe cases and raises a precise `ValidationError` for the rest, which can be fed back to the model for a retry.  
   **用运行时校验对抗概率性输出。** 模型有时会把 `150` 写成 `"150"`、编造枚举值或漏掉必填字段。Pydantic 会安全地转换可转换的情况，其余情况则抛出精确的 `ValidationError`，可以把它反馈给模型重试。

### 3.2 Pydantic, TypedDict, dataclass: Who Goes Where | 三种数据载体的分工

| Type | Use it for | Why |
| :--- | :--- | :--- |
| **Pydantic `BaseModel`** | Structured output, tool arguments, API request/response bodies.<br>结构化输出、工具参数、接口请求与响应体。 | These cross a trust boundary; you need a schema and runtime validation.<br>这些数据跨越了信任边界，需要 Schema 与运行时校验。 |
| **`TypedDict`** | LangGraph state.<br>LangGraph 图状态。 | Nodes return partial dict updates many times per run; plain dicts are cheap to merge.<br>节点会频繁返回局部字典更新，普通字典合并开销最低。 |
| **`dataclass`** | Runtime context such as user ID or a DB pool.<br>运行时上下文，如用户 ID 或数据库连接池。 | Built by your own trusted code and may hold non-serializable objects.<br>由你自己的可信代码构造，可能包含不可序列化的对象。 |

---

## 4. Two Ways to Get Structured Output | 两种结构化输出方式

1. **Single call: `model.with_structured_output(Schema)`.** Use it to extract a typed object from text without tools. With DeepSeek and other providers that do not support OpenAI's `json_schema` mode, pass `method="function_calling"`.  
   **单次调用：`model.with_structured_output(Schema)`。** 适合不需要工具、只从文本中提取强类型对象的场景。对于 DeepSeek 等不支持 OpenAI `json_schema` 模式的厂商，需传入 `method="function_calling"`。
2. **After an agent loop: `create_agent(..., response_format=Schema)`.** The agent can call tools first, then returns the validated object in `result["structured_response"]`. Wrap the schema in `ToolStrategy(Schema)` when the endpoint lacks native JSON-schema support.  
   **Agent 循环结束后：`create_agent(..., response_format=Schema)`。** Agent 可以先调用工具，最后把校验后的对象放在 `result["structured_response"]` 中返回。如果接口不支持原生 JSON Schema，请用 `ToolStrategy(Schema)` 包装。

---

## 5. Runnable Example | 可运行示例

```bash
uv init structured-demo --python 3.12 && cd structured-demo
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" pydantic python-dotenv
# .env: LLM_API_KEY, LLM_BASE_URL, LLM_MODEL (same as Chapter 01 / 同第 01 章)
```

```python
# structured_output.py
import asyncio
import os
import time
from typing import Literal

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.agents.structured_output import ToolStrategy
from langchain.tools import tool
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field, field_validator

load_dotenv()


def get_model() -> ChatOpenAI:
    return ChatOpenAI(model=os.environ["LLM_MODEL"], api_key=os.environ["LLM_API_KEY"],
                      base_url=os.environ["LLM_BASE_URL"], temperature=0, stream_usage=True)


class IncidentReport(BaseModel):
    """Structured incident report."""
    service_name: str = Field(description="Service name, e.g. payment-service")
    severity: Literal["P0", "P1", "P2", "P3"] = Field(description="P0 = core path down, P3 = minor")
    error_code: int = Field(ge=400, le=599, description="HTTP status code between 400 and 599")
    root_cause: str = Field(min_length=10, description="Root cause in at least 10 characters")
    rollback_required: bool
    action_items: list[str] = Field(min_length=1, max_length=4)

    @field_validator("service_name")
    @classmethod
    def normalize(cls, v: str) -> str:
        return v.strip().lower()


TOOL_SPANS: list[tuple[float, float]] = []  # (start, end) of every tool call / 每次工具调用的起止时间


async def simulated_io(seconds: float) -> None:
    start = time.perf_counter()
    await asyncio.sleep(seconds)  # non-blocking wait that simulates network I/O / 模拟网络 I/O 的非阻塞等待
    TOOL_SPANS.append((start, time.perf_counter()))


@tool
async def query_change_log(service_name: str) -> str:
    """Look up the most recent deployment for a service. Use before writing an incident report."""
    await simulated_io(1.0)
    return {"payment-service": "v3.1.0 deployed 15 minutes ago; changed Redis lock timeout."}.get(
        service_name.lower(), "No recent deployment found.")


@tool
async def query_metrics(service_name: str) -> str:
    """Return error rate and latency for a service."""
    await simulated_io(1.0)
    return f"{service_name}: error rate 18%, P99 4.2s, mostly HTTP 504."


async def main() -> None:
    model = get_model()

    # A. Streaming with token usage / 流式输出并读取用量
    final = None
    async for chunk in model.astream("In one sentence, why is async I/O good for agents?"):
        print(chunk.content, end="", flush=True)
        final = chunk if final is None else final + chunk
    print("\nusage:", final.usage_metadata if final else None)

    # B. Single-call extraction / 单次结构化提取
    extractor = model.with_structured_output(IncidentReport, method="function_calling")
    report = await extractor.ainvoke(
        "URGENT 19:05 PAYMENT-SERVICE returns many HTTP 504s, success rate fell to 12%. "
        "New v3.1.0 has a DB pool deadlock. Roll back and restart pods now!"
    )
    print("\nextracted:", report.model_dump())

    # C. Agent with parallel tools + structured final answer / Agent 并行调用工具并输出结构化结果
    # ToolStrategy makes structured output work on endpoints without native json_schema support
    # ToolStrategy 让不支持原生 json_schema 的接口也能输出结构化结果
    agent = create_agent(
        model=model,
        tools=[query_change_log, query_metrics],
        response_format=ToolStrategy(IncidentReport),
        system_prompt="You are an on-call SRE. Call query_change_log and query_metrics before reporting.",
    )
    TOOL_SPANS.clear()
    result = await agent.ainvoke({"messages": [{"role": "user", "content": "payment-service is throwing 504s. Report."}]})
    if TOOL_SPANS:
        wall = max(e for _, e in TOOL_SPANS) - min(s for s, _ in TOOL_SPANS)
        total = sum(e - s for s, e in TOOL_SPANS)
        mode = "concurrently" if wall < total * 0.75 else "sequentially"
        print(f"\n{len(TOOL_SPANS)} tool calls: summed {total:.1f}s, wall-clock {wall:.1f}s -> ran {mode}")
    print(result["structured_response"].model_dump_json(indent=2))


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run structured_output.py
```

If the model requests both tools in one step, the two simulated one-second calls finish in about one second rather than two.

如果模型在同一步中请求了两个工具，两次各耗时 1 秒的模拟调用会在约 1 秒内一起完成，而不是 2 秒。

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"What happens if a tool calls `requests.get()` inside an async agent?"**  
   **“如果某个工具在异步 Agent 中调用了 `requests.get()`，会发生什么？”**  
   *Hint: it blocks the event loop and stalls every concurrent user; use `httpx.AsyncClient` or `asyncio.to_thread`.*  
   *提示：它会阻塞事件循环，所有并发用户都会卡住；应改用 `httpx.AsyncClient` 或 `asyncio.to_thread`。*
2. **"Why is LangGraph state a TypedDict but tool arguments a Pydantic model?"**  
   **“为什么 LangGraph 状态用 TypedDict，而工具参数用 Pydantic？”**  
   *Hint: internal high-frequency partial updates vs. untrusted input that needs a schema and validation.*  
   *提示：一个是内部高频的局部更新，一个是需要 Schema 与校验的不可信输入。*
3. **"Structured output fails with a 400 error on DeepSeek. What is likely wrong?"**  
   **“在 DeepSeek 上使用结构化输出时报 400 错误，可能是什么原因？”**  
   *Hint: the default `json_schema` method is not supported; use `method="function_calling"`.*  
   *提示：默认的 `json_schema` 方式不被支持，应使用 `method="function_calling"`。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain why agents are I/O-bound and how async helps.  
      我能解释为什么 Agent 受 I/O 限制，以及异步如何帮助解决。
- [ ] I know which async method to use for one reply, streaming, batches, and events.  
      我知道单次回复、流式、批量和事件分别该用哪个异步方法。
- [ ] I can decide between Pydantic, TypedDict, and dataclass for a given boundary.  
      我能针对不同边界在 Pydantic、TypedDict 与 dataclass 之间做选择。
- [ ] I ran `structured_output.py` and got a validated `IncidentReport` from both methods.  
      我运行了 `structured_output.py`，并通过两种方式得到了校验后的 `IncidentReport`。

## 📚 References | 参考资料

1. Python — *asyncio*. <https://docs.python.org/3/library/asyncio.html>
   异步编程的标准库文档。
2. Pydantic — *Documentation*. <https://docs.pydantic.dev/latest/>
   数据契约与校验的官方文档。
3. LangChain — *Structured output*. <https://docs.langchain.com/oss/python/langchain/structured-output>
   结构化输出的两种方式。
4. Anthropic — *Tool use overview*. <https://docs.anthropic.com/en/docs/build-with-claude/tool-use/overview>
   函数调用的官方说明。
