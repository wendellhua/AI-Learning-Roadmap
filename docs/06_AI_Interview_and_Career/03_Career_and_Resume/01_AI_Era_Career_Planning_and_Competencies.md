# Career & Resume (1): AI-Era Career Planning, Core Competencies & 4-Stage Evolution | 职业跃迁与简历（一）：AI 时代技术人职业规划、能力模型与四阶段转型路线

> **First-Principles Insight | 第一性原理洞察**  
> AI does not replace engineers who define quality, architecture, and business boundaries—**it replaces engineers whose only value is repetitive manual execution**. Whether you are a Backend/Full-Stack Developer, a QA/Test Architect, or a Tech Lead, your career moat in the AI era shifts from *"How many lines of code or test cases did I write by hand today?"* to *"How do I design the `Harness → Graph → Loop` system, the evaluation baseline, and the domain knowledge moat so that 1 engineer leading 5 AI Agents delivers 5× the throughput with zero P0 incidents?"*  
> AI 不会取代懂得定义质量标准、系统边界与业务架构的专家——**它取代的是只会做重复性体力执行的岗位**。无论你是后端/全栈研发、测试开发/QA 架构师，还是技术主管，AI 时代的核心护城河都正在发生根本迁移：从“我今天手写了多少行代码或点了多少条用例”，跃迁为“我如何设计 `Harness → Graph → Loop` 编排底座、量化评测门禁与领域知识资产，让 **1 名专家指挥 5 个 AI Agent 跑出 5 倍产能且守住零 P0 事故底线**”。

---

## 1. The Paradigm Shift: From "Manual Executor" to "AI-Native Systems Architect" | 认知跃迁：从“体力执行者”到“AI 原生系统与质量架构师”

| Dimension 维度 | Traditional Era (Pre-Agent) 传统研发/测试模式 | AI-Native Era (Agentic Engineering) AI 原生工程时代 |
| :--- | :--- | :--- |
| **Core Metric of Value**<br>**个人价值衡量标准** | Personal manual throughput (lines of code, bugs filed, manual regression hours).<br>个人手写代码量、手工提单数、回归人天。 | **Leverage & Governance:** `Human + Agent Fleet` throughput, `pass^k` reliability, and P0 risk prevention.<br>**杠杆率与治理力：** 人机协同吞吐倍增率、`pass^k` 稳定性与 P0 事故兜底能力。 |
| **Role Metaphor**<br>**角色定位比喻** | **Rowing the boat by hand**<br>亲自划桨的水手 | **Airline Captain + Autopilot Architect:** set the flight plan (strategy), build the instruments (evals/CI), and handle extreme weather (P0 root-cause & human override).<br>**机长 + 自动驾驶仪架构师：** 制定航线（策略）、打造仪表盘（评测与监控）、在极端天气下接管兜底（复杂根因定位与架构拍板）。 |
| **Primary Bottleneck**<br>**核心能力瓶颈** | Memorizing syntax and framework boilerplate.<br>背诵 API 语法与样板代码。 | **Problem decomposition, context engineering, evaluation design, and deep systems/domain troubleshooting.**<br>**复杂问题拆解、上下文工程、量化评测设计与深水区系统排障。** |

---

## 2. The 6-Pillar AI Engineer Competency Model | AI 工程化人才六维核心能力模型

