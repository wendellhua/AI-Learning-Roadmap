# MiniTutor (1): Architecture Overview & Async Event-Stream Protocol | MiniTutor 拆解（一）：项目全景、工程骨架与异步事件流核心协议设计

> **First-Principles Insight | 第一性原理洞察**  
> How does an AI tutoring workbench (`HKUDS/DeepTutor`) keep its **Web UI, CLI, Python SDK, and 15 IM bots 100% feature-equivalent** without writing four separate backends? By enforcing one architectural law at the lowest layer of the dependency graph: **every producer emits only `StreamEvent`, and every consumer reads only `StreamEvent`**. Paired with a **two-level plugin hierarchy** (`Level 1 BaseTool` for atomic actions inside a turn, `Level 2 TurnCapability` for multi-stage pipelines that own the whole turn) and a **per-turn `StreamBus` with history replay**, any new capability works across every surface on day one.  
> 一个全功能 AI 伴学工作台（`HKUDS/DeepTutor`）是如何在不写四套后端的前提下，让 **Web 界面、命令行 CLI、Python SDK 与 15 种即时通讯机器人保持 100% 功能对等**的？答案是在依赖图最底层强制执行一条架构铁律：**所有生产者只产出 `StreamEvent`，所有消费者只消费 `StreamEvent`**。配合**两层插件模型**（负责单次原子动作的 `Level 1 BaseTool` 与接管整轮对话的多阶段流水线 `Level 2 TurnCapability`）以及**带历史回放的每回合事件总线 `StreamBus`**，任何新增能力在第一天就能自动跑通所有终端。

---

## 1. System Architecture & Two-Level Plugin Hierarchy | 系统分层架构与两层插件模型

`DeepTutor` (and our architecture-faithful re-implementation `MiniTutor`) organizes ~1,000 backend modules into six clean layers:

`DeepTutor`（以及我们架构同构的精简实现 `MiniTutor`）将整套系统划分为六个职责清晰的分层：

```mermaid
graph TD
    S["Surfaces 入口层: Next.js Web (/ws) · Typer CLI (NDJSON) · Python SDK · IM Bots"] --> APP["Application Layer 应用层: TurnApplicationService (幂等提交 / 租约协调 / 断线续传)"]
    APP --> OR["Runtime Layer 运行时层: TurnEngine -> ChatOrchestrator -> Per-Turn StreamBus"]
    OR --> L2["Level 2 Capabilities 能力层 (整轮接管): chat · deep_solve · deep_research · deep_question"]
    L2 --> L1["Level 1 Tools 工具层 (按需调用): rag · web_search · paper_search · reason · ask_user"]
    L1 --> SVC["Services & Data 服务与存储层: LLM Pool · Versioned RAG · L1/L2/L3 Auditable Memory · SQLite WAL"]
```

| Architectural Choice | Naive Approach | DeepTutor / MiniTutor Pattern |
| :--- | :--- | :--- |
| **Plugin Granularity**<br>插件粒度 | Everything is a tool; complex workflows become giant brittle tool descriptions.<br>万物皆 Tool，把复杂多步研究硬塞进单个工具描述。 | **Two levels:** `BaseTool` (called by the LLM mid-turn) vs. `TurnCapability` (takes over the entire turn with its own stages).<br>**两层分离：** `BaseTool`（回合内由模型按需调用）与 `TurnCapability`（接管整个回合的多阶段流水线）。 |
| **Loop Control Signals**<br>循环控制信号 | Hard-code `if tool_name == "ask_user": ...` inside the agent loop.<br>在循环内部硬编码 `if tool_name == "ask_user":` 分支。 | Control flags live on **`ToolResult`** (`pause_for_user`, `terminate_turn`); the loop inspects flags, never tool names.<br>控制位声明在 **`ToolResult`** 上（`pause_for_user`、`terminate_turn`），循环只认控制位、不耦合具体工具名。 |
| **Configuration Truth**<br>运行时配置真相 | Scattered `.env` files that require a process restart after every edit.<br>散落的 `.env` 文件，每次修改都需重启进程。 | `<runtime-home>/data/user/settings/*.json` with `mtime` hot-reload, atomic `.tmp` writes, and `***` secret redaction for the Web UI.<br>统一存放在 `<runtime-home>/data/user/settings/*.json`，支持基于 `mtime` 的热加载、`.tmp` 原子写盘与前端 `***` 密钥脱敏。 |

