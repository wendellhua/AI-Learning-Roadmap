# Evaluation Methodology (3): Enterprise Agent Implementation Playbook, PASF Scoring & TCO | 生产级评测体系（三）：企业级 Agent 五阶段实施方法论、适配度评估与选型账本

> **First-Principles Insight | 第一性原理洞察**  
> Gartner warns that **40%+ of enterprise Agentic AI projects are canceled before production**, and 88% die in the gap between demo and rollout—not because the foundation model is weak, but because teams **automate the wrong workflow** or **skip engineering governance**. A successful enterprise rollout follows a strict discipline: **(1) Gate every candidate workflow with `ARR` + `PASF` 8-dimension scoring + the 7 Red-Line Questions before writing a single line of code**; **(2) Execute the 5-Phase Implementation Playbook** (`Phase 0 Discovery 20 Questions → Phase 1 3-Layer Knowledge Base → Phase 2 Charter-First Agent Dev → Phase 3 Shadow-Mode Hardening → Phase 4 Flywheel Operations`); and **(3) Size your stack by 3-Year TCO and data sensitivity** (API vs. Hybrid vs. Full Privatization).  
> Gartner 预警**超过 40% 的企业级 Agent 项目会在投产前被取消**，88% 死在从 Demo 到生产的鸿沟里——主因不是模型不够强，而是**选错了不该自动化的场景**或**跳过了工程治理**。一套能活到产生真实 ROI 的企业级交付体系建立在三条铁律上：**（1）动手前先过 `ARR` 三字母速判、`PASF` 八维量化评分与“不该用 AI 的 7 问红线”**；**（2）严格执行五阶段实施方法论**（`Phase 0 诊断二十问 → Phase 1 三层知识库 → Phase 2 Charter 先行开发 → Phase 3 影子模式加固 → Phase 4 飞轮运营`）；**（3）按三年总拥有成本（TCO）与数据敏感分级决定技术栈**（纯 API、混合云路由、或全私有化）。

---

## 1. Pre-Project Gate: Should This Workflow Be Automated? (`ARR` + `PASF` + 7 Red Lines) | 立项门禁：什么工作真正适合交给 AI Agent？

### 1.1 The 3-Step Qualification Funnel | 三步立项筛选漏斗

```mermaid
graph LR
    S0["Candidate Workflow 候选业务流"] --> S1{"Step 1: ARR 10-Second Check<br/>Autonomous · Recurring · Reviewable?"}
    S1 -->|"No 任一不满足"| K1["Reject / Plain Script 淘汰或走普通脚本"]
    S1 -->|"Yes 全通过"| S2{"Step 2: 7 Red-Line Questions<br/>Legal liability · Irreversible · Compliance ban?"}
    S2 -->|"Hit red line 触碰红线"| K2["Human-Led / Copilot Only 仅限人工主导辅助"]
    S2 -->|"Clear 未触红线"| S3{"Step 3: PASF 8D Score (0..10)<br/>Weighted suitability score"}
    S3 -->|"≥ 7.0"| A1["Immediate Automation 立即立项"]
    S3 -->|"5.5 - 6.9"| A2["Pilot with Tier-3/4 HITL Gate 带强人工门控试点"]
    S3 -->|"< 5.5"| K3["Do Not Build 暂缓/禁区"]
```

