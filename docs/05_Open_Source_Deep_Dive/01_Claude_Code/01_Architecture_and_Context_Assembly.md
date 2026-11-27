# Claude Code (1): Architecture, System Prompt & Context Assembly | Claude Code 拆解（一）：架构总览、系统提示词与上下文组装工程

> **First-Principles Insight | 第一性原理洞察**  
> A coding agent pays for its context on **every** model call. Claude Code is best understood as a machine that minimizes that bill without losing what matters: it keeps the **stable part of the prompt byte-identical** so the provider's prefix cache hits, it injects **environment facts once** per session, and it **degrades context gradually**—first trimming bulky tool outputs, then summarizing—instead of chopping history blindly.  
> 编码智能体在**每一次**模型调用中都要为上下文付费。理解 Claude Code 最好的角度，是把它看成一台“在不丢失关键信息的前提下压低上下文账单”的机器：让提示词中**稳定的部分逐字节保持不变**以命中厂商的前缀缓存，环境事实**每个会话只注入一次**，并且**渐进式地降解上下文**——先裁剪体积庞大的工具输出，再做语义摘要——而不是粗暴地截断历史。

> **About the sources | 关于资料来源**  
> Claude Code is not open source. Behavior described as **[Docs]** comes from Anthropic's official documentation. Details marked **[RE]** come from community reverse-engineering of the shipped CLI; names and thresholds are useful for understanding the design but may change between versions.  
> Claude Code 并未开源。标注 **[Docs]** 的行为来自 Anthropic 官方文档；标注 **[RE]** 的细节来自社区对发布版 CLI 的逆向分析，其中的名称与阈值有助于理解设计思路，但可能随版本变化。

---

## 1. Five Control Planes | 五大控制平面

```mermaid
graph TD
    CP["1. Control Plane<br/>控制平面：启动模式（交互 TUI / 无头 / SDK）、工作区与 Git worktree 识别"] --> CM["2. Context & Model Plane<br/>上下文平面：两段式提示词、CLAUDE.md 层级、渐进压缩、自动记忆"]
    CM --> CE["3. Capability Plane<br/>能力平面：Skills、路径规则、MCP、工具检索"]
    CE --> EX["4. Execution Plane<br/>执行平面：原子工具循环、子 Agent 隔离"]
    EX --> SP["5. Security Plane<br/>安全平面：权限规则、读写联锁、自动审批分类器"]
```

| Plane | What It Decides | Lesson for Your Own Agent |
| :--- | :--- | :--- |
| **Control**<br>控制 | How the process starts and which workspace it sees.<br>进程如何启动、能看到哪个工作区。 | Separate interactive and headless entry points early; CI runs need no TUI.<br>尽早拆分交互式与无头入口，CI 场景不需要终端界面。 |
| **Context & Model**<br>上下文与模型 | What goes into each request, in what order, and what gets dropped.<br>每次请求放入什么、以什么顺序、丢弃什么。 | Treat prompt layout as a cost and latency budget, not just wording.<br>把提示词布局当作成本与延迟预算来设计，而不只是措辞问题。 |
| **Capability**<br>能力 | Which instructions and tools are loaded, and when.<br>哪些指令与工具被加载、何时加载。 | Load on demand; resident context is the most expensive context.<br>按需加载——常驻上下文是最贵的上下文。 |
| **Execution**<br>执行 | How tool calls run and how subtasks are isolated.<br>工具调用如何执行、子任务如何隔离。 | Prefer structured tools over raw shell; isolate noisy exploration in sub-agents.<br>优先使用结构化工具而非裸 Shell；把噪声大的探索放进子 Agent。 |
| **Security**<br>安全 | What runs without asking, what is denied outright.<br>哪些操作免确认、哪些直接拒绝。 | Encode permissions as data (rules), not as prompt sentences.<br>把权限编码为数据（规则），而不是提示词里的句子。 |

---

## 2. The Two-Segment System Prompt | 两段式系统提示词

### 2.1 Static Prefix, Cache Boundary, Dynamic Suffix | 静态前缀、缓存边界与动态后缀

Anthropic's prompt caching reuses computation for an **identical prefix** and bills cached input at a fraction of the normal price **[Docs]**. Claude Code assembles its system prompt from many sections and splits them at a boundary marker **[RE]**:

