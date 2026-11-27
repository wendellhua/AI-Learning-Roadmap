# Agent Memory: Short-Term State, Long-Term Store & PostgreSQL | Agent 记忆系统：短期状态、长期存储与 PostgreSQL

> **First-Principles Insight | 第一性原理洞察**  
> An agent needs two different kinds of memory. **Short-term memory** is the state of one conversation thread—messages and working fields—saved by a **checkpointer** after every step. **Long-term memory** is what survives across threads—user facts, past experiences, learned rules—kept in a **store** under namespaces. Mixing them up is the most common memory bug: either the agent forgets the user in a new chat, or one user's data leaks into another's.  
> Agent 需要两种不同的记忆。**短期记忆**是单个会话线程的状态——消息与工作字段——由**检查点保存器**在每一步之后保存。**长期记忆**是跨会话保留的内容——用户事实、过往经验、学到的规则——按命名空间存放在**存储**中。把两者混为一谈是最常见的记忆问题：要么新会话里 Agent 认不出用户，要么一个用户的数据泄露给了另一个用户。

---

## 1. Short-Term vs. Long-Term Memory | 短期记忆与长期记忆

| | Short-term (checkpointer) | Long-term (store) |
| :--- | :--- | :--- |
| **Scope**<br>作用范围 | One `thread_id`.<br>单个会话线程。 | Across all threads, keyed by namespace.<br>跨所有会话，按命名空间组织。 |
| **Contents**<br>内容 | Messages, custom state fields, pending interrupts.<br>消息、自定义状态字段、待处理的中断。 | User profile, preferences, successful past cases, rules.<br>用户画像、偏好、成功案例、行为规则。 |
| **Written by**<br>写入方式 | Automatically after each graph step.<br>每个图步骤结束后自动写入。 | Explicitly by tools, middleware, or background jobs.<br>由工具、中间件或后台任务显式写入。 |
| **Read by**<br>读取方式 | Loaded automatically when the thread continues.<br>继续该会话时自动加载。 | Queried by key or semantic search when needed.<br>需要时按键或语义检索。 |
| **Typical backend**<br>常用后端 | `InMemorySaver` → `AsyncPostgresSaver`.<br>开发用内存，生产用 PostgreSQL。 | `InMemoryStore` → `AsyncPostgresStore` (or Mem0).<br>开发用内存，生产用 PostgreSQL（或 Mem0）。 |

> **Exact keys do not belong in semantic search.** Order IDs, phone numbers, and amounts should live in business tables and be looked up exactly—not retrieved by "most similar" vectors.  
> **精确键值不该靠语义检索。** 订单号、手机号、金额应存放在业务表中精确查询，而不是靠“最相似”的向量去召回。

---

## 2. Short-Term Memory: Checkpoints and Time Travel | 短期记忆：检查点与时光回溯

### 2.1 Checkpoints Are Immutable Snapshots | 检查点是不可变快照

Instead of overwriting one row per conversation, the checkpointer appends a new snapshot after each step, each pointing to its parent—much like commits in Git.

检查点保存器不会为每个会话覆盖同一行数据，而是在每一步之后追加一个新快照，并指向它的上一个快照——很像 Git 的提交记录。

```mermaid
graph LR
    C0["C0 input<br/>输入"] --> C1["C1 after model<br/>模型之后"] --> C2["C2 after tool<br/>工具之后"]
    C1 -.->|"fork with update_state<br/>修改后分叉"| C2b["C2' new branch<br/>新分支"]
```

This design gives three capabilities:

这种设计带来三项能力：

1. **Continuing a conversation.** Calling the agent again with the same `thread_id` loads the latest snapshot and appends the new message.  
   **延续对话。** 使用相同 `thread_id` 再次调用时，会加载最新快照并追加新消息。
2. **Resuming after failures.** If step 4 crashes, steps 1–3 are already saved, so a retry resumes from step 3 without paying for earlier model calls again.  
   **故障后续跑。** 如果第 4 步崩溃，前 3 步已经保存，重试时从第 3 步继续，无需再为之前的模型调用付费。
3. **Time travel.** `get_state_history` lists past snapshots; `update_state` edits a past state and creates a new branch from it.  
   **时光回溯。** `get_state_history` 列出历史快照；`update_state` 可修改某个历史状态并由此产生新分支。

### 2.2 Keeping Threads Small | 控制会话体积

1. **Structured state fields.** Store business facts such as the selected plan or collected slots in typed state fields, not only in chat text.  
   **结构化状态字段。** 把已选方案、已收集的槽位等业务事实存入强类型的状态字段，而不是只留在聊天文本里。