---

## 2. The Universal Language: `StreamEvent` & `UnifiedContext` | 通用语言：事件信封与统一回合上下文

### 2.1 `StreamEvent`: 15 Event Types & Two Grouping Axes | 15 种事件类型与双维分组

Every token, thinking chunk, tool call, citation list, user-input pause, and terminal status is wrapped in a lightweight `@dataclass` (using `dataclass` rather than Pydantic because events are allocated thousands of times per turn in-process):

每个流式 Token、思考片段、工具调用、引用列表、追问暂停与结束状态，都被封装进轻量级 `@dataclass`（进程内每回合高频创建数千次，用 `dataclass` 比 Pydantic 开销更低）：

- **Grouping axes (`source` + `stage`):** The frontend groups events into collapsible activity cards by `(source, stage)`—for example, all `tool_call` events with `source="deep_research"` and `stage="researching"` fold into the *"Researching"* card.  
  **双维分组（`source` + `stage`）：** 前端根据 `(source, stage)` 将事件自动聚合进可折叠的活动卡片（例如 `source="deep_research", stage="researching"` 下的所有工具调用自动归入“研究中”卡片）。
- **Pairing via `metadata["call_id"]`:** A `TOOL_CALL` event and its later `TOOL_RESULT` event share the same `call_id` so the UI can update the exact tool card from spinner to checkmark when parallel tools finish out of order.  
  **通过 `metadata["call_id"]` 精准配对：** 并行工具调用时，`TOOL_CALL` 与对应的 `TOOL_RESULT` 共享同一个 `call_id`，使前端在乱序返回时仍能精准更新对应卡片的状态。
- **Monotonic `seq` for resume:** Assigned sequentially (`1, 2, 3, ...`) so a reconnecting browser only requests `after_seq=last_seen`.  
  **单调递增序号 `seq`：** 每个事件分配回合内严格递增的 `seq`，前端断线重连只需传 `after_seq=last_seen` 即可无缝续传。

### 2.2 `UnifiedContext`: Preserving `None` vs. `[]` & Isolating Extensions | 统一上下文的設計精髓

1. **`enabled_tools=None` vs. `[]`:** `None` means *"use the default toolset"*; `[]` means *"the user explicitly turned off all optional tools"*. Collapsing both to `falsy` is a classic bug.  
   **区分 `enabled_tools=None` 与 `[]`：** `None` 表示“未指定，使用默认工具集”，而 `[]` 表示“用户显式关闭了全部可选工具”。如果用简单的布尔判空把两者混为一谈，用户就永远关不掉默认工具。
2. **Private `_` parameters on `BaseTool.execute(**kwargs)`:** Model-supplied JSON arguments and server-injected private objects (`_context`, `_event_sink`, `_allowed_kbs`) flow through `**kwargs`, but any key starting with `_` is stripped from model input before dispatch so the LLM can never forge permissions.  
   **`BaseTool` 的下划线私有参数约定：** 模型生成的参数与服务端注入的私有对象（`_context`、`_event_sink`、`_allowed_kbs`）共用 `**kwargs` 通道，但分发器会预先剔除模型传入的所有 `_` 开头参数，防止大模型伪造权限。

---

## 3. `StreamBus`: Per-Turn Fan-Out with Race-Free History Replay | 每回合事件总线：无竞态历史回放与扇出

Why does `StreamBus.subscribe()` register the subscriber queue and snapshot `list(self._history)` **in the same synchronous step before the first `await` / `yield`**?

为什么 `StreamBus.subscribe()` 必须在**第一次 `yield` 之前的同一个同步步骤里**完成队列注册与 `list(self._history)` 快照？

```python
q: asyncio.Queue[StreamEvent | None] = asyncio.Queue()
self._subscribers.append(q)
replay = list(self._history)  # synchronous snapshot right after appending `q`! / 紧挨着队列注册做同步快照
```

Because in `asyncio`, preemption only happens at `await` points. Registering `q` and copying `_history` with no `await` in between guarantees that **every event emitted before subscription is in `replay`, and every event emitted after is in `q`—zero dropped events and zero duplicates**, even when a second subscriber attaches mid-turn.

