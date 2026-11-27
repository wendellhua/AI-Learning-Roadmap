# Claude Code (2): Agent Skills & CLAUDE.md Rules/Memory | Claude Code 拆解（二）：Skill 扩展系统与 CLAUDE.md 规则记忆架构

> **First-Principles Insight | 第一性原理洞察**  
> Every instruction you give a coding agent falls into one of three buckets with very different costs: **always-true facts** (tech stack, hard bans) that justify paying for them on every turn, **situational rules** that matter only when certain files are touched, and **procedures** (deploy, review, triage) that matter only when invoked. Claude Code maps these buckets to **`CLAUDE.md`**, **path-scoped rules**, and **Skills**—and adds an **auto-memory** track for lessons the agent learns by itself. Putting knowledge in the wrong bucket either wastes tokens or gets forgotten after compaction.  
> 交给编码智能体的每一条指令，都属于成本截然不同的三类之一：**永远成立的事实**（技术栈、绝对禁令）值得每轮付费常驻；**情境规则**只在触碰特定文件时才有意义；**操作流程**（发布、审查、排障）只在被调用时才需要。Claude Code 把这三类分别映射为 **`CLAUDE.md`**、**路径条件规则**与 **Skill**，并增加了一条由 Agent 自主积累经验的**自动记忆**轨道。把知识放错位置，要么白白浪费 Token，要么在上下文压缩后被遗忘。

> **Source labels | 来源标注**  
> **[Docs]** = Anthropic official documentation; **[RE]** = community reverse-engineering, may change between versions.  
> **[Docs]** 表示 Anthropic 官方文档；**[RE]** 表示社区逆向分析结果，可能随版本变化。

---

## 1. Choosing the Right Container | 选对知识容器

| | `CLAUDE.md` | `.claude/rules/*.md` with `paths:` | Skill (`SKILL.md`) | MCP |
| :--- | :--- | :--- | :--- | :--- |
| **Holds**<br>存放内容 | Stack facts, build commands, absolute bans.<br>技术栈事实、构建命令、绝对禁令。 | Module-specific conventions.<br>特定模块的编码规范。 | Multi-step procedures and workflows.<br>多步骤操作流程。 | External tools and data.<br>外部工具与数据。 |
| **Loaded**<br>加载时机 | Every session start **[Docs]**.<br>每次会话启动 **[Docs]**。 | When a matching file is read or edited **[Docs]**.<br>读取或编辑匹配文件时 **[Docs]**。 | Description at start; body when invoked **[Docs]**.<br>启动时只加载描述，调用时加载正文 **[Docs]**。 | Schemas on demand via tool search (Chapter 03).<br>通过工具检索按需加载（见第 03 篇）。 |
| **Resident cost**<br>常驻成本 | High.<br>高。 | Zero until triggered.<br>触发前为零。 | Very low.<br>极低。 | Very low with tool search.<br>启用工具检索后极低。 |
| **After `/compact`**<br>压缩后表现 | Re-read from disk.<br>从磁盘重新读入。 | Summarized away until the path is touched again.<br>被折叠进摘要，直到再次触碰相关路径。 | Recent skills re-injected within a budget **[RE]**.<br>最近使用的技能在预算内回放 **[RE]**。 | Re-discovered on demand.<br>按需重新检索。 |

> **Rule of thumb | 经验法则**  
> If breaking the rule after a long session would cause damage (security, credentials, build chain), it belongs in root `CLAUDE.md` or an **unscoped** rule—never behind `paths:`, because scoped rules can disappear after compaction.  
> 如果长会话后违反这条规则会造成损失（安全、凭证、构建链），它就必须放在根目录 `CLAUDE.md` 或**不带路径条件**的规则里——绝不能放在 `paths:` 之后，因为路径规则可能在压缩后消失。

---

## 2. CLAUDE.md: Layers, Order, and Imports | CLAUDE.md：层级、顺序与导入

### 2.1 Loading Order | 加载顺序

```mermaid
graph LR
    M["Managed policy<br/>企业策略"] --> U["User ~/.claude/CLAUDE.md<br/>个人全局"]
    U --> P["Project ancestors, root → cwd<br/>项目祖先目录（根 → 当前目录）"]
    P --> L["CLAUDE.local.md<br/>本地私有"]
```

1. **Concatenated, not merged.** Files are joined into one text block from broadest to most specific, so more specific instructions appear later in the prompt **[RE]**.  
   **拼接而非合并。** 各层文件按从宽泛到具体的顺序拼接为一段文本，越具体的指令越靠后出现 **[RE]**。
