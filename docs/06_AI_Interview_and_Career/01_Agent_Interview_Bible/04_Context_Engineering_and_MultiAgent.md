# Agent Interview Bible (4): Context Engineering & Multi-Agent Handoff | AI Agent 面试宝典（四）：上下文工程、无损状态压缩与多 Agent 委派契约

> **First-Principles Insight | 第一性原理洞察**  
> Even with a 1M-token window, stuffing everything into the prompt fails on three fronts: **TTFT latency** (KV-cache prefill grows with length), **compounding cost** (every loop iteration re-bills the entire history), and **context rot / *Lost in the Middle*** (signal density drops long before the window is full). Treat the context window as a **CPU workbench, not a warehouse**: run the `Select → Structure → Compact → Persist` loop on every turn, protect exact state (IDs, hard constraints, failed paths) on a **non-compressible whitelist**, and treat every multi-agent handoff as a **7-field structured brief** plus a **6-clause delegation contract**.  
> 即便上下文窗口达到百万 Token，无脑全量塞入依然会撞上三堵墙：**首字延迟（TTFT）**随长度攀升、**复利计费**（循环每一轮都为旧废话重复买单），以及远在塞满前就出现的**上下文腐烂与中间迷失（Lost in the Middle）**。上下文是**工作台而非仓库**：每轮循环执行“选、排、压、存”四步动作，把精确状态（单号、禁止项、失败路径）列入**不可摘要白名单**，并将每一次多智能体交接设计为**七字段结构化简报（Brief）**与**六条款派活合同**。

---

## 1. Why 1M Context Windows Still Need Trimming & The 4-Action Loop | 为什么百万窗口仍需取舍及“选、排、压、存”四步法

```mermaid
graph LR
    S["1. Select 选<br/>Relevance · Recency · Importance · Diversity"] --> P["2. Structure 排<br/>Partition: Rules / Memory / Tools / Task"]
    P --> C["3. Compact 压<br/>At natural safe-stops; whitelist exact state"]
    C --> D["4. Persist 存<br/>Cold facts → Store; active slots → Checkpointer"]
```

| Action 动作 | Core Rule 核心准则 | Fate of Information in the Window 窗口内信息的四种命运 |
| :--- | :--- | :--- |
| **1. Select 选** | Score by **Recency, Relevance, Importance, Diversity**; shrink chat history dynamically when tool schemas grow.<br>按**时效、相关、重要、多样**四维筛选；工具定义占空间大时动态收缩闲聊窗口。 | **Actively used high-value state** (current goal, hard constraints) $\rightarrow$ **keep on the workbench**.<br>**正在用的高价值状态**（当前目标、硬性禁止项）$\rightarrow$ **留在台面**。 |
| **2. Structure 排** | Partition into distinct XML/role blocks so the model never confuses *system rules*, *retrieved facts*, and *user task*.<br>严格分区摆放，让模型分清哪是规矩、哪是事实、哪是当前任务。 | **Needed soon but verbose** (long tool JSON, 50-turn history) $\rightarrow$ **compact into state summary** (`ClearToolUsesEdit`).<br>**短期要用但极啰嗦**（大段工具原始返回）$\rightarrow$ **逻辑脱水/摘要**。 |
| **3. Compact 压** | Trigger at **natural safe-stops** (end of a tool call or sub-task) around 60–70% capacity—never wait until 100% full.<br>在 60–70% 水位的**自然停点**（子任务完结处）主动压缩，别等溢出。 | **Used once and obsolete** (raw stack traces after fix, dead-end chatter) $\rightarrow$ **drop**.<br>**用完不再碰的弯路与冗长日志** $\rightarrow$ **直接丢弃**。 |
| **4. Persist 存** | Offload long-term preferences/facts to `Store`; keep current thread progress in `Checkpointer`.<br>跨会话事实退入外部 `Store`；当轮进度留在 `Checkpointer`。 | **Not needed now, needed next month** (user profile, project conventions) $\rightarrow$ **persist to external store**.<br>**眼下不用、以后必用** $\rightarrow$ **存入外部记忆库**。 |

---

## 2. State Fidelity: What Must NEVER Be Summarized Away | 状态保真：压缩时绝对不能被摘要吃掉的四类信息

**Interview Question | 面试原题：** *"When context gets too long and you run summarization, what information must never be compressed by a free-form summary?"*  
**“上下文太长需要压缩时，哪些信息绝对不能交给自由文本摘要？”**

