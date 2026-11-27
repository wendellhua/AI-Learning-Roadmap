# OpenAI Agents SDK (1): Architecture, Model Adapter & Dynamic Prompts | OpenAI Agents SDK 拆解（一）：架构选型、多模型适配层与动态提示词组装

> **First-Principles Insight | 第一性原理洞察**  
> Installing a framework proves your environment works; building a minimal clone of its control loop proves you understand **the seven invariants every agent runtime must uphold**. The OpenAI Agents SDK (`openai/openai-agents-python`) compresses a text agent into just a few primitives—`Agent`, `Runner`, `Tool`, `Handoff`, `Guardrail`, `Session`, and `MCPServer`—making it the cleanest blueprint for dissecting how a production loop really works under the hood.  
> 跑通一个框架的 Hello World 只能证明环境没问题；亲手复现一遍它的控制循环，才能真正掌握**任何 Agent 运行时都必须维护的七条底层不变量**。OpenAI Agents SDK（`openai/openai-agents-python`）将文本智能体收敛为极少数核心原语——`Agent`、`Runner`、`Tool`、`Handoff`、`Guardrail`、`Session` 与 `MCPServer`——是拆解生产级 Agent 循环内部机制最清晰的蓝本。

---

## 1. Why Dissect OpenAI Agents SDK? Seven Runtime Invariants | 为什么拆解 OpenAI Agents SDK：七条运行时不变量

 Compared with heavier graph or platform frameworks, `openai-agents-python` keeps its core loop in a single readable path (`src/agents/run.py`). Across this three-part series, we build a self-contained clone (`mini_oagents`) that enforces seven invariants often hidden by frameworks:

相比重型图编排或平台型框架，`openai-agents-python` 将主循环保持在清晰可读的单一路径（`src/agents/run.py`）上。在本系列三篇文章中，我们将从零手写一个精简但完整的内核（`mini_oagents`），显式处理常被框架隐藏的七条运行不变量：

```mermaid
graph LR
    I["1. System prompt rebuilt per turn<br/>系统提示词每轮重建，绝不写入 Session"] --> M["2. Model Adapter<br/>统一收拢为 ModelResponse(text, tool_calls)"]
    M --> T["3. Tool args = JSON str<br/>工具异常转为 role=tool 文本供自愈"]
    T --> H["4. Handoff swaps prompt & tools<br/>交接替换角色与工具，保留对话历史"]
    H --> S["5. Safe Session Compaction<br/>截断与摘要绝不拆散 assistant/tool 配对"]
```

| Invariant | Source Location in Official SDK | Why Violating It Breaks Production |
| :--- | :--- | :--- |
| **1. System prompt is transient**<br>系统提示词每轮重建 | `src/agents/agent.py` (`instructions`) | Saving system prompts into `Session` makes handoffs and dynamic context updates impossible.<br>把系统提示词存进会话库，会导致专家交接（Handoff）与动态上下文更新失效。 |
| **2. Sent history $\ne$ saved items**<br>送模历史与入库增量分离 | `src/agents/run.py` (`session_input_callback`) | Trimming the window sent to the model must not duplicate or overwrite stored history.<br>裁剪发给模型的窗口时，绝不能把旧历史重复写回数据库。 |
| **3. Tool arguments arrive as raw JSON text**<br>工具参数原始形态是 JSON 字符串 | `src/agents/tool.py` | Models can emit truncated JSON; parsing must happen inside a try/catch that returns a `role="tool"` error message.<br>模型可能输出半截 JSON；解析必须包裹在异常捕获中，并转化为 `role="tool"` 错误消息交回模型修正。 |
| **4. Specific `tool_choice` must reset**<br>指定工具名后必须自动复位 | `src/agents/run.py` (`reset_tool_choice`) | Forcing `tool_choice="get_weather"` without resetting to `"auto"` after turn 1 causes an infinite loop.<br>强制调用具体工具后若不复位为 `"auto"`，模型会在每一轮死循环调用同一个工具。 |
| **5. MCP display name $\ne$ server tool name**<br>MCP 展示名与服务端原名分离 | `src/agents/mcp/server.py` | Prefixing (`server__search`) prevents collisions in the model's tool list, but `call_tool` must send the unprefixed name.<br>添加服务前缀（`server__search`）可防重名冲突，但向服务端发起 `call_tool` 时必须还原为原始工具名。 |
| **6. Handoff replaces instructions & tools in-place**<br>交接原地替换指令与工具集 | `src/agents/handoffs.py` | Appending a new role prompt after the old one leaves two conflicting personas active at once.<br>在旧系统提示词后追加新角色会让两个人设同时生效、互相打架。 |
| **7. Truncation must keep tool pairs intact**<br>截断与压缩不得留下孤儿 `tool` 消息 | `src/agents/memory/` | Cutting between an `assistant(tool_calls)` message and its `tool` response triggers an immediate HTTP 400.<br>切在 `assistant(tool_calls)` 与其 `tool` 结果之间会导致接口直接报 400 错误。 |

