# Agent Observability, Tracing & Production Serving | Agent 可观测性、全链路追踪（LangSmith / Langfuse / Phoenix）与生产托管部署

> **First-Principles Insight | 第一性原理洞察**  
> Traditional web services fail with a stack trace; agents fail **silently**—retrieving the wrong chunk, picking the wrong tool, looping five extra times, or leaking raw tool JSON into the user stream. Without **step-level traces** (prompts, tool args, latency breakdown, token bill) and **non-blocking streaming servers**, you are flying blind in production.  
> 传统 Web 服务出错会抛出堆栈异常，而 Agent 往往是**静默失效**的——召回了错误文档、选错了工具、多空转了五轮，或者把工具返回的原始 JSON 直接吐给了前端。如果没有**步骤级全链路追踪**（提示词、工具参数、延迟拆解、Token 账单）以及**非阻塞的流式服务架构**，生产环境就如同蒙眼飞行。

---

## 1. Choosing an Observability Stack: LangSmith vs. Langfuse vs. Phoenix | 三大可观测性平台选型

Every agent run forms a nested **Trace → Span** tree: the top-level run is the **Trace**, and each model call, tool execution, or retriever query is a child **Span**.

每一次 Agent 运行都会形成一棵嵌套的 **Trace（调用链）→ Span（步骤跨度）** 树：顶层请求是一条 **Trace**，内部的每次模型调用、工具执行或检索查询都是一个子 **Span**。

| Platform | Open-Source / Self-Host | Protocol & Integration | Best Fit |
| :--- | :--- | :--- | :--- |
| **LangSmith** | Closed-source cloud (enterprise self-host available).<br>闭源云服务（企业版支持私有化）。 | Zero-code env vars (`LANGSMITH_TRACING=true`) + **LangGraph Studio** visual time-travel debugger.<br>环境变量零代码接入，自带 **LangGraph Studio** 可视化时间旅行调试器。 | Rapid local debugging and teams without strict on-prem rules.<br>本地快速白盒调试，以及无严格数据不出境限制的团队。 |
| **Langfuse** | **Open-source (MIT/Enterprise)**, easy Docker self-hosting.<br>**开源可自托管**，Docker 一键私有化部署。 | `CallbackHandler` or OpenTelemetry; includes prompt registry, datasets, and LLM-as-a-Judge scores.<br>通过 `CallbackHandler` 或 OpenTelemetry 接入；内置 Prompt 版本库、测试集与自动打分。 | **Enterprise self-hosted default** when prompts and user data must stay on-premise.<br>数据与提示词必须留在内网时的**企业级自托管首选**。 |
| **Arize Phoenix** | **Open-source**, runs locally or in containers.<br>**完全开源**，支持本地或容器运行。 | Native **OpenTelemetry (`OpenInference`)** instrumentation across LangChain, LlamaIndex, and raw SDKs.<br>原生遵循 **OpenTelemetry (`OpenInference`)** 标准，跨框架无锁定。 | Teams standardizing on OpenTelemetry across microservices and AI.<br>希望用同一套 OpenTelemetry 规范统一微服务与 AI 监控的团队。 |

### 1.1 Zero-Code LangSmith Setup & `langgraph.json` | 零代码接入与 `langgraph.json`

Keep `.env` ASCII-only: on Windows, `langgraph dev` reads it with the system GBK codec, so a single non-ASCII comment raises `UnicodeDecodeError`.

`.env` 文件请只使用 ASCII 字符：Windows 下 `langgraph dev` 会以系统 GBK 编码读取该文件，哪怕只有一行中文注释也会抛出 `UnicodeDecodeError`。

```ini
# .env
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=lsv2_pt_your_key
LANGSMITH_PROJECT=agent-prod
```

Save the following as `langgraph.json` in the project root; `uv run langgraph dev` reads it to load your graph into Studio. JSON does not allow comments, so keep the file exactly as shown.

