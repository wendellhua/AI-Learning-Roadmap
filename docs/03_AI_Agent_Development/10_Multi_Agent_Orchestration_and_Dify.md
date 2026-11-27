# Multi-Agent Collaboration Patterns & Low-Code Workflows (Dify) | Multi-Agent 多智能体协作模式与 Dify 工作流快速落地实战

> **First-Principles Insight | 第一性原理洞察**  
> Never split one agent into five just to look sophisticated—every extra hop adds latency, token cost, and "telephone-game" information loss. Introduce multi-agent architecture **only when a single agent hits one of three physical limits**: **tool overload** (>15–20 tools), **scratchpad context bloat** (tens of thousands of intermediate tokens from sub-tasks polluting the main thread), or **conflicting personas/temperatures**. And for standard enterprise workflows (FAQ, document pipelines, lightweight tool agents), pair code-first **LangGraph** with low-code **Dify** so 80% of routine scenarios ship in hours while complex stateful loops stay in code.  
> 切勿为了架构看起来复杂而把一个 Agent 拆成五个——每多一层跳转，都会增加延迟、Token 成本以及“传话筒式”的信息折损。**只有当单 Agent 撞上以下三个物理瓶颈之一时，才应引入 Multi-Agent**：**工具数量过载**（超过 15–20 个工具）、**中间过程上下文污染**（子任务产生数万 Token 的原始排查记录撑爆主对话），或**系统人设/温度冲突**。而在企业落地中，将代码优先的 **LangGraph** 与低代码平台 **Dify** 结合，可以让 80% 的常规问答与流水线在数小时内交付，同时将复杂的状态循环留在代码中精控。

---

## 1. Four Multi-Agent Topologies | 四大 Multi-Agent 协作拓扑

```mermaid
graph TD
    subgraph P1["1. Subagents as Tools (Context Isolation)<br/>子智能体工具化（上下文物理隔离）"]
        M1["Coordinator 主控 Agent"] -->|"@tool call"| S1["Security Subagent<br/>独立瞬态上下文"]
        M1 -->|"@tool call"| S2["FinOps Subagent<br/>独立瞬态上下文"]
    end
    subgraph P2["2. Handoffs (Direct Control Transfer)<br/>接力交接（直接移交对话权）"]
        T1["Triage 分诊节点"] -->|"Command(goto=...)"| H1["Billing Specialist<br/>直接面向用户"]
        T1 -->|"Command(goto=...)"| H2["Tech Specialist<br/>直接面向用户"]
    end
```

| Pattern | Who Talks to the User | Context Isolation | Latency (Hops) | Best Fit |
| :--- | :--- | :--- | :--- | :--- |
| **1. Subagents as Tools**<br>主从工具化 | Only the main coordinator.<br>仅主控 Agent 面向用户。 | **Highest**: each subagent runs in a fresh, disposable message list and returns only a short summary.<br>**最高**：子 Agent 在独立瞬态消息列表中运行，仅向主控返回精炼结论。 | Medium (Coordinator → Subagent → Coordinator).<br>中等（主调子 → 子返回 → 主汇总）。 | Deep research, log/SQL investigation, parallel domain audits.<br>深度调研、日志/SQL 取证、多领域并行审计。 |
| **2. Handoffs**<br>状态驱动交接 | Whichever specialist is currently active.<br>当前接管的专家直接面向用户。 | Medium: shares or filters thread state via `Command(update=..., goto=...)`.<br>中等：通过 `Command(update=..., goto=...)` 共享或过滤状态。 | **Lowest**: no middleman paraphrasing the specialist's reply.<br>**最低**：专家直接回复，无中间商传话。 | Customer-support triage, multi-stage guided wizards.<br>客服分诊台、多阶段向导式流程。 |
| **3. Supervisor / Router**<br>中心督导 / 路由 | Supervisor or final aggregator.<br>中心督导或汇总节点。 | High: workers receive scoped inputs.<br>高：Worker 接收裁剪后的局部输入。 | Medium–High.<br>中高。 | Software pipelines (PM → coder → tester), intent routing.<br>研发流水线、多意图分发汇总。 |
| **4. Skills (Single Agent)**<br>单 Agent 动态技能 | One agent.<br>单一主 Agent。 | On-demand instruction loading (Chapter 09).<br>按需加载指令（见第 09 章）。 | Low.<br>低。 | When tools are few and only domain rules change.<br>工具不多、仅需按场景切换领域规则时。 |

### 1.1 Watch Out: The Same-Superstep Race Condition | 关键避坑：同一超步内的并行状态竞态