---

## 2. Model Adapter Skeleton: Decoupling the Runner from Vendors | 模型适配层：将循环引擎与厂商协议解耦

The `Runner` loop should never touch raw OpenAI/DeepSeek SDK response objects. Instead, every model adapter normalizes its output into two dataclasses—`ToolCall` and `ModelResponse`:

`Runner` 主循环绝不应直接依赖某家厂商 SDK 的原始响应对象。模型适配层将所有返回统一归一化为两个数据类——`ToolCall` 与 `ModelResponse`：

1. **`as_assistant_message()` preserves `tool_call_id`:** When `tool_calls` are present, `content` may be `None`, and each call carries its unique `id` so the subsequent `role="tool"` message can reference it.  
   **`as_assistant_message()` 严格保留 `tool_call_id`：** 当存在工具调用时，`content` 可为 `None`，每个调用携带唯一 `id` 以便后续 `role="tool"` 消息精确回填。
2. **`_api_tool_choice()` normalizes forced function names:** In Chat Completions, `"auto"`, `"none"`, and `"required"` are strings, whereas forcing a specific function requires `{"type": "function", "function": {"name": name}}`.  
   **`_api_tool_choice()` 统一转换指定工具名格式：** 在 Chat Completions 协议中，`"auto"`、`"none"`、`"required"` 是字符串，而指定具体函数名则必须转换为字典结构 `{"type": "function", "function": {"name": name}}`。
3. **`ScriptedModel` enables zero-cost deterministic tests:** It snapshots `list(messages)` at the exact moment of each call (before the runner appends the reply) and returns scripted `ModelResponse` steps.  
   **`ScriptedModel` 支撑零成本确定性单测：** 在每次调用的瞬间对 `list(messages)` 做浅拷贝快照（防止被后续追加污染），并按预设剧本返回 `ModelResponse`。

---

## 3. Prompt Assembly: Static vs. Dynamic `instructions(context, agent)` | 提示词组装：静态字符串与动态上下文函数

In the OpenAI Agents SDK, `Agent.instructions` can be either a plain `str` or a callable `(context, agent) -> str`. Keep four types of text strictly separated:

在 OpenAI Agents SDK 中，`Agent.instructions` 既可以是静态字符串，也可以是接收 `(context, agent)` 的动态函数。务必将以下四类文本严格归位：

| Text Category | Where It Lives | Why |
| :--- | :--- | :--- |
| **Role, boundaries, decision order**<br>角色、边界与决策顺序 | `Agent.instructions` (rebuilt into `messages[0]` every turn).<br>放在 `Agent.instructions`，每轮重建为 `messages[0]`。 | Defines *who the current agent is*; replaced wholesale upon handoff.<br>定义“当前是谁”，在专家交接时整段替换。 |
| **Caller identity, permissions, live state**<br>调用方身份、权限与实时结构化状态 | Read from `context` inside `instructions(context, agent)`.<br>在动态指令函数中从 `context` 读取。 | Keeps mutable facts out of hard-coded strings without regex-scraping chat history.<br>避免把易变事实写死，也无需用正则从聊天记录里捞状态。 |
| **How to call a tool & its argument rules**<br>工具触发条件与参数说明 | Function docstring and JSON Schema.<br>放在工具函数的文档字符串与参数 Schema 中。 | Sent via the API `tools` field; duplicating it in the system prompt wastes tokens.<br>通过 API 的 `tools` 字段独立发送，在系统提示词里重复写一份纯属浪费。 |
| **What was said in earlier turns**<br>过往轮次的对话内容 | `Session` (`user` / `assistant` / `tool` messages).<br>存放在 `Session` 的对话消息中。 | Conversation history is data, not system instructions.<br>对话历史是数据记录，不是系统指令。 |

