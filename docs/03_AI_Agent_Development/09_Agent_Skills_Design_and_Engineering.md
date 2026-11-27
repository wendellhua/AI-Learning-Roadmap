# Agent Skills Architecture & Domain-Specific Skill Engineering | Agent Skills 通用构建模式与专业领域高价值技能打磨指南

> **First-Principles Insight | 第一性原理洞察**  
> If **MCP** gives an agent standardized **hands** (tools and data connectors), **Agent Skills** give it a standardized **specialist brain**: a reusable package of workflow gates, decision rules, counter-examples, and quality checks loaded only when needed. A bare model acts like a 75-point generalist intern—plausible on the surface, but prone to generic advice and skipped steps. A well-engineered Skill turns that model into a 95-point domain veteran by encoding **tacit expert judgment into explicit, verifiable rules**.  
> 如果说 **MCP** 为 Agent 提供了标准化的**手脚**（工具与数据连接器），那么 **Agent Skills** 则为它装上了标准化的**专家大脑**：把特定领域的工作流门禁、决策规则、正反例与质检判据封装成按需加载的模块。裸跑的大模型就像 75 分的通才实习生——看似什么都懂，却容易给出泛泛之谈或跳步漏项；而精良的 Skill 通过把**专家的隐性经验编码为显性、可验收的规则**，将其升级为 95 分的领域老兵。

---

## 1. Why Agent Skills? Progressive Disclosure | 为什么需要 Skills：渐进式信息披露

Stuffing every domain SOP into one giant system prompt wastes tokens on every turn, dilutes attention (*Lost in the Middle*), and breaks prefix caching when rules change. Agent Skills (popularized by Claude Code, Cursor, and CodeBuddy) solve this with **three-tier progressive disclosure**:

把所有领域的 SOP 都塞进一个巨大的系统提示词，会在每一轮对话中浪费 Token、稀释注意力（中段遗忘效应），而且一旦修改规则就会破坏前缀缓存。Agent Skills（在 Claude Code、Cursor、CodeBuddy 等工程智能体中广泛采用）通过**三层渐进式信息披露**解决这一矛盾：

```mermaid
graph TD
    L1["Tier 1: Metadata (~50–100 tokens, always in prompt)<br/>第一层：元数据（常驻提示词，仅名称与触发描述）"] -->|"triggered by task 按任务触发"| L2["Tier 2: SKILL.md (<400 lines, loaded on demand)<br/>第二层：核心指令（触发时加载：阶段门控、条件-动作规则、输出模板）"]
    L2 -->|"loaded only when a sub-case hits 命中细分场景时按需读取"| L3["Tier 3: references/ · scripts/ · templates/<br/>第三层：扩展资产（领域模式库、可执行脚本、报告模板）"]
```

| Capability Layer | What It Provides | Loaded When |
| :--- | :--- | :--- |
| **MCP / Tools**<br>MCP 与工具 | Deterministic actions (query DB, run script, call API).<br>确定性动作（查库、跑脚本、调接口）。 | Schema declared up front or via tool search; executed on call.<br>预先或按需声明 Schema，调用时执行。 |
| **Tier 1 (`name` + `description`)**<br>第一层元数据 | Tells the agent *when* this skill applies.<br>告诉 Agent *何时*应该启用该技能。 | Always resident in the system prompt (~60 tokens per skill).<br>常驻系统提示词（每个技能约 60 Tokens）。 |
| **Tier 2 (`SKILL.md`)**<br>第二层核心指令 | Phased workflow, hard gates, redlines, output contract.<br>分阶段工作流、硬门禁、红线表与输出契约。 | Loaded into context only when the skill is activated.<br>仅在技能被激活时加载进上下文。 |
| **Tier 3 (`references/`, `scripts/`)**<br>第三层参考与脚本 | Deep lookup tables, edge-case catalogs, helper scripts.<br>深度速查表、边缘案例目录、辅助脚本。 | Read selectively when a specific branch needs them.<br>仅当具体分支命中时按需读取。 |

---

## 2. Twelve Production Patterns Across an 8-Phase Lifecycle | 8 阶段生命周期与 12 个生产级设计模式