- **Step 1 — `ARR` Three-Letter Filter (10 seconds):**  
  **第一步——`ARR` 三字母速判：**
  1. **Autonomous (可自主):** Can the core loop run without real-time human hand-holding at every step?  
     无需人类每步实时搀扶即可跑通主干？
  2. **Recurring (高频重复):** Does it run multiple times per day? (Where labor cost is low, low-frequency tasks never pay back implementation cost.)  
     频率是否达到每日多次？（在人力成本较低的市场，低频任务永远收不回实施成本。）
  3. **Reviewable (易核验):** Is human verification time $< 50\%$ of manual execution time? (If checking the AI's work takes longer than doing it yourself, **botsitting cost** wipes out ROI.)  
     人工核验耗时是否小于自己重做耗时的 $50\%$？（否则“陪跑核验成本”会彻底吃光提效收益。）

- **Step 2 — The 7 Red-Line Questions (Any "Yes" Forbids Full Autonomy) | 不该全自动化的 7 问红线清单：**
  1. **Legal liability:** Must a natural person bear legal responsibility if it errs (clinical diagnosis, judicial ruling)?  
     AI 犯错后是否必须由自然人承担法律责任（如独立医疗诊断、司法裁决）？
  2. **Irreversible high cost:** Does a mistake cause irreversible financial/data loss (direct wire transfer, production DB drop)?  
     操作是否不可逆且代价极高（直接打款、删生产库）？
  3. **Human trust:** Does success depend on interpersonal empathy/trust (grief counseling, key-account negotiation)?  
     成败是否取决于人与人的深度信任与共情？
  4. **Out-of-distribution creation:** Does it require inventing paradigms absent from training data?  
     是否需要创造训练分布之外的全新范式？
  5. **Regulatory ban:** Do regulations forbid automated decision-making without human intervention?  
     法律法规是否明令禁止无人工介入的全自动决策？
  6. **Undigitized tacit craft:** Is the core know-how locked in physical intuition with zero written records?  
     核心诀窍是否完全无法数据化？
  7. **High socio-political sensitivity:** Does it involve sensitive public-opinion or cultural judgment?  
     是否涉及高度敏感的社会舆情判断？

- **Step 3 — `PASF` 8-Dimension Weighted Score (0–10 Scale) | `PASF` 八维度量化评分：**

| Dimension 维度 | Weight 权重 | Scoring Anchor ($0 \to 10$) 评分锚点 |
| :--- | :--- | :--- |
| **D1. Structurability** 可结构化程度 | $0.20$ | Unstructured chaos ($0$) $\to$ clear inputs, decision tree & schema ($10$) |
| **D2. Risk Safety** 容错安全度 | $0.20$ | Catastrophic error cost ($0$) $\to$ low blast radius & sandboxed ($10$) |
| **D3. Reversibility** 可逆性 | $0.15$ | Irreversible external action ($0$) $\to$ one-click rollback / draft mode ($10$) |
| **D4. Data Readiness** 数据与文档质量 | $0.15$ | Scattered oral lore ($0$) $\to$ clean, versioned docs & golden cases ($10$) |
| **D5. Rule Clarity** 规则边界清晰度 | $0.10$ | Pure subjective taste ($0$) $\to$ explicit SOP & pass/fail criteria ($10$) |
| **D6. Frequency** 执行频次 | $0.10$ | Quarterly ($0$) $\to$ hundreds of times daily ($10$) |
| **D7. Exception Sparsity** 异常稀疏度 | $0.05$ | Every case is an exception ($0$) $\to$ $>85\%$ standard path ($10$) |
| **D8. Stakeholder Alignment** 干系人支持度 | $0.05$ | No owner / hostile users ($0$) $\to$ clear single owner & budget ($10$) |

> **Why Step Count Must Be Capped at 3–5 Steps | 为什么生产级 Agent 必须限制步数与配四级风险门控：**  
> Even if single-step accuracy is $p = 0.88$, a 10-step unguarded chain succeeds only $0.88^{10} \approx \mathbf{27.9\%}$ of the time! Production workflows keep autonomous spans to **3–5 steps** and enforce **4-Tier Action Risk Control**: **Tier 1** (Read-only $\to$ auto), **Tier 2** (Idempotent/reversible $\to$ auto + alert), **Tier 3** (Compensable $\to$ parallel window approval), **Tier 4** (Irreversible payment/delete $\to$ **mandatory synchronous `interrupt()` human approval**).  
> 即便单步准确率高达 $88\%$，连续 10 步无门控串联的成功率也只有 $0.88^{10} \approx \mathbf{27.9\%}$！因此生产系统必须将单次自主跨度控制在 **3–5 步**以内，并实施**四级行动风险控制**（只读自动执行、可逆自动+上报、可补救窗口期审批、不可逆高危强制同步人工门控）。

---

## 2. The 5-Phase Enterprise Implementation Playbook | 企业级 Agent 五阶段实施方法论

```
Phase 0: Discovery (1-2w)   ──▶ Answer ≥15 of 20 Questions · Deliver Golden Set V0 (30 cases) & Agent Charter
Phase 1: Knowledge (2-3w)   ──▶ 3-Layer KB (Reference / Operational / Feedback) · Structure-Aware Chunking · Recall@5 ≥ 80%
Phase 2: Agent Dev (2-4w)   ──▶ Tools first, Constraints second, System Prompt LAST · Code for routing, LLM for reasoning
Phase 3: Hardening (2-3w)   ──▶ 18-Item Pre-Launch Checklist · Shadow Mode (Week 1) → 10% Pilot → Gradual Rollout
Phase 4: Operations (Cont.) ──▶ Feedback Flywheel: Bad Case → Trace Root-Cause → Fix KB/Prompt/Tool → Add to Golden Set
```

### 2.1 Phase 0 — Discovery: The 20 Questions & `Agent Charter` | 发现与诊断：二十问与立项宪章

**Rule:** If you cannot answer at least **15 of the 20 Discovery Questions** across **Business Value** (workflow tree, volume, non-AI baseline error/time, single owner), **Knowledge** (where docs live, written vs. tacit, update owner, glossary), **Systems** (APIs, read vs. write split, cloud vs. on-prem compliance, SLA), and **Risk** (worst-case error cost, escalation triggers, audit rules, Day-1 on-call), run a 1-week Discovery Sprint before promising a delivery date.

**立项铁律：** 围绕**业务价值、数据知识、系统集成、风险边界**四组共 20 个问题，若能答出的不足 15 个，严禁直接进入排期开发，必须先做 1 周诊断冲刺，并交付两份核心契约：**`Golden Set V0`（30 道真实业务题 + 验收标准）**与 **`Agent Charter`（明确能做什么、绝不能做什么 `cannot_do`、何时必须转人工 `escalate_when`、以及量化 SLA）**。

### 2.2 Phase 1 — Three-Layer Knowledge Architecture & 6-Layer RAG Stack | 三层知识库架构与六层 RAG 标配

Never dump every PDF into one flat collection. Separate knowledge into three layers by authority and update cadence:

切忌把所有文档一股脑塞进同一个向量集合，必须按权威度与更新频率拆为三层：

1. **Layer 1 — Reference Knowledge (参考知识):** SOPs, manuals, policies (high authority, monthly/quarterly updates; chunked by **heading/section boundaries** so an SOP step is never cut in half).  
   **参考知识层：** 产品手册、操作 SOP、政策制度（高权威、按标题/章节结构感知分块，绝不把一个操作步骤腰斩）。
2. **Layer 2 — Operational Knowledge (运营知识):** Historical tickets, bug postmortems, meeting notes (daily/weekly updates; one complete case/bug per chunk with timestamp metadata).  
   **运营知识层：** 历史工单、Bug 案例、会议纪要（动态增长，每个完整案例独立分块并附时间戳）。
3. **Layer 3 — Feedback Knowledge (反馈知识):** User corrections and approved human overrides (real-time updates; feeds the regression flywheel).  
   **反馈知识层：** 人工纠偏与审核记录（实时反哺回归集）。

- **The 2026 Production 6-Layer RAG Stack:** Document Parser (`MinerU` / `RAGFlow DeepDoc`) $\rightarrow$ Structure-Aware Chunker (300–500 tokens, 10–15% overlap, parent headings prepended) $\rightarrow$ Embedding (`BGE-M3` / `Qwen3-Embedding`) $\rightarrow$ Vector + BM25 Store (`pgvector` / `Qdrant` / `Milvus`) $\rightarrow$ Hybrid RRF Recall (`top_k=50..100`) $\rightarrow$ Cross-Encoder Reranker (`BGE-Reranker-v2-m3` $\to$ `top 5..15`).  
  **2026 生产级六层 RAG 标配：** 深度文档解析（`MinerU`/`DeepDoc`）$\rightarrow$ 带父标题前缀的结构化分块 $\rightarrow$ `BGE-M3` 向量化 $\rightarrow$ `pgvector`/`Qdrant`/`Milvus` $\rightarrow$ 向量+BM25 双路 RRF 粗召回 $\rightarrow$ `BGE-Reranker` 精排。

### 2.3 The 10 Iron Laws of Enterprise Agent Implementation | 实施工程师避坑十条铁律

1. **Eval before code (`Golden Set V0` is deliverable #1).** | **先评测后开发**（Golden Set 是第一个交付物）。
2. **One workflow at a time** (never pilot 3 scenarios simultaneously). | **一次只打穿一个高价值低变异场景**。
3. **Route with code, reason with LLMs.** | **路由用确定性代码，推理才用大模型**。
4. **Write the System Prompt LAST** (define tools and constraints first, observe raw behavior, then tune prompt). | **System Prompt 最后写**（先定工具与约束，看真实失败用例再调提示词）。
5. **Prove it with a frontier model first, then distill/downgrade for cost.** | **先用强模型调通基线，再做小模型降级省钱**。
6. **Mandatory Shadow Mode** (run parallel to humans for 1 week before exposing to users). | **上线前必须跑一周 Shadow 影子模式并行比对**。
7. **Observability before deployment** (`Langfuse` / `Phoenix` traces wired on Day 1). | **监控先于部署**。
8. **Partition knowledge by domain, not org-chart politics** (prevents cross-domain retrieval pollution). | **知识库按业务领域而非行政部门切分**。
9. **Every production bad case becomes a permanent CI regression test.** | **每个线上差评 Case 都是永久回归资产**。
10. **Report `pass^k` ($k=4$), never single-run `pass@1`.** | **用 `pass^k` 衡量生产可靠性，绝不拿单次运气交差**。

---

## 3. Architecture & 3-Year TCO Selection Matrix | 部署模式与三年 TCO 选型账本

| Dimension 维度 | Pure Cloud API 纯云端 API | Hybrid Deployment 混合云分级路由（中大型推荐） | Full On-Premises 全私有化部署（金融/政务/医疗） |
| :--- | :--- | :--- | :--- |
| **Architecture**<br>**核心架构** | `Dify` / `LangGraph` + tiered cloud APIs (`DeepSeek Flash/Pro`, `Qwen`, `Claude`) with prefix caching.<br>工作流编排 + 分层云端 API（吃透前缀缓存）。 | **Unified API Gateway** (auth, PII redaction, sensitivity router) $\to$ **Local 32B/70B cluster** for confidential data + **Cloud API** for public/burst tasks.<br>**统一网关脱敏分级**：核心机密走内网本地模型，通用与峰值溢出走云端 API。 | Local GPU cluster (`vLLM` / `SGLang`) + `Dify Enterprise` / `LangGraph` + `RAGFlow` + `Milvus`.<br>算力、模型、知识库与审计全内网闭环。 |
| **crossover point**<br>**TCO 盈亏平衡点** | Best when daily calls $<500$ or during POC/MVP (1–2 weeks to launch).<br>适合日调用 $<500$ 次或快速验证期（1–2 周上线）。 | Raises local GPU utilization from ~42% to ~84% and cuts 3-year TCO by **~33–41%** vs. naive all-API or oversized all-local.<br>兼顾内网合规与弹性削峰，三年 TCO 较纯 API 低约 **33–41%**。 | Required when regulations forbid any data egress; human R&D + ops accounts for **60–70%** of total cost.<br>数据严禁出域时的刚需；注意人力研发与运维占总成本 **60–70%**。 |

---

## 4. Runnable Example: `ARR + PASF` Gatekeeper, Exponential Step Decay & 3-Year TCO Calculator | 可运行示例：立项评估器、多步可靠性衰减与三年 TCO 精算器

```bash
python3 enterprise_implementation_calc.py
```

```python
# enterprise_implementation_calc.py
from dataclasses import dataclass


# ---------------- 1. ARR + 7 Red Lines + PASF 8-Dimension Qualification Engine ----------------
PASF_WEIGHTS = {
    "structurability": 0.20,
    "risk_safety": 0.20,
    "reversibility": 0.15,
    "data_readiness": 0.15,
    "rule_clarity": 0.10,
    "frequency": 0.10,
    "exception_sparsity": 0.05,
    "stakeholder_alignment": 0.05,
}


@dataclass
class WorkflowCandidate:
    name: str
    arr_autonomous: bool
    arr_recurring: bool
    arr_reviewable: bool
    hits_red_line: bool
    pasf_scores: dict[str, float]                  # each dimension 0..10
    autonomous_steps: int
    single_step_acc: float = 0.88


def evaluate_workflow_candidacy(w: WorkflowCandidate) -> dict:
    if not (w.arr_autonomous and w.arr_recurring and w.arr_reviewable):
        return {"decision": "REJECT_ARR", "pasf_score": 0.0, "expected_chain_sr": 0.0}
    if w.hits_red_line:
        return {"decision": "COPILOT_ONLY_REDLINE", "pasf_score": 0.0, "expected_chain_sr": 0.0}
    score = round(sum(w.pasf_scores[k] * weight for k, weight in PASF_WEIGHTS.items()), 2)
    chain_sr = round(w.single_step_acc ** w.autonomous_steps, 3)
    if score >= 7.0 and chain_sr >= 0.55:
        verdict = "BUILD_NOW"
    elif score >= 5.5:
        verdict = "PILOT_WITH_HITL_GATE"
    else:
        verdict = "DO_NOT_BUILD"
    return {"decision": verdict, "pasf_score": score, "expected_chain_sr": chain_sr}


# ---------------- 2. 3-Year TCO & ROI Calculator (including Botsitting Discount) ----------------
def compare_three_year_tco(daily_tasks: int, *, tokens_per_multi_step_task: int = 40_000) -> dict:
    """Compare 3-year TCO (in RMB) across Pure API, Hybrid Routing, and Full On-Prem.
    At 10,000 tasks/day, matches the industry benchmark: API ~1.6M vs. On-Prem ~1.5M vs. Hybrid ~1.0M.
    """
    total_tasks_3y = daily_tasks * 365 * 3
    total_m_tokens = (total_tasks_3y * tokens_per_multi_step_task) / 1_000_000

    # Pure API: multi-step uncached/cached blended API + enterprise gateway + ops (scales linearly)
    api_3y = int(total_m_tokens * 3.5 + 120_000)
    # Full On-Prem: peak-sized GPU cluster capex (850k) + 3y ops team & power (650k)
    on_prem_3y = 1_500_000
    # Hybrid: right-sized local cluster for steady base (84% utilization, 650k) + burst API (25% traffic)
    hybrid_3y = int(650_000 + (total_m_tokens * 0.25) * 2.5)

    recommended = min(
        (("pure_api", api_3y), ("hybrid", hybrid_3y), ("full_on_prem", on_prem_3y)),
        key=lambda kv: kv[1],
    )[0]
    return {"pure_api": api_3y, "hybrid": hybrid_3y, "full_on_prem": on_prem_3y, "lowest_tco": recommended}


def compute_realistic_roi(
    *,
    gross_hours_saved_per_week: float,
    botsitting_hours_per_week: float,
    realization_discount: float,
    hourly_cost: float,
    annual_run_cost: float,
    implementation_cost: float,
) -> dict:
    """Subtract botsitting verification time and apply a realistic 50-70% capacity realization discount."""
    net_hours = max(0.0, gross_hours_saved_per_week - botsitting_hours_per_week)
    annual_value = net_hours * 52 * hourly_cost * realization_discount
    net_annual_benefit = annual_value - annual_run_cost
    payback_months = round((implementation_cost / max(1.0, net_annual_benefit)) * 12, 1)
    roi_pct = round((net_annual_benefit / implementation_cost) * 100, 1)
    return {"annual_value": round(annual_value), "payback_months": payback_months, "first_year_roi_pct": roi_pct}


def main() -> None:
    # 1. PASF & step-decay evaluation across 3 candidate workflows
    tier1_support = WorkflowCandidate(
        name="E-commerce Order FAQ & Ticket Triage",
        arr_autonomous=True, arr_recurring=True, arr_reviewable=True, hits_red_line=False,
        pasf_scores={"structurability": 8.5, "risk_safety": 8.0, "reversibility": 8.5, "data_readiness": 8.0,
                     "rule_clarity": 8.0, "frequency": 9.5, "exception_sparsity": 7.5, "stakeholder_alignment": 8.0},
        autonomous_steps=3, single_step_acc=0.90,
    )
    ten_step_unguarded = WorkflowCandidate(
        name="10-Step Unguarded Supply-Chain Mutation",
        arr_autonomous=True, arr_recurring=True, arr_reviewable=True, hits_red_line=False,
        pasf_scores={"structurability": 7.5, "risk_safety": 6.5, "reversibility": 5.0, "data_readiness": 6.5,
                     "rule_clarity": 7.0, "frequency": 7.0, "exception_sparsity": 5.0, "stakeholder_alignment": 7.0},
        autonomous_steps=10, single_step_acc=0.88,
    )
    clinical_rx = WorkflowCandidate(
        name="Autonomous Prescription Issuance",
        arr_autonomous=True, arr_recurring=True, arr_reviewable=True, hits_red_line=True,
        pasf_scores={k: 9.0 for k in PASF_WEIGHTS},
        autonomous_steps=2,
    )

    r_support = evaluate_workflow_candidacy(tier1_support)
    r_ten = evaluate_workflow_candidacy(ten_step_unguarded)
    r_rx = evaluate_workflow_candidacy(clinical_rx)
    assert r_support["decision"] == "BUILD_NOW" and r_support["pasf_score"] >= 8.0
    # 0.88^10 = 0.279 (< 0.55), so a 10-step chain is forced into HITL gating!
    assert r_ten["expected_chain_sr"] == 0.279 and r_ten["decision"] == "PILOT_WITH_HITL_GATE"
    assert r_rx["decision"] == "COPILOT_ONLY_REDLINE"
    print("1. Qualification gate:", r_support["decision"], f"(PASF={r_support['pasf_score']}); 10-step chain SR={r_ten['expected_chain_sr']} -> {r_ten['decision']}")

    # 2. 3-Year TCO crossover: low volume favors Pure API; high volume (10,000 tasks/day) favors Hybrid
    low_vol = compare_three_year_tco(daily_tasks=100)
    high_vol = compare_three_year_tco(daily_tasks=10_000)
    assert low_vol["lowest_tco"] == "pure_api" and high_vol["lowest_tco"] == "hybrid"
    print(f"2. 3-Year TCO crossover: 100/day -> {low_vol['lowest_tco']}, 10,000/day -> {high_vol['lowest_tco']} ({high_vol})")

    # 3. Realistic ROI accounting for botsitting time and 60% capacity realization discount
    roi = compute_realistic_roi(
        gross_hours_saved_per_week=120.0,
        botsitting_hours_per_week=25.0,
        realization_discount=0.60,
        hourly_cost=80.0,
        annual_run_cost=36_000.0,
        implementation_cost=120_000.0,
    )
    assert 6.0 <= roi["payback_months"] <= 8.0 and roi["first_year_roi_pct"] > 60.0
    print("3. Calibrated ROI (after botsitting & 60% discount):", roi)


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"When a business VP says 'Let's build an autonomous Agent to automate our entire 12-step procurement & payment flow', how do you push back with data and propose a viable architecture?"**  
   **“当业务方提出‘我们要做一个全自动 Agent，把从询价到打款的 12 步采购流程全部自动化’时，你怎么用数据说服对方并给出可行架构？”**  
   *Hint: show the **exponential reliability decay** first—at $88\%$ single-step accuracy, an unguarded 12-step chain succeeds only $0.88^{12} \approx 21.6\%$ of the time, and direct payment hits the **Irreversible Red Line (Tier 4)**. Propose breaking the 12 steps into **3-step autonomous spans** with deterministic code routing between stages, a `Golden Set V0` baseline, 1 week of Shadow Mode, and a mandatory synchronous `interrupt()` human approval gate before purchase-order commit.*  
   *提示：先算**多步指数衰减账**——单步准确率 $88\%$ 时，12 步无门控串联成功率仅 $0.88^{12} \approx 21.6\%$，且直接打款触碰**不可逆高危红线（Tier 4）**。建议将长链拆为 **3–4 步一段的受控子段**，段间用确定性代码编排，先建 30 题 `Golden Set V0`，跑通一周 Shadow 影子模式，并在生成采购单/打款前强制插入同步人工审批门控。*
2. **"Why does the playbook say 'Write the System Prompt LAST' during Phase 2 Agent development?"**  
   **“为什么实施方法论强调在 Phase 2 开发时‘System Prompt 应该最后写’？”**  
   *Hint: an Agent's behavior boundary is primarily determined by its **tool definitions (schemas + descriptions)** and **hard state/permission constraints**, not prose instructions. Writing a 2,000-word prompt before defining tools and running the `Golden Set V0` is blind guesswork; define tools and constraints first, run the 30 baseline cases to see where the model actually fails, and write targeted prompt rules only for those observed failure modes.*  
   *提示：Agent 的能力与边界首先由**工具 Schema 定义**与**代码级权限约束**决定，而非散文式提示词。在没定义好工具、没跑过 `Golden Set V0` 前连改十版长 Prompt 纯属盲人摸象；正确顺序是先定工具、再定硬约束、跑真实基准看模型在哪跌倒，最后针对性补写 System Prompt。*
3. **"How do you decide between Pure Cloud API, Hybrid Deployment, and Full Privatization for an enterprise client?"**  
   **“面对企业客户，如何在纯云端 API、混合云部署与全私有化部署之间做决策？”**  
   *Hint: evaluate **Data Sensitivity** and **3-Year TCO Crossover**: for POCs or $<500$ daily calls with non-sensitive data, start with Pure API (`Dify` + cached `DeepSeek/Qwen`) to launch in 1–2 weeks. For mid-to-large enterprises ($>1,000\text{–}10,000$ daily calls), use **Hybrid Deployment**—an internal gateway routes PII/confidential data to a local 32B/70B model and bursts general/public tasks to cloud APIs, raising local GPU utilization to $>80\%$ and cutting 3-year TCO by ~35–40%.*  
   *提示：用**数据敏感分级**与**三年 TCO 盈亏平衡点**决策：POC 验证或日均调用 $<500$ 次的非涉密场景，直接走云端 API（吃透前缀缓存）1–2 周上线；中大型企业采用**混合部署**——统一网关将涉密/PII 数据路由给内网本地量化模型，将公开问答与流量洪峰路由给云端 API，既守住数据不出域红线，又把三年 TCO 降低约 35%–40%。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can apply the `ARR` filter, the 7 Red-Line Questions, and the `PASF` 8-dimension rubric to qualify or reject any candidate workflow.  
      我能用 `ARR` 速判、7 问红线与 `PASF` 八维评分对任何业务场景做量化立项评估。
- [ ] I can walk through the 5-Phase Implementation Playbook (`Discovery → 3-Layer KB → Charter-First Dev → Shadow Hardening → Flywheel Ops`) and the 10 Iron Laws.  
      我能完整阐述企业级 Agent 五阶段实施方法论与十条避坑铁律。
- [ ] I can calculate exponential multi-step reliability decay ($p^k$), realistic ROI (subtracting botsitting cost), and 3-year TCO across API/Hybrid/On-Prem.  
      我能计算多步串联可靠性衰减、扣除陪跑核验成本后的真实 ROI，以及三种部署形态的三年 TCO。
- [ ] I ran `enterprise_implementation_calc.py` and verified all three assertions.  
      我已运行 `enterprise_implementation_calc.py` 并验证全部三项断言。

## 📚 References | 参考资料

1. McKinsey Global Institute — *Agents, Robots, and Us: Skill Partnerships in the Age of AI*. <https://www.mckinsey.com/mgi/our-research/agents-robots-and-us-skill-partnerships-in-the-age-of-ai>  
   麦肯锡工作活动自动化潜力与人机协同研究报告。
2. Gartner — *Framework for Evaluating and Implementing AI Agents in Business (40% cancellation warning & governance)*.  
   Gartner 企业级智能体评估框架与治理预警。
3. Dify / RAGFlow / MinerU / BGE-M3 — *Open-Source Enterprise RAG & Agent Stack Repositories*. <https://github.com/langgenius/dify> · <https://github.com/infiniflow/ragflow>  
   企业级知识库与智能体编排核心开源技术栈。