```mermaid
graph TD
    subgraph M["The 6-Pillar AI Engineering Moat 六维核心能力护城河"]
        P1["1. Foundation & Post-Training 基座与微调认知<br/>Transformer · KV Cache/RoPE · SFT/LoRA/QLoRA · DPO/GRPO"]
        P2["2. Knowledge & RAG Engineering 知识与检索工程<br/>Structure Chunking · BGE-M3 · Hybrid RRF + Reranker · LightRAG"]
        P3["3. Agent Architecture & Protocols 智能体编排与协议<br/>Harness-Graph-Loop · LangGraph · MCP · AgentSkills · OpenClaw"]
        P4["4. Context & Memory Systems 上下文与长周期记忆<br/>Select-Structure-Compact-Persist · Bi-Temporal Memory · Task Ledger"]
        P5["5. Evaluation, Guardrails & Ops 评测、安全与可观测<br/>pass^k · MVVP Judge · Idempotency · PSI/CUSUM Drift · Cost TCO"]
        P6["6. Deep Domain & Systems Anchor 领域深水区与兜底力<br/>Distributed DB/Network · Engine Profiler · Compliance · ROI Management"]
    end
    P1 --> P3
    P2 --> P3
    P3 --> P4
    P4 --> P5
    P5 --> P6
```

### How to Master the 6 Pillars Without Getting Lost in Math | 如何高效吃透六大技术支柱（不掉进纯数学泥潭）

| Pillar 能力支柱 | What You Must Understand & Explain 必须讲清的原理与边界 | What You Must Be Able to Build 必须亲手做出的工程产出 |
| :--- | :--- | :--- |
| **1. Pre-training & Fine-tuning**<br>**预训练与微调边界** | Why decoder-only models hallucinate; `Self-Attention` ($\text{softmax}(QK^T/\sqrt{d_k})V$); why `LoRA` ($W + BA, r \ll d$) saves 98% trainable params; when to use `DPO`/`GRPO` vs. `RAG`.<br>理解自回归模型为何幻觉、注意力缩放原理、`LoRA` 低秩矩阵降显存机理，以及微调与 RAG 的选型边界。 | Fine-tune a 7B/8B domain model with `QLoRA` on a single 24 GB GPU and benchmark before/after accuracy.<br>单卡跑通一次 `QLoRA` 微调并输出前后量化对比报告。 |
| **2. RAG & Knowledge**<br>**知识库与混合检索** | Structure-aware chunking vs. naive splitting; `BM25 + Dense Vector + RRF + Cross-Encoder Reranker`; why exact IDs must bypass vector search.<br>结构感知分块、双路召回 + RRF + 重排三阶段漏斗、精确主键与向量检索分流。 | Build a domain KB (`RAGFlow`/`Dify` + `BGE-M3` + `pgvector`/`Qdrant`) with `Recall@5 >= 80%`.<br>搭建领域知识库并用 30 题黄金集将 `Recall@5` 调优至 $80\%$ 以上。 |
| **3. Agent & `MCP`**<br>**智能体架构与协议** | Pure LLM vs. Workflow vs. Agent; `Harness → Graph → Loop`; `API` vs. `MCP` (JSON-RPC tools/resources) vs. `Skill` (`SKILL.md` progressive disclosure).<br>决策权光谱、三层嵌套架构、`API/MCP/Skill` 分工与两段式动态路由。 | Ship a stateful `LangGraph` / `OpenClaw` agent with `Checkpointer`, `MCP` tools, and human `interrupt()` gates.<br>交付带检查点、MCP 工具连接与人工审批门控的有状态 Agent。 |
| **4. Context & Memory**<br>**上下文与长程记忆** | Why 1M windows still rot; non-compressible whitelist (IDs, forbidden rules, failed paths); bi-temporal memory soft invalidation (`valid_from`/`valid_until`).<br>百万窗口腐烂机理、不可摘要白名单、双时态软失效记忆冲突消解。 | Implement safe-stop context compaction and a cross-session task ledger that passes continuation tests.<br>实现安全停点压缩与跨会话任务台账并通过续跑测试。 |
| **5. Evals & Reliability**<br>**评测、幂等与监控** | `pass^k` vs. `pass@k`; 3-state external idempotency (`absent/in_flight/completed`); `MVVP` judge calibration; `PSI`/`CUSUM` silent-drift alerting.<br>`pass^k` 一致性指标、外部三态幂等锁、模型裁判去偏、静默劣化变点告警。 | Wire `DeepEval` + `Langfuse`/`Phoenix` into CI/CD so every PR runs a 5-minute regression gate.<br>将自动化评测与全链路追踪接入 CI/CD 流水线门禁。 |
| **6. Domain & Leadership**<br>**深水区排障与向上管理** | OS/network/profiler deep debugging (memory leaks, DrawCall/SQL locks) that AI cannot guess; translating tech into ROI (*"cut regression from 3 days to 4 hours"*).<br>AI 无法替代的底层性能剖析、复杂业务历史坑位把控，以及用成本/ROI 语言向上沟通。 | Act as the final P0 gatekeeper and lead a team to 30%+ productivity gain via AI toolchains.<br>担任重大事故定海神针，主导团队级 AI 工程化提效落地。 |