Anthropic 的提示词缓存会复用**完全相同前缀**的计算结果，并以远低于原价的价格计费 **[Docs]**。Claude Code 由多个段落拼装系统提示词，并在一个边界标记处将其切分 **[RE]**：

```text
[STATIC — identical for every user and session / 所有用户与会话完全一致]
 1. Identity & security policy        身份与安全策略
 2. System behavior                   系统行为准则
 3. Doing tasks (anti-overengineering)任务执行准则（反过度设计）
 4. Actions & reversibility           操作审慎与可逆性
 5. Using your tools                  工具使用规范
 6. Tone & style                      语气与格式
 7. Output efficiency                 输出效率
=== __SYSTEM_PROMPT_DYNAMIC_BOUNDARY__ ===   <- cache_control breakpoint / 缓存断点
[DYNAMIC — per session, memoized / 按会话生成并缓存]
 8. Session guidance + skill catalog  会话指引与技能目录
 9. Auto-memory index (MEMORY.md)     自动记忆索引
10. Environment snapshot              运行环境快照
11. Language & output style           语言与输出风格
12. MCP instructions (uncached)       MCP 指令（不缓存）
```

1. **Static sections never contain variables.** No dates, paths, or user names appear above the boundary, so one cached prefix serves every request worldwide.  
   **静态区绝不包含变量。** 边界之上不出现日期、路径或用户名，因此同一份缓存前缀可以服务全球所有请求。
2. **Dynamic sections are memoized per session [RE].** Each section is produced once per session and reused, so a minor state change mid-conversation does not rewrite the prompt and break the cache.  
   **动态区按会话缓存 [RE]。** 每个段落在会话内只生成一次并重复使用，避免对话中途的微小状态变化改写提示词、击穿缓存。
3. **One section is deliberately uncached [RE].** MCP server instructions can change when servers connect or drop, so they are flagged as uncached and placed last to minimize the blast radius.  
   **刻意保留一个不缓存段落 [RE]。** MCP 服务可能随时连接或断开，其指令因此被标记为不缓存，并放在最后以缩小影响范围。

### 2.2 What the Static Rules Teach | 静态规则里值得借鉴的工程准则

- **Anti-overengineering:** do not add unrequested features, speculative error handling, or new dependencies when existing ones suffice.  
  **反过度设计：** 不添加用户未要求的功能、不为不可能发生的场景写防御代码、能复用现有依赖时不引入新依赖。
- **Truthful verification:** run real tests after changes and report failures honestly instead of claiming success.  
  **真实验证：** 修改后运行真实测试，如实汇报失败，绝不虚报通过。
- **Non-transitive approval:** approving one destructive action does not authorize the next one.  
  **授权不可传递：** 用户批准过一次破坏性操作，不代表后续同类操作也被授权。
- **Dedicated tools over shell:** use `Read`/`Edit`/`Grep` rather than `cat`/`sed`, because structured tools carry path checks and precise line anchoring.  
  **专用工具优先于 Shell：** 使用 `Read`/`Edit`/`Grep` 而非 `cat`/`sed`，因为结构化工具自带路径校验与精确的行定位。
- **Inverted-pyramid answers:** result first, then evidence, citing locations as `file_path:line_number`.  
  **倒金字塔式回答：** 先给结论，再给依据，代码位置统一写成 `file_path:line_number`。

---

## 3. Environment Snapshot | 运行环境快照

Before the first request, Claude Code collects a one-time environment snapshot: working directory, platform, model, and a Git summary (branch, short status, recent commits) **[RE]**.

在第一次请求之前，Claude Code 会采集一次性的环境快照：工作目录、平台、模型，以及 Git 摘要（分支、简要状态、最近提交）**[RE]**。

- **Parallel and lock-free:** the Git commands run concurrently with `--no-optional-locks`, so reading status never blocks a `git commit` the user is running in another terminal.  
  **并发且不加锁：** Git 命令并发执行并带上 `--no-optional-locks`，读取状态时不会阻塞用户在另一个终端里执行的 `git commit`。
- **Hard truncation:** a huge `git status` is cut (around 2,000 characters) with a note telling the model to run `git status` itself if it needs more.  
  **硬截断：** 体积过大的 `git status` 会被截断（约 2000 字符），并附上提示：如需完整信息请自行调用 `git status`。
- **Snapshot, not live feed:** it is not refreshed during the session; the model uses tools when it needs fresh state.  
  **一次性快照而非实时推送：** 会话期间不会自动刷新，模型需要最新状态时自行调用工具。

