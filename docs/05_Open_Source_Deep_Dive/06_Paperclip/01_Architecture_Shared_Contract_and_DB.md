# Paperclip (1): The Control Plane, Its Invariants & the Shared Contract | Paperclip 拆解（一）：控制平面、五条不变量与共享契约

> **First-Principles Insight | 第一性原理洞察**  
> The hard problem with "twenty Claude Code terminals at once" is not intelligence—it is **bookkeeping**: who owns this task, who is allowed to start it, what did it cost, who approved it, and what happens if the process dies mid-run. Paperclip's answer is to *not run agents at all*: it is a **control plane** that owns the durable facts (ownership, locks, budgets, approvals, audit) and merely *invokes* external agents over a heartbeat. Everything valuable in the codebase follows from taking bookkeeping seriously: one assignee, one atomic checkout, one approval gate, one budget hard-stop, one audit trail.  
> “同时开二十个 Claude Code 终端”的难点不是智能，而是**记账**：这个任务归谁、谁有权开始、花了多少钱、谁批准的、进程中途死了怎么办。Paperclip 的答案是**根本不运行智能体**：它是一个**控制平面**，拥有那些持久事实（归属、锁、预算、审批、审计），只通过心跳去**唤醒（invoke）**外部智能体。代码库里一切有价值的东西，都来自把记账当真：单一负责人、一次原子签出、一道审批关卡、一条预算硬停、一份审计流水。

!!! info "Analysis baseline | 分析基线"
    | Item 项目 | Value 取值 |
    | :--- | :--- |
    | Repository 仓库 | `paperclipai/paperclip`, MIT |
    | Branch & commit 分支与提交 | `master` @ `1fbbef4` (2026-10-25), packages `0.3.1` |
    | Distribution 分发 | npm **`paperclipai`**; `npx paperclipai onboard --yes` |
    | Popularity 热度 | ≈107k stars / 17.8k forks / 5,687 commits / 2,700+ merged PRs, **as of the baseline date 截至基线日期** |

---

## 1. Orchestration Is Separated From Execution | 编排与执行分离

`doc/GOAL.md` states it in one line: *"The control plane doesn't run agents. It orchestrates them. Agents run wherever they run and phone home."*

`doc/GOAL.md` 一句话说清：*“控制平面不运行智能体，它编排它们。智能体在它自己的地方运行，然后打电话回家。”*

```mermaid
graph TD
    B["Board 董事会<br/>goals · hires · approvals · budgets · takeover"] --> C["Control plane 控制平面<br/>companies · goals · org · issues · wake queue<br/>runs · cost · approvals · audit"]
    C -->|"heartbeat / invoke 心跳"| A1["Claude Code"]
    C -->|"heartbeat / invoke 心跳"| A2["Codex CLI"]
    C -->|"heartbeat / invoke 心跳"| A3["HTTP bot"]
    C -->|"heartbeat / invoke 心跳"| A4["any process 任意进程"]
    A1 -->|"REST: checkout · comment · status · cost"| C
    A2 --> C
    A3 --> C
    A4 --> C
```

| Decision 决策 | Consequence 后果 |
| :--- | :--- |
| The control plane stores **no model, no prompt, no tools**.<br>控制平面不存模型、提示词与工具。 | Agents keep their own stack; swapping Claude Code for Codex is a config change, not a rewrite.<br>智能体保留自己的技术栈；把 Claude Code 换成 Codex 只是改配置，不是重写。 |
| An agent is anything that **receives a heartbeat and calls back**.<br>智能体就是“能接收心跳并回调”的任何东西。 | The hiring bar is one adapter function `execute(ctx) → result`.<br>入职门槛就是一个适配器函数 `execute(ctx) → result`。 |
| All durable state lives on the server.<br>所有持久状态都在服务端。 | A crashed agent loses nothing that matters: the task, the lock, the log and the cost are already recorded.<br>智能体崩溃不丢要紧东西：任务、锁、日志、成本都已记录。 |

---

## 2. The Dictionary You Must Hold in Your Head | 必须先吃透的概念词典

