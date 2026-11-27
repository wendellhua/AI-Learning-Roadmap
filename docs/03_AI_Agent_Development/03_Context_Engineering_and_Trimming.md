# Context Engineering: Messages, Dynamic Prompts & Trimming | 上下文工程：消息管理、动态提示词与上下文裁剪

> **First-Principles Insight | 第一性原理洞察**  
> For an agent, **the message list is its working memory**, and the system prompt is the lens through which it reads that memory. Context engineering means deciding, on every model call, *what goes into the window and in what order*. Two mistakes break production agents: cutting the history in a way that violates the tool-call protocol, and putting changing text at the start of the prompt so that the provider's prefix cache never hits.  
> 对 Agent 而言，**消息列表就是它的工作记忆**，而系统提示词是它解读这份记忆的透镜。上下文工程就是在每一次模型调用前决定：*哪些内容放进窗口、以什么顺序排列*。有两类错误最容易让生产 Agent 出问题：裁剪历史时破坏了工具调用协议，以及把经常变化的内容放在提示词开头，导致厂商的前缀缓存永远无法命中。

---

## 1. The Message Types | 消息类型

| Class | Role | Key Fields |
| :--- | :--- | :--- |
| **SystemMessage** | `system` | Identity, rules, and guardrails; normally first.<br>身份、规则与护栏，通常放在最前面。 |
| **HumanMessage** | `user` | What the user said.<br>用户输入。 |
| **AIMessage** | `assistant` | Text plus `tool_calls` and `usage_metadata`.<br>文本内容，以及工具调用请求和 Token 用量。 |
| **ToolMessage** | `tool` | A tool result; must carry the `tool_call_id` of the request it answers.<br>工具结果，必须带上所回应请求的 `tool_call_id`。 |
| **RemoveMessage** | control only | Tells LangGraph to delete a message by `id`; never sent to the model.<br>指示 LangGraph 按 `id` 删除消息，不会发给模型。 |

In LangGraph state, messages are declared as `Annotated[list[AnyMessage], add_messages]`. The `add_messages` reducer **appends** new messages, **replaces** a message whose `id` already exists, and **deletes** messages referenced by `RemoveMessage`.

在 LangGraph 状态中，消息字段声明为 `Annotated[list[AnyMessage], add_messages]`。`add_messages` 归约器会**追加**新消息，**替换** `id` 已存在的消息，并**删除** `RemoveMessage` 指向的消息。

---

## 2. The Tool-Call Protocol and Safe Trimming | 工具调用协议与安全裁剪

### 2.1 Why `messages[-6:]` Breaks | 为什么 `messages[-6:]` 会出错

Every function-calling API enforces this sequence:

所有支持函数调用的 API 都强制要求以下顺序：

```mermaid
graph LR
    S["System (optional)<br/>系统消息（可选）"] --> H["Human<br/>用户消息"]
    H --> A["AI with tool_calls [c1, c2]<br/>带工具调用的 AI 消息"]
    A --> T1["Tool (c1)"]
    T1 --> T2["Tool (c2)"]
    T2 --> F["AI final answer<br/>AI 最终回复"]
```

A plain slice can cut between an `AIMessage` with `tool_calls` and its `ToolMessage`s, or drop the system prompt. The result:

简单切片可能恰好切在带 `tool_calls` 的 `AIMessage` 与其 `ToolMessage` 之间，或者把系统提示词切掉。后果是：

1. **Orphan tool messages.** A `ToolMessage` without its preceding request makes the API reject the call with HTTP 400.  
   **孤儿工具消息。** 没有对应请求的 `ToolMessage` 会让 API 直接返回 400 错误。
2. **Lost rules.** Dropping the system message removes the agent's role and guardrails.  
   **规则丢失。** 切掉系统消息会让 Agent 丢失角色设定与护栏。
3. **Wrong first message.** Some providers require the first non-system message to be from the user.  
   **首条消息类型错误。** 部分厂商要求除系统消息外的第一条必须是用户消息。

### 2.2 Protocol-Aware Trimming | 协议感知的裁剪

`trim_messages` understands these rules:

`trim_messages` 理解这些规则：

- `include_system=True` always keeps the system message.  
  `include_system=True` 始终保留系统消息。
- `start_on="human"` guarantees the kept window starts with a user message, so no orphan tool messages remain.  
  `start_on="human"` 保证保留的窗口从用户消息开始，不会留下孤儿工具消息。
- `strategy="last"` keeps the newest messages within the budget; `token_counter` can count messages (`len`) or tokens (`count_tokens_approximately` or the model itself).  
  `strategy="last"` 在预算内保留最新消息；`token_counter` 可以按条数（`len`）或按 Token（`count_tokens_approximately` 或模型本身）计算。

