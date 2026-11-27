# Agent Interview Bible (1): Definition, Autonomy Spectrum & 3-Layer Architecture | AI Agent 面试宝典（一）：Agent 定义、决策权边界与三层工程架构

> **First-Principles Insight | 第一性原理洞察**  
> The difference between a pure LLM call, a Workflow, and an Agent is not "whether it calls tools"—it is **who holds the decision authority over the next step**. A Workflow's intelligence is written into code by the developer at build time; an Agent's intelligence emerges at runtime from the closed loop `Plan → Act → Observe → Refine`. And because runtime autonomy compounds errors, latency, and cost, production systems never ship a naked loop: they nest **Loop** (evidence-driven execution) inside **Graph** (explicit branches, parallelism, checkpoints), wrapped inside **Harness** (sandbox, permissions, context, observability).  
> 纯 LLM、Workflow 与 Agent 的本质区别不在“调不调工具”，而在**下一步做什么由谁拍板**。Workflow 的智能在开发期预先写死在代码里；Agent 的智能在运行期产生于“规划 → 行动 → 观察 → 修正”的闭环决策中。正因为运行期自主性会复利式放大错误、延迟与成本，生产系统绝不裸跑循环，而是采用三层嵌套工程底座：**Harness** 在最外层划定权限与环境红线，**Graph** 在中间层控制分支、并行与断点恢复，**Loop** 在节点内部基于客观证据闭环修正。

---

## 1. Pure LLM vs. Workflow vs. Agent: Where Does Authority Live? | 纯 LLM、Workflow 与 Agent 的决策权光谱

**High-Scoring Interview Opener | 高分破题一句话：**  
*"They are not distinguished by whether tools exist, but by whether the execution path is pre-determined by code or dynamically generated from observations at runtime."*  
*“三者的分水岭不是有没有工具，而是执行路径是由代码预先写死，还是在运行时根据观察结果动态生成。”*

| Dimension 维度 | Pure LLM 纯大模型调用 | Workflow 工作流 | Agent 智能体 |
| :--- | :--- | :--- | :--- |
| **Next-step authority**<br>**下一步决策权** | None (single-shot generation).<br>无（单次生成即结束）。 | **Developer** (edges fixed at build time).<br>**开发者**（路径在构建期写死，可预测）。 | **Model at runtime** (driven by goal & observation).<br>**运行时模型**（按目标与环境反馈动态选路）。 |
| **Tool orchestration**<br>**工具编排** | Usually none.<br>通常不用。 | Fixed sequence or rule-based branches.<br>固定工序或确定性规则分支。 | Model selects tools and parameters on the fly.<br>模型自主选择工具并组装参数。 |
| **Loop termination**<br>**循环终止条件** | 1 step.<br>单步。 | Fixed count or explicit rule.<br>固定次数或显式规则。 | Until goal is verified **or** budget/guardrail trips.<br>直至目标验真通过，**或**触发预算/护栏硬停。 |
| **Sweet spot**<br>**典型适用场景** | Summarization, translation, single-turn extraction.<br>摘要、翻译、单轮信息抽取。 | Ticket routing, compliance pipelines, SOP approvals.<br>工单路由、内容审核、固定 SOP 审批流。 | Root-cause debugging, deep research, multi-file coding.<br>故障排查、深度研究、跨文件编码修改。 |

> **Production Rule: Wrap the Agent in a Workflow | 生产铁律：外层 Workflow 包内层 Agent**  
> Never frame Workflow and Agent as mutually exclusive. In production, the outer **Workflow (`StateGraph`)** enforces deterministic boundaries, permissions, and audit gates; only open-ended nodes where the path cannot be enumerated delegate locally to an inner **Agent (`create_agent`)**.  
> 切忌把 Workflow 和 Agent 讲成非此即彼。工业界主流是**外层 Workflow 定边界、内层局部节点放 Agent**：路径可枚举、出错代价高的环节走确定性边；路径未知、需探索试错的节点才交给 ReAct 循环。

---

## 2. Parallel vs. Serial Execution: Hidden Assumption Conflicts | 并行与串行的取舍：隐性决策冲突

Why do multi-agent coding demos look fast on slides but fail to merge in reality? Because **parallelism breeds hidden assumption conflicts**.

为什么并行多智能体写代码在演示时很快，合并时却频频翻车？因为**并行天然滋生隐性假设冲突**。

- **The Flappy-Bird failure mode:** If Agent A draws the background in parallel with Agent B drawing the character, A may silently assume an *8-bit pixel style* while B assumes *3D realistic rendering*—their art styles and collision boxes cannot merge.  
  **隐性假设冲突案例：** 让 A 画背景、B 同时画角色，A 暗自假设 8-bit 像素风，B 暗自假设 3D 写实风——指令里都没写，合在一起时画风与碰撞框彻底不兼容。