---

## 4. Progressive Compaction | 三级渐进压缩

```mermaid
graph LR
    A["Tier 1: Micro-compact<br/>清空旧工具结果，保留调用记录"] --> B["Tier 2: Idle micro-compact<br/>缓存已过期时批量清洗旧输出"]
    B --> C["Tier 3: Auto-compact<br/>接近上限时生成结构化摘要并回放关键资产"]
```

| Tier | Trigger | Action | Why It Works |
| :--- | :--- | :--- | :--- |
| **1. Micro-compact**<br>微压缩 | Bulky outputs from `Read`, `Bash`, `Grep`, `WebFetch` pile up.<br>`Read`、`Bash`、`Grep`、`WebFetch` 等工具输出不断堆积。 | Keep each `tool_use` record but replace old `tool_result` bodies with a placeholder **[RE]**.<br>保留每条 `tool_use` 记录，把旧的 `tool_result` 正文替换为占位符 **[RE]**。 | The model still knows *what* it looked at; it can re-read if needed.<br>模型仍然知道自己“查过什么”，需要时可以重新读取。 |
| **2. Idle micro-compact**<br>闲置微压缩 | The user was idle long enough that the provider cache expired anyway.<br>用户闲置时间足够长，厂商缓存本就已经过期。 | Clear all but the most recent tool outputs before the next request **[RE]**.<br>在下一次请求前，清空除最近若干条之外的全部工具输出 **[RE]**。 | Rebuilding a cold cache costs the same either way, so shrink it first.<br>反正都要重建缓存，不如先把它缩小。 |
| **3. Auto-compact**<br>全量自动压缩 | Usage crosses a threshold below the window limit.<br>用量越过低于窗口上限的阈值。 | Summarize history into fixed sections, then re-inject key assets **[RE]**.<br>把历史压缩为固定结构的摘要，再回放关键资产 **[RE]**。 | Keeps intent, decisions, and pending work; drops transcript noise.<br>保留意图、决策与待办，丢弃过程噪声。 |

### 4.1 Auto-Compact Details | 自动压缩的关键细节

The trigger reserves room for the model's output and for the summarization call itself **[RE]**:

触发阈值会为模型输出以及摘要调用本身预留空间 **[RE]**：

$$
T_{\text{compact}} = \left(W_{\text{context}} - R_{\text{output}}\right) - B_{\text{buffer}},\qquad R_{\text{output}}\approx 20\text{K},\; B_{\text{buffer}}\approx 13\text{K}
$$

1. **Circuit breaker:** after three consecutive compaction failures, it stops retrying and asks the user, so a broken summarizer cannot burn tokens in a loop.  
   **熔断器：** 连续 3 次压缩失败后停止重试并求助用户，避免出故障的摘要流程无限消耗 Token。
2. **Structured summary:** user intent, key concepts, files and code, errors and fixes, solved problems, all user instructions verbatim, pending tasks, current work, next step.  
   **结构化摘要：** 用户意图、核心概念、文件与关键代码、错误与修复、已解决问题、用户指令原文、待办任务、当前工作、下一步。
3. **Asset re-injection:** after the summary, recently edited files (within a token budget), recently used skills, the current plan, `CLAUDE.md`, and the memory index are injected again so the agent does not "forget" its working set.  
   **关键资产回放：** 摘要之后重新注入最近修改的文件（在 Token 预算内）、最近使用的技能、当前计划、`CLAUDE.md` 与记忆索引，避免 Agent “失忆”。

---

## 5. Runnable Example: Cache-Aware Prompt Assembler & Three-Tier Compactor | 可运行示例：缓存感知的提示词装配器与三级压缩器

This script reproduces the design in plain Python (standard library only): a two-segment prompt with a stable static prefix and a session-memoized dynamic suffix, a lock-free Git snapshot with truncation, micro-compaction of old tool results, and an auto-compact trigger guarded by a circuit breaker.

下面的脚本仅用 Python 标准库复现上述设计：带稳定静态前缀与会话级缓存动态后缀的两段式提示词、无锁且带截断的 Git 快照、旧工具结果的微压缩，以及带熔断保护的自动压缩触发器。

```bash
python3 claude_context_engine.py
```