Free-form narrative summaries read nicely but lose exact tokens that downstream tools require. Separate **narrative history** (compressible) from **structured execution state** (whitelist-protected, never summarized):

叙事式摘要读起来很通顺，却会抹掉下游工具执行必需的精确字符。必须把**聊天叙述**（可摘要）与**结构化执行状态**（白名单保护、严禁摘要）彻底分离：

| Protected Category 保护类别 | Concrete Examples 具体例子 | What Happens If Summarized 被摘要吃掉后的灾难后果 |
| :--- | :--- | :--- |
| **1. Versioned Goal & Forbidden Constraints**<br>**带版本号的目标、验收标准与禁止项** | `goal_v2: "refactor auth"`, `forbidden: ["DO NOT modify public API /v1/login"]`.<br>最新修改后的目标版本号、严禁触碰的接口或目录红线。 | The agent reverts to `goal_v1` or edits the forbidden public API.<br>智能体退回旧目标，或顺手把禁止修改的公共接口改坏。 |
| **2. Exact Tool Identifiers & Payloads**<br>**工具返回里的精确字段（一字不差）** | `order_id="ORD-98124"`, `payment_id`, file paths, primary keys, error codes.<br>订单号、支付单号、文件路径、数据库主键、精确错误码。 | Summary says *"payment succeeded"*, leaving the next step without the `payment_id` needed for invoicing.<br>摘要写成“支付已完成”，下一步开票时却拿不到 `payment_id`。 |
| **3. Failed Paths & Root Causes**<br>**已试过的失败路径与原因** | `tried: [{"approach": "pool_size=50", "failed_because": "connection_leak_in_worker"}]`.<br>哪些方案试过、哪条测试没过、哪个权限被拒。 | The agent forgets *why* Approach A failed and repeats the exact same dead end.<br>下一轮把刚踩过的死胡同原封不动再走一遍。 |
| **4. Evidence Sources & Timestamps**<br>**证据出处与时效戳** | `source_doc="policy.md#L42"`, `queried_at="2026-11-27T09:00Z"`, `user_confirmed_at`.<br>引用原文定位、外部数据查询时间、用户确认时间。 | Stale state is reused days later without re-validation.<br>暂停几天后续跑时，拿过期状态当新鲜事实用。 |

> **How to Verify Your Compaction | 如何验证压缩合格：**  
> Take the compacted state **alone** into a fresh context window and resume the task. It passes only if the agent **(1) picks the right next step, (2) obeys every forbidden constraint, and (3) cites exact IDs and failure history without re-running dead ends**.  
> 把压缩后的产物**单独**放进一个全新窗口续跑，看三件事：**能否选对下一步、是否遵守所有禁止项、能否复现关键 ID 且不重走死路**。

---

## 3. Multi-Agent Context Handoff & The 6-Clause Delegation Contract | 多 Agent 上下文交接与六条款委派合同

Empirical studies on 1,600+ multi-agent traces show nearly **40% of failures happen at handoff boundaries**—either because full-history forwarding drowns the sub-agent in noise, or because a vague 1-line prompt omits constraints and tried dead ends.

对 1,600+ 条真实多智能体轨迹的分析表明，近 **40% 的失败发生在交接边界**——要么无脑转发十万 Token 全量历史把子 Agent 淹没，要么只甩一句模糊指令丢掉了约束与前人踩过的坑。

### 3.1 Four Handoff Topologies (`Externalize · Select · Compress · Isolate`) | 四种交接机制对比

