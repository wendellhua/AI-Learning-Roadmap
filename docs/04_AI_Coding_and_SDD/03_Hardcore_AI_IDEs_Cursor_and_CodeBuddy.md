# Hardcore AI IDE Guide: Cursor & CodeBuddy for Solopreneurs | AI IDE 硬核玩家指南：用 Cursor 与 CodeBuddy 打造“单兵工作室”

> **First-Principles Insight | 第一性原理洞察**  
> An AI IDE (`Cursor`, `CodeBuddy`, `Claude Code`) is not an autocomplete plugin—it is a **programmable software factory**. You act as the **Chief Architect & QA Director** (owning task decomposition, context boundaries, and safety hooks), while the IDE agent acts as the **Execution Engine** (retrieval, multi-file editing, terminal execution, and lint self-healing).  
> 现代 AI IDE（`Cursor`、`CodeBuddy`、`Claude Code`）绝不只是代码补全插件，而是一座**可编程的软件工厂**。在“单兵全栈工作室”模式中，你的角色是**首席架构师兼质量总监**（掌控任务拆解、上下文边界与安全钩子），而 IDE 智能体则是**高速执行引擎**（负责跨文件检索、代码生成、终端验证与 Lint 自愈）。

---

## 1. Anatomy of an Agentic IDE: Four Core Capabilities | 现代 AI IDE 的四大核心能力域

```mermaid
graph TD
    U["Architect (You)<br/>架构师：切分任务与验收标准"] --> C1["1. Precision Context (@Files, @Docs, LSP)<br/>精准上下文投喂与符号索引"]
    U --> C2["2. Scoped Rules (.cursor/rules, CLAUDE.md)<br/>分层规则与按需 Skills"]
    C1 & C2 --> A["IDE Agent Loop (Cursor Composer / CodeBuddy Craft)<br/>多文件编辑 + 终端执行 + Auto Lint Fix"]
    A --> C3["3. PreToolUse Safety Hooks<br/>高危命令与生产凭证拦截钩子"]
    C3 --> C4["4. Slice Verification (pytest / build)<br/>切片级可执行验收"]
```

| Capability Domain | Key Features in Cursor & CodeBuddy | Best Practice |
| :--- | :--- | :--- |
| **1. Interaction Modes**<br>三级交互模式 | **Inline (`Cmd/Ctrl + K`)** for surgical function edits; **Ask/Chat** for architecture Q&A; **Agent / Composer (`Cmd/Ctrl + I`)** for multi-file implementation and test runs.<br>**行内编辑（`Cmd/Ctrl + K`）**做局部手术；**问答模式**做方案推演；**Agent / Composer（`Cmd/Ctrl + I`）**做跨文件修改与终端自测。 | Never use Agent mode for a 3-line tweak, and never use Inline mode for a cross-module refactor.<br>三行代码的小改动不要开 Agent，跨模块重构也不要只用行内编辑。 |
| **2. Context Pinning**<br>精准上下文锚定 | `@Files` / `@Folders` (exact scope), `@Codebase` (semantic search), `@Docs` (indexed official docs), `@Web` (live search), and LSP symbol lookup.<br>`@Files` / `@Folders`（精确范围）、`@Codebase`（全局语义检索）、`@Docs`（官方文档索引）、`@Web`（实时搜索）与 LSP 语义导航。 | Pin the exact 2–4 files being modified with `@Files`; rely on `@Codebase` only during discovery.<br>修改阶段用 `@Files` 精确锁定 2～4 个相关文件，仅在探索阶段使用 `@Codebase`。 |
| **3. Path-Scoped Rules**<br>路径级分层规则 | `.cursor/rules/*.mdc` (with `globs: ["backend/**/*.py"]`), `CLAUDE.md`, or `.codebuddy/` project rules.<br>按目录/后缀自动挂载的模块化规则文件。 | Keep root rules $\le 80$ lines; attach frontend or backend rules only when files matching that glob are open.<br>根规则控制在 80 行内；前后端专项规范通过路径通配符按需挂载。 |
| **4. MCP & Auto-Fix**<br>MCP 连接与自动修复 | Direct database schema inspection, issue tracker sync, browser automation (`Playwright`), and automatic linter repair.<br>直连本地/测试数据库表结构、同步需求单、驱动无头浏览器验证并自动修复 Linter 报错。 | Keep active MCP tools under ~40 and restrict database MCP servers to read-only dev/staging credentials.<br>活跃工具总数控制在 40 个以内，数据库 MCP 仅配置开发/测试库只读凭证。 |

---

## 2. The "Salami-Slicing" Delivery SOP (Decompose → Define → Verify) | “切香肠式”四步交付法