因为在单线程 `asyncio` 事件循环中，协程切换只发生在 `await` 点。在注册 `q` 与复制 `_history` 之间不经过任何 `await`，就能从物理上保证：**订阅前产生的事件 100% 在 `replay` 里，订阅后产生的事件 100% 进入队列 `q`——既不会漏掉一个事件，也不会重复投递一次**。

---

## 4. Runnable Example: Core Protocol & `StreamBus` Verification | 可运行示例：核心事件协议与 `StreamBus` 扇出回放自测

The script below (`minitutor_core_protocol.py`) implements the zero-dependency core protocol layer (`StreamEvent`, `UnifiedContext`, `BaseTool`, `TurnCapability`, and `StreamBus`) and verifies:
1. Ordered event emission with monotonic `seq` assignment (`1..N`) and automatic `STAGE_START` / `STAGE_END` bracketing;
2. Race-free late-subscriber history replay;
3. `ToolDefinition` OpenAI JSON Schema export (including mandatory `items` schema on `array` parameters required by strict providers) and `ToolResult` pause/terminate flags.

下面的脚本（`minitutor_core_protocol.py`）仅用 Python 标准库实现了协议层全部核心抽象，并验证：
1. 带单调递增 `seq`（`1..N`）与自动阶段括号（`STAGE_START` / `STAGE_END`）的事件流；
2. 晚到订阅者的无竞态历史回放；
3. `ToolDefinition` 的 OpenAI JSON Schema 导出（含严格校验所需的 `array.items`）与 `ToolResult` 控制位。

```bash
python3 minitutor_core_protocol.py
```

