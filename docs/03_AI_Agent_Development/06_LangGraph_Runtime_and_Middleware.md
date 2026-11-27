# LangGraph Runtime (Context, State, Store) & Middleware | 运行时三剑客与中间件洋葱模型

> **First-Principles Insight | 第一性原理洞察**  
> Every piece of data an agent touches belongs to one of three lifetimes: **per request** (who is calling, which credentials), **per thread** (what has happened in this conversation), or **across threads** (what we know about this user forever). LangGraph gives each lifetime its own container—**Context, State, Store**—and **middleware** lets you intercept the agent loop at fixed points to enforce rules without redrawing the graph.  
> Agent 接触到的每一份数据都属于三种生命周期之一：**单次请求**（谁在调用、用什么凭证）、**单个会话**（这次对话里发生了什么）、**跨会话**（我们永久知道的关于这个用户的信息）。LangGraph 为每种生命周期提供了独立的容器——**Context、State、Store**；而**中间件**让你在 Agent 循环的固定位置进行拦截，无需重画图就能强制执行规则。

---

## 1. Context, State, Store | 运行时三剑客

| | Context (`runtime.context`) | State (`state` / `runtime.state`) | Store (`runtime.store`) |
| :--- | :--- | :--- | :--- |
| **Lifetime**<br>生命周期 | One run (`invoke` / `stream`).<br>单次运行。 | One `thread_id`, across turns.<br>单个会话，跨多轮保留。 | Across all threads.<br>跨所有会话。 |
| **Mutability**<br>可变性 | Read-only during the run.<br>运行期间只读。 | Updated by nodes, middleware, and tools.<br>由节点、中间件与工具更新。 | Read and written explicitly.<br>显式读写。 |
| **Checkpointed?**<br>是否写入检查点 | No.<br>否。 | Yes, after every step.<br>是，每一步之后写入。 | Stored separately.<br>单独存储。 |
| **Non-serializable objects?**<br>可放不可序列化对象？ | Yes (HTTP clients, DB pools, tokens).<br>可以（HTTP 客户端、连接池、令牌）。 | No.<br>不可以。 | No; values must be JSON.<br>不可以，值必须是 JSON。 |
| **Declared with**<br>声明方式 | `context_schema=MyDataclass` | `state_schema=MyAgentState` | namespace tuple + JSON dict |
| **Examples**<br>示例 | `user_id`, `tenant_id`, quota, `env="prod"` | messages, current step, quota used this thread<br>消息、当前步骤、本会话已用配额 | preferences, past cases, team rules<br>偏好、历史案例、团队规则 |

**Two questions decide where data goes | 用两个问题决定数据放在哪里**

1. Is it known by the caller **before** the run starts (identity, credentials, clients)? → **Context**.  
   它是否在运行开始**之前**就由调用方确定（身份、凭证、客户端）？→ 放进 **Context**。
2. Should it survive when the user opens a **new chat**? Yes → **Store**; no → **State**.  
   用户**新开会话**时它还需要保留吗？需要 → **Store**；不需要 → **State**。

### 1.1 Reaching the Runtime | 如何访问运行时

- In LangGraph nodes and middleware hooks, add `runtime: Runtime[MyContext]`.  
  在 LangGraph 节点与中间件钩子中，添加参数 `runtime: Runtime[MyContext]`。
- In tools, add `runtime: ToolRuntime[MyContext]`, which also exposes `state`, `tool_call_id`, and `stream_writer`.  
  在工具中，添加参数 `runtime: ToolRuntime[MyContext]`，它还额外提供 `state`、`tool_call_id` 与 `stream_writer`。
- `runtime.stream_writer({...})` emits custom progress events, received by clients that stream with `stream_mode="custom"`.  
  `runtime.stream_writer({...})` 可发出自定义进度事件，客户端使用 `stream_mode="custom"` 即可接收。

---

## 2. Middleware: Six Hooks and the Onion | 中间件：六个钩子与洋葱模型

```mermaid
graph TD
    BA["before_agent<br/>运行开始前"] --> BM["before_model<br/>每次调用模型前"]
    BM --> WM["wrap_model_call (onion)<br/>包裹模型调用（洋葱）"]
    WM --> AM["after_model<br/>模型返回后"]
    AM -->|"tool_calls"| WT["wrap_tool_call (onion, per tool)<br/>包裹每次工具调用"]
    WT --> BM
    AM -->|"no tool_calls 无工具调用"| AA["after_agent<br/>运行结束前"]
```