| Concept 概念 | Meaning 含义 | Where it lives 落点 |
| :--- | :--- | :--- |
| **Company** 公司 | Top-level tenant; every business row hangs off one, with an issue prefix (`PAP`).<br>一级租户；所有业务行都挂在某个公司下，有编号前缀（`PAP`）。 | `companies` |
| **Board** 董事会 | The human operator holding all authority; in local mode, you.<br>人类操作者，拥有一切权力；本地模式下就是你。 | auth user |
| **Agent** 智能体 | An invokable external executor with a role, a manager, an adapter and a monthly budget.<br>可被唤醒的外部执行体，有角色、上级、适配器与月预算。 | `agents` |
| **Org tree** 组织架构 | A strict tree via `reports_to`: no multiple managers, no cycles.<br>`reports_to` 形成的严格树：不允许多上级、不允许成环。 | `agents.reports_to` |
| **Goal** 目标 | Company → team → agent → task, the chain that answers "why".<br>公司→团队→智能体→任务，回答“为什么”的链条。 | `goals` |
| **Issue** 任务 | The unit of work: state machine, priority, single assignee, parent/child.<br>工作单元：状态机、优先级、单一负责人、父子关系。 | `issues` |
| **Checkout** 签出 | The agent claims a task and becomes its **only** executor, atomically.<br>智能体领取任务，**原子地**成为唯一执行者。 | `issues.checkout_run_id` |
| **Wake** 唤醒请求 | "Please wake this agent": from assignment, comment, timer or manual.<br>“请唤醒这个智能体”：来自分配、评论、定时或手动。 | `agent_wakeup_requests` |
| **Heartbeat run** 心跳运行 | One execution record per wake: status, logs, usage, session.<br>一次唤醒对应一次执行记录：状态、日志、用量、会话。 | `heartbeat_runs`, `heartbeat_run_events` |
| **Adapter** 适配器 | How to invoke a class of agent: process, HTTP, Claude Code CLI…<br>如何调用某类智能体：进程、HTTP、Claude Code CLI…… | `agents.adapter_config` |
| **Cost event / Budget** 成本与预算 | Every model call is a cost row; budgets are evaluated per **UTC calendar month**.<br>每次模型调用一条成本行；预算按 **UTC 自然月**评估。 | `cost_events`, budget columns |
| **Approval** 审批 | Governance actions needing the board: hiring, CEO strategy.<br>需要董事会拍板的治理动作：招聘、CEO 战略。 | `approvals` |
| **Activity log** 活动日志 | Append-only audit of every mutation.<br>所有变更的追加式审计。 | `activity_log` |

**The whole system in one sentence | 一句话串起来**: the board creates a company and goals, hires agents into an org tree, and assigns a task; the assignment enqueues a wake; the scheduler turns that wake into a heartbeat run; an adapter launches the real agent; the agent calls the API with a run token to check out, work, comment and change status; the run reports usage, the system books it and checks budgets; every one of those steps writes an audit row.

董事会建公司与目标，把智能体招进组织架构，把任务分配给某人；分配产生一条唤醒；调度器把唤醒变成一次心跳运行；适配器拉起真正的智能体；智能体带运行令牌调用 API 签出、干活、评论、改状态；运行上报用量，系统记账并检查预算；上述每一步都写一条审计。

---

## 3. Five Invariants: The Part You Must Not Break | 五条不变量：不能破坏的部分

`AGENTS.md` lists them for contributors—and they are exactly the five things a naive implementation gets wrong.

`AGENTS.md` 把它们写给贡献者看——而这恰好是朴素实现最容易搞错的五件事。

| # | Invariant 不变量 | What breaks without it 破坏后的后果 |
| :--- | :--- | :--- |
| 1 | **Single-assignee tasks**<br>**任务单一负责人** | Two agents work the same issue, both comment "done", and nobody knows which result is real.<br>两个智能体做同一个任务，都评论“完成”，没人知道哪个结果是真的。 |
| 2 | **Atomic issue checkout**<br>**原子签出** | A read-then-write race lets both agents believe they own it—locks must be won by a conditional write, not by checking first.<br>“先读再写”的竞态让两个智能体都以为自己拥有它——锁必须由条件写入赢得，而不是先查再写。 |
| 3 | **Approval gates for governed actions**<br>**受治理动作必须审批** | An agent hires ten colleagues and rewrites strategy overnight; the board finds out from the bill.<br>智能体一夜之间招十个人、改写战略；董事会从账单里才发现。 |
| 4 | **Budget hard-stop auto-pause**<br>**预算硬停自动暂停** | A loop burns hundreds of dollars in a night; a warning in a log nobody reads is not a control.<br>一个循环一夜烧掉几百美元；写在没人看的日志里的警告不算控制。 |
| 5 | **Activity logging for every mutation**<br>**所有变更写审计** | "Who moved this to done?" becomes unanswerable exactly when it matters.<br>“谁把它改成完成的？”恰好在最需要答案时无法回答。 |

