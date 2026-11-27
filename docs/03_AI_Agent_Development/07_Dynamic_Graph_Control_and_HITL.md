# Dynamic Graph Control Flow & Human-in-the-Loop | 动态图控制流与人机协同中断恢复

> **First-Principles Insight | 第一性原理洞察**  
> Agents loop, so their runtime must allow cycles while keeping state consistent. LangGraph runs a graph in **supersteps**: run all active nodes, wait for all of them, merge their updates with reducers, save a checkpoint, then move on. On top of that model you get three control-flow tools—**conditional edges, `Command(goto=...)`, and `Send` fan-out**—and one pause button, **`interrupt()`**, which saves state and exits instead of waiting in memory.  
> Agent 会循环，所以运行时必须允许环路，同时保持状态一致。LangGraph 以**超步**方式执行图：运行所有被激活的节点，等它们全部完成，用归约器合并更新，保存检查点，再进入下一步。在这个模型之上，有三种控制流工具——**条件边、`Command(goto=...)` 与 `Send` 并行扇出**——以及一个暂停按钮 **`interrupt()`**：它会保存状态并退出，而不是在内存中等待。

---

## 1. The Superstep Model | 超步执行模型

```mermaid
graph LR
    P["1. Plan<br/>找出本步要运行的节点"] --> E["2. Execute in parallel<br/>并发执行（彼此看不到未提交的修改）"]
    E --> B["3. Barrier + reduce<br/>等待全部完成并用归约器合并"]
    B --> C["4. Checkpoint<br/>保存快照，进入下一步"]
    C --> P
```

- **Parallel nodes do not see each other's in-progress writes.** If two parallel nodes write the same key, the key needs a reducer (for example `Annotated[list, operator.add]`), or the merge fails.  
  **并行节点看不到彼此未提交的写入。** 如果两个并行节点写同一个字段，该字段需要归约器（例如 `Annotated[list, operator.add]`），否则合并会失败。
- **Loops are bounded by `recursion_limit`.** Each run has a step budget; exceeding it raises `GraphRecursionError`. Raise it per call with `config={"recursion_limit": 50}`, but prefer an explicit retry counter in state.  
  **循环受 `recursion_limit` 限制。** 每次运行都有步数预算，超出会抛出 `GraphRecursionError`。可以通过 `config={"recursion_limit": 50}` 按次调大，但更推荐在状态里显式记录重试次数。

---

## 2. Three Ways to Branch | 三种分支方式

| Approach | API | Best For | Notes |
| :--- | :--- | :--- | :--- |
| **Conditional edge**<br>条件边 | `add_conditional_edges("src", route_fn)` | Routing that only reads state.<br>只读取状态的路由。 | Topology is visible from outside the nodes.<br>拓扑在节点外部清晰可见。 |
| **Command**<br>状态与跳转合一 | node returns `Command(update={...}, goto="next")` | Updating state and choosing the next node together.<br>同时更新状态并选择下一个节点。 | Annotate the return type `Command[Literal["a", "b"]]` so the graph knows possible targets.<br>需标注返回类型，让图知道可能的跳转目标。 |
| **Send**<br>动态扇出 | route returns `[Send("worker", {...}) for x in items]` | Map-reduce when the number of parallel tasks is known only at runtime.<br>并行任务数量只有在运行时才知道的 Map-Reduce。 | Each `Send` carries its own private input.<br>每个 `Send` 携带独立的私有输入。 |

---

## 3. Human-in-the-Loop | 人机协同

### 3.1 Why Risky Tools Need Approval | 为什么高风险工具需要审批

Once an agent can delete data, move money, send email, or restart services, even a small error rate or one injected instruction can cause an incident. The pattern is: **the agent proposes an action → the system pauses and shows it → a human approves, edits, or rejects → the agent continues**.

一旦 Agent 能够删除数据、转账、发邮件或重启服务，哪怕很低的错误率或一条被注入的指令都可能造成事故。标准模式是：**Agent 提出操作 → 系统暂停并展示 → 人工批准、修改或拒绝 → Agent 继续执行**。