2. **Walk from root down to the working directory.** Claude Code collects `CLAUDE.md` from each ancestor of the current directory **[Docs]**; subdirectory files below the working directory load lazily when files there are accessed **[Docs]**.  
   **从根目录向下走到当前工作目录。** Claude Code 会收集当前目录每一级祖先中的 `CLAUDE.md` **[Docs]**；当前目录之下子目录里的文件，则在访问该子目录文件时才惰性加载 **[Docs]**。
3. **Conflicts are your job.** Because layers are concatenated, contradictory instructions are not resolved mechanically—keep layers consistent instead of relying on "the last one wins".  
   **冲突需要你自己避免。** 各层只是拼接，矛盾的指令不会被机械地裁决——请保持各层一致，不要寄希望于“最后一条生效”。

### 2.2 `@import` Expansion | `@import` 导入展开

```markdown
# Project rules
@docs/conventions/typescript.md
@~/.claude/personal-shortcuts.md
```

- **Recursive with a depth cap:** imported files may import others, up to **5 hops [Docs]**.  
  **递归导入且有深度上限：** 被导入的文件还可以继续导入，最多 **5 层 [Docs]**。
- **Code is ignored:** `@` inside inline code spans and fenced code blocks is not treated as an import **[Docs]**.  
  **代码中不解析：** 行内代码与代码块中的 `@` 不会被当作导入 **[Docs]**。
- **Cycle guard:** already-processed absolute paths are skipped, so `a.md → b.md → a.md` cannot loop **[RE]**.  
  **防环保护：** 已处理过的绝对路径会被跳过，`a.md → b.md → a.md` 不会形成死循环 **[RE]**。

### 2.3 Path-Scoped Rules | 路径条件规则

```markdown
---
paths:
  - "src/backend/**/*.go"
---
# Go backend rules
- Wrap errors with %w; never discard an error.
- Every DB call takes a context with a timeout.
```

Files in `.claude/rules/` without `paths:` load at session start like `CLAUDE.md`; files with `paths:` load only when the agent reads or edits a matching file **[Docs]**.

`.claude/rules/` 中不带 `paths:` 的文件会像 `CLAUDE.md` 一样在会话启动时加载；带 `paths:` 的文件只有在 Agent 读取或编辑匹配文件时才会加载 **[Docs]**。

---

## 3. Auto Memory: Lessons the Agent Writes Itself | 自动记忆：Agent 自己写下的经验

```text
~/.claude/projects/<repo-id>/memory/
├── MEMORY.md                # index loaded every session, kept short / 每次会话加载的简短索引
├── feedback_testing.md      # corrections the user gave / 用户给过的纠正
└── project_env_quirks.md    # environment facts not visible in code / 代码中看不到的环境事实
```

1. **Index + pages:** only the short `MEMORY.md` index (around 200 lines **[RE]**) is loaded; detail pages are read on demand.  
   **索引 + 明细页：** 只有简短的 `MEMORY.md` 索引（约 200 行 **[RE]**）会被加载，明细页按需读取。
2. **Shared across worktrees:** the memory directory is keyed by the repository's canonical Git root, so all `git worktree` checkouts of one repo share it **[RE]**.  
   **跨 worktree 共享：** 记忆目录以仓库的规范 Git 根目录为键，同一仓库的所有 `git worktree` 共享同一份记忆 **[RE]**。
3. **Never store what the code already says:** "the `User` model has `id`, `name`, `email`" is derivable and goes stale; "the gateway lowercases `X-Request-Id` in production" is not derivable and is worth keeping.  
   **绝不记录代码里本就能推导出的内容：** “`User` 模型有 `id`、`name`、`email` 字段”可以直接从代码读到且容易过时；“生产网关会把 `X-Request-Id` 转成小写”无法从代码推导，才值得记录。

---

## 4. Skills: Progressive Loading and Frontmatter | Skill：渐进加载与 Frontmatter

### 4.1 Discovery and Precedence | 发现路径与优先级

| Location | Scope |
| :--- | :--- |
| Enterprise managed settings | All users on the machine or organization.<br>机器或组织内所有用户。 |
| `~/.claude/skills/<name>/SKILL.md` | You, across all projects.<br>你本人的所有项目。 |
| `.claude/skills/<name>/SKILL.md` | The repository, shared through Git.<br>当前仓库，通过 Git 与团队共享。 |
| Plugins | Namespaced as `plugin-name:skill-name`.<br>以 `插件名:技能名` 的形式隔离命名空间。 |

