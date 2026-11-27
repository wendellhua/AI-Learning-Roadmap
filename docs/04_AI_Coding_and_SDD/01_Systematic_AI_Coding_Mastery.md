# Systematic AI Coding for Complex Engineering Projects | 系统性掌握 AI Coding：如何让 AI 写出高质量的复杂工程代码

> **First-Principles Insight | 第一性原理洞察**  
> When a frontier model writes buggy code in a complex repository, **the bottleneck is almost never the model—it is the missing verification harness**. Controlled benchmarks [2] show that swapping the **harness** (context discipline, executable checks, static analysis gates, and isolated review) swings task resolution by **22–28 percentage points**, while swapping between top frontier models moves the needle by only **1–2 points**. Stop chasing a "smarter model" and build a deterministic feedback loop the agent can run and read by itself.  
> 当顶级大模型在复杂工程中频频写出严重 Bug 时，**瓶颈几乎从来不是模型不够强，而是缺少让 AI 自我验证的工程回路（Harness）**。受控基准测试 [2] 表明：同一个模型更换 **Harness**（上下文纪律、可执行检查、静态分析门禁与独立审查）能带来 **22～28 个百分点**的成功率摆动，而不同前沿模型之间的差距往往只有 **1～2 个百分点**。与其寄希望于“换一个更强的模型”，不如建立一套 Agent 可以自己运行并读取结果的确定性验证闭环。

---

## 1. Why Frontier Models Still Produce Severe Bugs | 为什么顶级模型在复杂项目中依然频出严重 Bug

Empirical studies across 2025–2026 converge on three root causes:

2025–2026 年的多项实证研究将“AI 写复杂项目频出严重 Bug”收敛为三个根因：

| Root Cause | Hard Evidence | What It Means for Engineers |
| :--- | :--- | :--- |
| **1. Benchmark Illusion**<br>公开榜单失真 | OpenAI stopped reporting *SWE-bench Verified* after auditing failure cases [1]: **59.4%** of audited tasks had flawed tests that rejected valid fixes, and frontier models could reproduce gold patches verbatim from training exposure.<br>OpenAI 宣布停止上报 *SWE-bench Verified* [1]：审计发现其中 **59.4%** 的失败题目测试本身有缺陷（拒绝了正确实现），且前沿模型已能逐字背出训练集中的标准补丁。 | Public leaderboards do not measure enterprise multi-module engineering; you need a **private, post-cutoff evaluation set** from your own repo.<br>公开榜单无法衡量企业级多模块工程；你必须基于自家仓库建立**晚于训练截止日的私有验收集**。 |
| **2. Surface Fluency vs. Deep Fragility**<br>表层流畅与深层脆弱 | Veracode's tracking of 100+ models [3] found that ~**44%** of generated tasks introduced a known vulnerability (note: Veracode sells security scanners). GitClear's analysis of 623M changed lines [4] found duplicated code blocks up **81%** while refactoring fell to **3.8%** of changes.<br>Veracode 对 100+ 个模型的持续追踪 [3] 显示，约 **44%** 的生成任务引入了已知漏洞（注意：Veracode 本身销售安全扫描产品，存在利益相关）；GitClear 对 6.23 亿行代码变更的分析 [4] 显示，重复代码块增长 **81%**，而重构占比跌至 **3.8%**。 | Models excel at local syntax but systematically miss cross-file invariants, N+1 DB calls inside loops, and auth boundaries.<br>模型擅长局部语法，但系统性缺失跨文件不变量、循环内串行查库（N+1）与权限边界意识。 |
| **3. Context Rot & Attention Dilution**<br>长上下文腐化与注意力稀释 | Both Anthropic's engineering notes [5] and Chroma's 18-model controlled study [6] confirm **context rot**: keeping task difficulty fixed while growing input length steadily degrades instruction following.<br>Anthropic 官方工程报告 [5] 与 Chroma 针对 18 个模型的受控实验 [6] 共同证实了**上下文腐化**：保持任务难度不变，仅增加输入长度就会导致指令遵循度持续下降。 | Bigger context windows do not fix polluted context; **less, sharper context beats dumping the whole repo**.<br>更大的上下文窗口救不了被污染的上下文；**少而准的上下文远胜于把整个仓库塞给模型**。 |

---

## 2. Counter-Intuitive Truth: Bloated Context & Heavy Frameworks Have Negative ROI | 反直觉定律：堆砌上下文与重型框架是负收益