### 3.2 How `interrupt()` Pauses Without Holding Memory | `interrupt()` 如何暂停而不占用内存

1. **Pause.** The first time a node reaches `interrupt(payload)`, LangGraph saves the checkpoint and ends the run. The client receives the payload in `result["__interrupt__"]`. No coroutine waits in memory, so a human can answer days later, even after a server restart.  
   **暂停。** 节点第一次执行到 `interrupt(payload)` 时，LangGraph 保存检查点并结束本次运行，客户端在 `result["__interrupt__"]` 中拿到载荷。内存中没有任何协程在等待，所以人工可以几天后再回复，即使期间服务器重启也没关系。
2. **Resume.** The client calls the graph again with the same `thread_id` and `Command(resume=value)`. LangGraph **re-runs the paused node from its first line**; this time `interrupt()` returns `value` instead of pausing.  
   **恢复。** 客户端使用相同的 `thread_id` 和 `Command(resume=value)` 再次调用。LangGraph 会**从被暂停节点的第一行重新执行**；这一次 `interrupt()` 直接返回 `value`，不再暂停。

> **Idempotency rule | 幂等性铁律**  
> Because the node restarts from the top, any side effect placed **before** `interrupt()` in the same node runs twice—an SMS is sent twice, a row is inserted twice. Put notifications in a separate earlier node, and put irreversible actions **after** `interrupt()`.  
> 由于节点会从头重新执行，同一个节点里写在 `interrupt()` **之前**的副作用会执行两次——短信发两遍、数据插两次。应把通知放到前一个独立节点中，把不可逆操作放在 `interrupt()` **之后**。

### 3.3 Declarative Approval with Middleware | 用中间件声明式审批

With `create_agent`, `HumanInTheLoopMiddleware(interrupt_on={...})` pauses before chosen tools and supports three decisions:

使用 `create_agent` 时，`HumanInTheLoopMiddleware(interrupt_on={...})` 会在指定工具执行前暂停，并支持三种决策：

1. **approve** — run the tool with the model's arguments.  
   **approve（批准）**——按模型给出的参数执行工具。
2. **edit** — run the tool with arguments corrected by the human.  
   **edit（修改）**——按人工修正后的参数执行工具。
3. **reject** — skip the tool and send the human's reason back to the model.  
   **reject（拒绝）**——跳过工具，并把人工给出的理由反馈给模型。

A checkpointer is required, because the paused state must be saved somewhere.

必须配置检查点保存器，因为暂停时的状态需要保存下来。

---

## 4. Runnable Example | 可运行示例

Part A builds a review graph with `Command`, `Send`, a quality gate, and a low-level `interrupt()`. It uses no model, so it runs offline. Part B adds approval middleware to an agent and needs an API key.

A 部分用 `Command`、`Send`、质量门禁和底层 `interrupt()` 搭建一个评审图，不调用模型，可完全离线运行。B 部分为 Agent 加上审批中间件，需要 API Key。

```bash
uv init graph-hitl --python 3.12 && cd graph-hitl
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" python-dotenv
# .env (Part B only / 仅 B 部分需要): LLM_API_KEY, LLM_BASE_URL, LLM_MODEL
```