```python
# claude_context_engine.py
import hashlib
import platform
import subprocess
from dataclasses import dataclass, field
from datetime import date
from functools import lru_cache

BOUNDARY = "__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__"
STATIC_SECTIONS = [
    "You are an interactive CLI coding agent with file and shell tools.",
    "Do not add features, abstractions, or dependencies the user did not ask for.",
    "Run real tests after edits and report failures honestly.",
    "Approval for one destructive action does not authorize the next one.",
    "Prefer Read/Edit/Grep over cat/sed; cite code as file_path:line_number.",
]
MAX_STATUS_CHARS = 2000


def _git(*args: str) -> str:
    try:
        out = subprocess.run(["git", "--no-optional-locks", *args], capture_output=True, text=True, timeout=5)
        return out.stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return ""


@lru_cache(maxsize=1)  # one snapshot per session / 每个会话只采集一次
def environment_snapshot() -> str:
    status = _git("status", "--short")
    if len(status) > MAX_STATUS_CHARS:
        status = status[:MAX_STATUS_CHARS] + "\n... (truncated; run `git status` for the full list)"
    return "\n".join([
        f"- Platform: {platform.system()} {platform.release()}",
        f"- Is a git repository: {'yes' if _git('rev-parse', '--is-inside-work-tree') == 'true' else 'no'}",
        f"- Branch: {_git('branch', '--show-current') or 'n/a'}",
        f"- Status:\n{status or '(clean or not a repo)'}",
        f"- Today: {date.today().isoformat()}",
    ])


@lru_cache(maxsize=None)  # memoized per session / 会话级缓存
def dynamic_section(name: str, session_id: str) -> str:
    if name == "env":
        return "# Environment\n" + environment_snapshot()
    if name == "memory":
        return "# Memory index\n- feedback_tests.md: start mock-redis before running tests"
    return ""


def build_system_prompt(session_id: str) -> tuple[str, str]:
    static = "\n".join(STATIC_SECTIONS)
    dynamic = "\n\n".join(dynamic_section(n, session_id) for n in ("memory", "env"))
    return static, f"{static}\n{BOUNDARY}\n{dynamic}"


@dataclass
class Msg:
    role: str
    content: str
    tool: str = ""


COMPACTABLE_TOOLS = {"Read", "Bash", "Grep", "Glob", "WebFetch", "Edit", "Write"}


def micro_compact(history: list[Msg], keep_recent: int = 2) -> list[Msg]:
    tool_idx = [i for i, m in enumerate(history) if m.role == "tool" and m.tool in COMPACTABLE_TOOLS]
    stale = set(tool_idx[:-keep_recent]) if keep_recent else set(tool_idx)
    return [Msg(m.role, "[Old tool result content cleared]", m.tool) if i in stale else m for i, m in enumerate(history)]


def tokens(history: list[Msg]) -> int:
    return sum(len(m.content) // 4 + 4 for m in history)  # rough 4-chars-per-token estimate / 粗略估算


@dataclass
class AutoCompactor:
    window: int
    reserved_output: int = 20_000
    buffer: int = 13_000
    failures: int = 0
    max_failures: int = 3
    log: list[str] = field(default_factory=list)

    @property
    def threshold(self) -> int:
        return self.window - self.reserved_output - self.buffer

    def maybe_compact(self, history: list[Msg], summarizer) -> list[Msg]:
        used = tokens(history)
        if used < self.threshold:
            return history
        if self.failures >= self.max_failures:
            self.log.append("circuit open: ask the user instead of retrying")
            return history
        try:
            summary = summarizer(history)
        except RuntimeError as exc:
            self.failures += 1
            self.log.append(f"compact failed ({self.failures}/{self.max_failures}): {exc}")
            return history
        self.failures = 0
        self.log.append(f"compacted {used} -> summary")
        return [Msg("user", summary), Msg("user", "[re-injected] CLAUDE.md, MEMORY.md, last edited files")]


def structured_summary(history: list[Msg]) -> str:
    sections = ["Intent", "Key concepts", "Files & code", "Errors & fixes", "Solved",
                "User instructions (verbatim)", "Pending", "Current work", "Next step"]
    first_user = next((m.content for m in history if m.role == "user"), "")
    return "\n".join(f"## {s}\n{first_user[:60] if s == 'Intent' else '...'}" for s in sections)


if __name__ == "__main__":
    print("== 1. Two-segment prompt ==")
    static_a, full_a = build_system_prompt("session-A")
    static_b, full_b = build_system_prompt("session-B")
    print("static prefix identical across sessions:", static_a == static_b)
    print("static prefix sha256:", hashlib.sha256(static_a.encode()).hexdigest()[:12])
    print("boundary present:", BOUNDARY in full_a)
    assert static_a == static_b and BOUNDARY in full_a
    assert full_a.startswith(static_a)  # the cacheable static prefix comes first
    assert full_a.split(BOUNDARY)[0].strip() == static_a.strip()  # nothing dynamic leaks before the boundary
    print(full_a.split(BOUNDARY)[1][:300], "...")

    print("\n== 2. Micro-compact ==")
    hist = [Msg("user", "Fix the flaky order test")]
    for i in range(5):
        hist += [Msg("assistant", f"call Read file_{i}.py"), Msg("tool", "x" * 4000, tool="Read")]
    before = tokens(hist)
    hist = micro_compact(hist, keep_recent=2)
    cleared = sum(m.content.startswith("[Old tool") for m in hist)
    print(f"tokens {before} -> {tokens(hist)}; cleared tool results:", cleared)
    assert cleared == 3 and tokens(hist) < before  # 5 tool results, newest 2 kept
    assert [m.content for m in hist if m.role == "tool"][-2:] == ["x" * 4000] * 2

    print("\n== 3. Auto-compact with circuit breaker ==")
    compactor = AutoCompactor(window=35_000)
    big = [Msg("user", "Refactor billing")] + [Msg("assistant", "y" * 4000) for _ in range(5)]
    print("threshold:", compactor.threshold, "| used:", tokens(big))

    def broken(_):
        raise RuntimeError("summarizer timeout")

    for _ in range(4):
        big = compactor.maybe_compact(big, broken)
    big = compactor.maybe_compact(big, structured_summary)
    assert compactor.failures == 3  # breaker opened: the 5th call never reached the summarizer
    assert compactor.log[-1].startswith("circuit open")
    assert tokens(big) > compactor.threshold  # history was left untouched
    print("\n".join(compactor.log))
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why does Claude Code keep dates and file paths out of the first part of its system prompt?"**  
   **“为什么 Claude Code 不把日期和文件路径放在系统提示词的前半部分？”**  
   *Hint: prefix caching needs byte-identical prefixes; any variable near the top invalidates the cache for everything after it.*  
   *提示：前缀缓存要求前缀逐字节一致；开头附近任何变量都会让其后所有内容的缓存失效。*
2. **"Why clear tool results but keep the `tool_use` records?"**  
   **“为什么清空工具结果，却保留 `tool_use` 调用记录？”**  
   *Hint: the record preserves the reasoning trail (what was checked) at a few tokens; the bulky output can be re-fetched on demand.*  
   *提示：调用记录只需几个 Token 就能保留推理轨迹（查过什么），而体积庞大的输出可以按需重新获取。*
3. **"What happens if your summarizer keeps failing near the context limit?"**  
   **“如果上下文接近上限时摘要流程一直失败，会发生什么？”**  
   *Hint: without a circuit breaker it retries on every turn and burns tokens; stop after N failures and escalate to the user.*  
   *提示：没有熔断器就会每轮重试、持续烧 Token；应在连续失败 N 次后停止并交给用户处理。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can draw the static / boundary / dynamic layout and explain what may never appear above the boundary.  
      我能画出“静态区 / 边界 / 动态区”的布局，并说明边界之上绝不能出现什么。
- [ ] I can explain the three compaction tiers and why each one is cheaper than the next.  
      我能讲清三级压缩各自的触发条件，以及为何前一级总比后一级便宜。
- [ ] I ran `claude_context_engine.py` and saw an identical static prefix across sessions, a token drop from micro-compaction, and the circuit breaker opening.  
      我运行了 `claude_context_engine.py`，看到了跨会话一致的静态前缀、微压缩带来的 Token 下降，以及熔断器的打开。

## 📚 References | 参考资料

1. Anthropic — *Prompt caching* (official docs). <https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching>  
   Anthropic 提示词缓存官方文档。
2. Anthropic — *Claude Code overview & memory management* (official docs). <https://docs.anthropic.com/en/docs/claude-code/overview>  
   Claude Code 官方文档总览。
3. Anthropic — *Effective context engineering for AI agents*. <https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents>  
   Anthropic 上下文工程官方文章。