Two more engineering rules sit beside them: **every business entity is company-scoped** (each route re-checks company access—an ID from another tenant must 404 or 403, never leak), and **contracts are synchronized across four layers** (`db` → `shared` → `server` → `ui`) when a field changes.

另有两条工程纪律：**所有业务实体按公司隔离**（每个路由都复查公司访问——别的租户的 ID 必须 404 或 403，绝不泄露），以及**契约在四层同步**（`db` → `shared` → `server` → `ui`）。

---

## 4. The State Machines Are the Contract | 状态机就是契约

Three machines decide almost every `422` in the system. They live in `packages/shared` so the server, the UI and the agent-facing docs cannot disagree.

三台状态机决定了系统里几乎每一个 `422`。它们放在 `packages/shared`，因此服务端、前端与面向智能体的文档不可能各说一套。

```mermaid
stateDiagram-v2
    [*] --> backlog
    backlog --> todo
    todo --> in_progress: checkout only 只能签出
    in_progress --> in_review
    in_progress --> blocked
    blocked --> in_progress
    in_review --> done
    in_review --> in_progress
    todo --> cancelled
    in_progress --> cancelled
    done --> [*]
    cancelled --> [*]
```

| Machine 状态机 | States 状态 | Notable rule 关键规则 |
| :--- | :--- | :--- |
| **Issue** 任务 | `backlog` `todo` `in_progress` `in_review` `blocked` `done` `cancelled` | Only `done`/`cancelled` are terminal; **an agent may not set `in_progress` directly**—it must go through `POST /checkout`, so the lock is always taken.<br>只有 `done`/`cancelled` 是终态；**智能体不能直接把状态改成 `in_progress`**——必须走 `POST /checkout`，锁才一定被拿到。 |
| **Agent** 智能体 | `idle` `running` `error` `paused` `pending_approval` `terminated` | `running` is transient; `terminated` is irreversible; `paused` must survive a restart.<br>`running` 是瞬态；`terminated` 不可逆；`paused` 必须能跨重启保留。 |
| **Run** 运行 | `queued` `running` `succeeded` `failed` `cancelled` `timed_out` | A run may only be finalized **from `running`** (conditional update), so a late duplicate cannot overwrite a verdict.<br>运行只能**从 `running`** 被收尾（条件更新），迟到的重复收尾无法覆盖结论。 |

Two transitions are enforced in code rather than in the table, because they are about *authority*, not about states: an agent cannot move a task to `in_progress` without a checkout, and a run cannot be finalized by a process that no longer owns it.

有两个转移写在代码里而不是表里，因为它们关乎*权限*而非状态：智能体没有签出就不能把任务改成 `in_progress`；不再拥有该运行的进程不能收尾。

---

## 5. Data Layer: Fourteen Tables That Model an Organisation | 数据层：十四张表建模一家公司

The original ships ~174 schema files and 380+ migrations; the teaching version keeps the same *shape* with 14 tables in four groups. Nothing is denormalised for convenience—if the control plane cannot answer "who owns this and who paid for it" from the tables alone, the design is wrong.

原版有约 174 个 schema 文件、380+ 迁移；教学版用 14 张表保留同样的*形状*，分四组。不为方便而反范式——如果控制平面不能只靠表回答“这归谁、谁付的钱”，设计就是错的。