2. **Automatic summaries.** `SummarizationMiddleware(model, trigger=("messages", N), keep=("messages", K))` replaces older turns with a summary once the thread grows past the trigger.  
   **自动摘要。** `SummarizationMiddleware(model, trigger=("messages", N), keep=("messages", K))` 会在会话超过阈值后，用一段摘要替换较早的对话。

---

## 3. Long-Term Memory: Namespaces and Memory Types | 长期记忆：命名空间与记忆类型

### 3.1 The Store Data Model | 存储的数据模型

A store item is addressed by a **namespace tuple** and a **key**, and holds a JSON **value**:

存储中的每条数据由**命名空间元组**与**键**定位，值是一个 JSON 对象：

- `namespace` such as `("tenant_a", "users", "u_1001", "facts")` naturally isolates tenants and users.  
  形如 `("tenant_a", "users", "u_1001", "facts")` 的命名空间天然实现了租户与用户隔离。
- `key` is a fixed name (`"profile"`) or a generated ID.  
  键可以是固定名称（如 `"profile"`），也可以是生成的 ID。
- With an index configured (`index={"embed": embeddings, "dims": 1024}`), `store.search(namespace, query=...)` performs semantic search over the values.  
  配置索引（`index={"embed": embeddings, "dims": 1024}`）后，`store.search(namespace, query=...)` 可对值做语义检索。

### 3.2 Three Kinds of Long-Term Memory | 三类长期记忆

| Type | Meaning | Example | How to Store |
| :--- | :--- | :--- | :--- |
| **Semantic**<br>语义记忆 | Facts about the user or world.<br>关于用户或世界的事实。 | "Kevin builds payment gateways in Python and Go."<br>“Kevin 用 Python 和 Go 开发支付网关。” | One profile document, or one item per fact with semantic search.<br>一份画像文档，或每条事实一项并支持语义检索。 |
| **Episodic**<br>情节记忆 | Past experiences and successful paths.<br>过往经历与成功路径。 | "Last time, checking the Redis pool first found the timeout."<br>“上次先查 Redis 连接池就定位到了超时。” | Summarized cases retrieved as few-shot examples.<br>浓缩后的案例，作为少样本示例检索使用。 |
| **Procedural**<br>程序记忆 | How to behave; learned rules.<br>行为方式与学到的规则。 | "Start every answer with a one-line conclusion."<br>“每次回答先给一行结论。” | Rules stored under the agent's namespace and injected into the prompt.<br>存在 Agent 命名空间下的规则，注入提示词中使用。 |

### 3.3 When to Write: Hot Path or Background | 何时写入：热路径还是后台

| Approach | How | Pros | Cons |
| :--- | :--- | :--- | :--- |
| **Hot path**<br>热路径 | The model calls a `save_memory` tool during the turn.<br>模型在本轮对话中调用保存记忆的工具。 | Immediately consistent; visible to the user.<br>立即生效，用户可见。 | Adds a tool round trip (often several hundred ms).<br>多一次工具往返，通常增加数百毫秒。 |
| **Background**<br>后台写入 | A job extracts facts after the turn or session.<br>在本轮或会话结束后由后台任务提取事实。 | No added latency on the main path.<br>主链路没有额外延迟。 | Eventually consistent; may lag the next message.<br>最终一致，可能跟不上下一条消息。 |

Use the hot path for explicit requests ("remember that I don't eat spicy food"), and background extraction for implicit profile building. Managed services such as **Mem0** automate extraction, conflict merging, and forgetting if you prefer not to build this yourself.

用户明确提出要求时（如“记住我不吃辣”）用热路径；从日常对话中隐式沉淀画像时用后台提取。如果不想自己实现，**Mem0** 等托管服务可以自动完成事实提取、冲突合并与遗忘。

---

## 4. Why PostgreSQL for Production Memory | 为什么生产级记忆首选 PostgreSQL