### 2.3 Transient Trim vs. Persistent Removal | 瞬时裁剪与持久删除

| Strategy | How | Stored history changes? | Use When |
| :--- | :--- | :--- | :--- |
| **Transient trim**<br>瞬时裁剪 | Trim only the list sent to the model (in a node or middleware).<br>只裁剪发给模型的列表（在节点或中间件中）。 | No; the checkpoint keeps the full history.<br>不变，检查点保留完整历史。 | Most apps: the UI shows full history, the model sees a window.<br>大多数应用：界面展示完整历史，模型只看窗口内容。 |
| **Persistent removal / summary**<br>持久删除或摘要 | Return `RemoveMessage`s, or use `SummarizationMiddleware` to replace old turns with a summary.<br>返回 `RemoveMessage`，或用摘要中间件把旧对话替换为摘要。 | Yes; old messages leave the state.<br>会改变，旧消息离开状态。 | Very long-running threads where checkpoint size matters.<br>超长会话，需要控制检查点体积。 |

---

## 3. Dynamic Prompts and Prefix Caching | 动态提示词与前缀缓存

### 3.1 Why the Prompt Must Change per Request | 为什么提示词需要按请求变化

A production system prompt depends on **who** is asking (runtime context: role, tenant), **where** the conversation is (state: number of turns, flags), and **what we remember** (store: preferences from earlier sessions). In LangChain 1.x, `@dynamic_prompt` builds the system prompt right before each model call from `request.runtime.context`, `request.state`, and `request.runtime.store`. The generated prompt is not written back into the message history.

生产级系统提示词取决于**谁**在提问（运行时上下文：角色、租户）、对话**进行到哪里**（状态：轮数、标记），以及**我们记得什么**（存储：以往会话中的偏好）。在 LangChain 1.x 中，`@dynamic_prompt` 会在每次调用模型前，根据 `request.runtime.context`、`request.state` 与 `request.runtime.store` 组装系统提示词；生成的提示词不会写回消息历史。

### 3.2 Static Prefix, Dynamic Suffix | 静态前缀，动态后缀

Providers such as DeepSeek, OpenAI, and Anthropic reuse cached computation for an identical prompt prefix, billing it at a large discount and cutting first-token latency. Because each token's cached state depends on every token before it, **any change near the start invalidates everything after it**.

DeepSeek、OpenAI、Anthropic 等厂商会对完全相同的提示词前缀复用缓存的计算结果，按大幅折扣计费，并降低首字延迟。由于每个 Token 的缓存状态依赖于它之前的所有 Token，**开头附近的任何变化都会让其后的缓存全部失效**。

```text
❌ Changing text first (cache never hits) / 变化内容在前（缓存永不命中）:
"Current time: 2026-11-26 19:15:23. User: u_8891.\n<2,000 words of fixed rules>"

✅ Fixed text first, changing text last (prefix reused) / 固定内容在前、变化内容在后（前缀可复用）:
"<2,000 words of fixed rules>\n---\nUser: u_8891 | Preference: concise code"
```

1. Put role, rules, output format, and fixed examples at the top, unchanged byte for byte.  
   把角色、规则、输出格式和固定示例放在最前面，并保持逐字节不变。
2. Append user identity, retrieved memories, and turn-specific instructions at the end.  
   把用户身份、检索到的记忆和本轮特定指令追加在末尾。
3. Avoid second-level timestamps unless truly needed; a date is usually enough.  
   除非确有必要，不要注入精确到秒的时间戳，通常日期就足够了。

---

## 4. Runnable Example | 可运行示例

```bash
uv init context-demo --python 3.12 && cd context-demo
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" python-dotenv
# .env: LLM_API_KEY, LLM_BASE_URL, LLM_MODEL
```

