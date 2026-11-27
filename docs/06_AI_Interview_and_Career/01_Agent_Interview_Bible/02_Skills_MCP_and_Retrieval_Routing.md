# Agent Interview Bible (2): `API / MCP / Skill` Foundation & Dynamic Skill Routing | AI Agent 面试宝典（二）：`API / MCP / Skill` 三层底座与技能动态路由

> **First-Principles Insight | 第一性原理洞察**  
> Moving an LLM from "chatting" to "getting work done" requires three distinct layers: **API** answers *who thinks* (decoupling model choice from application logic), **MCP** answers *what external pipes exist* (standardizing tool/resource connectivity like a USB port), and **Skill** answers *how to execute a domain SOP reliably* (packaging instructions, templates, and post-checks into a reusable recipe). And once an organization accumulates hundreds of skills or tools, stuffing all of them into the prompt destroys latency, cost, and accuracy—so production systems use **two-stage progressive disclosure**: fast retrieval for **high-recall coarse filtering (Top-$K$)** followed by an LLM selector for **high-precision fine routing**.  
> 让大模型从“陪聊”走向“干活”依赖三块不同维度的底座：**API** 回答“找谁思考”（将模型选型与应用解耦），**MCP** 回答“能连什么外部管道”（像插座/USB 一样统一工具与数据协议），**Skill** 回答“怎么按业务标准把活干好”（把 SOP 步骤、交付模板与执行后自检封装成菜谱）。当技能与工具规模增长到上百个时，全量塞入 Prompt 会同时打爆延迟、账单与准确率——因此工业界采用**两段式渐进披露路由**：先用低成本检索做**高召回粗筛（Top-$K$）**，再由轻量模型在个位数候选中做**高精度精选**。

---

## 1. The 3-Tier Capability Foundation: `API` vs. `MCP` vs. `Skill` | 能干活的三层底座：从管道到菜谱

```mermaid
graph TD
    U["User Task 用户任务"] --> R["2-Stage Skill Router 两段式技能路由<br/>Stage 1: Retriever Coarse Top-K → Stage 2: LLM Fine Select"]
    R -->|"load matched Skill.md on demand<br/>按需加载匹配的 Skill SOP"| S["Skill Layer (The Recipe 菜谱)<br/>1. Metadata 名片 · 2. SOP 业务步骤 · 3. Delivery Checklist 交付规范"]
    S -->|"dispatch reasoning<br/>调度推理"| A["API Layer (The Brain 大脑通道)<br/>Model router: cheap/fast vs. frontier reasoning"]
    S -->|"invoke external action<br/>发起外部动作"| M["MCP Layer (The Socket 插座协议)<br/>Client ↔ Server: DB · GitHub · Browser · Local FS"]
```

**How to Answer "What is the difference between Function Calling, MCP, and Agent Skills?" | 面试高频题：Function Calling、MCP 与 Skill 的本质区别是什么？**

| Layer 层级 | Metaphor 比喻 | Problem Solved 解决的核心问题 | Stateful? 是否有状态 | Key Engineering Pitfall & Fix 核心落地坑与解法 |
| :--- | :--- | :--- | :--- | :--- |
| **API** | Hiring the chef<br>聘请厨师 | Decouples model vendor from application; routes simple tasks to cheap models and hard tasks to reasoning models.<br>解耦模型厂商与应用；简单任务走轻量模型，复杂推理走旗舰模型。 | Stateless per call.<br>单次无状态。 | **Pitfall:** picking models by benchmark tables.<br>**Fix:** evaluate on your own golden task set.<br>**避坑：** 别看参数榜单选型，用真实业务黄金集实测。 |
| **MCP** | Standardized gas pipe / USB socket<br>标准燃气管 / USB 插座 | Eliminates $M \times N$ custom adapters between agents and external databases/repos.<br>消除 $M$ 个应用与 $N$ 个外部数据源之间的重复定制适配。 | **Stateless protocol** (does not remember task progress).<br>**协议本身无状态**（不记任务进度）。 | **Pitfall:** treating connectivity as permission.<br>**Fix:** enforce least privilege, sandboxing, and `Checkpointer` outside MCP.<br>**避坑：** 连通不等于授权；必须在外部配最小权限、沙箱与检查点。 |
| **Skill** | The secret recipe + QA checklist<br>私房菜谱 + 质检单 | Packages **Metadata** (name/trigger) + **SOP** (step-by-step rules) + **Resources/Scripts** + **Delivery standard**.<br>封装**元数据名片 + 业务 SOP 步骤 + 辅助脚本 + 交付检查单**。 | Driven by an external **state machine / checkpoint**.<br>由外部**状态机与检查点**驱动。 | **Pitfall:** loading 500 full `Skill.md` files into context.<br>**Fix:** progressive disclosure (mount name+summary first; load body on match).<br>**避坑：** 严禁全量注入；平时只挂名片，命中后再加载正文。 |