Across production crash-diagnosis, code-audit, and content-engineering skills, twelve patterns consistently separate high-compliance skills from prose prompts that models ignore:

在生产级崩溃诊断、代码审计与内容工程实践中，以下 12 个设计模式（按 8 个生命周期阶段组织）决定了 Skill 是被模型严格执行，还是沦为一纸空文：

```mermaid
graph LR
    P1["Phase 1 Discovery<br/>需求调研<br/>M1, M2"] --> P2["Phase 2 Architecture<br/>架构设计<br/>M3, M4, M5"]
    P2 --> P3["Phase 3 Rules<br/>规则与示例<br/>M6, M7, M8"]
    P3 --> P4["Phase 4 Review >=3 rounds<br/>独立评审迭代<br/>M9, M10"]
    P4 --> P5["Phase 5 Assembly<br/>注意力组装<br/>M11, M12"]
    P5 --> P6["Phase 6–8 Validation, Audit & Delivery<br/>实效验证、8维审计与写盘交付"]
```

In the **Evidence** column, **[P]** marks published research (see References at the end) and **[I]** marks an internal observation from one production crash-diagnosis skill. Treat **[I]** numbers as directional, not as benchmarks you should expect to reproduce exactly.

“证据”一列中，**[P]** 表示已公开发表的研究（见文末参考资料），**[I]** 表示来自某个生产级崩溃诊断 Skill 的内部实践观测。**[I]** 类数字只代表趋势方向，不应视为可精确复现的基准。