将下面内容保存为项目根目录的 `langgraph.json`，`uv run langgraph dev` 会读取它把图加载进 Studio。JSON 不支持注释，请保持文件内容与示例完全一致。

```json
{
  "dependencies": ["."],
  "graphs": {
    "assistant": "./app/agent.py:agent"
  },
  "env": ".env"
}
```

> **Managed runtime rule | 托管运行时铁律**  
> When running under `langgraph dev` or LangGraph Platform, **do not pass a custom `checkpointer` to `create_agent()`**—the platform injects its own managed persistence and raises an error if you supply one manually. Attach your own `AsyncPostgresSaver` only when self-hosting with FastAPI.  
> 使用 `langgraph dev` 或 LangGraph Platform 托管运行时，**切勿向 `create_agent()` 手动传入 `checkpointer`**——平台会自动注入托管持久化层，手动传入反而会报错。仅在自建 FastAPI 服务时挂载自己的 `AsyncPostgresSaver`。

---

## 2. Three Production Serving Pitfalls (and How to Fix Them) | 生产级服务化部署的三大致命陷阱与解法

```mermaid
sequenceDiagram
    participant UI as Web/Mobile Client
    participant S3 as OSS / S3 Bucket (Private)
    participant API as FastAPI SSE Server
    participant G as LangGraph Agent (astream)
    UI->>API: 1. GET /oss/presign
    API-->>UI: 2. Presigned PUT URL + short-lived GET URL
    UI->>S3: 3. PUT raw image bytes directly
    UI->>API: 4. POST /chat/stream {message, image_url, thread_id}
    API->>G: 5. async for chunk, meta in agent.astream(stream_mode="messages")
    G-->>API: 6. Filter AIMessageChunk (drop ToolMessage & empty tool_call_chunks)
    API-->>UI: 7. Standard SSE frame: data: {"type":"token","text":"..."}\n\n
```

### 2.1 Pitfall 1: Base64 Images in Checkpoints | 陷阱一：将 Base64 大图直接塞进消息与检查点

- **Problem:** If a user uploads a 1 MB photo as a Base64 string inside `HumanMessage`, that string is saved into the checkpointer and **re-sent to the model on every subsequent turn**, multiplying token cost and memory usage.  
  **问题：** 如果把 1 MB 的图片转成 Base64 字符串塞进 `HumanMessage`，这段长达数十万字符的字符串会被写入检查点数据库，并在**后续每一轮追问中反复发给大模型**，导致 Token 与内存成倍膨胀。
- **Fix:** Upload the binary file from the browser to object storage (S3 / Alibaba Cloud OSS) using a presigned `PUT` URL, keep the bucket **private**, and pass a short-lived presigned `GET` URL in the message.  
  **正解：** 前端通过预签名 `PUT` URL 将二进制文件直传对象存储（S3 / 阿里云 OSS），保持存储桶为**私有**，并在消息中只传入短期有效的预签名 `GET` URL 供多模态模型读取。

### 2.2 Pitfall 2: Leaking `ToolMessage` JSON or Blocking the Event Loop | 陷阱二：流式输出泄露 `ToolMessage` 或阻塞事件循环

1. **Always use `agent.astream()`, never synchronous `agent.stream()` inside `async def`:** A synchronous `.stream()` blocks the entire FastAPI event loop while waiting on external tools.  
   **在 `async def` 中必须使用 `agent.astream()`，严禁调用同步的 `agent.stream()`：** 同步 `.stream()` 会在等待外部工具时阻塞整个 FastAPI 事件循环。
2. **Filter `stream_mode="messages"`:** A tool-using agent emits three kinds of items on the message stream: (a) `AIMessageChunk` with `tool_call_chunks` and empty `content=""`, (b) `ToolMessage` containing raw search/SQL JSON, and (c) the final `AIMessageChunk` with user-facing text. Filter with **`isinstance(chunk, AIMessageChunk) and chunk.content`** so raw `ToolMessage` payloads never leak to the browser.  
   **对 `stream_mode="messages"` 做双重过滤：** 带工具的 Agent 在消息流上会依次产出三类片段：（a）带 `tool_call_chunks` 但 `content=""` 的 `AIMessageChunk`、（b）包含原始搜索/数据库 JSON 的 `ToolMessage`、（c）真正面向用户的 `AIMessageChunk` 文本。必须使用 **`isinstance(chunk, AIMessageChunk) and chunk.content`** 过滤，防止 `ToolMessage` 原始数据泄露给前端。