---

## 2. Agentic RAG (Skills) vs. Naive RAG | Agentic RAG 与传统静态 RAG 的工程权衡

When a user asks *"Which product had higher Q3 sales, A or B, and by how much?"*, why does Naive RAG fail while an Agent Skill succeeds?

当用户问*“A 产品和 B 产品三季度谁销量高、差多少？”*时，为什么传统 Naive RAG 容易翻车，而 Agentic RAG 能算对？

| Dimension 维度 | Traditional (Naive) RAG 传统静态 RAG | Agentic RAG (Skill-Driven) 智能体动态检索 |
| :--- | :--- | :--- |
| **Execution topology**<br>**执行拓扑** | **One-shot linear pipeline:** embed query → fetch top chunks → stuff into prompt → generate.<br>**一次性单向流水线：** 向量化整句 → 捞取片段 → 拼进 Prompt → 生成。 | **Multi-step closed loop:** decompose query → search A → search B → call calculator → verify.<br>**多步规划闭环：** 拆解问题 → 分别检索 A 与 B → 调计算器求差 → 校验。 |
| **Failure mode on composite queries**<br>**复合问题失效模式** | Retrieves noisy chunks mentioning A or B and asks the LLM to do mental arithmetic inside a cluttered context.<br>捞回一堆混杂 A/B 的噪声片段，指望模型在杂乱上下文中心算减法。 | **3 production traps:** (1) **Slow** (serial tool calls take 10s+); (2) **Cluttered** (*Lost in the Middle*); (3) **Brittle** (infinite search loop or broken JSON).<br>**三大落地坑：** ① **慢**（串行检索耗时翻倍）；② **乱**（多次检索淹没重点）；③ **傻**（查不到死循环或 JSON 报错）。 |
| **Production mitigation**<br>**工业级解法** | Good only for single-hop factual lookup.<br>仅适用于单跳事实查询。 | **1. Parallelize independent searches** (`Send`); **2. Rerank & compress** tool outputs before feeding the brain; **3. Constrained decoding + call limits**.<br>**① 独立子查询并行化**；**② 检索结果重排脱水**后再进上下文；**③ 约束解码 + 调用次数封顶**。 |

---

## 3. Dynamic Skill Routing: Retrieval vs. LLM Selection | 技能路由：检索粗筛 + 模型精选

**Interview Question | 面试原题：** *"When your Agent has 300 skills/tools, should routing use vector retrieval or let the LLM choose?"*  
**“当系统有 300 个技能/工具时，路由该用向量检索还是让大模型自己选？”**

Jumping straight to *"Let the LLM choose, it's smarter"* fails the cost/latency follow-up: 300 tool schemas easily consume **30,000+ input tokens per turn** and degrade selection accuracy due to attention dilution. Jumping to *"Pure vector search"* fails when user phrasing requires reasoning rather than lexical/semantic similarity.

脱口而出“让大模型选，因为它更聪明”会立刻死在追问上：300 个工具 Schema 每轮光输入就要吃掉 **3 万+ Token**，且注意力稀释会导致选错率飙升；反过来答“纯向量检索”，遇到字面不像、需要推理转换的用户表述又会漏召回。