| Requirement | Why PostgreSQL Fits |
| :--- | :--- |
| **Concurrent checkpoint writes**<br>并发写入检查点 | MVCC and row-level locks let many threads write at once; SQLite allows only one writer and returns "database is locked" under load.<br>MVCC 与行级锁允许大量会话同时写入；SQLite 只允许一个写入者，高负载下会报“database is locked”。 |
| **Evolving JSON state**<br>不断演化的 JSON 状态 | `JSONB` with GIN indexes supports filtering on nested fields without schema migrations.<br>`JSONB` 配合 GIN 索引，无需改表即可按嵌套字段过滤。 |
| **Filtered semantic search**<br>带过滤的语义检索 | `pgvector` runs namespace filters, JSON filters, and vector ranking in one query and one transaction—no dual writes to a separate vector DB.<br>`pgvector` 在一条查询、一个事务中完成命名空间过滤、JSON 过滤与向量排序，无需双写独立向量库。 |
| **Retention**<br>数据保留 | `AsyncPostgresStore` supports TTL so old memories expire automatically.<br>`AsyncPostgresStore` 支持 TTL，旧记忆可自动过期。 |

In a web service, create **one** connection pool at startup and share it; do not open a new connection per request:

在 Web 服务中，应在启动时创建**一个**连接池并共享，而不是每个请求都新建连接：

```python
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.store.postgres.aio import AsyncPostgresStore

pool = AsyncConnectionPool(
    conninfo="postgresql://postgres:postgres@localhost:5432/agents",
    max_size=20,
    kwargs={"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row},  # required by LangGraph / LangGraph 需要
    open=False,
)
# in your app's startup hook / 在应用启动钩子中:
#   await pool.open(); checkpointer = AsyncPostgresSaver(pool); store = AsyncPostgresStore(pool)
#   await checkpointer.setup(); await store.setup()
```

---

## 5. Runnable Example | 可运行示例

The script runs in memory by default. Set `POSTGRES_URI` to run the same code against PostgreSQL.

脚本默认使用内存存储运行；设置 `POSTGRES_URI` 后，同一份代码会改用 PostgreSQL。

```bash
uv init memory-demo --python 3.12 && cd memory-demo
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" python-dotenv
# Optional PostgreSQL backend / 可选的 PostgreSQL 后端:
uv add langgraph-checkpoint-postgres "psycopg[binary,pool]"
docker run -d --name pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 pgvector/pgvector:pg17
# .env: LLM_API_KEY, LLM_BASE_URL, LLM_MODEL, and optionally
# POSTGRES_URI=postgresql://postgres:postgres@localhost:5432/postgres
```

```python
# agent_memory.py
import asyncio
import os
import uuid
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Literal

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.agents.middleware import ModelRequest, SummarizationMiddleware, dynamic_prompt
from langchain.tools import ToolRuntime, tool
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore

load_dotenv()


@dataclass
class UserCtx:
    tenant_id: str
    user_id: str


def ns(ctx: UserCtx, kind: str) -> tuple[str, ...]:
    return (ctx.tenant_id, "users", ctx.user_id, kind)  # tenant + user isolation / 租户与用户双重隔离


@tool
async def save_memory(kind: Literal["fact", "rule"], content: str, runtime: ToolRuntime[UserCtx]) -> str:
    """Save a long-term memory. Use 'fact' for personal background or preferences,
    and 'rule' when the user asks you to always follow a format or behavior."""
    await runtime.store.aput(ns(runtime.context, kind), uuid.uuid4().hex[:8], {"content": content})
    return f"Saved {kind}: {content}"


@dynamic_prompt
async def inject_memories(request: ModelRequest) -> str:
    ctx: UserCtx = request.runtime.context
    facts = await request.runtime.store.asearch(ns(ctx, "fact"), limit=10)
    rules = await request.runtime.store.asearch(ns(ctx, "rule"), limit=10)
    fact_text = "\n".join(f"- {i.value['content']}" for i in facts) or "- none"
    rule_text = "\n".join(f"- {i.value['content']}" for i in rules) or "- none"
    return ("You are a technical partner with long-term memory. Call save_memory when the user shares "
            "new background or asks for a lasting rule.\n---\n"
            f"Known facts:\n{fact_text}\nRules to follow:\n{rule_text}")


@asynccontextmanager
async def memory_backends():
    uri = os.getenv("POSTGRES_URI")
    if not uri:
        yield InMemorySaver(), InMemoryStore(), "in-memory"
        return
    from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
    from langgraph.store.postgres.aio import AsyncPostgresStore
    async with AsyncPostgresSaver.from_conn_string(uri) as saver, AsyncPostgresStore.from_conn_string(uri) as store:
        await saver.setup()
        await store.setup()
        yield saver, store, "postgres"


async def main() -> None:
    model = ChatOpenAI(model=os.environ["LLM_MODEL"], api_key=os.environ["LLM_API_KEY"],
                       base_url=os.environ["LLM_BASE_URL"], temperature=0.1)
    ctx = UserCtx(tenant_id="acme", user_id="kevin")

    async with memory_backends() as (checkpointer, store, label):
        print(f"backend: {label}")
        agent = create_agent(
            model=model,
            tools=[save_memory],
            middleware=[inject_memories,
                        SummarizationMiddleware(model, trigger=("messages", 12), keep=("messages", 4))],
            checkpointer=checkpointer,
            store=store,
            context_schema=UserCtx,
        )

        day1 = {"configurable": {"thread_id": "day-1"}}
        await agent.ainvoke({"messages": [{"role": "user", "content":
            "I'm Kevin, I build a payment gateway in Python 3.12 and Go. "
            "From now on, always start your answer with 'Conclusion:'."}]}, config=day1, context=ctx)

        # A brand-new thread: no message history, but long-term memory still applies
        # 全新会话：没有消息历史，但长期记忆依然生效
        day2 = {"configurable": {"thread_id": "day-2"}}
        r = await agent.ainvoke({"messages": [{"role": "user", "content":
            "What do I work on? Give me one caching tip for it."}]}, config=day2, context=ctx)
        print("\n[day-2 answer]\n", r["messages"][-1].content)

        # Time travel: list snapshots of day-1 / 时光回溯：列出 day-1 的历史快照
        history = [s async for s in agent.aget_state_history(day1)]
        print(f"\nday-1 has {len(history)} checkpoints; newest step = {history[0].metadata.get('step')}")


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run agent_memory.py
```

