# Paperclip (2): Org & Goal Modeling, Atomic Checkout & the Heartbeat Engine | Paperclip 拆解（二）：组织与目标建模、原子签出与心跳引擎

> **First-Principles Insight | 第一性原理洞察**  
> "Only one agent may work a task" is a **mutual exclusion** problem, and the honest way to solve it in a database is a **conditional write**: `UPDATE … WHERE owner IS NULL` — whoever's update touches a row wins, everyone else gets zero rows and a `409`. No Redis lock, no version column, no `SERIALIZABLE`. The same discipline then repeats across the whole runtime: an org tree that **forbids cycles** and **inherits goals** so every task carries its "why", a wake queue that **coalesces** instead of storming, a dispatch step that re-checks authority **at claim time** (not only at enqueue time), and a completion step where **the first verdict wins** and every later claimant becomes a no-op.  
> “只能有一个智能体做一个任务”是**互斥**问题，在数据库里老实的解法是**条件写入**：`UPDATE … WHERE owner IS NULL`——谁的那次更新真的改到了行谁就赢，其他人拿到零行和 `409`。不需要 Redis 锁、不需要版本号列、不需要 `SERIALIZABLE`。同一套纪律随后贯穿整个运行时：**禁止成环**且**自动继承目标**的组织与任务树（让每个任务自带“为什么做”）、**合并**而非风暴的唤醒队列、**认领时**（而不只是入队时）重新检查权限的派发、以及**第一个结论胜出**、后来者皆为无操作的收尾。

---

## 1. Org Tree, Goal Inheritance & `heartbeat-context` | 组织树防环、目标继承与心跳上下文

An AI company is not a flat pool of workers—it has a **command chain** (`agents.reports_to`) and a **purpose chain** (`goals` → `projects` → `issues`). Three rules keep those two trees sound and safe:

AI 公司不是一池扁平的工人——它有**汇报链**（`agents.reports_to`）和**目的链**（`goals` → `projects` → `issues`）。三条规则让这两棵树既稳固又安全：

| Rule 规则 | Implementation 实现 | What breaks without it 缺了会坏在哪 |
| :--- | :--- | :--- |
| **Strict org tree (`assertNoCycle`)**<br>**严格组织树（防环检查）** | On every `reportsTo` change, walk the manager chain up to depth 100; if `cursor === agentId` or crosses companies, reject with `422`.<br>每次修改 `reportsTo` 时沿上级链向上走，若遇到自己或跨公司则以 `422` 拒绝。 | A cycle (`A → B → A`) turns `chainOfCommand` in `GET /api/agents/me` and approval escalation into an infinite loop.<br>汇报环（`A → B → A`）会让 `/agents/me` 的汇报链与审批升级陷入死循环。 |
| **Goal inheritance (`inheritGoalId`) & `heartbeat-context`**<br>**目标自动继承与心跳上下文组装** | If a new issue omits `goalId`, inherit `parent.goalId ?? project.goalId`. `GET /issues/:id/heartbeat-context` returns `{issue, ancestors, goalChain, project, recentComments}` in **one** call.<br>新建任务未填 `goalId` 时自动继承 `父任务.goalId ?? 项目.goalId`；`heartbeat-context` **一次调用**返回祖先任务、目标链、项目工作区与最近 10 条评论。 | Sub-tasks lose sight of the company goal, or the agent burns 5 round trips replaying the whole comment thread.<br>子任务丢失公司级“为什么”，或者智能体花 5 次请求回放整条评论串。 |
| **`adapterConfig` privilege boundary**<br>**适配器配置特权边界** | `PATCH /agents/:id` requires `board`; peer reads (`redactFor`) and `/agents/me` strip `adapterConfig`.<br>`PATCH /agents/:id` 仅限董事会；同事互查与 `/agents/me` 一律剥离 `adapterConfig`。 | An agent could otherwise rewrite its own `adapterConfig.command` to execute arbitrary host commands, or steal a colleague's env secrets.<br>否则智能体能改写自己的 `adapterConfig.command` 在宿主机执行任意命令，或偷看同事配置里的密钥。 |

---

## 2. Why One `UPDATE` Beats a Distributed Lock | 为什么一条 `UPDATE` 胜过分布式锁

Two agents check out `ACME-7` at the same instant:

两个智能体在同一瞬间签出 `ACME-7`：