### 2.3 Pitfall 3: Raw Newlines Breaking W3C SSE Framing | 陷阱三：裸文本换行符破坏 W3C SSE 帧格式

The SSE specification (`text/event-stream`) uses `\n\n` as the frame delimiter. If you `yield chunk.content` directly and the chunk contains a Markdown newline, standard `EventSource` parsers split the frame or drop line breaks. Always wrap each event as single-line JSON: `f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"`.

W3C 的 SSE 规范（`text/event-stream`）以 `\n\n` 作为帧分隔符。如果直接 `yield chunk.content`，一旦文本块中含有 Markdown 换行符，标准客户端解析器就会断帧或丢失换行。务必将每个片段封装为单行 JSON：`f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"`。

---

## 3. Runnable Example: Waterfall Tracer + Filtered SSE Stream & History API | 可运行示例：瀑布流追踪器、过滤流式输出与历史清洗

The script runs completely offline by default (or with a real model when `LLM_API_KEY` is set) and demonstrates three things:

下面的脚本默认可完全离线运行（配置 `LLM_API_KEY` 后自动切换真实模型），演示以下三点：

1. A custom `AsyncCallbackHandler` that records a latency waterfall across LLM and tool spans.  
   自定义 `AsyncCallbackHandler`，采集模型与工具步骤的耗时瀑布流。
2. An async SSE generator that filters out `ToolMessage` JSON and emits valid `data: {...}\n\n` frames.  
   异步 SSE 生成器，剔除 `ToolMessage` 原始 JSON 并输出标准 `data: {...}\n\n` 帧。
3. A history normalizer that drops tool messages and converts multimodal list content into a stable `{"text", "images"}` shape the UI can render.  
   会话历史清洗器，过滤工具中间消息，并把多模态列表内容统一转换为前端可直接渲染的 `{"text", "images"}` 结构。

```bash
uv init observability-demo --python 3.12 && cd observability-demo
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" python-dotenv
# .env (optional / 可选): LLM_API_KEY, LLM_BASE_URL, LLM_MODEL, LANGSMITH_TRACING, LANGSMITH_API_KEY
```

