# Paperclip (3): Adapters, Budget Hard-Stops, Governance & the Kanban | Paperclip 拆解（三）：适配器、预算硬停、治理与看板

> **First-Principles Insight | 第一性原理洞察**  
> An autonomous organisation needs **brakes that are not advisory**. A log line saying "budget exceeded" is not a control; a conditional state change that (a) pauses the scope, (b) cancels the in-flight run and (c) rejects the next wake is. The same logic applies to authority: hiring is not a request the agent may retry until it succeeds, it is a `pending → approved` transition decided by a **different** principal, executed in the **same transaction** that creates the employee—so "approved but nobody was hired" and "hired twice" are both impossible. And adapters are where all of this becomes safe to be wrong: an agent is just `execute(ctx) → result`, replaceable, killable, and unable to touch the bookkeeping.  
> 一个自治组织需要**不是建议性的刹车**。日志里写一句“超出预算”不叫控制；真正算控制的是那组条件状态变更——（a）暂停该作用域、（b）取消正在飞的运行、（c）拒绝下一次唤醒。权限同理：招聘不是智能体可以重试到成功的请求，而是由**另一个主体**决定的 `pending → approved` 转移，并且与“创建员工”在**同一事务**内完成——因此“批了却没人入职”和“招了两个人”都不可能发生。而适配器正是让这一切“错了也不致命”的地方：智能体只是 `execute(ctx) → result`，可替换、可杀掉，且碰不到账本。

---

## 1. The Adapter Is the Only Place Agents Differ | 适配器是智能体唯一的差异点

```ts
export interface AdapterExecutionContext {
  runId: string;
  agent: { id: string; companyId: string; name: string; role: string; adapterType: AdapterType };
  config: Record<string, unknown>;        // agents.adapter_config
  context: RunContext;                    // wake reason, issue, company…
  prompt: string;                         // rendered by the engine
  env: Record<string, string>;            // PAPERCLIP_* variables, incl. a run-scoped token
  cwd: string;
  session: { sessionId: string | null };  // last session on this task, for --resume
  signal: AbortSignal;                    // cancellation: pause, terminate, board cancel, shutdown
  onLog(stream: LogStream, chunk: string): Promise<void>;
}

export interface AdapterExecutionResult {
  exitCode: number | null;
  timedOut: boolean;
  errorMessage?: string;
  usage?: { inputTokens: number; outputTokens: number; cachedInputTokens?: number };
  costUsd?: number;
  sessionId?: string | null;              // stored for the next heartbeat
  clearSession?: boolean;                 // session broken or over its limit: start fresh
  summary?: string;
}

export interface ServerAdapterModule {
  type: AdapterType;
  execute(ctx: AdapterExecutionContext): Promise<AdapterExecutionResult>;
}
```

| Adapter 适配器 | Invocation 调用方式 | Why it exists 存在理由 |
| :--- | :--- | :--- |
| `process` | Spawn a command, stream stdout/stderr.<br>启动命令，流式读 stdout/stderr。 | The universal fallback: any script that can call the API is employable.<br>万能兜底：任何能调 API 的脚本都能入职。 |
| `http` | `POST` a JSON body, wait for a reply.<br>POST JSON，等待回复。 | Bots behind a URL—no local process, no shared filesystem.<br>URL 背后的机器人——无本地进程、无共享文件系统。 |
| `claude_local` | `claude --print --output-format stream-json --resume <session>`<br>同上 | First-class Claude Code support, including session resume.<br>一等公民的 Claude Code 支持，含会话续接。 |