| Pattern | Core Problem | Engineering Rule | Evidence |
| :--- | :--- | :--- | :--- |
| **M1. Bare-Run Test**<br>裸跑测试 | Explaining things the base model already knows bloats the skill and buries key rules.<br>把基础模型原本就会的常识写进 Skill，会导致篇幅膨胀并淹没核心规则。 | Ask *"Can the bare model already do this?"* If yes, write zero words; if partially, write only a good/bad pair.<br>先问“模型裸跑会吗？”完全会则一字不写；部分会则只写正反例校准品味。 | **[I]** Deleting 24 lines of generic engine knowledge the model already knew caused no measurable quality loss.<br>**[I]** 删除 24 行模型本就掌握的通用引擎知识后，产出质量没有可观测的下降。 |
| **M2. 4-Quadrant Filter**<br>知识四象限 | Unclear what belongs in `SKILL.md` vs. `references/`.<br>分不清哪些知识该放主文件、哪些该放参考目录。 | Classify by *Known/Unknown to LLM × High/Low error rate*. Unknown + high-risk goes into `SKILL.md`; unknown + low-frequency goes into `references/`.<br>按“模型是否已知 × 出错频率”划分：未知且高频出错写入 `SKILL.md`；未知但低频放入 `references/` 按需加载。 | Keeps single-load context under budget.<br>保持单次加载上下文在预算内。 |
| **M3. Workflow Selector**<br>工作流模式选择 | Forcing every task into a linear step list.<br>把所有任务都硬套进线性步骤列表。 | Pick the topology that matches the information flow: **phased chain with gates**, **parallel dimensions + synthesis**, **state machine**, or **search + revise**.<br>按信息流形态选择拓扑：**阶段链+门控**、**多维并行+汇总**、**状态机路由**或**检索综合+修订**。 | Matches control flow to task structure.<br>让控制流匹配任务结构。 |
| **M4. Fail-Fast Gate**<br>前置淘汰门控 | Spending minutes analyzing invalid, duplicate, or empty inputs.<br>在无效、重复或空输入上耗费数分钟完整走完流程。 | Put the cheapest, highest-hit rejection checks in Step 1 so bad inputs exit in seconds.<br>把成本最低、命中率最高的淘汰条件放在第一步，让无效输入在数秒内终止。 | **[I]** Four ordered rejection rules filtered ~30% of inputs within seconds in a crash-triage pipeline.<br>**[I]** 在崩溃分诊流水线中，4 条有序淘汰规则可在数秒内过滤约 30% 的输入。 |
| **M5. Orchestrator + Workers**<br>多 Skill 编排 | A 1,500-line monolith blows the context window in long sessions.<br>1500 行的单体巨型 Skill 在长对话中会撑爆上下文。 | Split when hard rules > 25 or lines > 600: one ~250-line orchestrator plus focused workers; keep any single load $\le 800$ lines.<br>当硬规则 > 25 条或行数 > 600 时拆分：1 个约 250 行的统筹器 + 多个专职子 Skill，单次加载控制在 800 行以内。 | Prevents late-turn truncation in multi-step runs.<br>防止多步长对话末段被截断。 |
| **M6. Condition → Action**<br>条件-动作格式 | Vague advice like *"be careful with thread safety"* leaves the model guessing.<br>“注意线程安全”这类描述性建议会让模型自行猜测。 | Write every rule as **`When [observable condition] → Do [exact action]`** (e.g., *When crash thread $\ne$ GameThread and stack contains Lua VM → classify as thread race*).<br>每条规则必须写成**“当 [可观测条件] → 执行 [明确动作]”**（例如：当崩溃线程非主线程且堆栈含 Lua VM → 判定为跨线程竞态）。 | Removes ambiguity at decision points.<br>消除决策点上的歧义。 |
| **M7. Positive Instructions First**<br>正向指令优先 | *"Do NOT write long paragraphs"* primes the model with the concept of long paragraphs.<br>“禁止写长段落”反而会通过启动效应激活“长段落”概念。 | Keep **$\ge 70\%$ of rules positive**: state what *to do* (*"Keep each paragraph $\le 80$ words"*), reserving negatives only for unenumerable hazards.<br>保持 **$\ge 70\%$ 的规则为正向指令**：明确写“必须做什么”（如“每段控制在 80 字以内”），仅在无法枚举风险时保留负向禁令。 | **[P]** Language models handle negated instructions markedly worse than their positive forms [2]. **[I]** Rewriting 7 negative rules as positive ones visibly raised compliance.<br>**[P]** 语言模型处理否定式指令的表现明显差于对应的肯定式 [2]。**[I]** 将 7 条负向规则改写为正向后，遵从率明显上升。 |
| **M8. Core Domain Lever**<br>核心领域杠杆 | Fifty minor formatting rules still produce mediocre domain output.<br>写了 50 条细枝末节的格式规则，产出依然平庸。 | Identify the single lever that separates a 70-point answer from a 95-point one (e.g., *"Fixes must target the root-cause source, never a symptom-level null check"*) and derive an explicit **redline rejection table**.<br>找出决定产出从 70 分跃升到 95 分的单一核心杠杆（如“修复必须指向根因源头，而非在崩溃点加判空或笼统建议升级驱动”），并衍生出硬性**红线驳回表**。 | Anchors $\ge 70\%$ of rules around expert taste.<br>让 70% 以上的规则围绕专家品味聚焦。 |
| **M9. Builder–Evaluator Split**<br>构建与评审分离 | An author (human or AI) reviewing its own draft suffers from confirmation bias.<br>编写者（无论人类还是 AI）自审草稿都会陷入确认偏误。 | Use a separate evaluator context for $\ge 3$ rounds; the evaluator outputs only actionable diffs (**Location → Current → Replace with → Reason**).<br>使用独立评审上下文迭代至少 3 轮；评审者只输出可直接执行的修改指令（**位置 → 当前原文 → 改为 → 原因**）。 | **[P]** Even strong models miss a share of simple, automatically verifiable instructions on IFEval [3]. **[I]** Round 2–3 reviews still found structural gaps that Round 1 missed.<br>**[P]** 即使是强模型，在 IFEval 这类可自动校验的简单指令上仍有一定比例未遵从 [3]。**[I]** 第 2–3 轮评审仍能发现第 1 轮遗漏的结构性缺陷。 |
| **M10. Anti-Confirmation Bias**<br>反确认偏误 | Asking *"Does this report look okay?"* yields rubber-stamp approval.<br>询问“这份报告有问题吗？”往往得到走过场的“一切正常”。 | Open the review stage with a falsification prior: **"Assume at least 2 flaws exist; list them or prove across all $N$ dimensions why none exist."**<br>在审查阶段开头注入证伪先验：**“假设前序产出至少存在 2 处缺陷，请逐项找出；若全部通过，必须逐维写出核验依据。”** | Flips the reviewer from passive validation to active falsification.<br>将审查者从被动确认翻转为蓄意证伪。 |
| **M11. U-Shaped Attention Layout**<br>U 型注意力布局 | Critical P0 rules buried in the middle of a long file are followed less reliably than rules at the start or end.<br>埋在长文件中段的核心 P0 铁律，遵从度明显低于放在开头或结尾的规则。 | Place P0 rules in the **top 20%** (primacy) and **bottom 20%** (recency), and insert a **rephrased self-check** around the middle (do not copy-paste identical tokens).<br>将 P0 铁律放在**前 20%**（首因效应）与**后 20%**（近因效应），并在中段约 45% 处插入**变体自检提问**（切勿逐字复制以免注意力衰减）。 | **[P]** Retrieval accuracy follows a U-shaped curve over input position (*Lost in the Middle*) [1]. **[I]** Adding a mid-file rephrased refresh raised P0 compliance from ~60% to 90%+.<br>**[P]** 模型对信息的利用率随位置呈 U 型曲线（“中段遗忘”）[1]。**[I]** 增加中段变体刷新后，P0 遵从率从约 60% 提升至 90% 以上。 |
| **M12. Explicit Output Gate**<br>显式输出门控 | The model "completes the steps in its head" or claims a file was saved without calling the write tool.<br>模型“在心里走完步骤”或口头宣称已保存文件，却未实际调用写盘工具。 | Require mechanical artifacts at every stage: an evidence table ($\ge 3$ cited items), a per-dimension check table, and the actual tool return path.<br>要求每个阶段输出可机械验收的凭据：证据表（$\ge 3$ 条带来源条目）、逐维核验表，以及真实的文件写入工具返回值。 | Eliminates silent step-skipping in long runs.<br>彻底杜绝长链路中的隐性跳步。 |