| | Node-style hooks<br>节点式钩子 | Wrap-style hooks<br>包裹式钩子 |
| :--- | :--- | :--- |
| **Hooks** | `@before_agent`, `@before_model`, `@after_model`, `@after_agent` | `@wrap_model_call`, `@wrap_tool_call` |
| **Signature**<br>签名 | `(state, runtime) -> dict \| None` | `(request, handler) -> response` |
| **Order**<br>执行顺序 | Run one after another in list order.<br>按列表顺序依次执行。 | Nested: the first middleware is the outermost layer.<br>嵌套执行：列表第一个在最外层。 |
| **Control**<br>控制能力 | Return updates, or jump with `@hook_config(can_jump_to=["end"])`.<br>返回状态更新，或通过跳转配置提前结束。 | Call `handler` zero times (cache/short-circuit), once, or several times (retry).<br>调用 `handler` 零次（缓存/短路）、一次或多次（重试）。 |
| **Effect on state**<br>对状态的影响 | **Persistent**: returned dicts merge into state.<br>**持久**：返回的字典会合并进状态。 | **Transient** by default: `request.override(...)` affects only this call.<br>默认**瞬时**：`request.override(...)` 只影响本次调用。 |

### 2.1 Built-in Middleware | 内置中间件

| Middleware | Problem It Solves | Example |
| :--- | :--- | :--- |
| `SummarizationMiddleware` | Long threads exceed the context window.<br>长会话超出上下文窗口。 | `SummarizationMiddleware(model, trigger=("tokens", 4000), keep=("messages", 10))` |
| `HumanInTheLoopMiddleware` | Risky tools need approval (Chapter 07).<br>高风险工具需要审批（第 07 章）。 | `HumanInTheLoopMiddleware(interrupt_on={"delete_records": True})` |
| `ModelCallLimitMiddleware` | Runaway loops and cost spikes.<br>失控循环与成本暴涨。 | `ModelCallLimitMiddleware(run_limit=10, exit_behavior="end")` |
| `ToolCallLimitMiddleware` | One tool called too often.<br>某个工具被过度调用。 | `ToolCallLimitMiddleware(tool_name="search", run_limit=5)` |
| `ModelRetryMiddleware` / `ToolRetryMiddleware` | Transient network errors.<br>临时性网络错误。 | `ToolRetryMiddleware(max_retries=3, backoff_factor=2.0)` |
| `ModelFallbackMiddleware` | Primary model is down or rate-limited.<br>主模型故障或被限流。 | `ModelFallbackMiddleware(backup_model_1, backup_model_2)` |
| `PIIMiddleware` | Emails, cards, IPs in inputs or outputs.<br>输入输出中的邮箱、卡号、IP。 | `PIIMiddleware("email", strategy="redact")`; pass a `detector` for custom types such as phone numbers.<br>手机号等自定义类型需传入 `detector`。 |
| `LLMToolSelectorMiddleware` | Too many tools (Chapter 04).<br>工具过多（第 04 章）。 | `LLMToolSelectorMiddleware(model=small_model, max_tools=5)` |

> **Why guardrails belong in middleware, not prompts | 为什么护栏应放在中间件而不是提示词里**  
> A prompt can be ignored or overridden by injected text; middleware is code that always runs. Put call limits, redaction, approvals, and retries in middleware, and keep the prompt for behavior and tone.  
> 提示词可能被忽略，也可能被注入的文本覆盖；中间件是每次都会执行的代码。调用上限、脱敏、审批与重试应放在中间件中，提示词只负责行为方式与语气。

---

## 3. Runnable Example | 可运行示例

The script wires all three runtime containers into one tool and adds four custom middleware layers. One tool deliberately rejects a short environment code so you can watch the error-handling middleware feed the error back and the model correct itself.

脚本把三种运行时容器接入同一个工具，并加入四层自定义中间件。其中一个工具会故意拒绝简写的环境代码，你可以观察错误处理中间件如何把错误反馈给模型，并让模型自行修正。

```bash
uv init runtime-demo --python 3.12 && cd runtime-demo
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" python-dotenv
# .env: LLM_API_KEY, LLM_BASE_URL, LLM_MODEL
```