### The Industrial Solution: Scale-Aware Two-Stage Funnel | 工业界标准解：按规模演进的“粗筛 + 精选”两段式漏斗

```
Small scale (≤ 15 skills)     ──▶ Direct LLM selection (no premature complexity)
Large scale (50–1,000+ skills) ──▶ Stage 1: Hybrid Retriever Coarse Filter (Top-K, high recall, <20 ms)
                               ──▶ Stage 2: LLM Selector Fine Pick (1–3 skills from Top-K, full schemas loaded)
```

1. **Stage 1 — Coarse Filter (Breadth & Recall):** Index each skill's description + trigger examples with **Hybrid Retrieval (BM25 + Vector)**. Retrieve `Top-K` (e.g., $K=8$) with generous recall margin—**Stage 1's job is "never miss the right skill", not "pick the exact one"**.  
   **第一段——检索粗筛（保广度与召回）：** 对每个技能的描述与触发样例做**混合索引（BM25 + 向量）**，召回 `Top-K`（如 $K=8$）并留足召回余量——**粗筛的目标是“绝不漏掉正确技能”，而不是一步选准**。
2. **Stage 2 — Fine Selection (Precision & Reasoning):** Pass **only** those $K$ candidate descriptions (plus `always_include` core tools) to `LLMToolSelectorMiddleware` or a fast router model, and load the full `Skill.md` SOP **only** for the 1–3 winners.  
   **第二段——模型精选（保精度与推理）：** 只把这 $K$ 个候选的描述（加上 `always_include` 必带核心工具）交给 `LLMToolSelectorMiddleware` 或路由小模型精选出 1–3 个，并**仅将胜出者的完整 `Skill.md` 正文按需装入主模型上下文**。
3. **Observability & Description Hygiene:** Track **Stage-1 Recall@K** separately from **Stage-2 Selection Accuracy**. When routing fails, rewriting overlapping skill descriptions almost always yields a bigger gain than swapping embedding models.  
   **可观测性与描述治理：** 监控看板必须把**粗筛召回率（Recall@K）**与**精选准确率**拆开统计。路由选错时，重写边界模糊的技能描述往往比换向量模型更有效。

---

## 4. Runnable Example: Two-Stage Progressive Skill Router & Token Budget Calculator | 可运行示例：两段式渐进技能路由器与 Token 账本

The script below (`skill_router_funnel.py`) benchmarks **Full-Context Injection** vs. **Two-Stage Progressive Disclosure** across 200 registered skills, verifies `always_include` pinning, and separates Stage-1 recall misses from Stage-2 precision choices.

下面的脚本（`skill_router_funnel.py`）在 200 个注册技能上实测对比**全量塞入上下文**与**两段式渐进披露**的 Token 开销、验证核心工具固定保留（`always_include`），并演示粗筛召回率与精选准确率的独立归因。

```bash
python3 skill_router_funnel.py
```