---

## 3. Dual-Track Polishing: Data Feedback & 8-Dimension Audit | 双轨打磨闭环：数据回注与 8 维工程审计

A production Skill is never "written once"; it is refined along two complementary tracks:

生产级 Skill 绝不是“一锤子写完”的，而是沿着两条互补轨道持续演进：

1. **Track A — Domain Data Feedback (*Is the knowledge right?*):** Every real failure is traced back to the Skill file—not patched by hand in the final output. Missing knowledge goes into `references/`; ignored rules are rewritten into positive `Condition → Action` form; skipped steps get an explicit output gate (`M12`). Always re-run the same failing input to verify the fix.  
   **轨道 A——领域数据回注（解决“知识对不对、全不全”）：** 每一次真实 Bad Case 都必须追溯并修改到 Skill 文件本身，而非手工修补单次输出。知识缺失补进 `references/`；规则未遵守改写为正向“条件→动作”；跳步漏项增加显式输出门控（`M12`），并用原输入复跑验证。
2. **Track B — 8-Dimension Engineering Audit (*Can the LLM execute it reliably?*):** Even accurate domain knowledge fails if written as rambling prose. Audit the Skill file itself across 8 dimensions (100 points total; $\ge 75$ = Grade A, $\ge 90$ = Grade S):  
   **轨道 B——8 维工程结构审计（解决“大模型能不能稳定兑现”）：** 即便领域知识完全正确，如果写成散文也会打折扣。使用 8 维 100 分体系对 Skill 文件本身做工程审计（$\ge 75$ 为 A 级，$\ge 90$ 为 S 级）：
   - **A. Token economy (15 pts):** `SKILL.md` $\le 400$ lines; single load $\le 800$ lines.  
     **A. 架构与 Token 经济性（15 分）：** 主文件 $\le 400$ 行，单次加载 $\le 800$ 行。
   - **B. Attention layout (15 pts):** P0 rules in top 20% and bottom 20%, plus a mid-file self-check (`M11`).  
     **B. 注意力布局（15 分）：** P0 铁律首尾呼应，中段有变体自检（`M11`）。
   - **C. Rule quality (20 pts):** $\le 25$ hard rules, `Condition → Action` format (`M6`), $\ge 70\%$ positive (`M7`).  
     **C. 规则工程质量（20 分）：** 硬规则 $\le 25$ 条，采用“条件→动作”格式（`M6`），正向占比 $\ge 70\%$（`M7`）。
   - **D. Knowledge efficiency (10 pts):** passes the bare-run test (`M1`).  
     **D. 知识效率（10 分）：** 通过裸跑测试，不写通用废话（`M1`）。
   - **E. Examples (10 pts):** paired ❌/✅ counter-examples across $\ge 3$ sub-types.  
     **E. 示例设计（10 分）：** 覆盖 $\ge 3$ 类子场景的 ❌/✅ 正反例对照。
   - **F. Workflow & gates (15 pts):** fail-fast gate (`M4`) and falsification review (`M10`).  
     **F. 工作流与门控（15 分）：** 具备前置淘汰门控（`M4`）与反确认偏误审查（`M10`）。
   - **G. Output contract (10 pts):** copy-pasteable template with explicit gates (`M12`).  
     **G. 输出契约（10 分）：** 提供可直接填空的结构化输出模板与显式门控（`M12`）。
   - **H. Robustness (5 pts):** fallback rules when inputs or tools are incomplete.  
     **H. 鲁棒性（5 分）：** 数据缺失或工具失败时的降级策略。