```python
# runtime_and_middleware.py
import asyncio
import operator
import os
import re
import time
from dataclasses import dataclass
from typing import Annotated, NotRequired

from dotenv import load_dotenv
from langchain.agents import AgentState, create_agent
from langchain.agents.middleware import (
    ModelCallLimitMiddleware, after_model, before_model, wrap_model_call, wrap_tool_call,
)
from langchain.tools import ToolRuntime, tool
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore
from langgraph.types import Command

load_dotenv()


@dataclass(frozen=True)
class AuditContext:          # per request / 单次请求
    user_id: str
    department: str
    max_scan_lines: int = 5000


class AuditState(AgentState):  # per thread / 单个会话
    used_lines: NotRequired[Annotated[int, operator.add]]


@tool
async def scan_logs(cluster: str, lines: int, runtime: ToolRuntime[AuditContext]) -> Command:
    """Scan recent log lines of a cluster for the department's watched error codes."""
    ctx, used = runtime.context, runtime.state.get("used_lines", 0)
    if used + lines > ctx.max_scan_lines:
        msg = f"Quota exceeded: used {used}, requested {lines}, limit {ctx.max_scan_lines}."
        return Command(update={"messages": [ToolMessage(msg, tool_call_id=runtime.tool_call_id)]})

    item = await runtime.store.aget(("dept", ctx.department), "watchlist")  # across threads / 跨会话
    codes = item.value["codes"] if item else ["HTTP_500"]
    for shard in range(1, 4):
        await asyncio.sleep(0.2)
        runtime.stream_writer({"progress": f"{shard}/3", "cluster": cluster})  # custom stream / 自定义流
    report = f"{cluster}: scanned {lines} lines for {codes}; found ERR_REDIS_TIMEOUT x12."
    return Command(update={"used_lines": lines,
                           "messages": [ToolMessage(report, tool_call_id=runtime.tool_call_id)]})


@tool
async def deployment_status(env_code: str, service: str) -> str:
    """Get deployment status. env_code must be exactly 'PRODUCTION' or 'STAGING'."""
    if env_code not in ("PRODUCTION", "STAGING"):
        raise ValueError(f"invalid env_code '{env_code}'; use 'PRODUCTION' or 'STAGING'")
    return f"{service} in {env_code}: 6/6 replicas ready."


@before_model
def redact_phone(state: AgentState, runtime) -> dict | None:
    last = state["messages"][-1]
    if isinstance(last, HumanMessage) and isinstance(last.content, str):
        masked = re.sub(r"(1[3-9]\d)\d{4}(\d{4})", r"\1****\2", last.content)
        if masked != last.content:
            return {"messages": [HumanMessage(masked, id=last.id)]}  # same id replaces it / 同 id 原地替换
    return None


@wrap_model_call
async def time_model(request, handler):
    t0 = time.perf_counter()
    request = request.override(system_prompt=(request.system_prompt or "") +
                               "\nNever reveal internal stack traces.")  # transient / 瞬时修改
    response = await handler(request)
    print(f"  [model] {(time.perf_counter() - t0) * 1000:.0f} ms")
    return response


@wrap_tool_call
async def tool_errors_to_messages(request, handler):
    try:
        return await handler(request)
    except ValueError as exc:  # let the model fix its arguments / 让模型自行修正参数
        print(f"  [tool error fed back] {exc}")
        return ToolMessage(f"Tool failed: {exc}. Fix the arguments and retry.",
                           tool_call_id=request.tool_call["id"], status="error")


@after_model
def log_tool_calls(state: AgentState, runtime) -> None:
    calls = getattr(state["messages"][-1], "tool_calls", None) or []
    print(f"  [after_model] tool calls: {[c['name'] for c in calls]}")


async def main() -> None:
    model = ChatOpenAI(model=os.environ["LLM_MODEL"], api_key=os.environ["LLM_API_KEY"],
                       base_url=os.environ["LLM_BASE_URL"], temperature=0)
    store = InMemoryStore()
    await store.aput(("dept", "payment_sre"), "watchlist", {"codes": ["ERR_REDIS_TIMEOUT", "HTTP_504"]})

    agent = create_agent(
        model=model,
        tools=[scan_logs, deployment_status],
        state_schema=AuditState,
        context_schema=AuditContext,
        checkpointer=InMemorySaver(),
        store=store,
        middleware=[redact_phone, time_model, tool_errors_to_messages, log_tool_calls,
                    ModelCallLimitMiddleware(run_limit=8)],
        system_prompt="You are an SRE assistant. If a tool reports bad arguments, fix them and retry.",
    )
    cfg = {"configurable": {"thread_id": "audit-1"}}
    ctx = AuditContext(user_id="zhang", department="payment_sre")

    print("== Turn 1: scan 3000 lines, streaming custom progress ==")
    async for mode, payload in agent.astream(
        {"messages": [{"role": "user", "content": "My phone is 13812345678. Scan 3000 lines of trade-cluster."}]},
        config=cfg, context=ctx, stream_mode=["updates", "custom"],
    ):
        if mode == "custom":
            print(f"  [progress] {payload}")

    print("\n== Turn 2: another 3000 lines should exceed the quota ==")
    r = await agent.ainvoke({"messages": [{"role": "user", "content": "Scan 3000 more lines of pay-cluster."}]},
                            config=cfg, context=ctx)
    print("used_lines =", r.get("used_lines"), "|", r["messages"][-1].content[:200])
    print("stored first message:", r["messages"][0].content)

    print("\n== Turn 3: tool error and self-correction ==")
    r = await agent.ainvoke({"messages": [{"role": "user", "content":
        "Check billing-api in prod. Try env_code='prod' first."}]}, config={"configurable": {"thread_id": "deploy-1"}},
        context=ctx)
    print(r["messages"][-1].content)


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run runtime_and_middleware.py
```