In the day-2 answer, the agent should mention the payment gateway and start with "Conclusion:"—even though that thread has no earlier messages.

在 day-2 的回答中，Agent 应当提到支付网关，并以 "Conclusion:" 开头——尽管这个会话里没有任何之前的消息。

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"A user opens a new chat and the agent forgets their preferences. What is missing?"**  
   **“用户新开一个聊天窗口后，Agent 忘了他的偏好，缺了什么？”**  
   *Hint: the checkpointer is per thread; preferences must go to a store keyed by user.*  
   *提示：检查点只作用于单个会话，偏好必须存进按用户组织的存储中。*
2. **"How would you remember something for three years without mixing it up with chat history?"**  
   **“如何把某条信息记住三年，同时不和聊天记录混在一起？”**  
   *Hint: a namespaced store with TTL policies, conflict resolution on write, and exact keys in business tables.*  
   *提示：使用带 TTL 策略的命名空间存储，写入时处理冲突，精确键值放在业务表中。*
3. **"Why not SQLite for checkpoints in production?"**  
   **“为什么生产环境不用 SQLite 存检查点？”**  
   *Hint: single-writer locking under concurrent step writes.*  
   *提示：并发写入步骤快照时，SQLite 只允许一个写入者。*
4. **"Hot-path memory writes or background extraction—how do you choose?"**  
   **“热路径写入记忆还是后台提取，如何选择？”**  
   *Hint: explicit user requests need immediate consistency; implicit profiling can tolerate delay for lower latency.*  
   *提示：用户的明确要求需要立即生效；隐式画像可以容忍延迟，以换取更低的响应时间。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain what belongs in a checkpointer and what belongs in a store.  
      我能讲清哪些内容属于检查点、哪些属于存储。
- [ ] I can design a namespace scheme that isolates tenants and users.  
      我能设计一套隔离租户与用户的命名空间方案。
- [ ] I can use `get_state_history` and `update_state` for time travel.  
      我能用 `get_state_history` 与 `update_state` 实现时光回溯。
- [ ] I ran `agent_memory.py` and saw the day-2 thread recall day-1 facts and rules.  
      我运行了 `agent_memory.py`，并看到 day-2 会话记起了 day-1 的事实与规则。

## 📚 References | 参考资料

1. Packer et al. — *MemGPT: Towards LLMs as Operating Systems*, 2023. <https://arxiv.org/abs/2310.08560>
   分层记忆管理的代表性研究。
2. Sumers et al. — *Cognitive Architectures for Language Agents*, 2023. <https://arxiv.org/abs/2309.02427>
   智能体记忆的认知分类框架（CoALA）。
3. LangGraph — *Persistence*. <https://docs.langchain.com/oss/python/langgraph/persistence>
   检查点、线程与时间回溯的官方文档。
4. PyPI — *langgraph-checkpoint-postgres*. <https://pypi.org/project/langgraph-checkpoint-postgres/>
   用 PostgreSQL 持久化检查点的官方包。
5. PostgreSQL — *Documentation*. <https://www.postgresql.org/docs/current/>
   生产级关系存储的官方文档。