---

## 4. Runnable Example: Progressive Skill Loader & Automated Skill Linter | 可运行示例：渐进式 Skill 加载器与工程审计器

The script creates a crash-triage skill directory (`SKILL.md` + `references/patterns.md`) built with patterns `M1`–`M12`, runs an offline **structural linter** that scores `SKILL.md` on key engineering rules, and demonstrates a **two-stage progressive loader** that keeps only ~40 tokens per skill in the base prompt until the agent (or offline caller) activates it.

下面的脚本会在临时目录构建一个遵循 `M1`–`M12` 规范的崩溃诊断技能包（含 `SKILL.md` 与 `references/patterns.md`），先离线运行 **Skill 工程结构审计器** 量化检查正向指令占比、条件-动作格式与首尾 P0 布局，再演示**两段式渐进加载器**（基础提示词仅常驻约 40 Tokens 的目录摘要，按需才加载正文与参考库）。

```bash
uv init skills-demo --python 3.12 && cd skills-demo
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" pyyaml python-dotenv
# .env (optional for the live agent run / 仅在线 Agent 运行需要): LLM_API_KEY, LLM_BASE_URL, LLM_MODEL
```

```python
# progressive_skills.py
import asyncio
import os
import re
import tempfile
from pathlib import Path

import yaml
from dotenv import load_dotenv
from langchain.tools import tool

load_dotenv()

SKILL_MD = """---
name: crash-root-cause
description: Diagnose native/GPU/script crashes with fail-fast gates and root-cause redlines.
---
# Crash Root-Cause Skill

## P0 Iron Rules (Top Anchor)
1. When crash_thread != GameThread and stack contains Lua/Script VM -> classify as thread-safety race.
2. Point every fix at the root-cause source; replace generic "upgrade GPU driver" advice with capability probes.
3. Produce an evidence table with at least 3 cited facts before writing the conclusion.

## Phase 1: Fail-Fast Gate (M4)
- When stack_trace is empty or tagged [IGNORE] -> stop immediately and output `[INVALID_INPUT]`.
- When crash_count / device_count > 1.0 across all GPU vendors -> rule out vendor driver bugs and inspect code races.

## Phase 2: Mid-Flight Self-Check (M11 Variant Refresh)
Ask before drafting the fix: (a) Did I verify the crashing thread identity? (b) Does my fix touch the caller that created the bad state rather than adding a null check at the crash site? (c) Do I need `references/patterns.md`?

## Phase 3: Taste Calibration Examples
- ❌ Bad fix: "Add `if (ptr != nullptr)` before line 116 or ask users to update drivers."
- ✅ Good fix: "Call `CheckFormatSupport` before creating the UAV; if unsupported, fall back to CPU path."

## Phase 4: Falsification Review & Output Gate (M10, M12)
Assume at least 2 flaws exist in your draft. Output:
1. `### Evidence Table` (>= 3 rows: id, source, fact)
2. `### Two-Layer Fix` (immediate guardrail + structural root fix)