Many tutorials tell you to install elaborate multi-agent prompt frameworks and write 1,000-line instruction files. Controlled evaluations show the opposite:

许多教程建议安装繁复的多角色提示词框架、编写上千行的规则文件。但受控实验给出了完全相反的结论：

1. **The 60–100 Line Rule Ceiling:** A community benchmark of 2,400+ runs [8] (secondary source—treat as a strong heuristic, not a law) found that a concise `CLAUDE.md` / `.cursorrules` (**60–100 lines**) with pointers to on-demand skills outperforms both giant monolithic rule files and over-fragmented configs. When a rule is repeatedly ignored, **your rule file is too long**—prune it before adding more prose.  
   **60–100 行规则天花板：** 一项超过 2400 次评估的社区基准 [8]（二手来源，宜视为强经验法则而非定律）表明，一份 **60–100 行**的精简 `CLAUDE.md` / `.cursorrules`（外加按需加载的 Skill 指针）同时优于千行巨型文件和过度碎片化的配置。当模型反复违反某条已写明的规则时，说明**你的规则文件太长、规则被淹没了**——先做减法，而不是继续加字。
2. **The ~40 Active Tool Ceiling:** In AI IDEs such as Cursor, mounting more than ~40 active MCP/native tools causes tools to be silently ignored or mis-selected [9]. Keep only essential tools active per workspace.  
   **约 40 个活跃工具天花板：** 在 Cursor 等 AI IDE 中，同时开启超过约 40 个工具会导致部分工具对模型静默不可见或选错 [9]。每个工作区只保留当前必需的工具。
3. **Minimal High-ROI Stack ("Native First + Three Additions"):** Skip heavyweight prompt-orchestration frameworks that consume 20–25% of the context window on role-play instructions. Instead, add only three orthogonal capabilities that native IDEs lack:  
   **高投入产出比的极简增补栈（“原生优先 + 三件套”）：** 拒绝那些用角色扮演指令吃掉 20%–25% 上下文窗口的重型编排框架，仅补充原生 IDE 缺失的三项正交能力：
   - **`promptfoo`** — quantitative regression evaluation on your private task suite.  
     **`promptfoo`**——在你的私有任务集上做量化回归评测。
   - **`Semgrep` / `Ruff` / `mypy` (in CI & hooks)** — deterministic policy-as-code gates (probabilistic LLM review cannot replace deterministic AST checks).  
     **`Semgrep` / `Ruff` / `mypy`（放入钩子与 CI）**——确定性的代码策略门禁（概率性的 LLM 审查无法替代确定性的语法树检查）。
   - **`Context7` (MCP)** — injects exact, version-matched library documentation at write time with only 2 lightweight tools.  
     **`Context7`（MCP）**——仅用 2 个轻量工具，在编码时按需注入精确匹配版本的官方文档。

---

## 3. Task Scoping & The Six-Stage Mastery Ladder | 任务切分三要素与六阶掌握路线

### 3.1 Scoping a Single Agent Task | 单次任务切分三要素

Never ask an agent to *"refactor the auth module"* or *"build the order system"*. Every delegated slice must define three boundaries:

绝不要让 AI 去执行“重构鉴权模块”或“开发订单系统”这类宽泛指令。每次委托的任务切片必须包含三个确定边界：

- **One logical unit:** e.g., extract token verification into one pure function.  
  **单一逻辑单元：** 例如将令牌校验抽取为一个独立纯函数。
- **Exact interface contract:** input types, return types, error types, and files allowed to change.  
  **精确接口契约：** 入参类型、返回类型、异常类型，以及允许修改的文件白名单。
- **Explicit out-of-scope list:** what the agent must **not** touch in this step.  
  **显式非目标（Out-of-Scope）清单：** 本步严禁触碰的模块或行为。

### 3.2 Six-Stage Engineering Progression (L0 → L6) | 从“会写提示词”到“工程自进化”的六阶路线

```mermaid
graph LR
    L0["L0 Prompting<br/>凭感觉提问"] --> L1["L1 Measurement<br/>建私有验收集与基线"]
    L1 --> L2["L2 Context Hygiene<br/>规则砍到60-100行"]
    L2 --> L3["L3 Verification Loop<br/>L1-L3自动验证门禁"]
    L3 --> L4["L4 Executable Specs<br/>契约与属性测试"]
    L4 --> L5["L5 Safe Orchestration<br/>独立审查子Agent"]
    L5 --> L6["L6 Failure Atlas<br/>个人缺陷图谱回注"]
```