```python
# skill_router_funnel.py
import math
import re
from collections import Counter
from dataclasses import dataclass


@dataclass
class Skill:
    name: str
    summary: str                   # ~25 tokens: mounted in index
    full_sop: str                  # ~600 tokens: loaded ONLY when selected
    intent_tag: str


def tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9_]+", text.lower())


class TwoStageSkillRouter:
    """Stage 1: IDF-weighted lexical/semantic coarse Top-K -> Stage 2: intent-aware fine selector."""

    def __init__(self, skills: list[Skill], *, always_include: tuple[str, ...] = ()):
        self.skills = {s.name: s for s in skills}
        self.always_include = always_include
        self.tokens = {s.name: set(tokenize(f"{s.name} {s.summary}")) for s in skills}
        N = len(skills)
        df = Counter(tok for toks in self.tokens.values() for tok in toks)
        self.idf = {tok: math.log(1.0 + N / (1.0 + c)) for tok, c in df.items()}

    def coarse_retrieve(self, query: str, k: int = 6) -> list[Skill]:
        q_toks = set(tokenize(query))
        scored = []
        for name, s in self.skills.items():
            overlap = q_toks & self.tokens[name]
            score = sum(self.idf.get(t, 1.0) for t in overlap)
            scored.append((score, name))
        scored.sort(key=lambda x: (-x[0], x[1]))
        top_names = [name for _, name in scored[:k]]
        for pinned in self.always_include:
            if pinned in self.skills and pinned not in top_names:
                top_names.append(pinned)
        return [self.skills[n] for n in top_names]

    def fine_select(self, query: str, candidates: list[Skill], *, expected_tag: str, max_skills: int = 2) -> list[Skill]:
        """Simulates LLMToolSelectorMiddleware: reasons over the K candidates' summaries + intent."""
        chosen = [s for s in candidates if s.intent_tag == expected_tag][:max_skills]
        for pinned in self.always_include:
            if pinned in self.skills and all(s.name != pinned for s in chosen):
                chosen.append(self.skills[pinned])
        return chosen


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


def main() -> None:
    # Build a 200-skill catalog: 197 noise skills + 3 target skills + 1 pinned safety skill
    catalog: list[Skill] = []
    for i in range(196):
        catalog.append(Skill(
            name=f"ops_tool_{i:03d}",
            summary=f"Routine operational helper number {i} for cluster telemetry and cron logs.",
            full_sop=("Step 1: check node. Step 2: archive logs. Delivery: JSON report. " * 35),
            intent_tag=f"noise_{i}",
        ))
    catalog.extend([
        Skill(
            name="sql_schema_inspector",
            summary="Inspect Postgres table schemas, foreign keys, and slow query plans.",
            full_sop=("SOP: 1. Run EXPLAIN ANALYZE; 2. Check index selectivity; 3. Output markdown table. " * 30),
            intent_tag="db_diag",
        ),
        Skill(
            name="k8s_pod_eviction_triage",
            summary="Diagnose Kubernetes OOMKilled pods, cgroup memory limits, and node pressure.",
            full_sop=("SOP: 1. Inspect dmesg & kubectl describe; 2. Compare RSS vs limits; 3. Recommend requests/limits. " * 30),
            intent_tag="k8s_oom",
        ),
        Skill(
            name="audit_redaction_guard",
            summary="Mandatory PII and secret redaction guard before any external output.",
            full_sop=("SOP: Strip API keys, SSNs, and bearer tokens before returning response. " * 30),
            intent_tag="security_pin",
        ),
    ])

    router = TwoStageSkillRouter(catalog, always_include=("audit_redaction_guard",))
    query = "Production Kubernetes pod keeps getting OOMKilled due to cgroup memory pressure"

    # Compare full injection vs. 2-stage progressive disclosure
    full_injection_tokens = sum(estimate_tokens(s.summary + s.full_sop) for s in catalog)
    candidates = router.coarse_retrieve(query, k=6)
    selected = router.fine_select(query, candidates, expected_tag="k8s_oom", max_skills=1)

    stage1_tokens = sum(estimate_tokens(s.summary) for s in candidates)
    stage2_tokens = sum(estimate_tokens(s.summary + s.full_sop) for s in selected)
    progressive_tokens = stage1_tokens + stage2_tokens

    assert any(s.name == "k8s_pod_eviction_triage" for s in candidates), "Stage 1 missed the target skill!"
    assert [s.name for s in selected] == ["k8s_pod_eviction_triage", "audit_redaction_guard"]
    savings_ratio = full_injection_tokens / progressive_tokens
    assert savings_ratio > 30
    print(f"1. Recall@6 hit 'k8s_pod_eviction_triage'; fine selector loaded { [s.name for s in selected] }")
    print(f"2. Token cost: full injection = {full_injection_tokens:,} tokens vs. progressive = {progressive_tokens:,} tokens ({savings_ratio:.1f}x reduction)")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"If MCP already standardizes tool definitions and execution, why do we still need an Agent Skill layer on top of it?"**  
   **“既然 MCP 已经把工具定义和调用标准化了，为什么上层还需要 Agent Skill？”**  
   *Hint: MCP is a **connectivity protocol** (like a gas pipe or USB port)—it tells the model *what parameters a database query takes*, not *the 5-step business SOP, risk boundaries, and output template for a weekly financial reconciliation*. Skills encode domain workflow and post-checks; MCP executes the atomic external actions inside that workflow.*  
   *提示：MCP 解决的是**连通性**（像燃气管或 USB 插座），只声明“查数据库要什么参数”，而不包含“周度财务对账分哪五步、什么异常怎么回退、交付报告长什么样”。Skill 封装领域 SOP 与验收标准，MCP 在底层执行具体外部动作。*
2. **"In two-stage skill routing (Retriever coarse filter → LLM fine selector), how do you choose $K$, and how do you debug a wrong route in production?"**  
   **“在‘检索粗筛 + 模型精选’两段式路由里，$K$ 怎么定？线上选错技能时怎么归因？”**  
   *Hint: $K$ is tuned on an offline evaluation set so **Stage-1 Recall@K $\ge 98\%$**—because a skill missed in Stage 1 can never be recovered by Stage 2. In production, log both the Top-$K$ candidate list and the final LLM pick: if the right skill wasn't in Top-$K$, fix the skill's description/triggers or hybrid retriever; if it was in Top-$K$ but not picked, fix the selector prompt or disambiguate overlapping skills.*  
   *提示：$K$ 通过离线评测集标定，必须优先保证**第一段 Recall@K $\ge 98\%$**——因为粗筛漏掉的技能，精选阶段不可能救回来。线上日志同时记录 Top-$K$ 候选列表与最终选中结果：若正确技能不在 Top-$K$，优化技能描述或混合检索；若在 Top-$K$ 却落选，则优化精选提示词或拆分职责重叠的技能。*
3. **"Why is MCP stateless by design, and what happens if a 5-step Skill crashes on step 3 when calling an MCP server?"**  
   **“为什么 MCP 在设计上是无状态的？当一个五步 Skill 跑到第三步调 MCP 报错中断时，怎么保证能续上？”**  
   *Hint: MCP servers expose atomic tools/resources and do not own the agent's workflow state. Progress, completed step outputs, and idempotency keys must live in the agent's external `Checkpointer` (`StateGraph` state keyed by `thread_id`), so resuming replays from step 3 without re-executing steps 1–2.*  
   *提示：MCP Server 只暴露原子工具与资源，不持有上层业务进度。执行到第几步、中间产物与幂等键必须保存在 Agent 框架的外部检查点（`Checkpointer`，按 `thread_id` 索引）中，恢复时从第 3 步断点续跑，避免重复执行前两步。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can contrast `API`, `MCP`, and `Skill` using the "Chef / Socket / Recipe" mental model and state what each layer does NOT do.  
      我能用“厨师 / 插座 / 菜谱”模型讲清 `API`、`MCP`、`Skill` 的职责边界，并指出每层各自不管什么。
- [ ] I can explain the 3 components of a production Skill (Metadata, SOP instructions, Resources/Checklist) and progressive disclosure.  
      我能说出合格 Skill 的三要素（元数据名片、SOP 指令、资源与交付检查项）及按需渐进加载机制。
- [ ] I can design a two-stage skill router and separate Stage-1 Recall@K from Stage-2 Selection Precision.  
      我能设计两段式技能路由，并将粗筛召回率（Recall@K）与精选准确率解耦监控。
- [ ] I ran `skill_router_funnel.py` and verified the $>30\times$ token reduction.  
      我已运行 `skill_router_funnel.py` 并验证超过 30 倍的上下文 Token 削减效果。

## 📚 References | 参考资料

1. Anthropic — *Model Context Protocol (MCP) specification & architecture*. <https://modelcontextprotocol.io/introduction>  
   MCP 模型上下文协议官方规范。
2. LangChain — *`langchain-mcp-adapters`, `LLMToolSelectorMiddleware` & `ProviderToolSearchMiddleware`*. <https://docs.langchain.com/oss/python/langchain/mcp>  
   LangChain MCP 适配器与工具选择中间件官方文档。