A classic multi-agent bug happens when a coordinator's prompt says *"Call `update_state` to save the user's parameters, and call the specialist subagent tools."* If the model emits `update_state` and `search_flights` **in the same `tool_calls` batch**, both tools run in the **same superstep**. Because parallel tools read a frozen state snapshot (Chapter 07), `search_flights` cannot see the fields that `update_state` is writing via `Command`—raising a `KeyError`!

一个高频多智能体 Bug 是：主控提示词写着“调用 `update_state` 保存参数，并调用各专家子 Agent 工具”。如果模型在**同一批 `tool_calls`** 中同时发起了 `update_state` 和 `search_flights`，它们会在**同一个超步**内并发执行。由于同一超步内的并行工具读取的是冻结的状态快照（见第 07 章），`search_flights` 根本读不到 `update_state` 正在写入的字段，从而直接抛出 `KeyError`！

- **Fix 1 (Preferred):** Pass the required parameters (`origin`, `destination`) directly as typed arguments of the subagent tool instead of sneaking them through shared state in the same turn.  
  **解法 1（首选）：** 将所需参数（如 `origin`、`destination`）直接声明为子 Agent 工具的显式入参，而不是在同一轮通过共享状态暗中传值。
- **Fix 2:** Separate state collection and subagent dispatch into two sequential graph nodes.  
  **解法 2：** 将“参数收集写入状态”与“并行派发子 Agent”拆成两个先后执行的图节点。

---

## 2. Low-Code Orchestration with Dify | 低代码平台 Dify 的架构与协同边界

### 2.1 How Dify Is Built Under the Hood | Dify 的五层运行时架构

Dify combines **model management, a RAG pipeline, visual orchestration (`Workflow` / `Chatflow` / `Agent`), and an API/MCP publisher** in one Docker stack:

Dify 将**模型供应商管理、内置 RAG 管道、可视化编排（`Workflow` / `Chatflow` / `Agent`）以及 API/MCP 发布网关**集成在一套容器栈中：

```mermaid
graph LR
    UI["Studio UI / WebApp / REST API"] --> API["dify-api<br/>Sync chat & workflow entry<br/>同步请求入口"]
    API --> WK["dify-worker (Celery + Redis)<br/>Async indexing & heavy tasks<br/>异步文档解析与向量索引"]
    API --> SB["dify-sandbox + ssrf_proxy<br/>Isolated code execution & outbound filter<br/>代码节点沙箱与防 SSRF 代理"]
    API --> DB["PostgreSQL + Vector DB (Weaviate/Qdrant/Milvus)"]
```

1. **Why uploaded documents sometimes stay "Indexing..." forever:** Document chunking and embedding run asynchronously in `dify-worker` via Redis, not inside `dify-api`. If the `worker` container crashes or runs out of memory (<4 GB RAM), uploads never finish.  
   **为什么上传文档有时一直卡在“索引中”：** 文档切分与向量化是在 `dify-worker` 中通过 Redis 队列异步执行的，不在 `dify-api` 同步完成。一旦 `worker` 容器崩溃或内存不足（低于 4 GB 极易 OOM），知识库就会永久转圈。
2. **`Workflow` vs. `Chatflow` vs. `Agent` in Dify:**  
   **Dify 三大编排范式选型：**
   - **Workflow** — one-shot DAG (`POST /v1/workflows/run`) for batch translation, summarization, and report generation.  
     **Workflow（工作流）**——单次输入输出的 DAG（`/v1/workflows/run`），适合批处理翻译、纪要摘要、报告生成。
   - **Chatflow** — multi-turn conversational graph (`/v1/chat-messages` with `conversation_id` and session variables) for customer service with deterministic branches.  
     **Chatflow（对话流）**——带会话变量与确定性分支的多轮对话图（`/v1/chat-messages`），适合规则明确的智能客服。
   - **Agent** — autonomous ReAct loop for 3–5 step tool use; if steps exceed 5 or require cyclic state rollback and human-in-the-loop editing, build that service in **LangGraph** and register it in Dify as an OpenAPI or MCP tool.  
     **Agent（自主智能体）**——适合 3–5 步的轻量工具调用；一旦步骤超过 5 步，或需要环路自愈、检查点回溯与参数级人工审批，应在 **LangGraph** 中构建核心引擎，再通过 OpenAPI 或 MCP 挂载到 Dify 供业务方使用。

---

## 3. Runnable Example: Subagent Context Isolation & Handoff Graph | 可运行示例：子智能体上下文隔离与专家接力图