When two skills share a name, **enterprise overrides personal, and personal overrides project [Docs]**; plugin skills avoid collisions through their namespace.

当两个技能同名时，**企业级覆盖个人级，个人级覆盖项目级 [Docs]**；插件技能通过命名空间避免冲突。

### 4.2 Lifecycle | 生命周期

```mermaid
graph LR
    S["Startup: read name + description only<br/>启动：只读取名称与描述"] --> I["Invoke: /name or model decides<br/>调用：用户输入 /name 或模型自主判断"]
    I --> R["Render: run !`cmd`, substitute $ARGUMENTS<br/>渲染：执行预处理命令、替换参数"]
    R --> X["Execute inline or in a forked sub-agent<br/>在主会话或隔离子 Agent 中执行"]
```

### 4.3 Key Frontmatter Fields | 关键 Frontmatter 字段

```yaml
---
name: release-prod
description: Production release workflow. Use when the user asks to ship or deploy to production.
argument-hint: "[version]"
disable-model-invocation: true      # only the user may trigger it / 只能由用户触发
allowed-tools: Bash(git tag *), Bash(npm run build)
context: fork                       # run in an isolated sub-agent / 在隔离子 Agent 中运行
---
```

- **`description`** is the trigger. The model decides to load a skill from this text alone, so state *when* to use it.  
  **`description`** 就是触发器。模型仅凭这段文字决定是否加载技能，因此要写清“何时使用”。
- **`disable-model-invocation: true`** reserves risky workflows (deploy, push) for explicit user commands.  
  **`disable-model-invocation: true`** 把高风险流程（发布、推送）保留给用户显式触发。
- **`allowed-tools`** pre-approves listed tools while the skill is active, removing prompts for routine steps.  
  **`allowed-tools`** 在技能激活期间预先授权所列工具，免去常规步骤的确认弹窗。
- **`context: fork`** runs the skill in a sub-agent that returns only a summary, keeping exploration noise out of the main context.  
  **`context: fork`** 让技能在子 Agent 中运行并只返回摘要，把探索过程的噪声隔离在主上下文之外。

### 4.4 Dynamic Context Injection | 动态上下文注入

```markdown
## Staged changes
!`git diff --cached`

Review the diff above for SQL injection and race conditions.
```

Lines with `` !`command` `` run on the host **before** the prompt reaches the model, and the output replaces the placeholder **[Docs]**. The model receives the real diff and saves a tool round trip. Arguments substitute as `$ARGUMENTS` (all) or `$0`, `$1` (positional), and `${CLAUDE_SKILL_DIR}` points to the skill's own folder for bundled scripts.

带有 `` !`命令` `` 的行会在提示词发送给模型**之前**在宿主机执行，并用输出替换占位符 **[Docs]**。模型拿到的是真实的 diff，省去了一次工具往返。参数通过 `$ARGUMENTS`（全部参数）或 `$0`、`$1`（按位置）替换，`${CLAUDE_SKILL_DIR}` 指向技能自身目录，便于调用随技能打包的脚本。

> **Security note | 安全提示**  
> Pre-processing executes shell commands from a file. Only install skills from sources you trust, and review `` !` `` lines like you would review a script.  
> 预处理会执行文件中的 Shell 命令。只安装可信来源的技能，并像审查脚本一样审查其中的 `` !` `` 行。

---

## 5. Runnable Example: Rules Loader, Memory Guard & Skill Engine | 可运行示例：规则加载器、记忆守卫与 Skill 引擎

This standard-library script builds a temporary repository and reproduces five mechanisms: layered `CLAUDE.md` loading with `@import` (depth cap, cycle guard, code fences ignored), lazy path-scoped rules, the `MEMORY.md` length guard, skill discovery with precedence, and skill rendering with `` !`cmd` `` and `$ARGUMENTS`.

下面的标准库脚本会构建一个临时仓库，并复现五个机制：带 `@import` 的分层 `CLAUDE.md` 加载（深度上限、防环、忽略代码块）、惰性路径规则、`MEMORY.md` 长度守卫、按优先级的技能发现，以及支持 `` !`命令` `` 与 `$ARGUMENTS` 的技能渲染。

```bash
python3 claude_rules_and_skills.py
```