## P0 Iron Rules (Bottom Anchor)
Re-verify before finishing: thread identity checked, root-cause source targeted (never symptom-level null checks or driver blame), and >= 3 evidence rows emitted.
"""

REF_PATTERNS = """# Reference: High-Frequency Crash Patterns
- **P01 Cross-Thread VM Race**: Non-main thread invoking `lua_State` causes fake `luaG_typeerror`. Fix: dispatch to main thread queue.
- **P02 Legacy GPU UAV Capability**: `RHICreateUnorderedAccessView` with `E_INVALIDARG` on old GPUs. Fix: probe format support at init.
"""


def build_skill_repo(root: Path) -> Path:
    skill_dir = root / "crash-root-cause"
    (skill_dir / "references").mkdir(parents=True, exist_ok=True)
    (skill_dir / "SKILL.md").write_text(SKILL_MD.strip(), encoding="utf-8")
    (skill_dir / "references" / "patterns.md").write_text(REF_PATTERNS.strip(), encoding="utf-8")
    return root


def audit_skill_markdown(text: str) -> dict:
    """Offline engineering linter checking M1/M6/M7/M11/M12."""
    lines = text.splitlines()
    n = len(lines)
    top_slice = "\n".join(lines[: max(1, int(n * 0.25))])
    bot_slice = "\n".join(lines[int(n * 0.75) :])
    bullets = [ln.strip() for ln in lines if ln.strip().startswith(("-", "1.", "2.", "3."))]
    neg = [b for b in bullets if re.search(r"\b(do not|don't|never|forbid)\b", b, re.I) and "❌" not in b]
    pos_ratio = 1.0 - (len(neg) / max(1, len(bullets)))
    cond_action = sum(1 for b in bullets if "When " in b and "->" in b)
    return {
        "line_count_ok (<=400)": n <= 400,
        "u_attention_anchors (top & bottom P0)": ("P0 Iron Rules" in top_slice and "P0 Iron Rules" in bot_slice),
        "positive_rule_ratio (>=0.70)": round(pos_ratio, 2),
        "condition_action_rules": cond_action,
        "has_good_bad_pairs": ("❌" in text and "✅" in text),
        "has_explicit_output_gate": "Evidence Table" in text,
    }


class ProgressiveSkillRegistry:
    """Tier-1 metadata stays in the system prompt; Tier-2/3 load only on tool call."""

    def __init__(self, repo: Path) -> None:
        self.repo = repo
        self.catalog: dict[str, dict] = {}
        for md in repo.glob("*/SKILL.md"):
            raw = md.read_text(encoding="utf-8")
            _, fm, body = raw.split("---", 2)
            meta = yaml.safe_load(fm)
            self.catalog[meta["name"]] = {"description": meta["description"], "body": body.strip(), "dir": md.parent}

    def tier1_prompt_index(self) -> str:
        rows = [f"- `{name}`: {info['description']}" for name, info in self.catalog.items()]
        return "Available Skills (call `load_skill` only when relevant):\n" + "\n".join(rows)

    def load(self, name: str, reference: str = "") -> str:
        item = self.catalog.get(name)
        if not item:
            return f"Unknown skill: {name}"
        if not reference:
            return item["body"]
        target = (item["dir"] / "references" / Path(reference).name).resolve()
        if not target.is_relative_to(item["dir"].resolve()) or not target.exists():
            return f"Reference not found: {reference}"
        return target.read_text(encoding="utf-8")


async def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        repo = build_skill_repo(Path(tmp))
        registry = ProgressiveSkillRegistry(repo)

        print("== 1. Offline Skill Engineering Audit ==")
        print(audit_skill_markdown(SKILL_MD))

        print("\n== 2. Tier-1 Resident Index (only ~25 words in base prompt) ==")
        print(registry.tier1_prompt_index())

        @tool
        def load_skill(skill_name: str, reference_file: str = "") -> str:
            """Load a domain skill's core instructions, or a file under references/ when needed."""
            return registry.load(skill_name, reference_file)

        print("\n== 3. On-Demand Tier-2 & Tier-3 Loading ==")
        print("Tier-2 loaded chars:", len(load_skill.invoke({"skill_name": "crash-root-cause"})))
        print("Tier-3 reference:\n", load_skill.invoke({"skill_name": "crash-root-cause", "reference_file": "patterns.md"}))

        if os.getenv("LLM_API_KEY"):
            from langchain.agents import create_agent
            from langchain_openai import ChatOpenAI

            model = ChatOpenAI(
                model=os.environ["LLM_MODEL"],
                api_key=os.environ["LLM_API_KEY"],
                base_url=os.environ["LLM_BASE_URL"],
                temperature=0,
            )
            agent = create_agent(
                model=model,
                tools=[load_skill],
                system_prompt="You are a crash triage engineer.\n" + registry.tier1_prompt_index(),
            )
            res = await agent.ainvoke({"messages": [{"role": "user", "content":
                "Issue 384D111E: luaG_typeerror on SDKWorkerThread (not GameThread) inside UnLua::CallTableFunc. Diagnose."}]})
            print("\n== 4. Agent Output with Skill Applied ==\n", res["messages"][-1].content)


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run progressive_skills.py
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"What is the difference between an MCP tool and an Agent Skill?"**  
   **“MCP 工具与 Agent Skill 的本质区别是什么？”**  
   *Hint: MCP standardizes how the agent executes external actions or reads data; a Skill packages domain decision flow, gates, and quality criteria using progressive disclosure.*  
   *提示：MCP 标准化的是如何调用外部动作或读取数据；Skill 则通过渐进式披露封装领域的决策流程、门禁与质检标准。*