| Group 分组 | Tables 表 | Why these columns 关键列的理由 |
| :--- | :--- | :--- |
| **Org** 组织 | `companies`, `agents`, `goals`, `projects` | `companies.issue_prefix` + `issue_counter` give human-readable IDs; `agents.reports_to` is the org tree; `agents.adapter_type/config` is how to invoke it.<br>`issue_prefix` + `issue_counter` 提供人类可读编号；`reports_to` 构成组织树；`adapter_type/config` 说明如何调用。 |
| **Work** 工作 | `issues`, `issue_comments` | `identifier` unique **per company**; `checkout_run_id` / `execution_run_id` / `execution_locked_at` are the lock; `goal_id` + `parent_id` carry the "why".<br>`identifier` 在公司内唯一；三个锁字段就是那把锁；`goal_id` + `parent_id` 承载“为什么”。 |
| **Runtime** 运行时 | `agent_wakeup_requests`, `heartbeat_runs`, `heartbeat_run_events`, `agent_sessions` | The wake table **is** the queue (status + `coalesced_count`); run events are append-only with a per-run `seq`; sessions keyed by `(agent, task)` for resume.<br>唤醒表**就是**队列（状态 + 合并计数）；运行事件按 `seq` 追加；会话按 `(智能体, 任务)` 建键以便续接。 |
| **Governance** 治理 | `cost_events`, `approvals`, `activity_log` | Costs in **integer cents**; approvals store the `payload` so the hire can be replayed inside one transaction; audit rows are never updated.<br>成本用**整数分**；审批保存 `payload`，使“批准即入职”能在同一事务内完成；审计行永不更新。 |

!!! warning "Money in cents, never floats | 金额用分，绝不用浮点"
    `cost_cents integer` makes budget comparisons exact and `sum()` reproducible. The original uses `numeric(24,7)` because a single Claude call can cost 0.3 cents; if you need that precision, keep a decimal column—but never `double precision`. A budget that is "approximately" enforced is not enforced.<br>
    `cost_cents integer` 让预算比较精确、`sum()` 可复现。原版用 `numeric(24,7)`，因为单次 Claude 调用可能只花 0.3 美分；需要这种精度就保留 decimal 列——但绝不用 `double precision`。“大致上”被执行的预算，等于没被执行。

---

## 6. Layer Boundaries: Where Logic Is Allowed to Live | 分层边界：逻辑允许住在哪

```
ui ──────────────► HTTP / WebSocket
 │                   │
 └─ imports shared ──┤
                     ▼
   shared ◄── db ◄── server ◄── cli
 (no deps)  (schema)  routes → services → db
```

| Rule 规则 | Why 原因 |
| :--- | :--- |
| `shared` depends on nothing; enums exist **once**.<br>`shared` 不依赖任何东西；枚举只定义一次。 | The UI and the server disagreeing about `"in_review"` is a class of bug that never needs to exist.<br>前端与服务端对 `"in_review"` 的理解不一致，这类 bug 根本不需要存在。 |
| `db` holds schema and connection only, no business rules.<br>`db` 只放表结构与连接，不含业务规则。 | A rule in the data layer cannot be unit-tested without a database.<br>写在数据层的规则，不连数据库就没法单测。 |
| Routes do HTTP and authority checks; services do rules and transactions.<br>路由做 HTTP 与权限检查；服务做规则与事务。 | Services must be callable from the heartbeat engine and from tests without `req`/`res`.<br>服务必须能被心跳引擎和测试直接调用，而不需要 `req`/`res`。 |

---

## 7. Server Skeleton: Dual Credentials, Actor Precedence & `afterCommit` | 服务端骨架：双凭证模型、Actor 优先级与提交后回调

Before any business route runs, `actorMiddleware` resolves **who is calling** (`board` vs `agent` vs `none`), and `withTx` guarantees that **side effects never outrun the database commit**.

在任何业务路由执行前，`actorMiddleware` 先解析**调用者是谁**（`board`、`agent` 还是 `none`），而 `withTx` 保证**副作用绝不会跑在数据库提交前面**。