```python
# claude_rules_and_skills.py
import fnmatch
import re
import shlex
import subprocess
import tempfile
from pathlib import Path

MAX_IMPORT_DEPTH = 5
MEMORY_INDEX_MAX_LINES = 200
DESCRIPTION_MAX_CHARS = 1536
FENCE = re.compile(r"`{3}.*?`{3}", re.S)
INLINE_CODE = re.compile(r"`[^`\n]*`")
IMPORT = re.compile(r"(?m)^\s*@(\S+)")


def expand_imports(path: Path, depth: int = 0, seen: set[Path] | None = None) -> str:
    seen = seen if seen is not None else set()
    path = path.resolve()
    if path in seen:
        return f"<!-- skipped cycle: {path.name} -->"
    if depth > MAX_IMPORT_DEPTH:
        return f"<!-- import depth > {MAX_IMPORT_DEPTH}: {path.name} -->"
    seen.add(path)
    text = path.read_text(encoding="utf-8")
    protected = FENCE.sub(lambda m: "\0" * len(m.group()), text)
    protected = INLINE_CODE.sub(lambda m: "\0" * len(m.group()), protected)
    out, last = [], 0
    for m in IMPORT.finditer(protected):
        target = Path(m.group(1)).expanduser()
        target = target if target.is_absolute() else path.parent / target
        out.append(text[last:m.start()])
        out.append(expand_imports(target, depth + 1, seen) if target.exists() else f"<!-- missing: {m.group(1)} -->")
        last = m.end()
    out.append(text[last:])
    return "".join(out)


def load_claude_md(repo: Path, cwd: Path, user_home: Path) -> str:
    layers: list[tuple[str, Path]] = []
    if (user_home / "CLAUDE.md").exists():
        layers.append(("user", user_home / "CLAUDE.md"))
    chain = [cwd, *cwd.parents]
    for d in reversed([p for p in chain if p == repo or repo in p.parents]):  # root -> cwd
        for name in ("CLAUDE.md", ".claude/CLAUDE.md"):
            if (d / name).exists():
                layers.append(("project", d / name))
    if (repo / "CLAUDE.local.md").exists():
        layers.append(("local", repo / "CLAUDE.local.md"))
    return "\n\n".join(f"Contents of {p.relative_to(p.anchor)} ({kind}):\n{expand_imports(p)}" for kind, p in layers)


def parse_frontmatter(text: str) -> tuple[dict, str]:
    if not text.startswith("---"):
        return {}, text
    _, head, body = text.split("---", 2)
    meta: dict = {}
    key = None
    for line in head.strip().splitlines():
        if line.lstrip().startswith("- ") and key:
            meta.setdefault(key, []).append(line.split("- ", 1)[1].strip().strip('"'))
        elif ":" in line:
            key, val = (s.strip() for s in line.split(":", 1))
            meta[key] = val.strip('"') if val else []
    return meta, body.strip()


class RuleSet:
    def __init__(self, rules_dir: Path) -> None:
        self.always, self.scoped, self.active = [], [], set()
        for f in sorted(rules_dir.glob("*.md")):
            meta, body = parse_frontmatter(f.read_text(encoding="utf-8"))
            (self.scoped if meta.get("paths") else self.always).append((f.name, meta.get("paths", []), body))

    def on_file_access(self, rel_path: str) -> list[str]:
        newly = []
        for name, globs, _ in self.scoped:
            if name not in self.active and any(fnmatch.fnmatch(rel_path, g) for g in globs):
                self.active.add(name)
                newly.append(name)
        return newly


def check_memory_index(memory_md: Path) -> str:
    n = len(memory_md.read_text(encoding="utf-8").splitlines())
    return f"MEMORY.md ok ({n} lines)" if n <= MEMORY_INDEX_MAX_LINES else f"MEMORY.md too long ({n} > {MEMORY_INDEX_MAX_LINES}); move details to pages"


PRECEDENCE = ["enterprise", "personal", "project"]  # highest first / 优先级从高到低


def discover_skills(roots: dict[str, Path]) -> dict[str, dict]:
    catalog: dict[str, dict] = {}
    for scope in reversed(PRECEDENCE):  # lower first, higher overwrites / 低优先级先写，高优先级覆盖
        for md in sorted(roots[scope].glob("*/SKILL.md")):
            meta, body = parse_frontmatter(md.read_text(encoding="utf-8"))
            catalog[meta["name"]] = {"scope": scope, "meta": meta, "body": body, "dir": md.parent}
    return catalog


def startup_index(catalog: dict[str, dict]) -> str:
    lines = [f"- {n}: {s['meta'].get('description', '')}" for n, s in sorted(catalog.items())
             if s["meta"].get("disable-model-invocation") != "true"]
    return "\n".join(lines)[:DESCRIPTION_MAX_CHARS]


def render_skill(skill: dict, args: str, allow_shell: bool = True) -> str:
    body = skill["body"].replace("${CLAUDE_SKILL_DIR}", str(skill["dir"]))
    parts = shlex.split(args)
    body = body.replace("$ARGUMENTS", args)
    for i, a in enumerate(parts):
        body = body.replace(f"${i}", a)

    def run(m: re.Match) -> str:
        if not allow_shell:
            return "[shell command execution disabled by policy]"
        r = subprocess.run(m.group(1), shell=True, capture_output=True, text=True, timeout=10, cwd=skill["dir"])
        return r.stdout.strip() or r.stderr.strip()

    return re.sub(r"!`([^`]+)`", run, body)


def build_demo(root: Path) -> dict[str, Path]:
    repo, home = root / "repo", root / "home"
    (repo / "apps/web/src").mkdir(parents=True)
    (repo / "docs").mkdir()
    (repo / ".claude/rules").mkdir(parents=True)
    home.mkdir()
    (home / "CLAUDE.md").write_text("Prefer early returns.\n")
    fence = "`" * 3
    (repo / "CLAUDE.md").write_text(
        f"Use pnpm. Never commit secrets.\n@docs/testing.md\n{fence}md\n@docs/not-an-import.md\n{fence}\n"
        "Inline `@docs/also-not-an-import.md` is ignored.\n")
    (repo / "docs/testing.md").write_text("Tests run with vitest.\n@loop.md\n")
    (repo / "docs/loop.md").write_text("Loop guard check.\n@testing.md\n")
    (repo / "apps/web/CLAUDE.md").write_text("Web app: React 19 + strict TypeScript.\n")
    (repo / "CLAUDE.local.md").write_text("Local: mock API on port 4010.\n")
    (repo / ".claude/rules/general.md").write_text("Commit messages follow Conventional Commits.\n")
    (repo / ".claude/rules/frontend.md").write_text('---\npaths:\n  - "apps/web/**/*.tsx"\n---\nComponents are function components.\n')
    mem = root / "memory"
    mem.mkdir()
    (mem / "MEMORY.md").write_text("- [feedback_testing.md](feedback_testing.md) - start mock-redis before tests\n")
    roots = {s: root / s for s in PRECEDENCE}
    for scope, desc in [("project", "Project deploy (should be overridden)"), ("personal", "Personal deploy flow")]:
        d = roots[scope] / "deploy"
        d.mkdir(parents=True)
        (d / "SKILL.md").write_text(f"---\nname: deploy\ndescription: {desc}\ndisable-model-invocation: true\n---\nDeploy $0 to $1.\n")
    rv = roots["project"] / "review-diff"
    rv.mkdir(parents=True)
    (rv / "SKILL.md").write_text("---\nname: review-diff\ndescription: Review staged changes for security issues. Use before committing.\n---\n"
                                 "Skill dir: ${CLAUDE_SKILL_DIR}\nFocus: $ARGUMENTS\nRuntime:\n!`python3 --version`\n")
    roots["enterprise"].mkdir()
    return {"repo": repo, "home": home, "mem": mem, **roots}


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        p = build_demo(Path(tmp))
        print("== 1. Layered CLAUDE.md (cwd = apps/web) ==")
        merged = load_claude_md(p["repo"], p["repo"] / "apps/web", p["home"])
        print(merged)
        assert "Prefer early returns." in merged and "Use pnpm." in merged
        assert "React 19 + strict TypeScript." in merged and "mock API on port 4010." in merged
        assert "skipped cycle" in merged  # circular @import is cut, not looped
        assert "@docs/not-an-import.md" in merged  # fenced code is not expanded

        print("\n== 2. Path-scoped rules ==")
        rules = RuleSet(p["repo"] / ".claude/rules")
        print("loaded at start:", [n for n, _, _ in rules.always])
        print("touch README.md ->", rules.on_file_access("README.md"))
        print("touch apps/web/src/App.tsx ->", rules.on_file_access("apps/web/src/App.tsx"))
        assert [n for n, _, _ in rules.always] == ["general.md"]
        assert rules.on_file_access("README.md") == []
        assert rules.active == {"frontend.md"}  # activated by the App.tsx access above
        assert rules.on_file_access("apps/web/src/App.tsx") == []  # each rule fires only once

        print("\n== 3. Memory index guard ==")
        print(check_memory_index(p["mem"] / "MEMORY.md"))

        print("\n== 4. Skill discovery & startup index ==")
        catalog = discover_skills(p)
        print("deploy resolved from:", catalog["deploy"]["scope"])
        assert catalog["deploy"]["scope"] == "personal"  # personal overrides project
        print("model-visible index:\n" + startup_index(catalog))

        print("\n== 5. Render skills ==")
        print(render_skill(catalog["deploy"], "v2.3.0 staging"))
        print(render_skill(catalog["review-diff"], "SQL injection").replace(str(Path(tmp)), "<tmp>"))
        print(render_skill(catalog["review-diff"], "SQL injection", allow_shell=False).splitlines()[-1])
        assert render_skill(catalog["deploy"], "v2.3.0 staging").strip() == "Deploy v2.3.0 to staging."
        assert "Focus: SQL injection" in render_skill(catalog["review-diff"], "SQL injection")
        assert render_skill(catalog["review-diff"], "x", allow_shell=False).splitlines()[-1] == \
            "[shell command execution disabled by policy]"
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Your agent followed a module convention early in the session but broke it after `/compact`. Why?"**  
   **“Agent 在会话前期遵守了某个模块规范，执行 `/compact` 之后却违反了，为什么？”**  
   *Hint: the rule was path-scoped, so it lived in the conversation and was summarized away; root `CLAUDE.md` and unscoped rules are re-read from disk.*  
   *提示：那条规则带有路径条件，只存在于对话历史中，被压缩进摘要后就丢失了；根目录 `CLAUDE.md` 与无条件规则会从磁盘重新读入。*
2. **"Why should auto-memory never store facts that can be read from the code?"**  
   **“为什么自动记忆绝不能记录可以从代码中读到的事实？”**  
   *Hint: they waste tokens and go stale, and a stale memory confidently misleads the agent; store only non-derivable knowledge like environment quirks and user corrections.*  
   *提示：这类记录既浪费 Token 又会过时，而过时的记忆会让 Agent 自信地犯错；只应记录无法推导的知识，如环境暗坑与用户的纠正。*
3. **"When would you set `disable-model-invocation: true` versus `context: fork`?"**  
   **“什么时候设置 `disable-model-invocation: true`，什么时候用 `context: fork`？”**  
   *Hint: the first controls **who** can trigger a skill (only the user, for risky side effects); the second controls **where** it runs (an isolated sub-agent, for noisy exploration).*  
   *提示：前者控制**谁**能触发技能（只允许用户触发有副作用的高风险流程）；后者控制技能在**哪里**运行（隔离子 Agent，用于噪声大的探索）。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can decide whether a piece of guidance belongs in `CLAUDE.md`, a path-scoped rule, a skill, or memory.  
      我能判断一条指引应该放进 `CLAUDE.md`、路径规则、Skill 还是记忆。
- [ ] I can explain import expansion: depth cap, code fences ignored, cycle guard.  
      我能讲清导入展开机制：深度上限、忽略代码块、防环保护。
- [ ] I ran `claude_rules_and_skills.py` and saw the loop skipped, the frontend rule activate only for `.tsx`, the personal `deploy` override the project one, and shell pre-processing disabled by policy.  
      我运行了 `claude_rules_and_skills.py`，看到了循环导入被跳过、前端规则只在 `.tsx` 时激活、个人级 `deploy` 覆盖项目级，以及策略禁用预处理命令的效果。

## 📚 References | 参考资料

1. Anthropic — *Manage Claude's memory* (CLAUDE.md hierarchy, imports, rules). <https://docs.anthropic.com/en/docs/claude-code/memory>  
   Claude Code 记忆与规则官方文档。
2. Anthropic — *Agent Skills in Claude Code*. <https://docs.anthropic.com/en/docs/claude-code/skills>  
   Claude Code Skill 官方文档。
3. Anthropic — *Agent Skills overview* (open standard, progressive disclosure). <https://docs.anthropic.com/en/docs/agents-and-tools/agent-skills/overview>  
   Agent Skills 开放规范与渐进式披露机制。