**The `env` contract is the security boundary.** The agent receives `PAPERCLIP_API_URL`, `PAPERCLIP_API_KEY` (a run-scoped JWT, not the agent's long-lived key), `PAPERCLIP_RUN_ID`, `PAPERCLIP_TASK_ID`, `PAPERCLIP_WAKE_REASON` and optionally `PAPERCLIP_WAKE_COMMENT_ID` / `PAPERCLIP_APPROVAL_ID`. The token dies with the run, so a leaked log line cannot be replayed tomorrow—and the log writer redacts it anyway.

**`env` 契约就是安全边界。** 智能体拿到 `PAPERCLIP_API_URL`、`PAPERCLIP_API_KEY`（运行作用域的 JWT，而不是它的长期 Key）、`PAPERCLIP_RUN_ID`、`PAPERCLIP_TASK_ID`、`PAPERCLIP_WAKE_REASON`，以及可选的 `PAPERCLIP_WAKE_COMMENT_ID` / `PAPERCLIP_APPROVAL_ID`。令牌随运行结束即失效，泄露的日志行明天也无法重放——何况日志写入器本来就会脱敏。

---

## 2. Teaching the Workflow With Markdown, Not Code | 用 Markdown 而非代码教工作流

`skills/paperclip/SKILL.md` (~72 KB) is injected at runtime and defines the heartbeat ritual:

`skills/paperclip/SKILL.md`（约 72 KB）在运行时注入，定义心跳仪式：

```
1 Identity      GET /api/agents/me
2 Approvals     handle a wake caused by an approval decision
3 Inbox         GET /api/agents/me/inbox-lite
4 Pick work     in_progress → in_review → todo
5 Checkout      POST /api/issues/{id}/checkout   (with X-Paperclip-Run-Id)
6 Context       GET /api/issues/{id}/heartbeat-context
7 Work → comment → change status
```

No fine-tuning, no agent code changes: **inject the instructions at runtime** and the agent knows the company's workflow. The order matters—checkout **before** reading context, so two agents do not both spend tokens reading a task only one of them can work.

不需要微调、不改智能体代码：**在运行时注入说明书**，智能体就懂公司的工作流。顺序有意义——**先签出再读上下文**，否则两个智能体都会花 token 读一个只有一个人能干的任务。

---

## 3. Cost Is a First-Class Citizen | 成本是一等公民

```mermaid
graph LR
    A["run finishes 运行结束"] --> B["adapter reports usage+costUsd<br/>适配器上报用量与美元成本"]
    B --> C["cost_events (integer cents, ceil)<br/>成本事件（整数分，向上取整）"]
    C --> D["monthly spend (UTC calendar month)<br/>本月花费（UTC 自然月）"]
    D --> E{"crossed 80%?<br/>越过 80%?"}
    E -->|yes 是| F["soft incident + activity<br/>软告警 + 活动日志"]
    D --> G{"reached 100%?<br/>达到 100%?"}
    G -->|yes 是| H["pause scope · audit · cancel in-flight runs<br/>暂停作用域 · 审计 · 取消在飞运行"]
    H --> I["next wake: admitted? no → skipped<br/>下次唤醒：准入失败 → skipped"]
```

| Rule 规则 | Why 原因 |
| :--- | :--- |
| **Integer cents, rounded up.**<br>**整数分，向上取整。** | A budget that rounds down under-counts by design; over-counting by a cent is the safe direction.<br>向下取整的预算在设计上就少算；多算一分是安全方向。 |
| **UTC calendar month, not rolling 30 days.**<br>**UTC 自然月，不是滚动 30 天。** | "Resets on the 1st" is explainable to a human; a rolling window means the limit silently changes every day.<br>“每月 1 号重置”人能理解；滚动窗口意味着限额每天都在悄悄变化。 |
| **Soft warning fires exactly once.**<br>**软告警只触发一次。** | Detected by `before < 80% ≤ after` on the *same* cost event—idempotent without a "already warned" flag.<br>用同一笔成本的 `before < 80% ≤ after` 判定——不需要“是否已告警”的标记就天然幂等。 |
| **Hard stop pauses the scope AND cancels running work.**<br>**硬停同时暂停作用域并取消在飞工作。** | Pausing alone leaves a run burning tokens for another ten minutes; the cancel is what actually stops the spend.<br>只暂停会让当前运行再烧十分钟 token；真正止住支出的是取消。 |
| **Three admission points.**<br>**三处准入。** | Enqueue (skip early), claim (skip if it went over while queued), and mid-run (cancel the moment it crosses).<br>入队（尽早跳过）、认领（排队期间超了也跳过）、运行中（越线即取消）。 |
| **Unpriced usage is not zero cost.**<br>**没有价格的用量不等于零成本。** | If the adapter cannot price a model, keep the tokens and leave cost unset—do not write a fake `0`, which would make the budget look healthier than it is.<br>适配器无法定价时，保留 token 数、不写成本——不要伪造 `0`，那会让预算看起来比实际健康。 |

---

## 4. Governance: Two Gates That Actually Change Outcomes | 治理：两道真正改变结果的关卡

### 4.1 Hiring is a two-principal transaction | 招聘是两个主体之间的事务

`POST /approvals {type:"hire_agent", payload:{…agent draft…}}` creates a `pending` row. Only the **board** may decide it; on approval the agent is created **inside the same transaction** that flips the status:

`POST /approvals {type:"hire_agent", payload:{…智能体草稿…}}` 创建一条 `pending` 记录。只有**董事会**能决定；批准时，智能体在与状态翻转**同一个事务**内被创建：

```ts
const [approval] = await tx.update(approvals)
  .set({ status: "approved", decidedAt: now })
  .where(and(eq(approvals.id, id), eq(approvals.status, "pending")))   // only pending may be decided
  .returning();
if (!approval) throw conflict(`Approval already ${existing.status}`);   // double-click → 409
if (approval.type === "hire_agent") {
  const draft = createAgentSchema.parse(approval.payload);              // re-validate: jsonb has aged
  createdAgentId = (await createAgentInTx(tx, approval.companyId, draft, actor)).id;
}
```

Three properties fall out of that single conditional update: **no double hire** (the second decide sees zero rows → `409`), **no phantom approval** (status and employee commit together or not at all), and **no role confusion** (the requester cannot be the decider—`requireBoard`).

一次条件更新就带来三个性质：**不会重复招人**（第二次决定匹配零行 → `409`）、**不会只有审批没有员工**（状态与员工同生共死）、**不会自己批自己**（申请人不能是决定人——`requireBoard`）。

### 4.2 The CEO strategy gate: draft, but do not spend | CEO 战略关卡：可以起草，但不能花钱

> *"Before first strategy approval, CEO may only draft tasks, not transition them to active execution states."*
> *“战略首次获批前，CEO 只能起草任务，不能把它们推进到执行状态。”*

A freshly created AI company's first act is usually the CEO writing a strategy and decomposing it into tasks. Until the board endorses the direction, the team should not start burning money—so the gate allows `backlog` and `cancelled`, and refuses everything else for a CEO whose company has `strategy_approved_at IS NULL`. It is checked in three places (create, update, checkout) because any one of them could otherwise be the hole.

新组建的 AI 公司，第一件事通常是 CEO 写战略并拆成任务。在董事会认可方向之前，团队不该开始烧钱——所以关卡放行 `backlog` 与 `cancelled`，对 `strategy_approved_at IS NULL` 的公司里的 CEO 拒绝其他一切。它被检查在三个位置（创建、更新、签出），否则任意一处都可能成为漏洞。

---

## 5. The Kanban Is a Read Model | 看板是读模型

The UI never computes authority. It renders what the server already decided, and it uses the same enums from `shared`:

前端从不计算权限。它只渲染服务端已经决定的事，并用 `shared` 里同一份枚举：

| Page 页面 | Reads 读取 | Live update 实时更新 |
| :--- | :--- | :--- |
| Dashboard 仪表盘 | agent/issue counts, pending approvals, month spend vs budget, active runs.<br>智能体/任务计数、待审审批、本月花费对预算、进行中运行。 | `agent.status`, `heartbeat.run.status`, `cost.recorded` |
| Board 看板 | Issues grouped by status, assignee avatars, priority order.<br>按状态分组的任务、负责人头像、优先级排序。 | `issue.updated` |
| Run log 运行日志 | `heartbeat_run_events` from `afterSeq`, appended line by line.<br>从 `afterSeq` 增量拉取，逐行追加。 | `heartbeat.run.log` |
| Org chart 组织图 | `agents.reports_to` tree.<br>`reports_to` 树。 | `agent.status` |
| Approvals 审批 | Pending rows with their payload preview.<br>待审记录及 payload 预览。 | `approval.updated` |
| Costs 成本 | `byAgent` and `byModel` for the current UTC month.<br>当前 UTC 月的按智能体与按模型汇总。 | `cost.recorded` |

One UI detail worth copying: the run log subscribes **and** polls with `afterSeq`. Sockets can drop; a `seq` cursor makes the reconnect a delta fetch instead of a full replay—the same idea as the canvas note in the previous series.

一个值得照搬的细节：运行日志**既订阅又轮询**，用 `afterSeq`。Socket 会断；有 `seq` 游标，重连就只是增量拉取而不是全量重放——与上一系列的“画布笔记”是同一个思路。

---

## 6. Runnable Example: Budgets, Approvals and the Gate | 可运行示例：预算、审批与关卡

```bash
python3 cost_and_governance.py
```

```python
# cost_and_governance.py
import math
from datetime import datetime, timedelta, timezone

SOFT_PERCENT = 80
CENTS_PER_USD = 100


class Conflict(Exception):
    pass


class Forbidden(Exception):
    pass


# ---------------- 1. UTC calendar month window ----------------
def utc_month_window(now: datetime) -> tuple[datetime, datetime]:
    """Budgets reset on the 1st, UTC. A rolling 30-day window is not the same thing."""
    start = now.astimezone(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    end = (start + timedelta(days=32)).replace(day=1)
    return start, end


# ---------------- 2. cost events and the ledger ----------------
class Ledger:
    def __init__(self):
        self.events: list[dict] = []

    def record(self, *, agent_id: str, company_id: str, cost_cents: int, at: datetime,
               provider: str = "anthropic", model: str = "claude-x") -> dict:
        event = {"agent_id": agent_id, "company_id": company_id, "cost_cents": cost_cents,
                 "at": at, "provider": provider, "model": model}
        self.events.append(event)
        return event

    def spend(self, *, agent_id: str | None = None, company_id: str | None = None,
              month: datetime) -> int:
        start, end = utc_month_window(month)
        return sum(e["cost_cents"] for e in self.events
                   if (agent_id is None or e["agent_id"] == agent_id)
                   and (company_id is None or e["company_id"] == company_id)
                   and start <= e["at"] < end)


def cost_cents_from_usd(cost_usd: float) -> int:
    """Round UP: a budget must never under-count what was spent."""
    return math.ceil(cost_usd * CENTS_PER_USD)


# ---------------- 3. budgets: soft once, hard stop pauses + cancels ----------------
class Budgets:
    def __init__(self, ledger: Ledger):
        self.ledger = ledger
        self.audit: list[tuple[str, str, dict]] = []

    def evaluate(self, *, agent: dict, company: dict, cost_cents: int, month: datetime) -> dict:
        """Called inside the same transaction as the cost insert."""
        out = {"soft": [], "hard": [], "cancel_agents": []}
        after = self.ledger.spend(agent_id=agent["id"], month=month)
        before = after - cost_cents
        budget = agent["budget_monthly_cents"]
        if budget > 0:
            threshold = math.ceil(budget * SOFT_PERCENT / 100)
            # fires only on the crossing event: no "already warned" flag needed
            if before < threshold <= after < budget:
                self.audit.append(("budget.soft_threshold_crossed", "agent",
                                   {"agent_id": agent["id"], "spent": after, "budget": budget}))
                out["soft"].append(agent["id"])
            if after >= budget and agent["status"] not in ("paused", "terminated"):
                agent["status"] = "paused"
                agent["pause_reason"] = "budget"
                self.audit.append(("budget.hard_stop", "agent",
                                   {"agent_id": agent["id"], "spent": after, "budget": budget}))
                out["hard"].append(agent["id"])
                out["cancel_agents"].append(agent["id"])

        company_after = self.ledger.spend(company_id=company["id"], month=month)
        company_before = company_after - cost_cents
        cbudget = company["budget_monthly_cents"]
        if cbudget > 0:
            cthreshold = math.ceil(cbudget * SOFT_PERCENT / 100)
            if company_before < cthreshold <= company_after < cbudget:
                self.audit.append(("budget.soft_threshold_crossed", "company",
                                   {"company_id": company["id"], "spent": company_after, "budget": cbudget}))
                out["soft"].append(company["id"])
            if company_after >= cbudget and company["status"] == "active":
                company["status"] = "paused"
                self.audit.append(("budget.hard_stop", "company",
                                   {"company_id": company["id"], "spent": company_after, "budget": cbudget}))
                out["hard"].append(company["id"])
                for a in company["agents"]:                     # everything running under it stops
                    if a["status"] == "running":
                        out["cancel_agents"].append(a["id"])
        return out

    def admission_block(self, *, agent: dict, company: dict, month: datetime) -> str | None:
        """Checked at enqueue, at claim, and (via cancel) mid-run."""
        if agent["budget_monthly_cents"] > 0 and \
                self.ledger.spend(agent_id=agent["id"], month=month) >= agent["budget_monthly_cents"]:
            return "budget_agent_hard_stop"
        if company["budget_monthly_cents"] > 0 and \
                self.ledger.spend(company_id=company["id"], month=month) >= company["budget_monthly_cents"]:
            return "budget_company_hard_stop"
        return None


# ---------------- 4. approvals: two principals, one transaction ----------------
class Approvals:
    def __init__(self):
        self.rows: dict[str, dict] = {}
        self.agents: list[dict] = []
        self._next = 0

    def request(self, company_id: str, kind: str, payload: dict, *, requester_role: str = "agent") -> dict:
        # submitting is open to the board and to the CEO; everyone else is refused here,
        # so the request cannot even reach the pending queue
        if kind == "approve_ceo_strategy" and requester_role not in ("board", "ceo"):
            raise Forbidden("Only the CEO can submit a company strategy")
        self._next += 1
        row = {"id": f"apr_{self._next}", "company_id": company_id, "type": kind,
               "payload": payload, "status": "pending", "created_agent_id": None}
        self.rows[row["id"]] = row
        return row

    def decide(self, approval_id: str, decision: str, *, decider_is_board: bool) -> dict:
        if not decider_is_board:
            raise Forbidden("Only the board may decide an approval")
        row = self.rows[approval_id]
        if row["status"] != "pending":              # conditional update matched zero rows
            raise Conflict(f"Approval already {row['status']}")
        row["status"] = decision
        if decision == "approved" and row["type"] == "hire_agent":
            # same transaction: status flip and employee creation commit together
            agent = dict(row["payload"], id=f"agent_{len(self.agents) + 1}", status="idle")
            self.agents.append(agent)
            row["created_agent_id"] = agent["id"]
        return row


# ---------------- 5. the CEO strategy gate ----------------
def assert_strategy_gate(*, role: str, is_board: bool, strategy_approved: bool,
                         target_status: str) -> None:
    if is_board or target_status in ("backlog", "cancelled"):
        return
    if role == "ceo" and not strategy_approved:
        raise Forbidden('CEO strategy approval is required before activating work '
                        '(draft in "backlog", then POST an approve_ceo_strategy approval)')


# ---------------- 6. session resume delta & afterSeq log cursor ----------------
class SessionStore:
    """Sessions are keyed by (agent_id, task_key) so an agent working two issues keeps two contexts."""

    def __init__(self):
        self.by_key: dict[tuple[str, str], str] = {}

    def get(self, agent_id: str, task_key: str) -> str | None:
        return self.by_key.get((agent_id, task_key))

    def finish_run(self, agent_id: str, task_key: str, *, session_id: str | None, clear: bool = False) -> None:
        if clear:
            self.by_key.pop((agent_id, task_key), None)
        elif session_id:
            self.by_key[(agent_id, task_key)] = session_id


def render_wake_prompt(agent_name: str, reason: str, *, resume: bool) -> str:
    """Fresh runs get the full role preamble; resumed runs get only the delta wake payload."""
    head = "" if resume else f"You are {agent_name}. Follow the Paperclip skill.\n\n"
    return f"{head}## Paperclip Wake Payload\n- wake reason: {reason}"


def fetch_events_after(events: list[dict], after_seq: int) -> list[dict]:
    return [e for e in events if e["seq"] > after_seq]


def main() -> None:
    now = datetime(2026, 11, 26, 12, tzinfo=timezone.utc)
    start, end = utc_month_window(now)
    assert (start.isoformat(), end.isoformat()) == ("2026-11-01T00:00:00+00:00", "2026-12-01T00:00:00+00:00")

    # 1. month window: a cost on the 1st belongs to the new month, not the old one
    last_month = now - timedelta(days=30)
    assert utc_month_window(last_month)[0] == datetime(2026, 10, 1, tzinfo=timezone.utc)
    assert CENTS_PER_USD == 100 and cost_cents_from_usd(0.003) == 1   # ceil, never 0
    print("1. UTC month windows correct; 0.3 cent call bills 1 cent (ceil, never free)")

    # 2. budgets: soft warning exactly once, then a hard stop that also cancels
    ledger = Ledger()
    budgets = Budgets(ledger)
    bot = {"id": "a1", "status": "running", "budget_monthly_cents": 100, "pause_reason": None}
    company = {"id": "c1", "status": "active", "budget_monthly_cents": 0, "agents": [bot]}

    def spend(cents: int) -> dict:
        ledger.record(agent_id=bot["id"], company_id=company["id"], cost_cents=cents, at=now)
        return budgets.evaluate(agent=bot, company=company, cost_cents=cents, month=now)

    r1 = spend(50)
    assert r1["soft"] == [] and bot["status"] == "running"
    r2 = spend(35)                                    # 85 total: crosses 80, still under 100
    assert r2["soft"] == ["a1"] and bot["status"] == "running"
    r3 = spend(5)                                     # 90: same side of the threshold, no second warning
    assert r3["soft"] == [] and bot["status"] == "running"
    r4 = spend(10)                                    # 100: hard stop
    assert r4["hard"] == ["a1"] and r4["cancel_agents"] == ["a1"]
    assert bot["status"] == "paused" and bot["pause_reason"] == "budget"
    softs = [a for a in budgets.audit if a[0] == "budget.soft_threshold_crossed"]
    assert len([s for s in softs if s[2].get("agent_id") == "a1"]) == 1
    print("2. 50→85 warns once at 80%, 90 stays quiet, 100 hard-stops and cancels")

    # 3. admission: the next wake never starts
    assert budgets.admission_block(agent=bot, company=company, month=now) == "budget_agent_hard_stop"
    # ...and a different month is clean again
    next_month = datetime(2026, 12, 2, tzinfo=timezone.utc)
    assert budgets.admission_block(agent=bot, company=company, month=next_month) is None
    print("3. Blocked for the rest of November, admitted again in December")

    # 4. company hard stop cancels everything running under it
    ledger2 = Ledger()
    a = {"id": "a1", "status": "running", "budget_monthly_cents": 0, "pause_reason": None}
    b = {"id": "a2", "status": "running", "budget_monthly_cents": 0, "pause_reason": None}
    firm = {"id": "c1", "status": "active", "budget_monthly_cents": 100, "agents": [a, b]}
    budgets2 = Budgets(ledger2)
    ledger2.record(agent_id="a1", company_id="c1", cost_cents=100, at=now)
    out = budgets2.evaluate(agent=a, company=firm, cost_cents=100, month=now)
    assert firm["status"] == "paused" and sorted(out["cancel_agents"]) == ["a1", "a2"]
    print("4. Company hard stop pauses the firm and cancels every running agent under it")

    # 5. approvals: approve once, hire once, and only the board may decide
    ap = Approvals()
    row = ap.request("c1", "hire_agent", {"name": "Linus", "role": "engineer"}, requester_role="ceo")
    assert row["status"] == "pending" and ap.agents == []
    try:
        ap.decide(row["id"], "approved", decider_is_board=False)
        raise AssertionError("an agent approved its own hire")
    except Forbidden:
        pass
    decided = ap.decide(row["id"], "approved", decider_is_board=True)
    assert decided["created_agent_id"] and len(ap.agents) == 1
    try:
        ap.decide(row["id"], "approved", decider_is_board=True)     # double click
        raise AssertionError("second decision was accepted")
    except Conflict:
        pass
    assert len(ap.agents) == 1
    print("5. Hire approval: agent cannot self-approve, board decision creates exactly one agent")

    # 6. the CEO strategy gate: draft freely, activate only after approval
    try:
        assert_strategy_gate(role="ceo", is_board=False, strategy_approved=False, target_status="todo")
        raise AssertionError("CEO activated work before strategy approval")
    except Forbidden:
        pass
    assert_strategy_gate(role="ceo", is_board=False, strategy_approved=False, target_status="backlog")
    assert_strategy_gate(role="ceo", is_board=False, strategy_approved=True, target_status="todo")
    assert_strategy_gate(role="engineer", is_board=False, strategy_approved=False, target_status="todo")
    assert_strategy_gate(role="ceo", is_board=True, strategy_approved=False, target_status="todo")
    print("6. Gate: CEO may draft, not activate; the board and non-CEO roles are unaffected")

    # 7. session continuity per (agent, task), resume-delta prompt, and afterSeq log cursor
    sessions = SessionStore()
    p_fresh = render_wake_prompt("Linus", "issue_assigned", resume=sessions.get("a1", "ACME-1") is not None)
    sessions.finish_run("a1", "ACME-1", session_id="sess_101")
    p_resume = render_wake_prompt("Linus", "issue_commented", resume=sessions.get("a1", "ACME-1") is not None)
    assert "You are Linus" in p_fresh and "You are Linus" not in p_resume and len(p_resume) < len(p_fresh)
    assert sessions.get("a1", "ACME-2") is None                  # another task starts fresh
    sessions.finish_run("a1", "ACME-1", session_id=None, clear=True)
    assert sessions.get("a1", "ACME-1") is None                  # corrupted/maxed session cleared
    log_events = [{"seq": 1, "msg": "boot"}, {"seq": 2, "msg": "checkout"}, {"seq": 3, "msg": "done"}]
    assert [e["seq"] for e in fetch_events_after(log_events, 1)] == [2, 3]
    print("7. Session keyed by (agent, task), resume delta shrinks prompt, afterSeq fetches only new lines")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why cancel the running run when the budget hard-stops, instead of just pausing the agent?"**  
   **“预算硬停时为什么要取消正在运行的运行，而不只是暂停智能体？”**  
   *Hint: pausing only blocks the **next** wake. The current run keeps producing tokens for as long as it lasts—often the most expensive minutes of the whole task. The cancel is the part that actually stops the spend.*  
   *提示：暂停只挡住**下一次**唤醒。当前运行会一直产 token 直到结束——往往正是整个任务里最贵的几分钟。真正止住支出的是取消。*
2. **"Both soft-warning and double-hire are prevented without extra state. How?"**  
   **“软告警只触发一次、重复审批被挡住，两者都没加额外状态。怎么做到的？”**  
   *Hint: both are compare-and-set on data that already exists—`before < 80% ≤ after` on the cost event, and `WHERE status = 'pending'` on the approval. The second crossing and the second click simply do not match any predicate.*  
   *提示：两者都是对已有数据做比较并设置——成本上的 `before < 80% ≤ after`，审批上的 `WHERE status = 'pending'`。第二次越线、第二次点击根本匹配不到任何谓词。*
3. **"Why must hiring create the agent inside the approval transaction?"**  
   **“为什么招聘必须在审批事务内创建智能体？”**  
   *Hint: otherwise two failure modes appear—approved but nobody hired (a retry is needed, and retries are what you were trying to avoid), and hired twice (two concurrent workers both act on an approved row). One transaction makes both states unreachable.*  
   *提示：否则会出现两种故障——批了却没人入职（需要重试，而重试正是你想避免的），以及招了两个人（两个并发工作者都处理同一行已批准记录）。一个事务让这两个状态都不可达。*
4. **"Why is `agent_sessions` keyed by `(agent_id, task_key)` instead of just `agent_id`, and why does the `SKILL.md` ritual check out the task before calling `heartbeat-context`?"**  
   **“为什么 `agent_sessions` 按 `(agent_id, task_key)` 建键而不是只按 `agent_id`？为什么 `SKILL.md` 规定先签出再调 `heartbeat-context`？”**  
   *Hint: an agent may work across multiple issues over time; keying by `(agent, task)` resumes the exact conversation for that issue without polluting another task's context. And checking out before reading `heartbeat-context` ensures losers of a 409 race never waste tokens reading the full goal chain and comment thread of a task someone else already owns.*  
   *提示：智能体会跨多个任务工作；按 `(智能体, 任务)` 建键才能精确续接该任务的上下文而不串线。先签出再读 `heartbeat-context`，能保证在 409 竞争中落败的智能体不必白花 token 去读一个已归别人所有的任务的目标链与评论串。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain why the soft warning needs no "already warned" flag.  
      我能解释软告警为何不需要“已告警”标记。
- [ ] I can name the three admission points and what each one stops.  
      我能说出三处准入及各自拦住什么。
- [ ] I can state the three properties the approval transaction guarantees.  
      我能说出审批事务保证的三个性质。
- [ ] I ran the script and saw the hard stop cancel agents, and the double hire return 409.  
      我运行了脚本，看到硬停取消智能体、重复招聘返回 409。

## 📚 References | 参考资料

1. Paperclip Labs — *paperclip: `services/{approvals,budgets,costs}.ts`, `heartbeat/admission.ts`, `skills/paperclip/SKILL.md`, `ui/` (MIT)*. <https://github.com/paperclipai/paperclip>  
   paperclip 的审批、预算、成本、准入与看板实现。
2. Anthropic — *Claude Code CLI reference: `--print`, `--output-format stream-json`, `--resume`*. <https://docs.anthropic.com/en/docs/claude-code/cli-reference>  
   Claude Code 的命令行参数，`claude_local` 适配器所依赖的接口。