```
Txn A: UPDATE issues SET assignee=A, execution_run_id=rA, status='in_progress'
       WHERE id=7 AND assignee IS NULL AND execution_run_id IS NULL
Txn B: UPDATE issues SET assignee=B, execution_run_id=rB, status='in_progress'
       WHERE id=7 AND assignee IS NULL AND execution_run_id IS NULL

1. A takes the row-level write lock on row 7; its update matches; not yet committed
2. B tries the same row → blocks on A's lock
3. A commits
4. B wakes up. Under READ COMMITTED, PostgreSQL re-evaluates the WHERE clause against the
   LATEST version of the row (EvalPlanQual): assignee is now A → the predicate fails
5. B's UPDATE affects 0 rows; RETURNING is empty; the service raises 409
```

| Alternative 替代方案 | Why it is worse 为什么更差 |
| :--- | :--- |
| Redis `SETNX` lock<br>Redis 分布式锁 | A second system that can be down, partitioned or evicted; the truth then lives in two places.<br>多一个会宕机、会分区、会被驱逐的系统；真相从此存在两个地方。 |
| Optimistic version column + retry<br>版本号 + 重试 | Correct, but every loser must retry, and retries hide the fact that the work is already taken.<br>正确，但每个失败者都要重试，而重试把“活已经被别人领了”这一事实掩盖了。 |
| `SELECT … FOR UPDATE` then `UPDATE`<br>先锁行再更新 | Two round trips and a wider lock window; the conditional write is one statement.<br>两次往返、锁窗口更长；条件写入只需一条语句。 |
| `SERIALIZABLE` isolation<br>可串行化隔离 | Correct but pays for conflicts you do not have; here the conflict is the *expected* case.<br>正确，但要为并不存在的冲突付费；而这里的冲突正是*预期*路径。 |

> **The agent-facing consequence | 面向智能体的后果**: the skill says *"409 — stop, pick a different task. **Never retry a 409.**"* Retrying would defeat the whole design: the loser's job is to find other work, not to fight for a task someone is already doing.
> 技能文档写着：*“409 ——停下，去挑别的任务。**永远不要重试 409。**”* 重试会摧毁整个设计：失败者的职责是去找别的活，而不是去抢一个已经有人在做的任务。

---

## 3. The Three Lock Fields | 三个锁字段

| Field 字段 | Meaning 含义 | Set 何时设置 | Cleared 何时清空 |
| :--- | :--- | :--- | :--- |
| `assignee_agent_id` | The single owner.<br>唯一负责人。 | On create/assign, or at checkout if unowned.<br>创建/分配时，或签出时若原本无人负责。 | Board reassignment.<br>董事会改派。 |
| `checkout_run_id` | The run that checked the task out.<br>签出这个任务的那次运行。 | At checkout.<br>签出时。 | Run end, release, reassignment, terminal state.<br>运行结束、释放、改派、终态。 |
| `execution_run_id` | **The run currently allowed to write**; other runs are refused.<br>**当前有权写入的那次运行**；其他运行被拒。 | At checkout.<br>签出时。 | Same as above.<br>同上。 |
| `execution_locked_at` | When the lock was taken—for diagnosing stuck locks.<br>上锁时间，用于排查卡住的锁。 | At checkout.<br>签出时。 | Same as above.<br>同上。 |

**Stale locks** are handled in two layers, because a process can die without running any cleanup:

**过期锁**要分两层处理，因为进程可能死到连清理都跑不了：

1. The checkout predicate also accepts "the lock points at a run that has already ended"—`execution_run_id IN (SELECT id FROM heartbeat_runs WHERE status NOT IN ('queued','running'))`—which lets a new run adopt it.  
   签出谓词额外接受“锁指向一个已结束的运行”——`execution_run_id IN (SELECT id … WHERE status NOT IN ('queued','running'))`——让新的运行可以接管。
2. On boot, recovery marks orphaned `queued`/`running` runs as failed and releases their locks (§7).  
   启动时，恢复流程把遗留的 `queued`/`running` 运行标为失败并释放其锁（第 7 节）。

---

## 4. The Wake Queue Is Just a Table | 唤醒队列就是一张表

No Redis, no MQ: `agent_wakeup_requests` with `status ∈ {queued, claimed, finished, skipped}` and a `coalesced_count`. One Node process plus Postgres is enough.