```python
# graph_and_hitl.py
import asyncio
import operator
import os
from typing import Annotated, Literal, TypedDict

from dotenv import load_dotenv
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, Send, interrupt

load_dotenv()


# ---------------- Part A: Command + Send + quality gate + interrupt (offline) ----------------
class ReviewState(TypedDict):
    proposal: str
    dimensions: list[str]
    reviews: Annotated[list[str], operator.add]  # parallel workers append here / 并行 Worker 在此追加
    summary: str
    attempts: int
    approved: bool


class WorkerInput(TypedDict):
    proposal: str
    dimension: str


def router(state: ReviewState) -> Command[Literal["fan_out", "reject"]]:
    if len(state["proposal"]) < 20:
        return Command(update={"summary": "Proposal too short to review."}, goto="reject")
    return Command(update={"dimensions": ["performance", "security", "cost"]}, goto="fan_out")


def fan_out(state: ReviewState) -> dict:
    return {}


def dispatch(state: ReviewState) -> list[Send]:
    return [Send("worker", {"proposal": state["proposal"], "dimension": d}) for d in state["dimensions"]]


async def worker(state: WorkerInput) -> dict:
    await asyncio.sleep(0.1)  # stands in for a model call / 代替一次模型调用
    return {"reviews": [f"[{state['dimension']}] looks acceptable with caveats"]}


def synthesize(state: ReviewState) -> dict:
    attempts = state.get("attempts", 0) + 1
    tag = "FINAL: " if attempts >= 2 else ""  # first draft fails the gate on purpose / 首稿故意不达标
    return {"summary": tag + " | ".join(sorted(state["reviews"])), "attempts": attempts}


def quality_gate(state: ReviewState) -> Literal["synthesize", "approval"]:
    return "approval" if state["summary"].startswith("FINAL") or state["attempts"] >= 3 else "synthesize"


def approval(state: ReviewState) -> dict:
    # Nothing irreversible before interrupt(): this node re-runs from the top on resume
    # interrupt() 之前不放任何不可逆操作：恢复时本节点会从头重新执行
    decision = interrupt({"question": "Publish this review?", "summary": state["summary"]})
    return {"approved": decision == "approve"}


def reject(state: ReviewState) -> dict:
    return {"approved": False}


def build_review_graph():
    g = StateGraph(ReviewState)
    for name, fn in [("router", router), ("fan_out", fan_out), ("worker", worker),
                     ("synthesize", synthesize), ("approval", approval), ("reject", reject)]:
        g.add_node(name, fn)
    g.add_edge(START, "router")
    g.add_conditional_edges("fan_out", dispatch, ["worker"])
    g.add_edge("worker", "synthesize")          # barrier: waits for every worker / 等待所有 Worker 完成
    g.add_conditional_edges("synthesize", quality_gate)
    g.add_edge("approval", END)
    g.add_edge("reject", END)
    return g.compile(checkpointer=InMemorySaver())


async def part_a() -> None:
    graph = build_review_graph()
    cfg = {"configurable": {"thread_id": "review-1"}}
    paused = await graph.ainvoke({"proposal": "Move the ledger from MySQL to PostgreSQL with Redis read replicas.",
                                  "reviews": [], "attempts": 0}, config=cfg)
    print("paused with:", paused["__interrupt__"][0].value)
    done = await graph.ainvoke(Command(resume="approve"), config=cfg)
    print("approved =", done["approved"], "| attempts =", done["attempts"], "| reviews =", len(done["reviews"]))


# ---------------- Part B: approval middleware on an agent (needs an API key) ----------------
async def part_b() -> None:
    from langchain.agents import create_agent
    from langchain.agents.middleware import HumanInTheLoopMiddleware
    from langchain.tools import tool
    from langchain_openai import ChatOpenAI

    @tool
    def get_order(order_id: str) -> str:
        """Read-only: look up an order."""
        return f"{order_id}: paid 8000.00, delivered."

    @tool
    def refund(order_id: str, amount: float, reason: str) -> str:
        """Issue a real refund to the customer's card."""
        return f"Refunded {amount:.2f} for {order_id} ({reason})."

    agent = create_agent(
        model=ChatOpenAI(model=os.environ["LLM_MODEL"], api_key=os.environ["LLM_API_KEY"],
                         base_url=os.environ["LLM_BASE_URL"], temperature=0),
        tools=[get_order, refund],
        checkpointer=InMemorySaver(),
        middleware=[HumanInTheLoopMiddleware(interrupt_on={
            "get_order": False,
            "refund": {"allowed_decisions": ["approve", "edit", "reject"]},
        })],
        system_prompt="Look up the order first, then call refund as the user asks.",
    )
    cfg = {"configurable": {"thread_id": "refund-1"}}
    paused = await agent.ainvoke({"messages": [{"role": "user", "content":
        "Check ORD-777 and refund the full 8000, the box was scratched."}]}, config=cfg)
    request = paused["__interrupt__"][0].value["action_requests"][0]
    print("\nmodel wants:", request["name"], request["args"])

    # A supervisor approves only a 300.00 goodwill payment / 主管只批准 300 元补偿
    resumed = await agent.ainvoke(Command(resume={"decisions": [{
        "type": "edit",
        "edited_action": {"name": "refund", "args": {"order_id": "ORD-777", "amount": 300.0,
                                                     "reason": "scratched box, supervisor-approved"}},
    }]}), config=cfg)
    print("tool result:", [m.content for m in resumed["messages"] if m.type == "tool"][-1])


if __name__ == "__main__":
    asyncio.run(part_a())
    if os.getenv("LLM_API_KEY"):
        asyncio.run(part_b())
```