A classic beginner mistake is giving the IDE a single wish-prompt: *"Build me an intelligent workbench web app with task scheduling and analytics charts."* The result is an unrunnable skeleton. Break every full-stack application into **four independently runnable slices**:

新手最常犯的错误是用一句“许愿式提示词”要求生成整个系统：“帮我写一个带定时调度和数据看板的智能工作台网站”，结果往往得到一堆跑不通的空壳。硬核单兵开发必须采用**“切香肠式”四阶段可运行切片**：

| Slice | Scope & Deliverable | Verification Gate Before Next Slice |
| :--- | :--- | :--- |
| **Slice 1: Data & Storage**<br>数据模型与存储层 | `db.py`: SQLite/PostgreSQL schema (`work_items`, `exec_logs`) and typed CRUD functions only—**no UI code**.<br>仅编写 `db.py` 数据表与增删改查函数——**严禁同时写界面代码**。 | Run a standalone CLI test that inserts, queries, and deletes a work item.<br>通过独立脚本验证增删改查全部跑通。 |
| **Slice 2: Core Execution Engine**<br>核心调度与执行层 | `engine.py`: `execute_task(task_id)` and cron scheduler singleton—writes execution status into `exec_logs`.<br>实现任务执行函数与防重入调度器，并将执行结果写入日志表。 | Trigger a manual run and assert a new row appears in `exec_logs`.<br>触发一次执行并断言日志表新增记录。 |
| **Slice 3: Analytics Queries**<br>统计聚合查询层 | `metrics.py`: SQL aggregations for total tasks, today's runs, recent failures, and category breakdown.<br>编写统计卡片与分类占比的聚合查询函数。 | Assert exact dictionary output against seeded test rows.<br>基于测试数据断言聚合结果字典完全匹配。 |
| **Slice 4: UI Binding**<br>界面绑定与交互层 | `app.py`: bind forms, tables, and charts to the already-tested functions in `db.py`, `engine.py`, and `metrics.py`.<br>将表单、表格与图表绑定到前三个已验证通过的模块上。 | End-to-end smoke test via browser or headless Playwright.<br>浏览器或 Playwright 端到端冒烟测试通过。 |

---

## 3. Safety First: PreToolUse Command Guardrails | 安全底线：终端命令前置拦截钩子

When Agent Mode has terminal execution enabled, a misread prompt or poisoned file can trigger destructive commands (`rm -rf`, `git reset --hard`, `DROP TABLE`, or connecting to a production database URL). Always configure two layers of defense:

当开启 Agent 终端自动执行能力时，误解指令或恶意上下文可能触发破坏性命令（如 `rm -rf`、`git reset --hard`、`DROP TABLE` 或直连生产数据库）。必须配置双层防御：

1. **Physical Credential Isolation:** Never store production database URLs or cloud admin keys in the local `.env` of an AI coding workspace.  
   **凭证物理隔离：** 严禁在 AI 编码工作区的本地 `.env` 中存放生产环境数据库地址或高权限密钥。
2. **Deterministic PreToolUse Hook:** Inspect every shell command before execution and reject high-risk patterns.  
   **确定性前置拦截钩子（PreToolUse Hook）：** 在终端命令真正执行前进行模式匹配拦截。

> **Know the limit | 认清局限**  
> A regex deny-list catches honest mistakes, not a determined attacker: `bash -c "$(echo cm0gLXJmIC8= | base64 -d)"` hides `rm -rf /` from any pattern. Credential isolation (layer 1) is the real safety boundary; the hook (layer 2) is a seatbelt. For untrusted code, run the agent inside a container or VM (Module 03, Chapter 04).  
> 正则黑名单只能拦住无心之失，拦不住有意绕过：`bash -c "$(echo cm0gLXJmIC8= | base64 -d)"` 就能把 `rm -rf /` 藏起来。真正的安全边界是第 1 层的凭证隔离，第 2 层钩子只是安全带。处理不可信代码时，应让 Agent 运行在容器或虚拟机中（见模块 03 第 04 章）。

---

## 4. Runnable Example: IDE Safety Hook + Workbench Slices 1–3 | 可运行示例：IDE 命令安全钩子与工作台前三切片闭环

The script below (`ide_guardrail_and_workbench.py`) runs with zero external dependencies (standard-library `sqlite3`) and demonstrates two things:

下面的脚本（`ide_guardrail_and_workbench.py`）仅使用 Python 标准库即可直接运行，演示以下两点：

1. **A `PreToolUse` shell guardrail** that blocks destructive commands (`rm -rf`, force pushes in any argument order, production DB URLs) while allowing safe test commands.  
   **`PreToolUse` 终端安全拦截钩子**：阻断 `rm -rf`、任意参数顺序的强制推送以及访问生产库等高危命令，同时放行安全的测试命令。