2. **"Why do negative rules ('do not do X') often increase the chance the model does X?"**  
   **“为什么负向禁令（‘不要做 X’）反而常让模型更容易做出 X？”**  
   *Hint: semantic priming keeps tokens for X active in attention; rewrite $\ge 70\%$ of rules as positive `When condition → Do action` instructions.*  
   *提示：语义启动效应会让 X 的相关 Token 在注意力中保持活跃；应将 70% 以上的规则改写为正向的“当满足条件 → 执行某动作”。*
3. **"Your 600-line skill has a strict rule at line 300, yet the model ignores it 30% of the time. How do you fix it without changing models?"**  
   **“一个 600 行的 Skill 在第 300 行写了一条核心铁律，但模型有 30% 的概率忽略它。不换模型怎么修？”**  
   *Hint: U-shaped attention (`Lost in the Middle`); anchor P0 rules in the top 20% and bottom 20%, and add a rephrased self-check in the middle.*  
   *提示：U 型注意力曲线（中段遗忘）；将 P0 铁律锚定在前 20% 与后 20%，并在中段加入变体自检提问。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain three-tier progressive disclosure and why it protects context budget and prefix cache.  
      我能讲清三层渐进式披露，以及它为何能保护上下文预算与前缀缓存。
- [ ] I can apply the 12 patterns (`M1`–`M12`) to turn tacit domain know-how into verifiable rules.  
      我能运用 12 个设计模式（`M1`–`M12`）将领域隐性经验转化为可验证规则。
- [ ] I ran `progressive_skills.py` and verified both the automated skill audit and two-stage loading.  
      我运行了 `progressive_skills.py`，验证了自动化工程审计与两段式按需加载。

## 📚 References | 参考资料

1. Liu et al. — *Lost in the Middle: How Language Models Use Long Contexts*, TACL 2024. <https://arxiv.org/abs/2307.03172>  
   长上下文中模型对中段信息利用率下降的 U 型曲线研究。
2. Jang et al. — *Can Large Language Models Truly Understand Prompts? A Case Study with Negated Prompts*, 2022. <https://arxiv.org/abs/2209.12711>  
   语言模型理解否定式提示词能力的实证研究。
3. Zhou et al. — *Instruction-Following Evaluation for Large Language Models (IFEval)*, 2023. <https://arxiv.org/abs/2311.07911>  
   基于可自动校验指令的大模型指令遵循评测基准。
4. Anthropic — *Agent Skills* documentation (progressive disclosure via `SKILL.md`). <https://docs.anthropic.com/en/docs/agents-and-tools/agent-skills/overview>  
   Anthropic 官方 Agent Skills 文档（`SKILL.md` 渐进式披露机制）。