没有 Redis、没有 MQ：就是 `agent_wakeup_requests` 表，`status ∈ {queued, claimed, finished, skipped}` 加一个 `coalesced_count`。一个 Node 进程加 Postgres 就够。

```mermaid
graph LR
    W["wake(agent, reason)"] --> L["lock the agent row<br/>锁住智能体行"]
    L --> A{"admission 准入"}
    A -->|blocked 拦截| S["skipped (audited)<br/>留痕"]
    A -->|ok| C{"same agent + issue<br/>already queued?"}
    C -->|yes| K["coalesced_count += 1<br/>合并"]
    C -->|no| Q["new queued row<br/>新建排队行"]
    Q --> P["pump()"]
    K --> P
```

**Why coalescing matters | 为什么必须合并**: an agent is running a ten-minute task while the board posts five comments. Each comment triggers a wake. Without merging, five runs start back-to-back after the current one, each re-reading the same context—five times the tokens for the same information. Merged, it runs **once**, and that one run sees all five comments (the agent reads comments incrementally with `?after=`).

智能体正在跑一个十分钟的任务，董事会在此期间发了五条评论，每条都触发唤醒。不合并的话，当前运行结束后会连续启动五次，每次都重读同样的上下文——同样的信息花五倍 token。合并后只跑**一次**，而这一次能看到全部五条评论（智能体用 `?after=` 增量读评论）。

---

## 5. Authority Is Re-Checked at Claim Time | 权限在认领时重新检查

The heartbeat rules file says it plainly: **execution requires current authority**. Being enqueued is not permission to run. Between enqueue and dispatch, the agent may have been paused, the company suspended, or the budget exhausted—so `claimNextWake` calls the same `checkAdmission` again, and a blocked wake becomes `skipped` rather than a launch.

心跳规则文件说得很直白：**执行需要当前权限**。入队不等于获准运行。入队到派发之间，智能体可能被暂停、公司可能被停、预算可能耗尽——所以 `claimNextWake` 会**再调一次**同一个 `checkAdmission`，被拦截的唤醒记为 `skipped` 而不是启动。

```sql
-- the claim query, in essence
SELECT w.id, a.id FROM agent_wakeup_requests w
JOIN agents a ON a.id = w.agent_id
WHERE w.status = 'queued'
  AND a.status IN ('idle', 'error')                 -- invokable only
  AND NOT EXISTS (SELECT 1 FROM heartbeat_runs r   -- one run per agent at a time
                  WHERE r.agent_id = w.agent_id AND r.status IN ('queued','running'))
ORDER BY w.requested_at
LIMIT 1
FOR UPDATE OF w, a SKIP LOCKED;                     -- multi-instance: skip rows others hold
```

`SKIP LOCKED` is what makes a second instance harmless: it walks past rows already being claimed instead of blocking behind them.

`SKIP LOCKED` 让第二个实例无害：它绕过别人正在认领的行，而不是排队等在那里。

---

## 6. Completion Has Five Independent Obligations | 收尾有五件互相独立的事

"Result accepted", "process stopped" and "cleanup done" are different facts. Finalizing in one transaction is what keeps them consistent:

“结果被接受”“进程已停止”“清理已完成”是三件不同的事。把收尾放进一个事务，才能让它们一致：

| # | Obligation 义务 | Guard 守卫 |
| :--- | :--- | :--- |
| 1 | Run → `succeeded/failed/cancelled/timed_out`<br>运行落终态 | `WHERE status = 'running'` — first verdict wins.<br>第一个结论胜出。 |
| 2 | Wake → `finished`<br>唤醒完结 | By `wake.id`. |
| 3 | Release the issue locks this run held<br>释放本次运行持有的任务锁 | `WHERE execution_run_id = run.id` **and** `checkout_run_id = run.id`.<br>两个字段都要清。 |
| 4 | Save or clear the session<br>保存或清除会话 | Keyed by `(agent, task)`; `clearSession` deletes it.<br>按 `(智能体, 任务)` 建键；`clearSession` 删除。 |
| 5 | Agent `running → idle/error`<br>智能体状态回落 | `WHERE status = 'running'` — a run finishing must not un-pause an agent the board paused mid-run.<br>运行结束不能把董事会中途暂停的智能体“恢复”了。 |