- **The Read/Write Separation Iron Law | 读写分离铁律：**
  1. **Weakly coupled reads → Parallel (`Send`):** Translating 100 independent docs or retrieving from 3 independent sources can fan out into isolated worker contexts.  
     **弱耦合只读任务 → 并行（`Send`）：** 100 篇独立文档互译或三路独立检索，可分发到隔离的工作上下文并行提速。
  2. **Strongly coupled writes → Serial (`One Brain, One Stream`):** Core code edits, bug fixes, and long-chain reasoning must share **one ordered context** with lossless state compression so step $t+1$ sees every decision locked in step $t$.  
     **强耦合写操作 → 串行（单脑单流）：** 核心代码修改、修 Bug 与长链推理必须维护**同一条有序上下文**（配状态压缩），确保后一步永远知道前一步锁定的决策。

---

## 3. The 3-Layer Engineering Architecture: `Harness` → `Graph` → `Loop` | 三层嵌套工程底座

```mermaid
graph TD
    subgraph H["Outer Layer: Harness 运行环境与安全红线 (Can it run safely?)"]
        subgraph G["Middle Layer: Graph 流程骨架与状态控制 (How does the flow branch & recover?)"]
            N1["Node 1: Scope & Retrieve"] --> N2["Node 2: Inner Loop 证据闭环肌肉<br/>Observe → Act → Verify Evidence → Budget Guard"]
            N2 -->|"verified 通过"| N3["Node 3: Human Approval / Deliver"]
            N2 -->|"failed < max_retries"| N2
        end
    end
```

When an Agent fails in production, **debug from the outside in** (`Harness` → `Graph` → `Loop` → Model weights last):

当生产环境 Agent 出问题时，**排障顺序永远从外向内**（先查 `Harness` → 再查 `Graph` → 再查 `Loop` → 最后才怪模型智商）：

| Layer 层级 | Responsibility 职责边界 | Diagnostic Checklist 出问题先查什么 | LangChain / LangGraph Mapping 框架落地映射 |
| :--- | :--- | :--- | :--- |
| **1. Harness**<br>**地基与红线** | Tools, least-privilege permissions, sandbox, state persistence, tracing.<br>工具定义、最小权限、执行沙箱、状态持久化、全链路可观测。 | Are tool schemas ambiguous? Are permissions too wide/narrow? Is context flooded with noise?<br>工具描述是否含糊？权限是否越界或缺失？上下文是否被噪声淹没？ | `context_schema` permissions, `Checkpointer`, `Store`, focused toolset, LangSmith tracing. |
| **2. Graph**<br>**流程骨架** | Nodes, conditional edges, parallel fan-out/fan-in, human interrupts, checkpoint recovery.<br>节点粒度、条件分支、并行分发与汇总、人工审批暂停、断点恢复。 | Did a conditional edge route wrong? Are nodes cut too finely? Did parallel outputs collide?<br>条件边是否跳错？节点是否切得过碎？并行汇总是否丢状态？ | `StateGraph`, conditional edges, `Send` (isolated parallel reads), `interrupt()`. |
| **3. Loop**<br>**证据肌肉** | Observe → Decide → Execute → **Independent Evidence Verification** + budget/retry caps.<br>观察 → 决策 → 执行 → **独立证据验真** + 预算与重试封顶。 | Is there an objective verification step? Did it hit retry/token/step limits? Did it claim success without evidence?<br>有没有客观验证？是否触发步数/Token 上限？是否无证据自称完成？ | `create_agent` + `ToolRetryMiddleware`, `ModelCallLimitMiddleware`, `HumanInTheLoopMiddleware`. |

> **Rollout Order: Never Draw a Giant Graph on Day 1 | 演进顺序：切忌第一天画大图**  
> 1. **Start light:** minimal tools + a basic `Loop` to prove the task is solvable.  
>    **轻量起步：** 少量核心工具 + 基础 `Loop`，先验证任务能否跑通。  
> 2. **Collect traces:** record real tool calls, failure modes, and recurring trajectories.  
>    **沉淀轨迹：** 记录真实调用、失败原因与高频路径。  
> 3. **Solidify into a `Graph`:** turn only the recurring, rule-describable paths into explicit nodes and checkpoints.  
>    **固化成 `Graph`：** 只把反复出现、能用规则写清的路径收成显式节点与检查点。

---

## 4. Runnable Example: The `Harness → Graph → Loop` Reference Engine | 可运行示例：三层嵌套底座参考实现

The script below (`harness_graph_loop.py`) implements a complete, dependency-free `Harness → Graph → Loop` runtime and verifies four interview invariants:
1. **Harness permission & schema gate** blocks unauthorized or malformed tool calls before execution;  
   **Harness 权限与契约门禁**在执行前拦截越权或参数非法的调用；