```python
# observability_and_sse.py
import asyncio
import json
import os
import time
from typing import Any, AsyncIterator
from uuid import UUID

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.tools import tool
from langchain_core.callbacks import AsyncCallbackHandler
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage
from langchain_core.outputs import ChatGenerationChunk, LLMResult
from langgraph.checkpoint.memory import InMemorySaver

load_dotenv()


class WaterfallTraceHandler(AsyncCallbackHandler):
    """Lightweight vendor-neutral tracer recording LLM & tool spans."""

    def __init__(self) -> None:
        self._starts: dict[UUID, tuple[str, float]] = {}
        self.spans: list[dict[str, Any]] = []

    async def on_chat_model_start(self, serialized: dict, messages: list, *, run_id: UUID, **kw: Any) -> None:
        self._starts[run_id] = ("llm", time.perf_counter())

    async def on_llm_end(self, response: LLMResult, *, run_id: UUID, **kw: Any) -> None:
        kind, t0 = self._starts.pop(run_id, ("llm", time.perf_counter()))
        self.spans.append({"span": kind, "ms": round((time.perf_counter() - t0) * 1000, 1)})

    async def on_tool_start(self, serialized: dict, input_str: str, *, run_id: UUID, **kw: Any) -> None:
        self._starts[run_id] = (f"tool:{serialized.get('name', 'unknown')}", time.perf_counter())

    async def on_tool_end(self, output: Any, *, run_id: UUID, **kw: Any) -> None:
        kind, t0 = self._starts.pop(run_id, ("tool", time.perf_counter()))
        self.spans.append({"span": kind, "ms": round((time.perf_counter() - t0) * 1000, 1)})


class ScriptedChatModel(GenericFakeChatModel):
    def bind_tools(self, tools, **kwargs):
        return self

    def _stream(self, messages, stop=None, run_manager=None, **kwargs):
        msg = next(self.messages)
        if getattr(msg, "tool_calls", None):
            yield ChatGenerationChunk(message=AIMessageChunk(content="", tool_calls=msg.tool_calls))
            return
        for tok in msg.content.split(" "):
            yield ChatGenerationChunk(message=AIMessageChunk(content=tok + " "))


@tool
async def search_recipes_tool(ingredients: str) -> str:
    """Search candidate recipes by available ingredients."""
    await asyncio.sleep(0.05)
    return json.dumps({"RAW_INTERNAL_JSON": True, "hits": ["Shrimp & Broccoli Stir-Fry (9.5/10)", "Mapo Tofu (8.8/10)"]})


async def stream_agent_sse(agent, prompt: str, image_url: str | None, thread_id: str, tracer: WaterfallTraceHandler) -> AsyncIterator[str]:
    """Production SSE generator: non-blocking astream + AIMessageChunk filter + JSON framing."""
    content: str | list[dict[str, str]] = (
        prompt if not image_url else [{"type": "image", "url": image_url}, {"type": "text", "text": prompt}]
    )
    cfg = {"configurable": {"thread_id": thread_id}, "callbacks": [tracer]}
    async for chunk, _meta in agent.astream({"messages": [HumanMessage(content=content)]}, config=cfg, stream_mode="messages"):
        if isinstance(chunk, AIMessageChunk) and chunk.content:
            frame = json.dumps({"type": "token", "text": str(chunk.content)}, ensure_ascii=False)
            yield f"data: {frame}\n\n"
    yield 'data: {"type": "done"}\n\n'


def normalize_content(content: str | list) -> dict[str, Any]:
    """Turn str or multimodal block lists into one stable shape for the UI."""
    if isinstance(content, str):
        return {"text": content, "images": []}
    texts = [b.get("text", "") for b in content if isinstance(b, dict) and b.get("type") == "text"]
    images = [b.get("url", "") for b in content if isinstance(b, dict) and b.get("type") in ("image", "image_url")]
    return {"text": "\n".join(texts), "images": images}


def get_clean_history(checkpointer: InMemorySaver, thread_id: str) -> list[dict[str, Any]]:
    """Extract user/assistant turns for the UI, dropping ToolMessages and tool-call-only AI messages."""
    cp = checkpointer.get({"configurable": {"thread_id": thread_id}})
    messages = (cp or {}).get("channel_values", {}).get("messages", [])
    cleaned = []
    for m in messages:
        if not getattr(m, "content", None):
            continue
        if isinstance(m, HumanMessage):
            cleaned.append({"role": "user", **normalize_content(m.content)})
        elif isinstance(m, AIMessage):
            cleaned.append({"role": "assistant", **normalize_content(m.content)})
    return cleaned


async def main() -> None:
    if os.getenv("LLM_API_KEY"):
        from langchain_openai import ChatOpenAI
        model = ChatOpenAI(model=os.environ["LLM_MODEL"], api_key=os.environ["LLM_API_KEY"],
                           base_url=os.environ["LLM_BASE_URL"], temperature=0)
    else:
        model = ScriptedChatModel(messages=iter([
            AIMessage("", tool_calls=[{"name": "search_recipes_tool", "args": {"ingredients": "tofu, shrimp, broccoli"}, "id": "tc_1"}]),
            AIMessage("Top pick: **Shrimp & Broccoli Stir-Fry** (9.5/10).\nStep 1: Blanch broccoli.\nStep 2: Sear shrimp and tofu."),
        ]))

    checkpointer = InMemorySaver()
    agent = create_agent(model=model, tools=[search_recipes_tool], checkpointer=checkpointer,
                         system_prompt="You are a personal chef. Always search recipes before answering.")

    tracer = WaterfallTraceHandler()
    print("== 1. SSE Frames Sent to Browser (RAW_INTERNAL_JSON is filtered out!) ==")
    async for sse_line in stream_agent_sse(agent, "What can I cook?", "https://oss.example.com/fridge.jpg?sig=temp", "chef-1", tracer):
        print(" ", sse_line.strip())

    print("\n== 2. Trace Waterfall Spans ==")
    for span in tracer.spans:
        print(" ", span)

    print("\n== 3. Cleaned UI History from Checkpointer ==")
    for turn in get_clean_history(checkpointer, "chef-1"):
        print(" ", turn)


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run observability_and_sse.py
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"An agent request took 18 seconds in production. How do you use a trace waterfall to isolate the bottleneck?"**  
   **“线上某次 Agent 请求耗时高达 18 秒，你如何通过 Trace 瀑布流快速定位瓶颈？”**  
   *Hint: inspect child spans to separate (a) multimodal image fetch + prefill TTFT, (b) excessive output tokens (TPOT), and (c) serial external tool calls that could run in parallel or be cached.*  
   *提示：查看子 Span 耗时占比，区分是（a）多模态大图拉取与首字延迟（TTFT）、（b）输出 Token 过多（TPOT），还是（c）本可并行或缓存的外部工具串行阻塞。*
2. **"Why does calling synchronous `agent.stream()` inside a FastAPI `async def` endpoint cause timeouts for other users?"**  
   **“为什么在 FastAPI 的 `async def` 接口内调用同步的 `agent.stream()` 会导致其他并发用户超时？”**  
   *Hint: synchronous iteration blocks the single asyncio event loop thread during network waits; use `async for ... in agent.astream()` with an async checkpointer.*  
   *提示：同步迭代会在网络等待期间阻塞单线程 asyncio 事件循环；必须改用 `async for ... in agent.astream()` 配合异步 Checkpointer。*
3. **"Does enabling LangSmith tracing add latency to your user-facing API?"**  
   **“开启 LangSmith 追踪会增加线上接口的响应延迟吗？”**  
   *Hint: traces are batched and shipped asynchronously in a background thread/queue, so network jitter to the tracing server does not block the main response.*  
   *提示：Trace 数据在后台线程/队列中异步批量上报，因此追踪服务的网络抖动不会阻塞主响应链路。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can compare LangSmith, Langfuse, and Arize Phoenix and pick the right one for on-premise compliance.  
      我能对比 LangSmith、Langfuse 与 Arize Phoenix，并根据内网合规要求做出选型。
- [ ] I know why custom `checkpointer` must be omitted under `langgraph dev` and why images should use presigned URLs instead of Base64.  
      我知道为什么在 `langgraph dev` 下不能手动传 `checkpointer`，以及为什么图片应使用预签名 URL 而非 Base64。
- [ ] I ran `observability_and_sse.py` and verified that `RAW_INTERNAL_JSON` never leaks into the SSE stream or UI history.  
      我运行了 `observability_and_sse.py`，确认工具原始 JSON 既不会泄露进 SSE 流，也不会混入前端历史记录。

## 📚 References | 参考资料

1. LangSmith — *Documentation*. <https://docs.smith.langchain.com/>
   追踪与评测平台官方文档。
2. Langfuse — *Documentation*. <https://langfuse.com/docs>
   开源可观测平台官方文档。
3. Arize — *Phoenix*. <https://github.com/Arize-ai/phoenix>
   开源追踪与评测工具。
4. OpenTelemetry — *Semantic conventions for generative AI*. <https://opentelemetry.io/docs/specs/semconv/gen-ai/>
   生成式 AI 追踪字段的行业约定。
5. MDN — *Server-sent events*. <https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events>
   流式输出所用 SSE 协议的标准说明。