| Mechanism 机制 | How Paperclip implements it 实现方式 | Why this design 为什么这样设计 |
| :--- | :--- | :--- |
| **Long-lived API Key (`pcp_…`)**<br>**长期智能体 API Key** | `pcp_` + 48 hex chars (192 bits of entropy); only `sha256(token)` is stored in `agent_api_keys`.<br>`pcp_` + 48 位十六进制（192 位熵）；表里只存 `sha256(token)`。 | High-entropy random tokens have no dictionary-attack surface, so fast SHA-256 enables **O(1) indexed lookup** on every request (unlike `bcrypt`).<br>高熵随机串不存在字典攻击面，用快速 SHA-256 才能在每次请求时做 **O(1) 唯一索引查找**（`bcrypt` 不适合）。 |
| **Ephemeral Run JWT (HS256)**<br>**单次运行短期 JWT** | Signed with a **per-company derived key** `HMAC(master, "jwt:{companyId}")`; verified against **live run status** (`heartbeat_runs.status IN ('queued','running')`).<br>用**按公司派生的密钥**签名，并在每次请求时校验**运行是否仍处于活动状态**。 | Local child processes get a token that **dies the instant the run finishes**—even before its `exp` timestamp—and a leaked company key cannot forge tokens for another tenant.<br>本地子进程拿到的令牌在**运行结束那一刻立即失效**（无需等 `exp` 过期），且单租户密钥泄露不影响其他公司。 |
| **`local_trusted` Bearer precedence**<br>**本地免登模式的 Bearer 优先级** | Without `Authorization`, `local_trusted` defaults to `board`; **with `Bearer`, it still resolves as `agent`**.<br>无 `Authorization` 头时默认視為 `board`；**一旦带了 `Bearer`，依然按 `agent` 解析**。 | Local child processes call `localhost:3100` with `Bearer <runJwt>`. If `local_trusted` unconditionally granted `board`, every local agent would silently become the Board and bypass all governance.<br>本地智能体子进程同样请求 `localhost:3100`。若 `local_trusted` 无条件给 `board` 权限，本地智能体就会变成董事会，所有治理形同虚设。 |
| **`withTx(db, (tx, afterCommit) => …)`**<br>**事务与提交后回调** | Audit logs write inside `tx`; WebSocket events and wakeups register via `afterCommit(cb)` and fire **only after `COMMIT` succeeds**.<br>审计日志在 `tx` 内写入；WebSocket 推送与唤醒通过 `afterCommit(cb)` 登记，**只在提交成功后触发**。 | Firing a wake or WS event inside an uncommitted transaction means a rollback leaves a phantom notification—or wakes an agent for an issue that does not exist.<br>在未提交事务内发唤醒或推送，一旦回滚就会留下幽灵通知，甚至让智能体去领一个不存在的任务。 |

---

## 8. Runnable Example: Invariants, Dual Credentials & `afterCommit` | 可运行示例：不变量、双凭证与提交后回调

The script encodes §3–§7 as code you can actually run: the transition tables with role-aware guards, the tenant check, the identifier allocation under contention, the "finalize only from `running`" rule, per-company Run JWTs bound to live run status, and `afterCommit` rollback safety.

脚本把第 3–7 节写成真正能跑的代码：带角色感知守卫的状态转移表、租户检查、竞争下的编号分配、“只能从 `running` 收尾”规则、绑定实时运行状态的按公司派生 Run JWT，以及 `afterCommit` 回滚安全性。

```bash
python3 control_plane_contract.py
```