2. **Parallel read (`Send`) vs. serial write** prevents hidden assumption conflicts;  
   **并行读与串行写分离**消除隐性决策冲突；
3. **Evidence-verified `Loop`** rejects an LLM's premature `"done"` claim until the objective verifier passes;  
   **证据闭环 `Loop`** 拒绝模型无证据的“自称完成”，直至独立校验器通过；
4. **Hard budget stop** halts a runaway loop and marks it `blocked` instead of silently succeeding.  
   **预算硬停**在超步数时中止并标记 `blocked`，绝不伪装成功。

```bash
python3 harness_graph_loop.py
```

```python
# harness_graph_loop.py
from dataclasses import dataclass, field
from typing import Callable


# ---------------- 1. Outer Layer: Harness (permissions, tools, audit trace) ----------------
@dataclass
class ToolSpec:
    name: str
    scope: str                                 # "read" or "write"
    fn: Callable[[dict], dict]


class Harness:
    def __init__(self, allowed_scopes: set[str]):
        self.allowed_scopes = allowed_scopes
        self.tools: dict[str, ToolSpec] = {}
        self.trace: list[dict] = []

    def register(self, spec: ToolSpec) -> None:
        self.tools[spec.name] = spec

    def invoke(self, tool_name: str, args: dict) -> dict:
        if tool_name not in self.tools:
            raise KeyError(f"Unknown tool: {tool_name}")
        spec = self.tools[tool_name]
        if spec.scope not in self.allowed_scopes:
            self.trace.append({"tool": tool_name, "status": "permission_denied"})
            raise PermissionError(f"Scope '{spec.scope}' not permitted for {tool_name}")
        out = spec.fn(args)
        self.trace.append({"tool": tool_name, "status": "ok", "out": out})
        return out


# ---------------- 2. Inner Layer: Evidence-Driven Loop ----------------
def run_evidence_loop(
    harness: Harness,
    state: dict,
    *,
    policy: Callable[[dict, int], tuple[str, dict] | None],
    verifier: Callable[[dict], tuple[bool, str]],
    max_steps: int = 3,
) -> dict:
    """Loop never trusts 'policy says stop' alone: verifier must confirm objective evidence."""
    for step in range(1, max_steps + 1):
        action = policy(state, step)
        if action is not None:
            tool_name, args = action
            state["last_tool_output"] = harness.invoke(tool_name, args)
        ok, reason = verifier(state)
        if ok:
            state["status"] = "verified_complete"
            state["steps_used"] = step
            return state
        state["last_verify_error"] = reason
    state["status"] = "blocked_budget_exceeded"
    state["steps_used"] = max_steps
    return state


# ---------------- 3. Middle Layer: Graph (parallel read -> serial write loop) ----------------
def execute_workflow_graph(harness: Harness, *, max_loop_steps: int = 3) -> dict:
    # Node 1 (Parallel Read): gather independent facts without mutating shared design decisions
    sources = ["weather_api", "hotel_db"]
    read_results = {src: harness.invoke("fetch_source", {"source": src})["data"] for src in sources}

    # Node 2 (Serial State Lock): lock shared style/constraint in one stream BEFORE writing
    state: dict = {
        "reads": read_results,
        "locked_constraint": "budget<=500",
        "draft": None,
        "last_verify_error": None,
    }

    # Policy simulates an agent that drafts a plan of cost 620 on step 1 (violating constraint),
    # then reads last_verify_error on step 2 and fixes cost to 450.
    def agent_policy(st: dict, step: int):
        cost = 620 if st["last_verify_error"] is None else 450
        return ("write_plan", {"cost": cost, "constraint": st["locked_constraint"]})

    # Independent verifier checks the actual artifact, never the model's self-report
    def verify_plan(st: dict) -> tuple[bool, str]:
        draft = st.get("last_tool_output")
        if not draft or draft["cost"] > 500:
            return False, f"cost {draft['cost'] if draft else 'None'} exceeds locked budget<=500"
        return True, "ok"

    return run_evidence_loop(harness, state, policy=agent_policy, verifier=verify_plan, max_steps=max_loop_steps)


def main() -> None:
    # 1. Harness blocks write tools when only 'read' scope is granted
    read_only = Harness(allowed_scopes={"read"})
    read_only.register(ToolSpec("fetch_source", "read", lambda a: {"data": f"ok:{a['source']}"}))
    read_only.register(ToolSpec("write_plan", "write", lambda a: {"cost": a["cost"]}))
    try:
        read_only.invoke("write_plan", {"cost": 400})
        raise AssertionError("write tool should have been blocked")
    except PermissionError:
        pass
    assert read_only.trace[-1]["status"] == "permission_denied"
    print("1. Harness guard: unauthorized write blocked and audited before execution")

    # 2. Full Graph + Loop: step 1 fails objective verification (cost=620), step 2 self-corrects (cost=450)
    full_harness = Harness(allowed_scopes={"read", "write"})
    full_harness.register(ToolSpec("fetch_source", "read", lambda a: {"data": f"ok:{a['source']}"}))
    full_harness.register(ToolSpec("write_plan", "write", lambda a: {"cost": a["cost"]}))
    result = execute_workflow_graph(full_harness, max_loop_steps=3)
    assert result["status"] == "verified_complete" and result["steps_used"] == 2
    assert result["last_tool_output"]["cost"] == 450
    print("2. Evidence Loop: rejected unverified step 1 (cost=620), converged on step 2 (cost=450)")

    # 3. Budget cap: if max_loop_steps=1, loop halts as 'blocked_budget_exceeded', never faking success
    capped = execute_workflow_graph(full_harness, max_loop_steps=1)
    assert capped["status"] == "blocked_budget_exceeded"
    print("3. Budget guard: halted at step cap with status='blocked_budget_exceeded' (no silent lie)")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Workflows can also call tools and branch on conditions. What is the real boundary between a Workflow and an Agent?"**  
   **“Workflow 也能调工具、走条件分支，它和 Agent 的真正边界到底在哪？”**  
   *Hint: the boundary is **who owns the control flow at runtime**. In a Workflow, the developer enumerates all nodes and transition predicates in advance; in an Agent, the model observes tool feedback and dynamically decides the next action and loop continuation. Production systems wrap an outer Workflow around inner Agent nodes.*  
   *提示：边界在于**运行时控制流归谁所有**。Workflow 的节点和转移条件由开发者预先穷举；Agent 则由模型根据环境反馈动态决定下一步动作与是否继续循环。生产上通常用外层 Workflow 包裹局部的 Agent 节点。*
2. **"When an online Agent keeps failing a task, why shouldn't your first move be swapping in a larger model or tweaking the prompt?"**  
   **“当线上 Agent 频繁任务失败时，为什么第一反应不能是换更大的模型或改 Prompt？”**  
   *Hint: most production failures live in the **Harness** (ambiguous tool schemas, missing permissions, noisy context) or the **Loop** (no objective verifier, missing retry/budget boundaries). Those outer layers are deterministic and inspectable; changing model weights before fixing broken tools or state handoffs just burns more tokens on the same bug.*  
   *提示：绝大多数线上故障出在 **Harness**（工具定义含糊、权限缺失、上下文噪声）或 **Loop**（缺少独立验真、缺少重试与预算边界）。外层是确定且可排查的；不修好工具契约和状态传递就换大模型，只是用更贵的单价复现同一个故障。*
3. **"When designing a multi-agent coding system, which steps can run in parallel and which must stay serial?"**  
   **“设计多智能体编码或创作系统时，哪些步骤可以并行，哪些必须串行？”**  
   *Hint: apply read/write separation. Independent information gathering (searching docs, scanning separate modules) can run in parallel (`Send`); any step that locks design assumptions or mutates shared artifacts (architecture style, variable names, schema changes) must run serially in one shared context stream to avoid hidden assumption conflicts.*  
   *提示：遵循读写分离原则。互不依赖的信息收集（查文档、扫描独立模块）可以并行（`Send`）；任何会锁定设计假设或修改共享产物的步骤（架构风格、接口签名、代码修改）必须在单条上下文流中串行推进，以消除隐性假设冲突。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can state the 3-part distinction between Pure LLM, Workflow, and Agent (decision authority, path determinism, cost/flexibility trade-off).  
      我能用“决策权归属、路径确定性、成本/灵活性交换”三句话讲清纯 LLM、Workflow 与 Agent 的区别。
- [ ] I can draw the nested `Harness → Graph → Loop` diagram and give the outside-in debugging order.  
      我能画出 `Harness → Graph → Loop` 三层嵌套图，并说出由外向内的排障顺序。
- [ ] I can explain why parallel writes cause hidden assumption conflicts and how `StateGraph` + `create_agent` combine Workflow and Agent.  
      我能解释并行写操作为何导致隐性决策冲突，以及如何用 `StateGraph` + `create_agent` 组合确定性与自主性。
- [ ] I ran `harness_graph_loop.py` and verified all three assertions.  
      我已运行 `harness_graph_loop.py` 并验证全部三项断言。

## 📚 References | 参考资料

1. Anthropic — *Building Effective Agents: Workflows vs. Agents*. <https://www.anthropic.com/research/building-effective-agents>  
   Anthropic 官方关于 Workflow 与 Agent 边界及组合模式的经典工程指南。
2. LangChain / LangGraph — *Agent architectures, `StateGraph`, `create_agent` & middleware*. <https://docs.langchain.com/oss/python/langgraph/workflows-agents>  
   LangGraph 官方工作流与智能体架构文档。