That last guard is the subtle one: without `WHERE status = 'running'`, a board pause during a run would be silently undone when the run ends—a governance decision erased by a bookkeeping step.

最后那条守卫最微妙：少了 `WHERE status = 'running'`，运行期间董事会的暂停会在运行结束时被静默撤销——一个治理决定被一次记账动作抹掉。

---

## 7. Recovery, Timers and Cancellation | 恢复、定时与取消

| Mechanism 机制 | Rule 规则 |
| :--- | :--- |
| **Startup recovery**<br>启动恢复 | Any run still `queued`/`running` in the DB lost its process (single-instance deployment) → mark `failed: process_lost`, release locks, reset agents, re-enqueue a wake for the affected issue.<br>库里仍是 `queued`/`running` 的运行，其进程必然已不在（单实例部署）→ 标 `failed: process_lost`、释放锁、复位智能体、为受影响任务补一次唤醒。 |
| **Timer heartbeat**<br>定时心跳 | Optional. Interval measured from `last_heartbeat_at` (**end** of the previous run) to the next wake, so a long run never stacks.<br>可选。间隔从 `last_heartbeat_at`（上次运行**结束**）算到下次唤醒，长运行不会叠加。 |
| **Cancellation**<br>取消 | Board cancel → `AbortController.abort()`; the adapter kills the child process; completion marks `cancelled`. If the run is not in this process, write the verdict directly and release locks.<br>董事会取消 → `AbortController.abort()`；适配器杀子进程；收尾标 `cancelled`。若该运行不在本进程，直接落库并释放锁。 |
| **Pause does not delete queued wakes**<br>暂停不删除排队唤醒 | Claim requires `idle/error`, so queued wakes simply wait; on resume, enqueue one fresh wake so the agent picks up immediately.<br>认领要求 `idle/error`，排队唤醒只是等待；恢复时补一次唤醒，让它立刻开工。 |

---

## 8. Runnable Example: Org/Goal Trees, Real Concurrent Checkout, Stale-Lock Adoption & Coalescing | 可运行示例：组织与目标树、真实并发签出、过期锁接管与唤醒合并

The script verifies org-tree cycle rejection and goal inheritance, uses `sqlite3` (standard library) with two connections in `BEGIN IMMEDIATE` to reproduce the checkout race and stale-lock adoption for real, and models the coalescing queue and log writer.

脚本先验证组织树成环拦截与目标自动继承，再用标准库 `sqlite3` 的两个连接在 `BEGIN IMMEDIATE` 下**真实**复现签出竞态与过期锁接管，最后建模合并队列与日志写入器。

```bash
python3 checkout_and_heartbeat.py
```