2. **Slices 1–3 of the Intelligent Workbench** (`db` schema + CRUD $\rightarrow$ `execute_task` logger $\rightarrow$ dashboard metrics aggregation) verified end-to-end in an in-memory SQLite database. Slice 4 (UI binding) depends on your chosen framework and is left as an exercise.  
   **智能工作台前三切片闭环**（SQLite 建表与 CRUD $\rightarrow$ 任务执行与日志落库 $\rightarrow$ 仪表盘指标聚合）在内存数据库中端到端验证。第 4 切片（界面绑定）取决于你选用的前端框架，留作练习。

```bash
python3 ide_guardrail_and_workbench.py
```

```python
# ide_guardrail_and_workbench.py
import re
import sqlite3
from datetime import datetime, timezone

DENY_PATTERNS = [
    (r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b", "Blocked recursive force delete (`rm -rf`)."),
    (r"\bgit\s+push\b[^;&|]*\s(--force(-with-lease)?|-f)\b", "Blocked force push (any argument order)."),
    (r"\bgit\s+reset\s+--hard\b", "Blocked destructive git history rewrite."),
    (r"\b(DROP\s+TABLE|TRUNCATE\s+TABLE)\b", "Blocked destructive SQL DDL."),
    (r"prod[-_.]db\.internal|rds\.amazonaws\.com/prod", "Blocked connection to production database in AI workspace."),
]


def pre_tool_use_shell_guard(command: str) -> tuple[bool, str]:
    """Deterministic PreToolUse hook for Cursor / Claude Code / CodeBuddy."""
    for pattern, reason in DENY_PATTERNS:
        if re.search(pattern, command, re.IGNORECASE):
            return False, f"[DENIED] {reason} | cmd={command!r}"
    return True, f"[ALLOWED] cmd={command!r}"


# ---------------- Slice 1: Database Schema & CRUD ----------------
def init_workbench_db() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.executescript(
        """
        CREATE TABLE work_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT NOT NULL CHECK(category IN ('efficiency', 'quality', 'management')),
            trigger_type TEXT NOT NULL CHECK(trigger_type IN ('manual', 'cron')),
            cron_expr TEXT DEFAULT '',
            enabled INTEGER NOT NULL DEFAULT 1
        );
        CREATE TABLE exec_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            item_id INTEGER NOT NULL REFERENCES work_items(id),
            ran_at TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('success', 'failed')),
            detail TEXT NOT NULL
        );
        """
    )
    return conn


def add_work_item(conn: sqlite3.Connection, name: str, category: str, trigger_type: str, cron_expr: str = "") -> int:
    cur = conn.execute(
        "INSERT INTO work_items (name, category, trigger_type, cron_expr) VALUES (?, ?, ?, ?)",
        (name, category, trigger_type, cron_expr),
    )
    conn.commit()
    return int(cur.lastrowid)


# ---------------- Slice 2: Execution Engine & Audit Log ----------------
def execute_task(conn: sqlite3.Connection, item_id: int, simulate_fail: bool = False) -> dict:
    row = conn.execute("SELECT * FROM work_items WHERE id = ? AND enabled = 1", (item_id,)).fetchone()
    if not row:
        raise ValueError(f"Work item {item_id} not found or disabled.")
    status = "failed" if simulate_fail else "success"
    detail = f"Executed `{row['name']}` ({row['category']}) -> {status}"
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    conn.execute("INSERT INTO exec_logs (item_id, ran_at, status, detail) VALUES (?, ?, ?, ?)",
                 (item_id, now_iso, status, detail))
    conn.commit()
    return {"item_id": item_id, "status": status, "detail": detail}


# ---------------- Slice 3: Dashboard Metrics Aggregation ----------------
def get_dashboard_metrics(conn: sqlite3.Connection) -> dict:
    total_items = conn.execute("SELECT COUNT(*) FROM work_items").fetchone()[0]
    total_runs = conn.execute("SELECT COUNT(*) FROM exec_logs").fetchone()[0]
    failed_runs = conn.execute("SELECT COUNT(*) FROM exec_logs WHERE status = 'failed'").fetchone()[0]
    by_category = {
        r["category"]: r["cnt"]
        for r in conn.execute("SELECT category, COUNT(*) AS cnt FROM work_items GROUP BY category")
    }
    return {
        "total_items": total_items,
        "total_runs": total_runs,
        "failed_runs": failed_runs,
        "by_category": by_category,
    }


if __name__ == "__main__":
    print("== 1. PreToolUse Shell Guardrail Verification ==")
    for cmd in [
        "pytest -q tests/test_workbench.py",
        "git push origin feature/login",
        "rm -rf /tmp/build && git reset --hard HEAD~1",
        "git push origin main --force",
        "git push -f origin main",
        "psql postgresql://admin:secret@prod-db.internal:5432/core",
    ]:
        _, msg = pre_tool_use_shell_guard(cmd)
        print(" ", msg)

    print("\n== 2. Workbench Slices 1-3 Verification ==")
    db = init_workbench_db()
    t1 = add_work_item(db, "Nightly Regression Suite", "quality", "cron", "0 2 * * *")
    t2 = add_work_item(db, "Config Typo Batch Check", "efficiency", "manual")
    t3 = add_work_item(db, "Weekly Sprint Burndown", "management", "cron", "0 9 * * 1")

    execute_task(db, t1)
    execute_task(db, t2)
    execute_task(db, t3, simulate_fail=True)

    metrics = get_dashboard_metrics(db)
    print("  Dashboard metrics:", metrics)
    assert metrics == {
        "total_items": 3,
        "total_runs": 3,
        "failed_runs": 1,
        "by_category": {"efficiency": 1, "management": 1, "quality": 1},
    }
    print("  All 3 backend slices verified OK!")
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"How do you prevent an AI IDE agent with terminal access from accidentally wiping a database or force-pushing?"**  
   **“当 AI IDE 智能体拥有终端执行权限时，如何防止它误删数据库或强制推送代码？”**  
   *Hint: never rely on prompt instructions alone; combine physical credential isolation (no prod credentials in the workspace) with deterministic `PreToolUse` command hooks and command deny-lists.*  
   *提示：绝不能只靠提示词约束；必须结合凭证物理隔离（工作区不放生产凭证）与确定性的 `PreToolUse` 命令拦截钩子及黑名单。*
2. **"Why does 'Salami-Slicing' (DB $\rightarrow$ Engine $\rightarrow$ Metrics $\rightarrow$ UI) beat asking Composer to generate a full-stack app in one prompt?"**  
   **“为什么‘切香肠式’分阶段生成（数据库 $\rightarrow$ 执行引擎 $\rightarrow$ 统计聚合 $\rightarrow$ 界面）远胜于让 Composer 一次性生成全栈应用？”**  
   *Hint: each slice fits easily inside the high-attention budget, has an immediate executable test gate, and prevents schema bugs from cascading into UI code.*  
   *提示：每个切片都处于高注意力预算内，且都有独立的可执行测试门禁，能防止底层数据模型缺陷传导并污染上层界面代码。*
3. **"When should you use `@Files` vs. `@Codebase` vs. `@Docs` in Cursor or CodeBuddy?"**  
   **“在 Cursor 或 CodeBuddy 中，什么时候该用 `@Files`、`@Codebase` 与 `@Docs`？”**  
   *Hint: `@Codebase` for initial discovery when you don't know where a feature lives; `@Files` to pin the exact 2–4 files during editing so noise stays out; `@Docs` (or `Context7` MCP) when calling fast-changing external library APIs.*  
   *提示：不知道功能在哪个文件时用 `@Codebase` 探索；进入修改阶段用 `@Files` 精确锁定 2～4 个目标文件以排除噪音；调用快速迭代的第三方库接口时用 `@Docs`（或 `Context7` MCP）对齐最新文档。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I know when to use Inline Edit (`Cmd/Ctrl + K`), Chat, and Agent/Composer Mode (`Cmd/Ctrl + I`).  
      我清楚何时使用行内编辑、问答模式与 Agent/Composer 多文件模式。
- [ ] I decompose full-stack features into independently testable slices (storage $\rightarrow$ engine $\rightarrow$ metrics $\rightarrow$ UI).  
      我能将全栈需求拆解为可独立测试的切片（存储 $\rightarrow$ 引擎 $\rightarrow$ 统计 $\rightarrow$ 界面）逐一推进。
- [ ] I ran `ide_guardrail_and_workbench.py` and verified both the shell guardrail hook and the 3-slice workbench database pipeline.  
      我运行了 `ide_guardrail_and_workbench.py`，验证了终端安全钩子与智能工作台三切片数据闭环。

## 📚 References | 参考资料

1. Anthropic — *Claude Code hooks*. <https://docs.anthropic.com/en/docs/claude-code/hooks>
   PreToolUse 等钩子与命令拦截的官方说明。
2. Cursor — *Documentation*. <https://docs.cursor.com/>
   Cursor 官方文档。
3. CodeBuddy — *User guide*. <https://www.codebuddy.ai/docs/zh/ide/User-guide/Overview>
   CodeBuddy IDE 官方使用指南。
4. OWASP — *Top 10 for Large Language Model Applications*. <https://owasp.org/www-project-top-10-for-large-language-model-applications/>
   大模型应用常见安全风险清单。