| Stage | Milestone Deliverable | Pass Criterion |
| :--- | :--- | :--- |
| **L1. Measure First**<br>先建度量基线 | Collect 15–20 real bugs/features from your repo into a private eval set; track first-pass rate and rework turns.<br>从自家仓库挑选 15–20 个真实任务建立私有验收集，记录一次通过率与平均返工轮次。 | You can state your baseline numbers before changing any workflow. In METR's RCT [7], experienced developers were measured **19% slower** with AI yet believed they were **20% faster**—self-perception is not a metric.<br>在改动工作流前能报出客观基线数字。METR 的随机对照实验 [7] 中，资深开发者使用 AI 后实测**慢了 19%**，却自认为**快了 20%**——主观感受不能当作度量。 |
| **L2. Context Hygiene**<br>上下文瘦身 | Trim `CLAUDE.md` / `.cursorrules` to 60–100 lines; move domain details to on-demand skills.<br>将项目规则精简至 60–100 行，把细分领域细节移入按需加载的 Skill。 | Eval score holds or improves while input tokens drop by $>20\%$.<br>输入 Token 下降超 20% 的同时，验收集得分持平或上升。 |
| **L3. Verification Loop**<br>自验证闭环 | Give the agent a single command that runs **Typecheck $\rightarrow$ Unit/Property Tests $\rightarrow$ AST Security/Perf Lint** and require proof of execution.<br>为 Agent 提供一条串联**类型检查 $\rightarrow$ 单元/属性测试 $\rightarrow$ AST 安全与性能扫描**的命令，并强制要求出示运行证据。 | First-pass task success rises by $\ge 15$ percentage points.<br>任务一次通过率提升 15 个百分点以上。 |
| **L4–L6. Specs & Review**<br>可执行规格与独立审查 | Mechanize top recurring failure modes into AST rules and run an isolated reviewer subagent (`M9`/`M10` from Chapter 09).<br>将高频缺陷转化为机械化 AST 门禁，并使用独立上下文的审查子 Agent。 | Zero escaped high-severity regressions across 30 consecutive PRs.<br>连续 30 个 PR 零高危回归逃逸。 |

---

## 4. Runnable Example: AI Coding Verification Harness | 可运行示例：AI 代码自验证门禁（上下文预算 + AST 反模式扫描 + 依赖幻觉拦截）

The script implements a self-contained verification harness (`ai_coding_harness.py`) that an AI coding agent must run before declaring a task complete. It runs three deterministic checks:

下面的脚本实现了一个开箱即跑的 AI 编码验证门禁（`ai_coding_harness.py`），在 AI 宣称“任务完成”前自动执行三道确定性检查：

1. **Context budget gate:** verifies that `CLAUDE.md` / `.cursorrules` stays within the 100-line ceiling.  
   **上下文预算门禁：** 检查 `CLAUDE.md` / `.cursorrules` 是否控制在 100 行天花板以内。
2. **AST anti-pattern gate:** catches two classic AI coding bugs that pass normal syntax checks—**N+1 `await` calls inside a loop** and **swallowing exceptions with a bare `except: pass`**.  
   **AST 语法树反模式门禁：** 捕获能通过普通语法检查却会在线上引发事故的两类典型缺陷——**循环内串行 `await`（N+1 性能炸弹）**与**`except: pass` 静默吞异常**。
3. **Slopsquatting / dependency gate:** flags unpinned or non-allowlisted packages before `pip`/`uv` installs them.  
   **幻觉包（Slopsquatting）门禁：** 在 `pip`/`uv` 安装前拦截未锁版本或不在可信白名单内的依赖包。

```bash
python3 ai_coding_harness.py
```