What to look for:

运行时请观察：

1. Progress events `1/3`, `2/3`, `3/3` arrive while the tool is still running.  
   工具仍在执行时，`1/3`、`2/3`、`3/3` 的进度事件就已陆续到达。
2. The second scan is refused because `used_lines` in state has already reached 3,000.  
   第二次扫描被拒绝，因为状态中的 `used_lines` 已累计到 3000。
3. The stored first message shows the phone number masked as `138****5678`.  
   保存的第一条消息中，手机号已被脱敏为 `138****5678`。
4. The deployment query fails once with `prod`, then succeeds with `PRODUCTION`.  
   部署状态查询先用 `prod` 失败一次，随后改用 `PRODUCTION` 成功。

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Where would you put a database connection pool: context, state, or store?"**  
   **“数据库连接池应该放在 context、state 还是 store？”**  
   *Hint: context—it is per run, trusted, and not serializable.*  
   *提示：context——它属于单次运行、来自可信方，且不可序列化。*
2. **"In what order do `wrap_model_call` middlewares run?"**  
   **“多个 `wrap_model_call` 中间件按什么顺序执行？”**  
   *Hint: the first in the list is the outermost layer; it enters first and exits last.*  
   *提示：列表中第一个位于最外层，最先进入、最后退出。*
3. **"What is the difference between changing the request in `wrap_model_call` and returning updates from `before_model`?"**  
   **“在 `wrap_model_call` 中修改请求，与在 `before_model` 中返回更新，有什么区别？”**  
   *Hint: transient vs. persistent—only the latter is saved in state.*  
   *提示：一个是瞬时修改，一个是持久修改——只有后者会保存到状态中。*
4. **"How do you stop an agent from looping forever?"**  
   **“如何防止 Agent 无限循环？”**  
   *Hint: call-limit middleware, per-tool limits, and a clear exit behavior; detect repeated identical tool calls.*  
   *提示：使用调用次数限制中间件与单工具限制，设定明确的退出行为，并检测重复的相同工具调用。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can place any piece of data into context, state, or store and explain why.  
      我能把任意数据放进 context、state 或 store，并说明理由。
- [ ] I can draw the six middleware hooks in execution order.  
      我能按执行顺序画出六个中间件钩子。
- [ ] I can choose built-in middleware for limits, retries, fallback, redaction, and approval.  
      我能为限流、重试、降级、脱敏与审批选择合适的内置中间件。
- [ ] I ran `runtime_and_middleware.py` and saw all four behaviors listed above.  
      我运行了 `runtime_and_middleware.py`，并观察到了上面列出的四种行为。

## 📚 References | 参考资料

1. LangChain — *Middleware*. <https://docs.langchain.com/oss/python/langchain/middleware>
   六个钩子与洋葱模型的官方说明。
2. LangGraph — *Graph API*. <https://docs.langchain.com/oss/python/langgraph/graph-api>
   State、Context、Store 与分支的官方说明。
3. LangGraph — *Persistence*. <https://docs.langchain.com/oss/python/langgraph/persistence>
   检查点、线程与时间回溯的官方文档。