---

## 3. Three High-Survival Career Tracks & The 90-Day Action Plan | 三条高生存率转型方向与 90 天行动路线

### 3.1 Three High-Leverage Tracks for Experienced Engineers | 资深工程师的三条高溢价职业赛道

1. **Track 1 — AI Agent & Quality Efficiency Architect (AI 工程化 / 质量效能架构师):**  
   - **Core mission:** Build the organization's Agent harness, automated evaluation pipelines (`DeepEval`/`TAU-bench`), self-healing browser/protocol test bots, and CI/CD quality gates.  
   - **Why you win:** Junior devs know framework syntax but lack production fault-injection experience and domain edge-case intuition; you combine **domain depth + AI toolchain architecture**.  
   **核心逻辑：** 打造团队的 Agent 底座、自动化评测流水线、自愈测试 Bot 与 CI/CD 质量门禁。你兼具**深厚业务嗅觉 + AI 工具链架构能力**，是目前大厂最紧缺的复合型专家。
2. **Track 2 — Full-Stack Enterprise Agent Solution Architect (企业级 AI Agent 实施与架构专家):**  
   - **Core mission:** Lead end-to-end enterprise rollouts (`Phase 0 Discovery → 3-Layer KB → LangGraph/Dify Dev → Shadow Mode → Flywheel Ops`) with measurable ROI.  
   - **Why you win:** 62% of enterprise failures come from poor governance and data architecture, where seasoned systems engineers excel.  
   **核心逻辑：** 主导企业级知识库与 Agent 从诊断、选型、开发到影子模式上线的全生命周期交付，用确定性工程治理跨过 Demo 到生产的鸿沟。
3. **Track 3 — Technical Program Manager (TPM) / Engineering & QA Director (技术管理与质量总监):**  
   - **Core mission:** Own cross-team risk decisions, compliance boundaries, TCO budgets, and AI-powered R&D transformation.  
   - **Why you win:** AI cannot resolve cross-department trade-offs, bear legal/launch sign-off responsibility, or judge subjective user experience.  
   **核心逻辑：** 掌控跨部门协同、上线风险拍板、TCO 算力账本与团队 AI 提效转型——用“节省 30% 人力、缩短 2 天发布周期”的商业结果建立护城河。

### 3.2 The 4-Stage Learning & Transition Roadmap | 四阶段实战进阶路径

```
Stage 1: Cognitive & Workflow Immersion (Weeks 1–2)
  └── Force daily use of Claude Code / Cursor + local Ollama; understand Token, Temperature, Attention & Hallucination boundaries.
Stage 2: Core Mechanics & RAG Mastery (Weeks 3–6)
  └── Master Pre-training vs. SFT/LoRA vs. RAG; build a hybrid RAG KB (BGE-M3 + Reranker) and a 30-case Golden Set.
Stage 3: Agent Architecture & Protocol Practice (Weeks 7–10)
  └── Build a stateful LangGraph agent with Checkpointer, MCP server tools, idempotency gate, and OpenClaw / sandbox runtime.
Stage 4: Production Evals & Team Leverage (Weeks 11–12+)
  └── Wire DeepEval + Langfuse into CI/CD, enforce pass^k gates, and deliver a quantified team productivity case study.
```