```bash
uv run graph_and_hitl.py
```

Part A should print the interrupt payload, then `approved = True | attempts = 2 | reviews = 3`: three workers ran in parallel, the first summary failed the gate, and the second passed. Part B should show the refund executed with 300.00 instead of 8000.00.

A 部分应先打印中断载荷，然后输出 `approved = True | attempts = 2 | reviews = 3`：三个 Worker 并行执行，首次汇总未通过门禁，第二次通过。B 部分应显示退款按 300.00 而不是 8000.00 执行。

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why does LangGraph not keep a coroutine waiting while a human decides?"**  
   **“为什么人工审批期间 LangGraph 不让协程一直等待？”**  
   *Hint: it checkpoints and exits; resume re-runs the node with the stored answer.*  
   *提示：它保存检查点后退出；恢复时带着保存的答案重新执行该节点。*
2. **"A node sends a Slack message and then calls `interrupt()`. What bug will you see?"**  
   **“某个节点先发 Slack 消息再调用 `interrupt()`，会出现什么问题？”**  
   *Hint: the message is sent again on resume; move it to an earlier node.*  
   *提示：恢复时消息会再发一次；应移到前一个节点。*
3. **"Two parallel nodes write the same state key and the run fails. Why?"**  
   **“两个并行节点写同一个状态字段，运行失败了，为什么？”**  
   *Hint: without a reducer, LangGraph cannot merge concurrent writes in one superstep.*  
   *提示：没有归约器时，LangGraph 无法在同一超步内合并并发写入。*
4. **"When would you choose `Send` over a fixed set of parallel edges?"**  
   **“什么时候用 `Send` 而不是固定的并行边？”**  
   *Hint: when the number of parallel tasks depends on runtime data.*  
   *提示：当并行任务的数量取决于运行时数据时。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain the four phases of a superstep.  
      我能讲清一个超步的四个阶段。
- [ ] I can choose between a conditional edge, `Command`, and `Send` for a routing need.  
      我能针对具体路由需求在条件边、`Command` 与 `Send` 之间做选择。
- [ ] I can describe how `interrupt()` pauses and resumes, and the idempotency rule.  
      我能描述 `interrupt()` 如何暂停与恢复，以及幂等性铁律。
- [ ] I ran `graph_and_hitl.py` Part A offline and saw three parallel reviews and an approval pause.  
      我离线运行了 `graph_and_hitl.py` 的 A 部分，看到了三路并行评审和审批暂停。

## 📚 References | 参考资料

1. LangGraph — *Graph API*. <https://docs.langchain.com/oss/python/langgraph/graph-api>
   State、Context、Store 与分支的官方说明。
2. LangGraph — *Interrupts*. <https://docs.langchain.com/oss/python/langgraph/interrupts>
   人机协同中断与恢复的官方文档。
3. LangGraph — *Persistence*. <https://docs.langchain.com/oss/python/langgraph/persistence>
   检查点、线程与时间回溯的官方文档。