```python
# ai_coding_harness.py
import ast
from dataclasses import dataclass

BAD_AI_CODE = '''
async def sync_orders(order_ids: list[str], db_client) -> list[dict]:
    results = []
    for oid in order_ids:
        # AI anti-pattern 1: serial await inside a loop (N+1 latency bomb)
        row = await db_client.fetch_order(oid)
        results.append(row)
    try:
        await db_client.commit()
    except Exception:
        # AI anti-pattern 2: silent exception swallowing
        pass
    return results
'''

FIXED_AI_CODE = '''
import asyncio

async def sync_orders(order_ids: list[str], db_client) -> list[dict]:
    # Concurrent batch fetch with gather
    results = await asyncio.gather(*(db_client.fetch_order(oid) for oid in order_ids))
    await db_client.commit()
    return list(results)
'''


@dataclass
class GateReport:
    passed: bool
    findings: list[str]


def check_rules_file_length(rules_text: str, max_lines: int = 100) -> list[str]:
    lines = [ln for ln in rules_text.splitlines() if ln.strip()]
    if len(lines) > max_lines:
        return [f"[CONTEXT-ROT] Rules file has {len(lines)} lines (> {max_lines}); prune or move details to Skills."]
    return []


def check_ast_antipatterns(source_code: str) -> list[str]:
    tree = ast.parse(source_code)
    issues: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.For, ast.AsyncFor, ast.While)):
            for child in ast.walk(node):
                if isinstance(child, ast.Await):
                    issues.append(f"[PERF-N+1] Line {child.lineno}: `await` inside a loop; batch or use `asyncio.gather`.")
        if isinstance(node, ast.ExceptHandler):
            if len(node.body) == 1 and isinstance(node.body[0], ast.Pass):
                issues.append(f"[SILENT-EXCEPT] Line {node.lineno}: `except ...: pass` swallows errors silently.")
    return issues


def check_dependencies(reqs: list[str], allowlist: set[str]) -> list[str]:
    issues: list[str] = []
    for req in reqs:
        pkg = req.split("==")[0].split(">=")[0].strip()
        if pkg not in allowlist:
            issues.append(f"[SLOPSQUATTING-RISK] Package `{pkg}` is not in the verified allowlist.")
        if "==" not in req and ">=" not in req:
            issues.append(f"[UNPINNED-DEP] Package `{req}` has no version pin.")
    return issues


def run_harness(rules_text: str, code: str, reqs: list[str]) -> GateReport:
    allow = {"fastapi", "pydantic", "httpx", "pytest"}
    findings = (
        check_rules_file_length(rules_text)
        + check_ast_antipatterns(code)
        + check_dependencies(reqs, allow)
    )
    return GateReport(passed=not findings, findings=findings)


if __name__ == "__main__":
    bloated_rules = "Rule line\n" * 120
    first_pass = run_harness(bloated_rules, BAD_AI_CODE, ["fastapi==0.115.0", "ai-magic-sql-helper"])
    print("== 1. First Pass on Naive AI Draft ==")
    print("PASSED:", first_pass.passed)
    for f in first_pass.findings:
        print(" ", f)
    assert not first_pass.passed
    for tag in ("CONTEXT-ROT", "PERF-N+1", "SILENT-EXCEPT", "SLOPSQUATTING-RISK", "UNPINNED-DEP"):
        assert any(f.startswith(f"[{tag}]") for f in first_pass.findings), tag

    lean_rules = "Rule line\n" * 65
    second_pass = run_harness(lean_rules, FIXED_AI_CODE, ["fastapi==0.115.0", "pydantic>=2.10"])
    print("\n== 2. Second Pass After Fixing Harness Findings ==")
    print("PASSED:", second_pass.passed, "| findings:", second_pass.findings)
    assert second_pass.passed and second_pass.findings == []
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why did switching from one frontier model to another barely reduce your production bug rate?"**  
   **“为什么从某个顶级大模型换到另一个最新模型，线上 Bug 率却几乎没有下降？”**  
   *Hint: frontier models differ by 1–2 points while harness design (context pruning, executable verification gates, AST checks) swings success by >20 points.*  
   *提示：前沿模型之间的差距仅 1～2 分，而工程验证回路（上下文精简、可执行测试门禁、AST 静态扫描）带来的差距超过 20 分。*
2. **"What is 'Slopsquatting' in AI coding and how do you defend against it?"**  
   **“什么是 AI 编程中的‘幻觉包抢注攻击（Slopsquatting）’，如何防御？”**  
   *Hint: models repeatedly hallucinate the same plausible package names—in one study, 43% of hallucinated names reappeared in every one of 10 reruns [10]—which attackers can register on PyPI/npm; defend with lockfiles, private registries/allowlists, and OSV/Trivy scans in CI.*  
   *提示：大模型会反复编造出相同的包名——一项研究 [10] 中有 43% 的幻觉包名在 10 次重跑中每次都会出现——攻击者可在 PyPI/npm 抢注投毒；需通过锁文件、私有源白名单与 CI 依赖扫描防御。*
3. **"Your `CLAUDE.md` grew to 500 lines and the agent keeps breaking rule #12. What do you do?"**  
   **“你的 `CLAUDE.md` 膨胀到了 500 行，Agent 总是违反第 12 条规则，你该怎么办？”**  
   *Hint: enforce the rule mechanically (linter/AST hook/test) so it cannot be bypassed, and cut `CLAUDE.md` back to 60–100 lines, moving specialized guides into on-demand Skills.*  
   *提示：将该规则转化为不可绕过的机械门禁（Linter/AST 钩子/单测），并将 `CLAUDE.md` 砍回 60～100 行，把细分指南迁入按需加载的 Skill。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain why harness engineering has a $10\times$ higher ROI than chasing marginal model upgrades.  
      我能讲清为什么工程验证回路（Harness）的投入产出比远高于盲目追逐模型升级。
- [ ] I scope every AI coding task with a single logical unit, an exact interface, and an explicit out-of-scope list.  
      我在切分每个 AI 编码任务时，都会明确单一逻辑单元、精确接口契约与非目标清单。
- [ ] I ran `ai_coding_harness.py` and saw it catch the 120-line rule bloat, the loop `await` N+1 bug, the silent `except: pass`, and the hallucinated dependency.  
      我运行了 `ai_coding_harness.py`，验证了它对规则超长、循环内串行 `await`、静默吞异常与幻觉依赖包的拦截。

## 📚 References | 参考资料

Evidence levels: **primary** = the original study or the vendor's own announcement; **secondary** = a report or blog that summarizes someone else's data. Numbers marked secondary are heuristics—re-measure them on your own repository.

证据等级说明：**一手**指原始研究或厂商官方声明；**二手**指转述他人数据的报道或博客。标注为二手的数字仅作经验参考，请在自己的仓库上重新测量。

1. OpenAI — *Why we no longer evaluate SWE-bench Verified* (primary). <https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/>  
   OpenAI 官方说明停止上报 SWE-bench Verified 的原因（一手）。
2. Harness effect: Etsy HarnessBench talk at AI Engineer World's Fair 2026 <https://www.ai.engineer/worldsfair/2026>; mini-swe-agent, a ~100-line harness <https://github.com/SWE-agent/mini-swe-agent>; TDFlow, EACL 2026 <https://aclanthology.org/2026.eacl-long.70.pdf> (primary; TDFlow's SWE-bench scores are discounted because the benchmark is contaminated—only its mechanism findings are used here).  
   Harness 影响的三条独立证据（一手；TDFlow 的 SWE-bench 分数因基准污染而不采信，仅引用其机制结论）。
3. Veracode — *2026 GenAI Code Security Report* (primary, but the vendor sells SAST tools). <https://www.veracode.com/blog/2026-genai-code-security-report-ai-risk/>  
   Veracode 生成式代码安全报告（一手，但厂商销售静态扫描产品，存在利益相关）。
4. GitClear — *AI code quality & maintainability gap* (primary). <https://www.gitclear.com/the_ai_code_quality_maintainability_gap>  
   GitClear 代码可维护性分析（一手）。
5. Anthropic — *Effective context engineering for AI agents* (primary). <https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents>  
   Anthropic 上下文工程官方文章（一手）。
6. Chroma — *Context Rot* controlled study across 18 models (primary). <https://www.trychroma.com/research/context-rot>  
   Chroma 针对 18 个模型的上下文腐化受控实验（一手）。
7. METR — *Measuring the impact of early-2025 AI on experienced open-source developer productivity* (primary RCT). <https://metr.org/Early_2025_AI_Experienced_OS_Devs_Study-paper.pdf>  
   METR 资深开源开发者效率随机对照实验（一手）。
8. Jamie Lord — summary of a 2,455-run community benchmark on `CLAUDE.md` length (secondary). <https://lord.technology/2026/04/11/claude-codes-memory-tool-ecosystem-is-mostly-redundant-with-its-own-defaults.html>  
   关于 `CLAUDE.md` 长度的社区基准转述（二手）。
9. EvoMap — Cursor MCP server limits (secondary, community testing). <https://evomap.ai/blog/cursor-mcp-servers-setup-examples-limits>  
   Cursor MCP 工具数量上限的社区实测（二手）。
10. Spracklen et al. — *We Have a Package for You! A Comprehensive Analysis of Package Hallucinations by Code Generating LLMs*, USENIX Security 2025 (primary). <https://arxiv.org/abs/2406.10279>  
    代码大模型“幻觉包”系统性研究（一手）。