---

## 4. Runnable Example: Personal Competency Radar & 90-Day Roadmap Generator | 可运行示例：六维能力自评雷达与 90 天定制进阶生成器

```bash
python3 career_competency_planner.py
```

```python
# career_competency_planner.py
from dataclasses import dataclass


PILLAR_WEIGHTS = {
    "foundation_and_finetuning": 0.12,
    "rag_and_knowledge": 0.18,
    "agent_arch_and_mcp": 0.22,
    "context_and_memory": 0.16,
    "evals_and_reliability": 0.18,
    "domain_and_roi_leadership": 0.14,
}

MILESTONE_ACTIONS = {
    "foundation_and_finetuning": "Run a local model via Ollama/vLLM and complete one QLoRA fine-tuning benchmark.",
    "rag_and_knowledge": "Build a 3-layer KB with structure-aware chunking + BGE-M3 + RRF + Reranker (Recall@5 >= 80%).",
    "agent_arch_and_mcp": "Implement a Harness->Graph->Loop agent with MCP tools, Checkpointer, and human interrupt().",
    "context_and_memory": "Add whitelist-protected context compaction and bi-temporal memory conflict resolution.",
    "evals_and_reliability": "Build a 30-case Golden Set, enforce pass^3 + 3-state idempotency, and wire DeepEval into CI.",
    "domain_and_roi_leadership": "Package a production case study with before/after ROI metrics (hours saved, defect escape drop).",
}


@dataclass
class EngineerProfile:
    name: str
    target_track: str
    scores: dict[str, float]                       # 0..10 per pillar


def diagnose_competency(profile: EngineerProfile) -> dict:
    weighted_total = round(sum(profile.scores[k] * w * 10 for k, w in PILLAR_WEIGHTS.items()), 1)
    gaps = sorted(profile.scores.items(), key=lambda kv: kv[1])
    top_3_priorities = [
        {"pillar": k, "current_score": s, "action": MILESTONE_ACTIONS[k]}
        for k, s in gaps[:3]
    ]
    if weighted_total >= 80.0 and profile.scores["evals_and_reliability"] >= 7.5:
        readiness = "READY_FOR_SENIOR_AI_ARCHITECT"
    elif weighted_total >= 60.0:
        readiness = "TRANSITIONING_BUILD_PRODUCTION_CASE"
    else:
        readiness = "FOUNDATION_STAGE_START_90_DAY_PLAN"
    return {
        "overall_score_100": weighted_total,
        "readiness": readiness,
        "top_3_priorities": top_3_priorities,
    }


def main() -> None:
    # 1. A seasoned QA/Backend engineer strong in domain (9.0) but new to Agent evals & memory
    transitioning = EngineerProfile(
        name="Senior QA / Backend Lead",
        target_track="AI Quality & Agent Architect",
        scores={
            "foundation_and_finetuning": 6.0,
            "rag_and_knowledge": 6.5,
            "agent_arch_and_mcp": 5.5,
            "context_and_memory": 4.5,
            "evals_and_reliability": 5.0,
            "domain_and_roi_leadership": 9.0,
        },
    )
    diag1 = diagnose_competency(transitioning)
    assert diag1["readiness"] == "FOUNDATION_STAGE_START_90_DAY_PLAN" or diag1["readiness"] == "TRANSITIONING_BUILD_PRODUCTION_CASE"
    assert [p["pillar"] for p in diag1["top_3_priorities"]] == [
        "context_and_memory", "evals_and_reliability", "agent_arch_and_mcp"
    ]
    print("1. Transitioning engineer diagnosis:", diag1["overall_score_100"], "-> focus:", [p["pillar"] for p in diag1["top_3_priorities"]])

    # 2. After completing the 90-day projects across Agent arch, memory, and evals
    upgraded = EngineerProfile(
        name="AI-Native Architect",
        target_track="AI Quality & Agent Architect",
        scores={
            "foundation_and_finetuning": 7.5,
            "rag_and_knowledge": 8.5,
            "agent_arch_and_mcp": 8.5,
            "context_and_memory": 8.0,
            "evals_and_reliability": 8.5,
            "domain_and_roi_leadership": 9.0,
        },
    )
    diag2 = diagnose_competency(upgraded)
    assert diag2["readiness"] == "READY_FOR_SENIOR_AI_ARCHITECT" and diag2["overall_score_100"] >= 83.0
    print("2. Post-90-day readiness:", diag2["readiness"], f"(score={diag2['overall_score_100']}/100)")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"As a senior backend or QA engineer transitioning into AI Agent engineering, what is your unfair advantage over a fresh PhD who only trained models?"**  
   **“作为从后端或测试开发转型 AI Agent 的资深工程师，相比只做过模型训练的应届算法博士，你的差异化核心壁垒是什么？”**  
   *Hint: production Agents fail 80% of the time in the **deterministic engineering harness**, not the model weights—idempotency under retries, distributed state checkpoints, permission boundaries, chaos/weak-net recovery, CI/CD regression gates, and deep domain edge cases. Frame yourself as the **Systems & Quality Architect** who turns a fragile 60%-accurate model demo into a 99.5%-available production service.*  
   *提示：生产级 Agent 80% 的故障出在**确定性工程底座（Harness）**而非模型权重——并发重试幂等、分布式检查点恢复、权限沙箱、弱网容灾、CI/CD 评测门禁与复杂业务边界。你的定位是把 60% 成功率的脆弱算法 Demo 改造成 99.5% 高可用生产服务的**系统与质量架构师**。*
2. **"When presenting your AI transformation work to engineering leadership, how do you frame the value so it survives budget reviews?"**  
   **“向技术高管或面试官汇报你主导的 AI 提效项目时，应该用什么话术与指标体系来证明商业价值？”**  
   *Hint: never report *"We deployed a local LLM and wrote 20 prompts."* Report **Baseline $\to$ Architecture $\to$ Net Business ROI**: e.g., *"Traditional UI/protocol regression took 3 days and had a 40% script maintenance churn; I introduced a two-tier self-healing Agent + 300-case Golden Set gate, cutting regression wall-clock from 72 hours to 4 hours and saving 30% FTE capacity with zero P0 escapes."*  
   *提示：切忌汇报“我部署了某某模型、写了多少条 Prompt”。必须用 **“旧基线痛点 $\to$ 工程架构破局 $\to$ 净商业 ROI”** 公式汇报——例如：“传统回归耗时 3 天、脚本维护返工率 40%；我引入双层自愈 Agent 与 300 题黄金门禁，将版本回归从 72 小时压至 4 小时，释放 30% 人力并保持零 P0 漏测。”*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can articulate the shift from manual execution to `Harness → Graph → Loop` systems & quality architecture.  
      我能清晰阐述从“重复执行者”向“AI 原生系统与质量架构师”的角色跃迁。
- [ ] I can explain all 6 pillars of the AI Engineer Competency Model (Pre-training/LoRA, RAG, Agent/MCP, Context/Memory, Evals/Reliability, Domain/ROI).  
      我能完整串讲 AI 工程化人才的六维能力模型及每层的核心原理。
- [ ] I have run `career_competency_planner.py` on my own current scores to identify my top 3 90-day project priorities.  
      我已用 `career_competency_planner.py` 诊断自身能力短板并锁定未来 90 天的三个实战突破项。

## 📚 References | 参考资料

1. Anthropic — *Building Effective Agents & Context Engineering Guides*. <https://www.anthropic.com/research/building-effective-agents>  
   Anthropic 智能体工程化与上下文设计官方指南。
2. Model Context Protocol (MCP) & OpenClaw — *Official Specifications*. <https://modelcontextprotocol.io/>  
   MCP 协议与本地 Agent 平台技术规范。