```python
# control_plane_contract.py
import base64
import hashlib
import hmac
import json
import threading

# ---------------- 1. the three state machines ----------------
ISSUE_STATES = ("backlog", "todo", "in_progress", "in_review", "blocked", "done", "cancelled")
AGENT_STATES = ("idle", "running", "error", "paused", "pending_approval", "terminated")
RUN_STATES = ("queued", "running", "succeeded", "failed", "cancelled", "timed_out")
TERMINAL_ISSUE = {"done", "cancelled"}

# agent-legal transitions: an agent may NOT jump to in_progress - checkout owns that edge
ISSUE_NEXT = {
    "backlog": {"todo", "cancelled"},
    "todo": {"in_progress", "cancelled"},
    "in_progress": {"in_review", "blocked", "todo", "done", "cancelled"},
    "in_review": {"done", "in_progress", "cancelled"},
    "blocked": {"in_progress", "cancelled"},
    "done": set(),
    "cancelled": set(),
}
AGENT_NEXT = {
    "idle": {"running", "paused", "terminated"},
    "running": {"idle", "error", "paused", "terminated"},
    "error": {"idle", "running", "paused", "terminated"},
    "paused": {"idle", "terminated"},
    "pending_approval": {"idle", "terminated"},
    "terminated": set(),                      # irreversible
}
RUN_NEXT = {
    "queued": {"running", "cancelled"},
    "running": {"succeeded", "failed", "cancelled", "timed_out"},
    "succeeded": set(), "failed": set(), "cancelled": set(), "timed_out": set(),
}


class Conflict(Exception):
    """HTTP 409: someone else owns it, or it is already decided."""


class Unprocessable(Exception):
    """HTTP 422: the transition is not allowed by the machine."""


def can_transition_issue(source: str, target: str, *, role: str, has_lock: bool) -> bool:
    if target not in ISSUE_NEXT[source]:
        return False
    if target == "in_progress":
        # invariant 2: an agent can only reach in_progress through an atomic checkout,
        # so the execution lock is always held by whoever is working
        if role != "board" and not has_lock:
            raise Unprocessable("Agents must checkout to start work (no execution lock)")
    return True


def transition_issue(issue: dict, target: str, *, role: str, run_id: str | None = None) -> dict:
    if not can_transition_issue(issue["status"], target, role=role, has_lock=issue.get("execution_run_id") == run_id and bool(run_id)):
        raise Unprocessable(f"Invalid transition {issue['status']} -> {target} for {role}")
    issue = dict(issue)
    issue["status"] = target
    if target in TERMINAL_ISSUE or target in ("todo", "backlog"):
        # releasing the lock on every exit from active work is what makes the next checkout possible
        issue["checkout_run_id"] = issue["execution_run_id"] = issue["execution_locked_at"] = None
    return issue


# ---------------- 2. company isolation ----------------
class Forbidden(Exception):
    pass


def assert_company(actor_company: str, entity_company: str) -> None:
    """Every read and write re-checks the tenant; an id from another company never leaks."""
    if actor_company != entity_company:
        raise Forbidden("Cross-company access")


# ---------------- 3. atomic identifier allocation ----------------
class Company:
    def __init__(self, name: str, prefix: str):
        self.name, self.prefix = name, prefix
        self.counter = 0
        self._lock = threading.Lock()          # stands in for the row lock of UPDATE ... RETURNING

    def next_identifier(self) -> str:
        with self._lock:                       # the UPDATE holds this until commit
            self.counter += 1
            return f"{self.prefix}-{self.counter}"


# ---------------- 4. finalize only from running ----------------
class Run:
    def __init__(self, run_id: str):
        self.id = run_id
        self.status = "running"
        self.finished_at = None

    def finalize(self, verdict: str) -> bool:
        """Compare-and-set: a late duplicate (crash recovery, watchdog) cannot overwrite a verdict."""
        if verdict not in RUN_NEXT[self.status]:
            return False
        self.status = verdict
        self.finished_at = "now"
        return True


# ---------------- 5. per-company Run JWT + active-run check & afterCommit ----------------
def _b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64u(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _company_key(master: str, company_id: str) -> bytes:
    return hmac.new(master.encode(), f"jwt:{company_id}".encode(), hashlib.sha256).digest()


def sign_run_jwt(master: str, *, agent_id: str, company_id: str, run_id: str) -> str:
    header = _b64u(b'{"alg":"HS256","typ":"JWT"}')
    payload = _b64u(json.dumps({"sub": agent_id, "company_id": company_id, "run_id": run_id}).encode())
    body = f"{header}.{payload}"
    sig = _b64u(hmac.new(_company_key(master, company_id), body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}"


def resolve_actor(*, mode: str, bearer: str | None, master: str, active_runs: set[str]) -> dict:
    """In local_trusted mode, a missing Bearer is the board - but a present Bearer MUST still be
    resolved as an agent, and a run JWT is valid only while its run is active."""
    if not bearer:
        return {"type": "board"} if mode == "local_trusted" else {"type": "none"}
    parts = bearer.split(".")
    if len(parts) != 3:
        raise Forbidden("Invalid token")
    claims = json.loads(_unb64u(parts[1]))
    expected = _b64u(hmac.new(_company_key(master, claims["company_id"]),
                              f"{parts[0]}.{parts[1]}".encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(expected, parts[2]):
        raise Forbidden("Bad signature (or wrong company key)")
    if claims["run_id"] not in active_runs:
        raise Forbidden("Run is no longer active")
    return {"type": "agent", "agent_id": claims["sub"], "company_id": claims["company_id"], "run_id": claims["run_id"]}


def with_tx(fn):
    """Callbacks registered via after_commit run ONLY if the transaction commits."""
    callbacks = []
    res = fn(callbacks.append)
    for cb in callbacks:
        cb()
    return res


def main() -> None:
    # 1. the machine rejects what it should
    issue = {"status": "backlog", "execution_run_id": None}
    for target in ("in_progress", "done"):
        try:
            transition_issue(issue, target, role="agent", run_id="r1")
            raise AssertionError(f"{target} should have been rejected")
        except Unprocessable:
            pass
    assert transition_issue(issue, "todo", role="agent")["status"] == "todo"
    print("1. Rejected: backlog -> in_progress / done for an agent (must checkout first)")

    # 2. checkout owns the in_progress edge; the lock must be held by THIS run
    todo = {"status": "todo", "execution_run_id": None}
    try:
        transition_issue(todo, "in_progress", role="agent", run_id="r1")
        raise AssertionError("no lock, yet accepted")
    except Unprocessable as e:
        assert "checkout" in str(e)
    working = dict(todo, execution_run_id="r1")
    assert transition_issue(working, "in_progress", role="agent", run_id="r1")["status"] == "in_progress"
    assert transition_issue(working, "in_progress", role="board")["status"] == "in_progress"
    print("2. in_progress requires the caller's own execution lock; the board is exempt")

    # 3. terminal states release the lock and refuse further moves
    locked = {"status": "in_progress", "execution_run_id": "r1", "checkout_run_id": "r1", "execution_locked_at": "t"}
    done = transition_issue(locked, "done", role="agent", run_id="r1")
    assert done["execution_run_id"] is None and done["checkout_run_id"] is None
    assert ISSUE_NEXT["done"] == set()
    print("3. Reaching done clears all three lock fields and is terminal")

    # 4. agent lifecycle: terminated is a trap, paused survives
    assert AGENT_NEXT["terminated"] == set()
    assert "paused" in AGENT_NEXT["running"] and "paused" in AGENT_NEXT["error"]
    # a pending hire cannot start work: only idle (approved) or terminated (rejected)
    assert AGENT_NEXT["pending_approval"] == {"idle", "terminated"}
    print("4. terminated has no outgoing edge; paused is reachable from every live state")

    # 5. cross-company access is refused even with a valid-looking id
    assert_company("c1", "c1")
    try:
        assert_company("c1", "c2")
        raise AssertionError("cross-company read was allowed")
    except Forbidden:
        pass
    print("5. Cross-company access refused before any row is serialised")

    # 6. concurrent identifier allocation never repeats or skips
    company = Company("Acme", "ACME")
    ids: list[str] = []
    ids_lock = threading.Lock()

    def worker() -> None:
        for _ in range(50):
            got = company.next_identifier()
            with ids_lock:
                ids.append(got)

    threads = [threading.Thread(target=worker) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(ids) == 400 and len(set(ids)) == 400
    assert sorted(int(i.split("-")[1]) for i in ids) == list(range(1, 401))
    print("6. 8 threads x 50 allocations -> 400 unique, gapless identifiers")

    # 7. finalize is idempotent, and a late writer loses
    run = Run("r1")
    assert run.finalize("succeeded") is True
    assert run.finalize("failed") is False          # a watchdog racing the real completion
    assert run.status == "succeeded"
    print("7. A late finalize cannot overwrite an existing verdict")

    # 8. local_trusted still treats Bearer as agent; Run JWT dies the instant the run finishes;
    #    and afterCommit never fires when a transaction rolls back
    active = {"r_live"}
    jwt = sign_run_jwt("master-secret", agent_id="a1", company_id="c1", run_id="r_live")
    assert resolve_actor(mode="local_trusted", bearer=None, master="master-secret", active_runs=active)["type"] == "board"
    actor = resolve_actor(mode="local_trusted", bearer=jwt, master="master-secret", active_runs=active)
    assert actor == {"type": "agent", "agent_id": "a1", "company_id": "c1", "run_id": "r_live"}
    active.remove("r_live")                         # the run finishes: the token dies immediately
    try:
        resolve_actor(mode="local_trusted", bearer=jwt, master="master-secret", active_runs=active)
        raise AssertionError("finished run's JWT was still accepted")
    except Forbidden:
        pass
    fired: list[str] = []
    try:
        with_tx(lambda after_commit: (after_commit(lambda: fired.append("ws")), (_ for _ in ()).throw(RuntimeError("rollback"))))
    except RuntimeError:
        pass
    assert fired == []                              # rolled back -> zero phantom notifications
    with_tx(lambda after_commit: after_commit(lambda: fired.append("ws_ok")))
    assert fired == ["ws_ok"]
    print("8. Run JWT dies when its run ends; rolled-back tx emits zero afterCommit events")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why is a control plane that never runs agents better than one that does?"**  
   **“一个从不运行智能体的控制平面，为什么比亲自运行更好？”**  
   *Hint: durability and substitutability. Durable bookkeeping (ownership, locks, budget, audit) is the part that must never be lost; the agent is the part you want to swap, isolate and crash without consequence. Mixing them means every framework upgrade risks your audit trail.*  
   *提示：持久性与可替换性。必须永不丢失的是记账（归属、锁、预算、审计）；智能体才是你希望能随意替换、隔离、崩溃而无后果的部分。把两者混在一起，每次框架升级都在拿审计流水冒险。*
2. **"An agent could just PATCH the status to `in_progress`. Why forbid it?"**  
   **“智能体完全可以直接 PATCH 成 `in_progress`，为什么禁止？”**  
   *Hint: because the lock lives on the same write. If `in_progress` were a plain status change, two agents could both set it and neither would hold the execution lock—invariant 2 would be enforced by hope.*  
   *提示：因为锁就挂在同一次写入上。若 `in_progress` 只是普通状态变更，两个智能体都能设置它，却都不持有执行锁——不变量 2 就靠“但愿”来执行了。*
3. **"Why does finalizing a run use a conditional update instead of a plain update?"**  
   **“收尾运行为什么要用条件更新而不是普通更新？”**  
   *Hint: completion has several independent claimants—the adapter returns, the watchdog times out, the board cancels, recovery runs after a restart. A conditional `WHERE status = 'running'` makes the first verdict win and every later claimant a no-op.*  
   *提示：收尾有多个独立的主张者——适配器返回、看门狗超时、董事会取消、重启后的恢复。`WHERE status = 'running'` 让第一个结论胜出，后来者都是无操作。*
4. **"Why use SHA-256 instead of `bcrypt` for `pcp_` API keys, and why check `heartbeat_runs.status` when verifying a Run JWT?"**  
   **“为什么 `pcp_` API Key 用 SHA-256 而不是 `bcrypt`，为什么校验运行 JWT 时还要查 `heartbeat_runs.status`？”**  
   *Hint: a 192-bit random API key has no dictionary-attack surface, so fast SHA-256 allows an O(1) unique-index lookup on every call; and binding the Run JWT to live run status revokes the token the instant the run finishes, instead of leaving a 48-hour window open.*  
   *提示：192 位高熵随机串没有字典攻击面，用 SHA-256 才能每次请求做 O(1) 唯一索引查找；而把运行 JWT 绑定到实时运行状态，能让令牌在运行结束那一刻立即失效，而不是留下 48 小时窗口。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can state the five invariants and what each prevents.  
      我能说出五条不变量及各自防止什么。
- [ ] I can draw the issue state machine and explain why `in_progress` has a special edge.  
      我能画出任务状态机，并解释 `in_progress` 那条边为何特殊。
- [ ] I can explain why money is stored in cents and why budgets are evaluated per UTC month.  
      我能解释金额为何用分存储、预算为何按 UTC 自然月评估。
- [ ] I can explain the difference between `pcp_` API keys and per-company Run JWTs, and why `afterCommit` is required for notifications.  
      我能解释 `pcp_` API Key 与按公司派生的运行 JWT 的分工，以及为何通知必须走 `afterCommit`。
- [ ] I ran the script and saw the machine reject illegal transitions, the Run JWT expire on run completion, and rolled-back transactions emit zero notifications.  
      我运行了脚本，看到状态机拒绝非法转移、运行结束令牌即失效、回滚事务零幽灵通知。

## 📚 References | 参考资料

1. Paperclip Labs — *paperclip: `doc/GOAL.md`, `doc/SPEC-implementation.md`, `AGENTS.md`, `packages/shared` (MIT)*. <https://github.com/paperclipai/paperclip>  
   paperclip 的目标文档、实现规格与贡献者约定。
2. Drizzle ORM — *PostgreSQL column types and schema declaration*. <https://orm.drizzle.team/docs/column-types/pg>  
   Drizzle 的 PostgreSQL 列类型与 schema 声明方式。