| Handoff Mechanism 交接机制 | Token Cost 成本 | Best Use Case & Guardrail 适用场景与护栏 |
| :--- | :--- | :--- |
| **Full History Forwarding**<br>**全量历史转发** | $O(N \times \text{turns})$ (explodes)<br>随跳数爆炸 | Only for $\le 2$ hops where exact wording is critical.<br>仅限两跳以内的极短链。 |
| **7-Field Structured Brief (Default)**<br>**七字段结构化简报（生产默认）** | $O(1)$ (~1–2k tokens)<br>成本恒定 | Passes: **(1) Task, (2) Constraints, (3) Locked decisions + why, (4) Failed paths, (5) Tagged conclusions (`tool_verified` vs. `inferred`), (6) Confidence/completeness, (7) Pointer to raw artifact**.<br>传递**任务、约束、已锁决策、失败路径、带来源标签的结论、置信度、原文指针**。 |
| **Append-Only Audited Blackboard**<br>**只追加审计黑板** | $O(k)$ per read<br>按需读取 | Never use an unattributed mutable global dict (one agent's hallucination gets laundered into "fact"). Every entry must be **append-only, signed by author, and tagged with evidence + confidence**.<br>严禁做成无署名的可变全局变量（防幻觉被洗白成事实）；必须**只追加、带作者署名、标明证据与置信度**。 |
| **Stateless Sub-Agent + Contract**<br>**无状态子 Agent + 派活合同** | Lowest (isolated window)<br>上下文防火墙 | Sub-agent explores 50k tokens inside its own clean window (`SubAgentMiddleware` / `Send`) and returns only a verified 1k-token deliverable.<br>子 Agent 在独立窗口内探索数万 Token，只向主窗口交回千字结构化结论。 |

### 3.2 The 6-Clause Delegation Contract | 主从委派的“六条款 + 三红线 + 五质检”合同

- **6 Clauses on Dispatch (派活六条款):** **(1) Concrete Goal** (*"bottlenecks in domestic lithography supply chain"*, not *"research chips"*), **(2) Scope** (time/region), **(3) Tool Permissions**, **(4) Priority References + Known Gaps**, **(5) Deliverable Schema**, **(6) Pass/Fail Acceptance Criteria**.  
  **派活六条款：** ① 具体目标、② 时间与范围、③ 工具权限、④ 优先资料与**已知空白**、⑤ 交付物格式、⑥ 验收标准。
- **3 Hard Red Lines (三道硬约束):** Token budget, wall-clock deadline, and forbidden actions (e.g., no unwhitelisted domains).  
  **三道硬约束：** Token 预算、最晚交差时间、绝对禁止动作。
- **5 Return QA Fields (回传五项质检):** Core conclusion, evidence citations, confidence score, open questions, and resource usage.  
  **回传五项质检：** 核心结论、证据出处、置信度、遗留问题、资源消耗。

---

## 4. Runnable Example: Whitelist-Protected Compactor & Audited Multi-Agent Handoff | 可运行示例：白名单无损压缩器与多 Agent 契约交接

```bash
python3 context_and_handoff.py
```

```python
# context_and_handoff.py
from dataclasses import dataclass, field


# ---------------- 1. Whitelist-Protected State Compactor ----------------
@dataclass
class WorkbenchContext:
    goal_version: int
    goal_text: str
    forbidden: list[str]                           # PROTECTED: never summarized away
    exact_artifacts: dict[str, str]                # PROTECTED: IDs, paths, error codes
    failed_paths: list[dict[str, str]]             # PROTECTED: dead ends + root causes
    dialogue_turns: list[str] = field(default_factory=list)
    tool_raw_outputs: list[str] = field(default_factory=list)
    rolling_summary: str = ""

    def compact_at_safe_stop(self, keep_recent_turns: int = 2) -> dict:
        """Compress verbose narrative & raw tool dumps while keeping 100% of state whitelist."""
        old_turns = self.dialogue_turns[:-keep_recent_turns] if keep_recent_turns else self.dialogue_turns
        self.dialogue_turns = self.dialogue_turns[-keep_recent_turns:] if keep_recent_turns else []
        # Clear bulky raw tool outputs (like ClearToolUsesEdit); exact IDs already live in exact_artifacts
        cleared_chars = sum(len(x) for x in self.tool_raw_outputs)
        self.tool_raw_outputs.clear()
        if old_turns:
            self.rolling_summary = f"[Summary of {len(old_turns)} turns: discussed {self.goal_text}]"
        return {
            "goal": (self.goal_version, self.goal_text),
            "forbidden": list(self.forbidden),
            "exact_artifacts": dict(self.exact_artifacts),
            "failed_paths": list(self.failed_paths),
            "rolling_summary": self.rolling_summary,
            "recent_turns": list(self.dialogue_turns),
            "cleared_tool_chars": cleared_chars,
        }


# ---------------- 2. 7-Field Structured Brief & 6-Clause Delegation Contract ----------------
@dataclass(frozen=True)
class DelegationContract:
    goal: str
    scope: str
    allowed_tools: tuple[str, ...]
    known_gaps: tuple[str, ...]
    output_schema: tuple[str, ...]
    acceptance_min_sources: int
    token_budget: int


@dataclass(frozen=True)
class HandoffBrief:
    task_restated: str
    constraints: tuple[str, ...]
    locked_decisions: tuple[str, ...]
    failed_paths: tuple[str, ...]
    conclusions: tuple[tuple[str, str], ...]       # (claim, source_tag: "tool_verified" | "inferred")
    confidence: float
    raw_artifact_pointer: str


def run_isolated_subagent(contract: DelegationContract, upstream_brief: HandoffBrief) -> dict:
    """Sub-agent runs in a clean window: sees ONLY the contract + brief, never the 50k parent chat."""
    # Verify the sub-agent does not repeat upstream failed paths
    plan = [step for step in ("scrape_blocked_site", "query_sec_filings", "cross_check_suppliers")
            if step not in upstream_brief.failed_paths]
    deliverable = {
        "conclusion": "Photoresist & metrology tools remain the top 2 bottlenecks.",
        "sources": ["sec_10k_2026.pdf#p14", "semi_supply_db#row_88"],
        "confidence": 0.91,
        "open_questions": ["Q4 yield of domestic ArFi immersion line"],
        "tokens_spent": 1420,
        "executed_plan": plan,
    }
    # Contract acceptance gate at the boundary
    assert deliverable["tokens_spent"] <= contract.token_budget, "Exceeded sub-agent token budget!"
    assert len(deliverable["sources"]) >= contract.acceptance_min_sources, "Failed minimum source requirement!"
    assert all(k in deliverable for k in contract.output_schema), "Deliverable violated output schema!"
    return deliverable


def main() -> None:
    # 1. Compaction preserves exact IDs, forbidden rules, and failed paths while shedding 95%+ of raw text
    ctx = WorkbenchContext(
        goal_version=2,
        goal_text="Fix checkout timeout without touching /v1/pay signature",
        forbidden=["DO NOT modify public /v1/pay signature", "DO NOT drop audit table"],
        exact_artifacts={"order_id": "ORD-98124", "payment_id": "pay_7731", "failing_test": "test_checkout.py::test_race"},
        failed_paths=[{"approach": "increase_pool_to_100", "reason": "leaked_connections_in_retry_loop"}],
        dialogue_turns=[f"Turn {i}: user and assistant verbose discussion..." * 20 for i in range(12)],
        tool_raw_outputs=["{" + '"log_line": "verbose stack trace...", ' * 150 + "}" for _ in range(5)],
    )
    before_chars = sum(len(t) for t in ctx.dialogue_turns) + sum(len(o) for o in ctx.tool_raw_outputs)
    snapshot = ctx.compact_at_safe_stop(keep_recent_turns=2)
    after_chars = len(str(snapshot))

    assert snapshot["exact_artifacts"]["order_id"] == "ORD-98124"
    assert "DO NOT modify public /v1/pay signature" in snapshot["forbidden"]
    assert snapshot["failed_paths"][0]["approach"] == "increase_pool_to_100"
    assert after_chars < before_chars * 0.15
    print(f"1. State compaction: {before_chars:,} chars -> {after_chars:,} chars ({after_chars/before_chars:.1%}); 100% of IDs/constraints/failed paths preserved")

    # 2. Multi-agent delegation: sub-agent skips upstream failed path and passes 5-point QA gate
    contract = DelegationContract(
        goal="Identify top 2 supply-chain bottlenecks in domestic lithography",
        scope="CN market, 2025-2026",
        allowed_tools=("query_sec_filings", "cross_check_suppliers"),
        known_gaps=("Need verified component-level bottlenecks, not macro summaries",),
        output_schema=("conclusion", "sources", "confidence", "open_questions", "tokens_spent"),
        acceptance_min_sources=2,
        token_budget=3000,
    )
    brief = HandoffBrief(
        task_restated=contract.goal,
        constraints=("Cite primary filings only",),
        locked_decisions=("Focus on DUV/EUV subsystems",),
        failed_paths=("scrape_blocked_site",),     # Sub-agent must NOT retry this dead end!
        conclusions=(("Optics and light source already covered by Agent A", "tool_verified"),),
        confidence=0.95,
        raw_artifact_pointer="store://runs/r_88/agent_a_raw.json",
    )
    result = run_isolated_subagent(contract, brief)
    assert "scrape_blocked_site" not in result["executed_plan"]
    assert len(result["sources"]) == 2 and result["tokens_spent"] <= 3000
    print("2. Multi-agent contract: sub-agent skipped dead end 'scrape_blocked_site' and passed 5-field QA gate")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Models now support 1M+ token context windows. Why do we still need context trimming and compaction?"**  
   **“现在大模型已经支持百万级 Token 窗口了，为什么还要做上下文裁剪与压缩？”**  
   *Hint: three reasons—(1) **Latency**: TTFT scales with prompt length; (2) **Cost**: an Agent loop running 15 steps pays for the accumulated history 15 times; (3) **Context rot & Lost in the Middle**: irrelevant tool dumps and obsolete turns dilute attention long before the window is full, causing the model to forget early constraints.*  
   *提示：三个硬原因——① **首字延迟（TTFT）**随上下文长度增长；② **复利成本**：15 步循环会把垫底的历史废话重复计费 15 次；③ **上下文腐烂与中间迷失**：无关的工具原始返回和过期对话在远未塞满窗口时就会稀释注意力，导致模型忘掉最初的安全约束。*
2. **"How do you test whether your context summarization algorithm is actually safe for multi-step Agent execution?"**  
   **“你怎么验证你的上下文摘要算法在多步 Agent 任务里真的安全可用？”**  
   *Hint: don't judge the summary by ROUGE or how fluent it reads. Run a **continuation test**: take a mid-task trajectory, compact it, feed **only** the compacted context into a fresh session, and verify whether the agent (a) picks the right next tool, (b) respects all forbidden constraints, (c) uses exact IDs (`order_id`), and (d) avoids repeating already-failed approaches.*  
   *提示：绝不能看摘要写得通不通顺或 ROUGE 分数。必须做**断点续跑测试**：截取跑了一半的任务轨迹进行压缩，**只把压缩后的上下文**喂给新窗口续跑，检验四件事：下一步工具选得对不对、禁止项有没有违背、精确单号有没有丢、试错过的死路有没有重走。*
3. **"Why do ~40% of multi-agent failures happen at handoff boundaries, and how do you prevent a sub-agent's speculation from becoming a 'fact' downstream?"**  
   **“为什么近四成多智能体故障出在交接边界？怎么防止上游子 Agent 的脑补猜测到了下游被当成既定事实？”**  
   *Hint: forwarding raw chat logs drowns the receiver, while prose summaries launder guesses into facts. Use an isolated window per sub-agent (`Send` / `SubAgentMiddleware`) and pass a **7-field structured brief** where every conclusion carries an explicit provenance tag (`tool_verified` vs. `model_inferred`) plus a pointer to the raw artifact.*  
   *提示：转发全量历史会淹没接收方，而散文式摘要会把猜测洗白成事实。解法是为每个子 Agent 开启隔离窗口，交接时强制使用**七字段结构化简报**，每条结论必须带来源标签（`tool_verified` 工具实测 vs `model_inferred` 模型推断）以及指向原始证据的指针。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain the 4-action context loop (`Select, Structure, Compact, Persist`) and why compaction should happen at natural safe-stops.  
      我能讲清上下文管理“选、排、压、存”四步循环，以及为何要在任务自然停点主动压缩。
- [ ] I can list the 4 categories on the non-compressible whitelist (versioned goals/forbidden rules, exact IDs, failed paths, evidence timestamps).  
      我能列出不可摘要白名单的四类信息（带版本目标与禁止项、精确 ID、失败路径、证据时间戳）。
- [ ] I can specify the 7 fields of a multi-agent handoff brief and the 6 clauses of a delegation contract.  
      我能默写多 Agent 交接简报的七个字段与委派合同的六个条款。
- [ ] I ran `context_and_handoff.py` and verified both state-preserving compaction and contract-checked delegation.  
      我已运行 `context_and_handoff.py` 并验证保真压缩与多 Agent 契约验收。

## 📚 References | 参考资料

1. Anthropic — *Context Engineering for AI Agents & Multi-Agent Research System*. <https://www.anthropic.com/engineering/built-multi-agent-research-system>  
   Anthropic 关于上下文工程、安全停点压缩与多智能体研究系统隔离交接的工程复盘。
2. LangChain — *`SummarizationMiddleware`, `ContextEditingMiddleware` (`ClearToolUsesEdit`) & `SubAgentMiddleware`*. <https://docs.langchain.com/oss/python/langchain/context-engineering>  
   LangChain 上下文工程与子智能体隔离中间件文档。