---

## 4. Runnable Example: Model Adapter, `ScriptedModel` & Dynamic Prompt Verification | 可运行示例：模型适配层、脚本替身模型与动态提示词自测

The script below is the self-contained foundation of `mini_oagents` (Part 1 of 3) and runs with zero external dependencies.

下面的脚本是 `mini_oagents` 的第一部分核心实现（零外部依赖，Python 标准库直接运行），完成模型返回结构、指定工具名转换、快照替身模型与动态提示词组装的完整断言验证。

```bash
python3 mini_oagents_part1.py
```

```python
# mini_oagents_part1.py
import asyncio
from collections.abc import Callable
from dataclasses import dataclass, field


@dataclass
class ToolCall:
    id: str
    name: str
    arguments: str  # raw JSON string from the model / 模型返回的原始 JSON 字符串


@dataclass
class ModelResponse:
    text: str
    tool_calls: list[ToolCall] = field(default_factory=list)

    def as_assistant_message(self) -> dict:
        msg: dict = {"role": "assistant", "content": self.text or None}
        if self.tool_calls:
            msg["tool_calls"] = [
                {
                    "id": c.id,
                    "type": "function",
                    "function": {"name": c.name, "arguments": c.arguments},
                }
                for c in self.tool_calls
            ]
        return msg


def normalize_api_tool_choice(tool_choice: str | None) -> str | dict | None:
    if tool_choice is None or tool_choice in {"auto", "none", "required"}:
        return tool_choice
    return {"type": "function", "function": {"name": tool_choice}}


class ScriptedModel:
    """Deterministic stand-in model that snapshots inputs and replays scripted steps."""

    def __init__(self, steps: list[ModelResponse]) -> None:
        self.steps = steps
        self.calls = 0
        self.last_messages: list[dict] | None = None
        self.last_tools: list[dict] | None = None
        self.last_tool_choice: str | dict | None = None

    async def complete(self, messages: list[dict], tools: list[dict] | None = None, tool_choice: str | None = None) -> ModelResponse:
        if self.calls >= len(self.steps):
            raise RuntimeError("ScriptedModel steps exhausted.")
        self.last_messages = list(messages)  # snapshot before runner mutates the list / 在Runner追加消息前拍快照
        self.last_tools = list(tools) if tools is not None else None
        self.last_tool_choice = normalize_api_tool_choice(tool_choice)
        step = self.steps[self.calls]
        self.calls += 1
        return step


Instruction = str | Callable


@dataclass
class Agent:
    name: str
    instructions: Instruction = "You are a helpful assistant."
    tools: list = field(default_factory=list)
    tool_choice: str = "auto"
    tool_use_behavior: str = "run_llm_again"


def build_instructions(agent: Agent, context: object) -> str:
    raw = agent.instructions(context, agent) if callable(agent.instructions) else agent.instructions
    if not isinstance(raw, str):
        raise TypeError("Dynamic instructions must return a str.")
    text = raw.strip()
    if not text:
        raise ValueError("System instructions cannot be empty.")
    return text


@dataclass
class StudyContext:
    learner: str
    facts: list[str] = field(default_factory=list)


def tutor_instructions(ctx: StudyContext, agent: Agent) -> str:
    known = "; ".join(ctx.facts) if ctx.facts else "none yet"
    return f"You are {agent.name}. Learner: {ctx.learner}. Known facts: {known}."


async def main() -> None:
    # 1. Verify ModelResponse & specific tool_choice normalization
    model = ScriptedModel([ModelResponse("", [ToolCall("call_1", "get_weather", '{"city":"Shenzhen"}')])])
    resp = await model.complete(
        [{"role": "system", "content": "Weather bot"}, {"role": "user", "content": "Shenzhen?"}],
        tools=[{"type": "function"}],
        tool_choice="get_weather",
    )
    assistant_msg = resp.as_assistant_message()
    assert assistant_msg["tool_calls"][0]["id"] == "call_1"
    assert model.last_tool_choice == {"type": "function", "function": {"name": "get_weather"}}
    print("1. ModelResponse & tool_choice normalization verified:", model.last_tool_choice)

    # 2. Verify static & dynamic instructions
    ctx = StudyContext(learner="Alex", facts=["MCP decouples tools from hosts"])
    tutor = Agent(name="ArchTutor", instructions=tutor_instructions)
    prompt = build_instructions(tutor, ctx)
    assert "ArchTutor" in prompt and "Alex" in prompt and "MCP decouples tools" in prompt
    print("2. Dynamic instructions verified:", prompt)

    # 3. Verify empty instructions guard
    bad_agent = Agent(name="Empty", instructions=lambda c, a: "   ")
    try:
        build_instructions(bad_agent, ctx)
    except ValueError as exc:
        print("3. Empty prompt guard triggered as expected:", exc)


if __name__ == "__main__":
    asyncio.run(main())
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why shouldn't the `system` message be saved inside the persistent `Session` store?"**  
   **“为什么不应该把 `system` 系统消息保存进持久化的 `Session` 会话存储里？”**  
   *Hint: the system prompt belongs to the active `Agent` and may depend on live runtime context (`instructions(context, agent)`); when a handoff switches agents or context facts update, `messages[0]` must be rebuilt fresh.*  
   *提示：系统提示词属于当前激活的 `Agent` 且可能依赖实时上下文；一旦发生专家交接（Handoff）或上下文事实更新，`messages[0]` 必须重新生成。*
2. **"How do you force a specific tool on turn 1 in an OpenAI-compatible API without causing an infinite loop on turn 2?"**  
   **“在 OpenAI 兼容接口中，如何强制第 1 轮调用指定工具，同时避免第 2 轮陷入死循环？”**  
   *Hint: convert the tool name to `{"type": "function", "function": {"name": ...}}` for turn 1, and reset `tool_choice` to `"auto"` immediately after the first tool round finishes.*  
   *提示：第 1 轮将工具名转换为 `{"type": "function", "function": {"name": ...}}`，并在首轮工具执行完毕后立即把 `tool_choice` 复位为 `"auto"`。*
3. **"Why does `ScriptedModel.complete` copy `list(messages)` before returning?"**  
   **“为什么 `ScriptedModel.complete` 在返回前要先对 `list(messages)` 做一次拷贝？”**  
   *Hint: the runner mutates the same `messages` list in-place by appending assistant and tool messages after `complete()` returns; without a copy, test assertions on `last_messages` would see post-call mutations.*  
   *提示：`Runner` 在 `complete()` 返回后会原地向同一个 `messages` 列表追加 assistant 和 tool 消息；如果不拷贝，单测在断言“当时发给模型的消息”时就会看到被事后篡改的列表。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can list the seven runtime invariants of the OpenAI Agents SDK control loop.  
      我能列出 OpenAI Agents SDK 控制循环的七条运行时不变量。
- [ ] I know how `ToolCall` and `ModelResponse` decouple the runner from vendor-specific SDK payloads.  
      我理解 `ToolCall` 与 `ModelResponse` 如何将主循环与具体厂商的返回格式解耦。
- [ ] I ran `mini_oagents_part1.py` and verified `tool_choice` normalization, dynamic prompt assembly, and empty-prompt rejection.  
      我运行了 `mini_oagents_part1.py`，验证了指定工具格式转换、动态提示词组装与空提示词拦截。

## 📚 References | 参考资料

1. OpenAI — *OpenAI Agents SDK Python repository (`openai/openai-agents-python`)*. <https://github.com/openai/openai-agents-python>  
   OpenAI Agents SDK 官方开源仓库。
2. OpenAI — *OpenAI Agents SDK documentation*. <https://openai.github.io/openai-agents-python/>  
   OpenAI Agents SDK 官方文档。