```python
# checkout_and_heartbeat.py
import sqlite3
import tempfile
import threading
import time
from pathlib import Path


# ---------------- 0. org tree cycle guard & goal inheritance ----------------
def assert_no_org_cycle(reports_to: dict[str, str | None], agent_id: str, new_manager: str | None) -> None:
    cursor = new_manager
    for _ in range(100):
        if cursor is None:
            return
        if cursor == agent_id:
            raise ValueError(f"reportsTo cycle detected for {agent_id}")
        cursor = reports_to.get(cursor)
    raise ValueError("org tree too deep")


def inherit_goal_id(issue: dict, issues_by_id: dict, projects_by_id: dict) -> str | None:
    """Explicit goalId wins; otherwise inherit from parent issue, then from project."""
    if issue.get("goal_id"):
        return issue["goal_id"]
    parent_id = issue.get("parent_id")
    if parent_id and issues_by_id.get(parent_id, {}).get("goal_id"):
        return issues_by_id[parent_id]["goal_id"]
    project_id = issue.get("project_id")
    if project_id and projects_by_id.get(project_id, {}).get("goal_id"):
        return projects_by_id[project_id]["goal_id"]
    return None


# ---------------- 1. the atomic checkout, for real ----------------
SCHEMA = """
CREATE TABLE heartbeat_runs (id TEXT PRIMARY KEY, agent_id TEXT, status TEXT);
CREATE TABLE issues (
  id TEXT PRIMARY KEY,
  company_id TEXT,
  status TEXT,
  assignee_agent_id TEXT,
  checkout_run_id TEXT,
  execution_run_id TEXT,
  execution_locked_at REAL
);
"""

CHECKOUT = """
UPDATE issues
   SET assignee_agent_id = :agent,
       status = 'in_progress',
       checkout_run_id = :run,
       execution_run_id = :run,
       execution_locked_at = :now
 WHERE id = :issue
   AND status IN ('todo', 'in_progress')                    -- in_progress: re-checkout is idempotent
   AND (assignee_agent_id IS NULL OR assignee_agent_id = :agent)
   AND (execution_run_id IS NULL
        OR execution_run_id = :run
        OR execution_run_id IN (SELECT id FROM heartbeat_runs WHERE status NOT IN ('queued','running')))
"""


def checkout(path: str, issue_id: str, agent_id: str, run_id: str, barrier: threading.Barrier,
             results: list, lock: threading.Lock) -> None:
    conn = sqlite3.connect(path, timeout=10, isolation_level=None)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA busy_timeout=10000")
    barrier.wait()                                   # line the two threads up as tightly as possible
    try:
        conn.execute("BEGIN IMMEDIATE")              # take the write lock up front, like a row lock
        rows = conn.execute(CHECKOUT, {"agent": agent_id, "run": run_id, "now": time.time(),
                                       "issue": issue_id}).rowcount
        if rows == 1:
            conn.execute("COMMIT")
            outcome = "ok"
        else:
            conn.execute("ROLLBACK")
            outcome = "409"
    finally:
        conn.close()
    with lock:
        results.append((agent_id, outcome))


# ---------------- 2. the wake queue: coalescing ----------------
class WakeQueue:
    """The wake table IS the queue: status + coalesced_count, no external broker."""

    def __init__(self):
        self.rows: list[dict] = []
        self._lock = threading.Lock()

    def wake(self, agent_id: str, source: str, issue_id: str | None, *, admission: str | None = None) -> dict:
        with self._lock:                             # serialised per agent, like SELECT ... FOR UPDATE
            if admission:                            # blocked wakes are still persisted, for audit
                row = {"agent": agent_id, "issue": issue_id, "status": "skipped",
                       "coalesced": 0, "reason": admission, "source": source}
                self.rows.append(row)
                return row
            for row in self.rows:
                if (row["agent"] == agent_id and row["issue"] == issue_id and row["status"] == "queued"):
                    row["coalesced"] += 1            # five comments, one run
                    row["source"] = source
                    return row
            row = {"agent": agent_id, "issue": issue_id, "status": "queued",
                   "coalesced": 0, "reason": None, "source": source}
            self.rows.append(row)
            return row

    def claim(self, idle_agents: set) -> dict | None:
        with self._lock:
            for row in sorted((r for r in self.rows if r["status"] == "queued"), key=lambda r: r["agent"]):
                if row["agent"] in idle_agents:      # re-checked at claim time, not only at enqueue
                    row["status"] = "claimed"
                    return row
        return None


# ---------------- 3. the log writer: half lines and redaction ----------------
class RunLogWriter:
    def __init__(self, secrets: list[str], max_line: int = 40):
        self.partial = {"stdout": "", "stderr": ""}
        self.lines: list[tuple[int, str, str]] = []
        self.secrets = secrets
        self.max_line = max_line
        self.seq = 0

    def append(self, stream: str, chunk: str) -> None:
        text = self.partial[stream] + chunk
        pieces = text.split("\n")
        self.partial[stream] = pieces.pop()          # the last piece may be only half a line
        for line in pieces:
            if not line.strip():
                continue
            for secret in self.secrets:
                line = line.replace(secret, "[REDACTED]")
            if len(line) > self.max_line:
                line = line[: self.max_line] + "…"
            self.seq += 1
            self.lines.append((self.seq, stream, line))

    def flush(self) -> list[str]:
        out = []
        for stream in ("stdout", "stderr"):
            if self.partial[stream]:
                self.append(stream, "\n")            # end of run: the trailing half-line is a real line
                out.append(self.partial[stream])
        return [line for _, _, line in self.lines]


# ---------------- 4. completion: first verdict wins ----------------
def finalize(run: dict, verdict: str) -> bool:
    if run["status"] != "running":
        return False                                 # a watchdog or recovery racing the real completion
    run["status"] = verdict
    return True


def main() -> None:
    # 0. org tree rejects cycles; tasks inherit goal_id from parent or project
    org = {"ceo": None, "lead": "ceo", "eng": "lead"}
    assert_no_org_cycle(org, "eng", "ceo")
    try:
        assert_no_org_cycle(org, "ceo", "eng")          # ceo -> eng -> lead -> ceo
        raise AssertionError("org cycle was allowed")
    except ValueError:
        pass
    projects = {"p1": {"goal_id": "g_company"}}
    issues = {"i_root": {"goal_id": inherit_goal_id({"project_id": "p1"}, {}, projects)}}
    sub = {"parent_id": "i_root"}
    assert inherit_goal_id(sub, issues, projects) == "g_company"
    print("0. Org cycle rejected; sub-issue inherited goal_id from parent -> project -> company")

    tmp = Path(tempfile.mkdtemp()) / "paperclip.db"
    conn = sqlite3.connect(tmp)
    conn.executescript(SCHEMA)
    conn.execute("INSERT INTO heartbeat_runs VALUES ('rA','A','running'), ('rB','B','running')")
    conn.execute("INSERT INTO issues VALUES ('ACME-7','c1','todo',NULL,NULL,NULL,NULL)")
    conn.commit()
    conn.close()

    # 1. two agents, one task, one winner - real threads, real transactions
    wins = 0
    for attempt in range(20):                        # repeat: a flaky race would show up
        conn = sqlite3.connect(tmp)
        conn.execute("UPDATE issues SET status='todo', assignee_agent_id=NULL, checkout_run_id=NULL,"
                     " execution_run_id=NULL WHERE id='ACME-7'")
        conn.commit()
        conn.close()
        barrier = threading.Barrier(2)
        results: list = []
        lock = threading.Lock()
        threads = [threading.Thread(target=checkout, args=(str(tmp), "ACME-7", a, r, barrier, results, lock))
                   for a, r in (("A", "rA"), ("B", "rB"))]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        outcomes = sorted(o for _, o in results)
        assert outcomes == ["409", "ok"], outcomes
        wins += outcomes.count("ok")
    print(f"1. 20 races x 2 threads: exactly {wins}/20 checkouts won, every loser got 409")

    # 2. re-checkout by the same run is idempotent; a second active run is refused; a STALE lock is adopted
    conn = sqlite3.connect(tmp)
    conn.execute("UPDATE issues SET status='todo', assignee_agent_id=NULL, checkout_run_id=NULL,"
                 " execution_run_id=NULL WHERE id='ACME-7'")
    conn.execute("INSERT INTO heartbeat_runs VALUES ('rA2','A','running')")
    conn.commit()
    conn.close()
    first = sqlite3.connect(tmp, isolation_level=None)
    first.execute("BEGIN IMMEDIATE")
    n1 = first.execute(CHECKOUT, {"agent": "A", "run": "rA", "now": 1.0, "issue": "ACME-7"}).rowcount
    n2 = first.execute(CHECKOUT, {"agent": "A", "run": "rA", "now": 2.0, "issue": "ACME-7"}).rowcount
    # rA is still running -> rA2 (another run of the same agent) is blocked by execution_run_id
    n_blocked = first.execute(CHECKOUT, {"agent": "A", "run": "rA2", "now": 3.0, "issue": "ACME-7"}).rowcount
    # now rA crashes (status='failed'): its lock is stale, so rA2 can adopt it in one UPDATE
    first.execute("UPDATE heartbeat_runs SET status='failed' WHERE id='rA'")
    n_adopted = first.execute(CHECKOUT, {"agent": "A", "run": "rA2", "now": 4.0, "issue": "ACME-7"}).rowcount
    first.execute("COMMIT")
    first.close()
    assert (n1, n2, n_blocked, n_adopted) == (1, 1, 0, 1), (n1, n2, n_blocked, n_adopted)
    print("2. Same run idempotent; active lock blocks other runs; crashed run's stale lock adopted")

    # 3. coalescing: five comments, one run
    q = WakeQueue()
    got = [q.wake("A", "comment", "ACME-7") for _ in range(5)]
    assert got[0]["status"] == "queued" and all(r["status"] == "queued" for r in got)
    assert got[0]["coalesced"] == 4 and len(q.rows) == 1
    print("3. Five comment wakes -> 1 queued row with coalesced=4")

    # 4. admission: a paused agent's wake is recorded as skipped, not dropped
    blocked = q.wake("A", "assignment", "ACME-8", admission="agent_paused:budget")
    assert blocked["status"] == "skipped" and blocked["reason"] == "agent_paused:budget"
    print("4. Blocked wake persisted as skipped with its reason (auditable)")

    # 5. claim re-checks authority: a paused agent is not dispatched
    assert q.claim(idle_agents={"B"}) is None        # only A has queued work, and A is not idle
    claimed = q.claim(idle_agents={"A"})
    assert claimed and claimed["status"] == "claimed"
    print("5. Claim respects current authority: queued work waits while the agent is not idle")

    # 6. log writer: chunks split mid-line, secrets redacted, long lines truncated
    w = RunLogWriter(secrets=["pcp_secret_token"], max_line=30)
    w.append("stdout", "hello\nwor")
    w.append("stdout", "ld\ncalling with pcp_secret_token now\n")
    w.append("stdout", "x" * 100)
    lines = w.flush()
    assert lines[:3] == ["hello", "world", "calling with [REDACTED] now"], lines[:3]
    assert lines[3].endswith("…") and len(lines[3]) == 31
    print("6. Logs: half lines joined across chunks, token redacted, long line truncated")

    # 7. completion: the first verdict wins
    run = {"id": "rA", "status": "running"}
    assert finalize(run, "succeeded") is True
    assert finalize(run, "failed") is False          # watchdog arriving late
    assert run["status"] == "succeeded"
    print("7. Late finalize is a no-op: the first verdict stands")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Your checkout is a single conditional `UPDATE`. What exactly makes it safe, and what would break it?"**  
   **“签出就是一条条件 `UPDATE`。它到底凭什么安全，什么会破坏它？”**  
   *Hint: the row-level write lock plus READ COMMITTED's re-evaluation of the predicate against the committed row (EvalPlanQual). It breaks if you read the row first and decide in application code—then both callers can pass the check before either writes.*  
   *提示：行级写锁，加上 READ COMMITTED 在拿到锁后用已提交的行重新评估谓词（EvalPlanQual）。如果先读行、在应用层判断，就会坏——两个调用者都能在任何人写入之前通过检查。*
2. **"Why coalesce wakes per (agent, issue) instead of just letting the queue grow?"**  
   **“为什么要按 (智能体, 任务) 合并唤醒，而不是让队列自然增长？”**  
   *Hint: five comments on one task are one unit of new information. Five runs re-read the same context five times and can even fight over the checkout—four of them would get 409 and waste a full model round trip just to learn that.*  
   *提示：一个任务上的五条评论是一份新信息。五次运行会把同样的上下文读五遍，甚至互抢签出——其中四次会拿到 409，白花一整轮模型调用只为得知这件事。*
3. **"Why does the agent-status update in completion need `WHERE status = 'running'`?"**  
   **“收尾时更新智能体状态，为什么需要 `WHERE status = 'running'`？”**  
   *Hint: otherwise a run finishing un-pauses an agent the board paused mid-run, silently erasing a governance decision. Durable state must win over the bookkeeping step that happens to run later.*  
   *提示：否则运行结束会把董事会中途暂停的智能体“恢复”，静默抹掉一个治理决定。持久状态必须压过那个恰好后执行的记账动作。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain the checkout race step by step, including why the loser sees zero rows.  
      我能逐步解释签出竞态，包括失败者为何看到零行。
- [ ] I can name the three lock fields and every event that clears them.  
      我能说出三个锁字段及所有会清空它们的事件。
- [ ] I know the five completion obligations and which guard protects each.  
      我知道收尾的五项义务，以及各自的守卫。
- [ ] I ran the script and saw 20/20 single winners under real concurrent transactions.  
      我运行了脚本，在真实并发事务下看到 20/20 只有单一赢家。

## 📚 References | 参考资料

1. Paperclip Labs — *paperclip: `server/src/services/issues.ts`, `server/src/heartbeat/*`, `rules/heartbeat-execution-boundaries.mdc` (MIT)*. <https://github.com/paperclipai/paperclip>  
   paperclip 的任务系统、心跳引擎与执行边界规则。
2. PostgreSQL — *Concurrency control: READ COMMITTED and row-level locks*. <https://www.postgresql.org/docs/current/transaction-iso.html>  
   PostgreSQL 的事务隔离与行级锁文档，条件写入安全性的依据。