```python
# context_engineering.py
import asyncio
import os
from dataclasses import dataclass

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.agents.middleware import ModelRequest, dynamic_prompt
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage, trim_messages
from langchain_openai import ChatOpenAI
from langgraph.store.memory import InMemoryStore

load_dotenv()

HISTORY = [
    SystemMessage("You are a concise banking assistant.", id="sys"),
    HumanMessage("I'm Wang Ming. What's the balance of ACC-888?", id="h1"),
    AIMessage("", tool_calls=[{"name": "get_balance", "args": {"account": "ACC-888"}, "id": "call_1"}], id="a1"),
    ToolMessage("Balance: 125,000.00", tool_call_id="call_1", id="t1"),
    AIMessage("Wang Ming, ACC-888 has 125,000.00.", id="a2"),
    HumanMessage("If I transfer 25,000, how much is left? Use my name.", id="h2"),
]


def show(title: str, msgs) -> None:
    print(title)
    for m in msgs:
        print(f"  {m.type:<6} id={m.id}")


def part_a_trimming() -> None:
    show("❌ naive slice HISTORY[-4:] (no system message, starts with a tool call):", HISTORY[-4:])
    safe = trim_messages(HISTORY, max_tokens=3, token_counter=len, strategy="last",
                         include_system=True, start_on="human")
    show("✅ trim_messages (system kept, window starts on a human message):", safe)


STATIC_PREFIX = """You are a Python mentor.
Rules:
1. Start with a one-sentence definition, then explain the mechanism.
2. Code must use Python 3.12 type hints.
3. Never invent APIs."""


@dataclass
class UserContext:
    user_id: str
    name: str
    level: str  # "beginner" or "expert"


@dynamic_prompt
def adaptive_prompt(request: ModelRequest) -> str:
    ctx: UserContext = request.runtime.context
    pref = "none"
    if request.runtime.store and (item := request.runtime.store.get(("prefs",), ctx.user_id)):
        pref = item.value["style"]
    depth = "Use everyday analogies." if ctx.level == "beginner" else "Go straight to internals and complexity."
    length = "Keep it under 80 words." if len(request.messages) > 4 else "Keep it under 150 words."
    # fixed prefix first, changing suffix last / 固定前缀在前，动态后缀在后
    return f"{STATIC_PREFIX}\n---\nUser: {ctx.name}\nDepth: {depth}\nPreference: {pref}\nLength: {length}"


async def part_b_dynamic_prompt() -> None:
    store = InMemoryStore()
    store.put(("prefs",), "u1", {"style": "compare with ordering coffee"})
    store.put(("prefs",), "u2", {"style": "compare Rust and CPython internals"})

    model = ChatOpenAI(model=os.environ["LLM_MODEL"], api_key=os.environ["LLM_API_KEY"],
                       base_url=os.environ["LLM_BASE_URL"], temperature=0.2)
    agent = create_agent(model=model, tools=[], middleware=[adaptive_prompt],
                         context_schema=UserContext, store=store)

    question = {"messages": [{"role": "user", "content": "What is an event loop?"}]}
    for ctx in (UserContext("u1", "Lin", "beginner"), UserContext("u2", "Zhang", "expert")):
        result = await agent.ainvoke(question, context=ctx)
        print(f"\n--- answer for {ctx.name} ({ctx.level}) ---\n{result['messages'][-1].content}")


if __name__ == "__main__":
    part_a_trimming()                 # runs offline / 无需 API 即可运行
    asyncio.run(part_b_dynamic_prompt())
```

```bash
uv run context_engineering.py
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why does `messages[-10:]` cause HTTP 400 errors in tool-using agents?"**  
   **“为什么在使用工具的 Agent 中，`messages[-10:]` 会导致 400 错误？”**  
   *Hint: it can leave a ToolMessage without its AIMessage tool call, or drop the system message.*  
   *提示：可能留下没有对应 AI 工具调用的 ToolMessage，或者丢掉系统消息。*
2. **"How would you keep full chat history for the UI but a small window for the model?"**  
   **“如何让界面保留完整历史，而模型只看到一个小窗口？”**  
   *Hint: transient trimming in a node or middleware; the checkpoint still stores everything.*  
   *提示：在节点或中间件中做瞬时裁剪，检查点仍保存全部内容。*
3. **"Your prompt-cache hit rate is near zero. What do you check first?"**  
   **“提示词缓存命中率几乎为零，你首先检查什么？”**  
   *Hint: changing content (timestamps, user IDs, retrieved text) placed before the fixed rules.*  
   *提示：是否把变化的内容（时间戳、用户 ID、检索文本）放在了固定规则之前。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can describe how `add_messages` appends, replaces, and deletes.  
      我能描述 `add_messages` 如何追加、替换和删除消息。
- [ ] I can explain the tool-call protocol and why slicing breaks it.  
      我能解释工具调用协议，以及为什么切片会破坏它。
- [ ] I can write a `@dynamic_prompt` that reads context, state, and store.  
      我能写出读取上下文、状态与存储的 `@dynamic_prompt`。
- [ ] I ran `context_engineering.py` and compared the slice with the trimmed window.  
      我运行了 `context_engineering.py`，并对比了切片与安全裁剪的结果。

## 📚 References | 参考资料

1. Anthropic — *Effective context engineering for AI agents*. <https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents>
   上下文选取、压缩与裁剪的官方实践总结。
2. Anthropic — *Prompt caching*. <https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching>
   前缀缓存的工作方式与成本影响。
3. LangChain — *Short-term memory*. <https://docs.langchain.com/oss/python/langchain/short-term-memory>
   消息裁剪、摘要与删除的官方做法。