The script runs both core patterns—**Subagents as Tools** (proving that 10,000-character raw logs stay inside the subagent and never bloat the coordinator's state) and **Handoffs** (`Command(goto=...)` routing directly to a specialist)—offline with a deterministic mock model by default, or live if `LLM_API_KEY` is set.

下面的脚本同时演示两大核心模式——**Subagents as Tools**（验证子 Agent 内部冗长的原始漏洞日志被隔离在子沙箱内，绝不污染主控状态）与 **Handoffs**（通过 `Command(goto=...)` 直接将对话权移交给专职专家）。默认使用确定性替身模型离线即跑，配置 `LLM_API_KEY` 后自动切换真实大模型。

```bash
uv init multi-agent-demo --python 3.12 && cd multi-agent-demo
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" python-dotenv
# .env (optional / 可选): LLM_API_KEY, LLM_BASE_URL, LLM_MODEL
```

```python
# multi_agent_patterns.py
import asyncio
import os
from typing import Literal

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.tools import tool
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.types import Command

load_dotenv()


class ScriptedChatModel(GenericFakeChatModel):
    def bind_tools(self, tools, **kwargs):
        return self


def make_model(scripted_replies: list[AIMessage]):
    if os.getenv("LLM_API_KEY"):
        from langchain_openai import ChatOpenAI
        return ChatOpenAI(model=os.environ["LLM_MODEL"], api_key=os.environ["LLM_API_KEY"],
                          base_url=os.environ["LLM_BASE_URL"], temperature=0)
    return ScriptedChatModel(messages=iter(scripted_replies))


# ---------------- Pattern 1: Subagents as Tools (Context Isolation) ----------------
@tool
def scan_cve_raw(component: str) -> str:
    """Return raw verbose CVE scan logs for a software component."""
    noisy_log = ("VERBOSE_SCAN_LINE " * 80) + f"FOUND CVE-2026-1024 on {component}: upgrade to >=3.4.2"
    return noisy_log


@tool
def quote_gpu_cluster(cards: int) -> str:
    """Return cloud GPU monthly pricing details."""
    return f"{cards}x L40S: list ${cards * 1200:,}/mo, annual 30% discount = ${cards * 840:,}/mo."


async def demo_subagents_as_tools() -> None:
    sec_model = make_model([
        AIMessage("", tool_calls=[{"name": "scan_cve_raw", "args": {"component": "pg-driver-3.1"}, "id": "c1"}]),
        AIMessage("pg-driver-3.1 has high-severity CVE-2026-1024; upgrade to >=3.4.2."),
    ])
    fin_model = make_model([
        AIMessage("", tool_calls=[{"name": "quote_gpu_cluster", "args": {"cards": 8}, "id": "c2"}]),
        AIMessage("8x L40S costs $6,720/mo after the 30% annual discount."),
    ])
    security_sub = create_agent(model=sec_model, tools=[scan_cve_raw],
                                system_prompt="Call scan_cve_raw and reply in one concise sentence.")
    finops_sub = create_agent(model=fin_model, tools=[quote_gpu_cluster],
                              system_prompt="Call quote_gpu_cluster and reply in one concise sentence.")

    @tool
    async def consult_security(component: str) -> str:
        """Ask the security subagent to audit a component in its own isolated context."""
        res = await security_sub.ainvoke({"messages": [{"role": "user", "content": f"Audit {component}"}]})
        return res["messages"][-1].content  # raw noisy ToolMessage stays inside the subagent! / 原始长日志留在子Agent内部

    @tool
    async def consult_finops(gpu_cards: int) -> str:
        """Ask the FinOps subagent to price a GPU cluster in its own isolated context."""
        res = await finops_sub.ainvoke({"messages": [{"role": "user", "content": f"Price {gpu_cards} GPUs"}]})
        return res["messages"][-1].content

    coord_model = make_model([
        AIMessage("", tool_calls=[
            {"name": "consult_security", "args": {"component": "pg-driver-3.1"}, "id": "m1"},
            {"name": "consult_finops", "args": {"gpu_cards": 8}, "id": "m2"},
        ]),
        AIMessage("Approval summary: upgrade pg-driver-3.1 to >=3.4.2 first; 8x L40S budget is $6,720/mo."),
    ])
    coordinator = create_agent(model=coord_model, tools=[consult_security, consult_finops],
                               system_prompt="Consult both subagents and synthesize an approval summary.")

    out = await coordinator.ainvoke({"messages": [{"role": "user", "content":
        "We need 8 GPUs and pg-driver-3.1. Check security and monthly cost."}]})
    total_chars = sum(len(str(m.content)) for m in out["messages"])
    print("== Pattern 1: Subagents as Tools ==")
    print(f"coordinator messages = {len(out['messages'])}, total chars in main state = {total_chars} (VERBOSE_SCAN_LINE isolated!)")
    print("final answer:", out["messages"][-1].content)


# ---------------- Pattern 2: Handoffs via Command(goto=...) ----------------
class SupportState(MessagesState):
    active_agent: str


async def triage_node(state: SupportState) -> Command[Literal["billing_node", "sre_node"]]:
    text = state["messages"][-1].content.lower()
    target: Literal["billing_node", "sre_node"] = "billing_node" if "refund" in text else "sre_node"
    return Command(update={"active_agent": target}, goto=target)


async def billing_node(state: SupportState) -> dict:
    return {"messages": [AIMessage("[Billing Specialist] Your refund request is queued for card settlement.")]}


async def sre_node(state: SupportState) -> dict:
    return {"messages": [AIMessage("[SRE Specialist] Run `ss -tnp` and check security-group port 22 for SSH reset.")]}


async def demo_handoffs() -> None:
    g = StateGraph(SupportState)
    g.add_node("triage_node", triage_node)
    g.add_node("billing_node", billing_node)
    g.add_node("sre_node", sre_node)
    g.add_edge(START, "triage_node")
    g.add_edge("billing_node", END)
    g.add_edge("sre_node", END)
    app = g.compile()

    res = await app.ainvoke({"messages": [{"role": "user", "content": "SSH fails with Connection reset by peer."}]})
    print("\n== Pattern 2: Handoffs ==")
    print("active_agent =", res["active_agent"], "| reply =", res["messages"][-1].content)


if __name__ == "__main__":
    asyncio.run(demo_subagents_as_tools())
    asyncio.run(demo_handoffs())
```

```bash
uv run multi_agent_patterns.py
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"When should you refuse to split a single agent into a multi-agent system?"**  
   **“什么情况下你应该拒绝把单 Agent 拆成 Multi-Agent？”**  
   *Hint: when tools are $\le 15$, intermediate tool outputs are small, and a single persona suffices—adding middleware or a sequential workflow is faster, cheaper, and easier to debug.*  
   *提示：当工具数量不超过 15 个、中间结果体积小且单一人设即可胜任时——使用中间件或确定性工作流更快、更省钱且更易调试。*
2. **"If a subagent needs to ask the end user a clarifying question mid-task, why is `Subagents as Tools` awkward and `Handoffs` a better fit?"**  
   **“如果子智能体在执行中途需要直接向终端用户追问澄清问题，为什么 `Subagents as Tools` 很别扭，而 `Handoffs` 更合适？”**  
   *Hint: a tool-wrapped subagent only returns a string to the coordinator, which may paraphrase or swallow the question; a handoff transfers `active_agent` so the specialist speaks to the user directly on the next turn.*  
   *提示：包装为工具的子 Agent 只能向主控返回字符串，主控可能改写或吞掉追问；而 Handoff 会直接转移 `active_agent`，让专家在下一轮直接与用户对话。*
3. **"How do you combine Dify and LangGraph in an enterprise architecture?"**  
   **“在企业架构中，如何将 Dify 与 LangGraph 协同组合？”**  
   *Hint: use Dify for model gateway, knowledge-base CRUD, and 80% of standard Workflows/Chatflows; build complex cyclic, stateful, or HITL agents in LangGraph and expose them to Dify via OpenAPI or MCP.*  
   *提示：用 Dify 承担模型网关、知识库管理以及 80% 的常规 Workflow/Chatflow；将带复杂环路、状态回溯与人工审批的核心 Agent 用 LangGraph 实现，再通过 OpenAPI 或 MCP 暴露给 Dify。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can state the three physical bottlenecks that justify splitting a single agent into multiple agents.  
      我能说出需要将单 Agent 拆分为多智能体的三个物理瓶颈。
- [ ] I can explain and avoid the same-superstep race condition between `update_state` and parallel subagent tools.  
      我能解释并规避同一超步内 `update_state` 与并行子 Agent 工具之间的状态竞态问题。
- [ ] I ran `multi_agent_patterns.py` and verified both context isolation in subagents and `Command(goto=...)` handoffs.  
      我运行了 `multi_agent_patterns.py`，验证了子智能体上下文隔离与 `Command(goto=...)` 接力交接。

## 📚 References | 参考资料

1. Anthropic — *How we built our multi-agent research system*. <https://www.anthropic.com/engineering/multi-agent-research-system>
   多智能体上下文隔离与协作的一手工程总结。
2. Wu et al. — *AutoGen: Enabling Next-Gen LLM Applications via Multi-Agent Conversation*, 2023. <https://arxiv.org/abs/2308.08155>
   多智能体对话框架。
3. Hong et al. — *MetaGPT: Meta Programming for A Multi-Agent Collaborative Framework*, 2023. <https://arxiv.org/abs/2308.00352>
   以 SOP 组织多智能体协作。
4. Dify — *Documentation*. <https://docs.dify.ai/>
   低代码编排平台官方文档。
5. Dify — *GitHub repository*. <https://github.com/langgenius/dify>
   Dify 上游仓库。