```python
# minitutor_core_protocol.py
import asyncio
from abc import ABC, abstractmethod
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from enum import Enum
import time
from typing import Any, AsyncIterator


class StreamEventType(str, Enum):
    STAGE_START = "stage_start"
    STAGE_END = "stage_end"
    THINKING = "thinking"
    CONTENT = "content"
    TOOL_CALL = "tool_call"
    TOOL_RESULT = "tool_result"
    PROGRESS = "progress"
    SOURCES = "sources"
    RESULT = "result"
    ERROR = "error"
    SESSION = "session"
    WAIT_FOR_INPUT = "wait_for_input"
    DONE = "done"


@dataclass
class StreamEvent:
    type: StreamEventType
    source: str = ""
    stage: str = ""
    content: str = ""
    metadata: dict[str, Any] = field(default_factory=dict)
    session_id: str = ""
    turn_id: str = ""
    seq: int = 0
    timestamp: float = field(default_factory=time.time)

    def to_dict(self) -> dict[str, Any]:
        return {
            "type": self.type.value,
            "source": self.source,
            "stage": self.stage,
            "content": self.content,
            "metadata": self.metadata,
            "session_id": self.session_id,
            "turn_id": self.turn_id,
            "seq": self.seq,
            "timestamp": self.timestamp,
        }


@dataclass
class UnifiedContext:
    session_id: str = ""
    user_message: str = ""
    conversation_history: list[dict[str, Any]] = field(default_factory=list)
    enabled_tools: list[str] | None = None          # None = default tools; [] = explicitly none
    allowed_builtin_tools: list[str] | None = None  # whitelist that only subtracts
    active_capability: str | None = None
    knowledge_bases: list[str] = field(default_factory=list)
    extension_state: dict[str, dict[str, Any]] = field(default_factory=dict)
    metadata: dict[str, Any] = field(default_factory=dict)

    def extension(self, namespace: str) -> dict[str, Any]:
        if not namespace.strip():
            raise ValueError("Extension namespace cannot be empty.")
        return self.extension_state.setdefault(namespace.strip(), {})


@dataclass
class ToolParameter:
    name: str
    type: str
    description: str = ""
    required: bool = True
    items: dict[str, Any] | None = None

    def to_schema(self) -> dict[str, Any]:
        s: dict[str, Any] = {"type": self.type, "description": self.description}
        if self.type == "array":
            s["items"] = self.items if self.items is not None else {"type": "string"}
        return s


@dataclass
class ToolDefinition:
    name: str
    description: str
    parameters: list[ToolParameter] = field(default_factory=list)

    def to_openai_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": {
                    "type": "object",
                    "properties": {p.name: p.to_schema() for p in self.parameters},
                    "required": [p.name for p in self.parameters if p.required],
                },
            },
        }


@dataclass
class ToolResult:
    content: str = ""
    sources: list[dict[str, Any]] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    success: bool = True
    terminate_turn: bool = False
    pause_for_user: dict[str, Any] | None = None


class BaseTool(ABC):
    @abstractmethod
    def get_definition(self) -> ToolDefinition: ...

    @abstractmethod
    async def execute(self, **kwargs: Any) -> ToolResult: ...


class StreamBus:
    """Per-turn async fan-out event channel with race-free history replay."""

    def __init__(self, *, assign_seq: bool = False) -> None:
        self._subscribers: list[asyncio.Queue[StreamEvent | None]] = []
        self._history: list[StreamEvent] = []
        self._closed = False
        self._assign_seq = assign_seq
        self._next_seq = 1

    async def emit(self, event: StreamEvent) -> None:
        if self._closed:
            return
        if self._assign_seq:
            event.seq = self._next_seq
            self._next_seq += 1
        self._history.append(event)
        for q in list(self._subscribers):
            await q.put(event)

    async def subscribe(self) -> AsyncIterator[StreamEvent]:
        q: asyncio.Queue[StreamEvent | None] = asyncio.Queue()
        self._subscribers.append(q)
        replay = list(self._history)  # synchronous snapshot before any await
        try:
            for ev in replay:
                yield ev
            if self._closed and q.empty():
                return
            while True:
                ev = await q.get()
                if ev is None:
                    break
                yield ev
        finally:
            if q in self._subscribers:
                self._subscribers.remove(q)

    async def close(self) -> None:
        self._closed = True
        for q in list(self._subscribers):
            q.put_nowait(None)

    @property
    def result_completion(self) -> bool | None:
        for ev in reversed(self._history):
            if ev.type == StreamEventType.RESULT:
                val = ev.metadata.get("completed")
                return val if isinstance(val, bool) else None
        return None

    @asynccontextmanager
    async def stage(self, name: str, *, source: str = ""):
        await self.emit(StreamEvent(StreamEventType.STAGE_START, source=source, stage=name))
        try:
            yield
        finally:
            await self.emit(StreamEvent(StreamEventType.STAGE_END, source=source, stage=name))

    async def content(self, text: str, *, source: str = "", stage: str = "") -> None:
        await self.emit(StreamEvent(StreamEventType.CONTENT, source=source, stage=stage, content=text))

    async def result(self, data: dict[str, Any], *, source: str = "") -> None:
        await self.emit(StreamEvent(StreamEventType.RESULT, source=source, metadata=data))


@dataclass
class CapabilityManifest:
    name: str
    description: str
    stages: list[str] = field(default_factory=list)


class TurnCapability(ABC):
    manifest: CapabilityManifest

    @abstractmethod
    async def run(self, context: UnifiedContext, stream: StreamBus) -> None: ...


class EchoCapability(TurnCapability):
    manifest = CapabilityManifest(name="echo", description="Stream words back", stages=["responding"])

    async def run(self, context: UnifiedContext, stream: StreamBus) -> None:
        async with stream.stage("responding", source=self.manifest.name):
            for word in context.user_message.split():
                await stream.content(word + " ", source=self.manifest.name, stage="responding")
            await stream.result({"response": context.user_message, "completed": True}, source=self.manifest.name)


async def main() -> None:
    # 1. Verify StreamBus sequence numbering & stage bracketing
    bus = StreamBus(assign_seq=True)
    ctx = UnifiedContext(user_message="hello mini tutor")

    async def producer() -> None:
        await EchoCapability().run(ctx, bus)
        await bus.close()

    task = asyncio.create_task(producer())
    events = [e async for e in bus.subscribe()]
    await task

    assert events[0].type == StreamEventType.STAGE_START and events[-1].type == StreamEventType.STAGE_END
    assert [e.seq for e in events] == list(range(1, len(events) + 1))
    assert "".join(e.content for e in events if e.type == StreamEventType.CONTENT).strip() == "hello mini tutor"
    assert bus.result_completion is True
    print("1. Live StreamBus verified: seqs =", [e.seq for e in events], "| completion =", bus.result_completion)

    # 2. Verify late subscriber receives full history replay
    late_events = [e.type.value async for e in bus.subscribe()]
    assert len(late_events) == len(events)
    print("2. Late subscriber history replay verified:", late_events)

    # 3. Verify ToolDefinition array schema & UnifiedContext extension isolation
    td = ToolDefinition("ask_user", "Ask clarifying questions", [ToolParameter("questions", "array", "List of questions")])
    schema = td.to_openai_schema()
    assert schema["function"]["parameters"]["properties"]["questions"]["items"] == {"type": "string"}
    ctx.extension("solve")["step"] = 1
    assert ctx.extension_state == {"solve": {"step": 1}}
    print("3. ToolDefinition schema & UnifiedContext extension namespace verified.")


if __name__ == "__main__":
    asyncio.run(main())
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why split plugins into `BaseTool` (Level 1) and `TurnCapability` (Level 2) instead of making everything a tool?"**  
   **“为什么要把插件拆成 `BaseTool`（第一层）和 `TurnCapability`（第二层），而不是把所有功能都写成 Tool？”**  
   *Hint: a tool is a single action called inside the LLM's loop; a capability (`deep_research`, `deep_question`) owns the entire user turn with multiple stages, custom UI progress cards, and deterministic post-processing.*  
   *提示：Tool 是模型在单轮循环内部按需调用的原子函数；而 Capability（如深度研究、智能出题）接管整个用户回合，拥有独立的多阶段生命周期、专属前端进度卡片与确定性后处理。*
2. **"How does `StreamBus.subscribe()` avoid losing or duplicating events when a subscriber attaches while the producer is actively emitting?"**  
   **“当生产者正在高频发射事件时，新挂载的订阅者如何保证既不丢事件也不重复收到事件？”**  
   *Hint: append the subscriber's `asyncio.Queue` to `_subscribers` and copy `list(self._history)` synchronously before the first `yield`/`await`; single-threaded cooperative scheduling guarantees a clean cut.*  
   *提示：在第一次 `yield`/`await` 之前的同一个同步代码块内将队列加入 `_subscribers` 并拷贝 `list(self._history)`；利用单线程协程在非 `await` 处不会切换的特性实现零缝隙切分。*
3. **"Why put `pause_for_user` and `terminate_turn` on `ToolResult` instead of checking `if tool_name == 'ask_user'` inside the agent loop?"**  
   **“为什么把 `pause_for_user` 和 `terminate_turn` 放在 `ToolResult` 上，而不是在 Agent 循环里判断 `if tool_name == 'ask_user'`？”**  
   *Hint: it keeps the loop closed for modification and open for extension—any custom or plugin tool can pause for user input or finish the turn without touching the loop engine.*  
   *提示：遵循开闭原则（对修改封闭、对扩展开放）——任何新增的自定义或插件工具只需返回对应控制位即可触发同回合暂停或终止，无需修改核心循环代码。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain the six layers of MiniTutor/DeepTutor and the boundary between `BaseTool` and `TurnCapability`.  
      我能讲清 MiniTutor/DeepTutor 的六层架构以及 `BaseTool` 与 `TurnCapability` 的职责边界。
- [ ] I understand why `enabled_tools=None` and `enabled_tools=[]` must remain distinct on `UnifiedContext`.  
      我理解为什么 `UnifiedContext` 上必须严格区分 `enabled_tools=None` 与 `enabled_tools=[]`。
- [ ] I ran `minitutor_core_protocol.py` and verified monotonic `seq` numbering, late-subscriber replay, and `ToolDefinition` schema generation.  
      我运行了 `minitutor_core_protocol.py`，验证了单调序号分配、晚到订阅者回放与工具 Schema 生成。

## 📚 References | 参考资料

1. HKUDS — *DeepTutor repository (`HKUDS/DeepTutor`, Apache-2.0)*. <https://github.com/HKUDS/DeepTutor>  
   香港大学数据智能实验室 DeepTutor 官方开源仓库。
2. HKUDS — *DeepTutor: Towards Agentic Personalized Tutoring* (arXiv:2604.26962). <https://arxiv.org/abs/2604.26962>  
   DeepTutor 论文。
