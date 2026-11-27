# MiniTutor (4): Resumable Turn Runtime, API/CLI & Web Frontend | MiniTutor 拆解（四）：可恢复回合运行时、API/CLI 服务与 Web 前端工程

> **First-Principles Insight | 第一性原理洞察**  
> A deep research turn can run for several minutes. In that time the browser may refresh, Wi-Fi may drop, the user may double-click *Send*, click *Stop*, or answer an `ask_user` question from a different tab. If the turn lives inside one WebSocket handler, every one of these events loses work. DeepTutor makes the turn an **independent, durable process** described by four primitives: an **event log** with monotonic `seq`, a **lease** that says which worker owns the turn, a **command queue** for cancel and replies, and **idempotent submission** keyed by `client_submission_id`. The frontend then only needs one cursor per turn: *"give me everything after `seq` N."*  
> 一次深度研究回合可能持续数分钟。在此期间，浏览器可能刷新、网络可能中断，用户可能双击“发送”、点击“停止”，或在另一个标签页回答 `ask_user` 追问。如果回合寄生在某个 WebSocket 处理函数里，上述任何一件事都会让已完成的工作付诸东流。DeepTutor 把回合变成一个**独立、可持久化的进程**，用四个原语描述：带单调 `seq` 的**事件日志**、声明哪个 worker 拥有该回合的**租约**、承载取消与回答的**命令队列**，以及以 `client_submission_id` 为键的**幂等提交**。前端因此只需要为每个回合维护一个游标：“把 `seq` N 之后的事件全部给我”。

---

## 1. Four Runtime Primitives | 四个运行时原语

| Primitive | Problem It Solves | Mechanism |
| :--- | :--- | :--- |
| **Event log (`seq`)**<br>事件日志 | Refresh or reconnect mid-turn.<br>回合中途刷新或断线重连。 | Each event gets the next `seq`, is published live, then batch-persisted (`turn_events`, primary key `(turn_id, seq)` with `INSERT OR IGNORE`).<br>每个事件分配下一个 `seq`，先直播再批量落库；主键为 `(turn_id, seq)`，重复写入天然幂等。 |
| **Lease**<br>租约 | Two turns in one session; "who is running this?"<br>同一会话出现两个并发回合；不知道谁在执行。 | One active lease per session; **lease gone = stream finished**. Multi-worker deployments use Redis with TTL, renewal, and a fencing token so a zombie worker cannot overwrite results.<br>每个会话同时只能有一个活跃租约；**租约消失即流结束**。多 worker 部署改用 Redis：TTL 续约加 fencing token，防止僵尸 worker 覆盖结果。 |
| **Command queue**<br>命令队列 | Stop button, `ask_user` answers from any connection.<br>停止按钮、来自任意连接的追问回答。 | Commands carry a `command_id`; duplicates are ignored. The executor watches the queue: `cancel` cancels the task, `reply` feeds `wait_for_user_reply()`.<br>命令携带 `command_id`，重复投递直接忽略。执行器监听队列：`cancel` 取消任务，`reply` 喂给 `wait_for_user_reply()`。 |
| **Idempotent submission**<br>幂等提交 | Double-click or retry creates duplicate turns.<br>双击或重试产生重复回合。 | The browser generates `client_submission_id`; the server stores it with a SHA-256 digest of the request. Same ID + same digest returns the existing turn; same ID + different content is rejected.<br>浏览器生成 `client_submission_id`，服务端连同请求内容的 SHA-256 摘要一起保存。同 ID 同内容返回已有回合；同 ID 不同内容直接拒绝。 |

### 1.1 Four Easy-to-Miss Rules in the Executor | 执行器中四个容易写错的细节

1. **Read history before saving the new user message**, otherwise the current question appears twice in the prompt.  
   **先读取历史，再写入本轮用户消息**，否则当前问题会在提示词中出现两次。
2. **Emit a terminal event yourself** if the turn is cancelled or crashes outside the orchestrator: `ERROR` + `DONE(status=cancelled|failed)`. Otherwise the UI spins forever.  
   **自行补发终态事件**：如果回合在编排器之外被取消或崩溃，执行器必须补发 `ERROR` + `DONE`，否则前端会永远转圈。
3. **Flush the journal before releasing the lease.** Subscribers treat "lease gone" as end-of-stream and do one final database replay; unflushed events would be lost.  
   **释放租约前先把事件缓冲全部落库。** 订阅方以“租约消失”作为流结束信号并做最后一次数据库回放，未落库的事件就会丢失。
4. **Mark orphan turns on startup.** Any turn still `running` after a restart belongs to a dead process; mark it `failed(worker_lost)`.  
   **启动时清理孤儿回合。** 重启后仍处于 `running` 的回合属于已退出的进程，应标记为 `failed(worker_lost)`。

### 1.2 Subscribe = Replay, Then Follow | 订阅 = 先回放，再跟随直播

```mermaid
sequenceDiagram
    participant C as Client 客户端
    participant S as subscribe_turn
    participant DB as turn_events (SQLite)
    participant L as Live channel 直播通道
    C->>S: resume_from(turn_id, seq=N)
    S->>DB: SELECT seq > N
    DB-->>C: replay persisted events 回放已落库事件
    loop while lease alive 租约存活期间
        S->>L: read_events(after=last)
        L-->>C: live events 直播事件
    end
    S->>DB: final replay after lease released 租约释放后最后兜底回放
    DB-->>C: tail events up to DONE 直到 DONE 的尾部事件
```

The subscriber records **whether the lease was alive *before* reading**. If the read returns nothing and the lease was already gone, it does one last database replay and exits—this ordering guarantees the tail of the turn is never dropped.

订阅方在**读取事件之前**先记录租约是否存活。如果本次读取为空且读取前租约就已不存在，则做最后一次数据库回放后退出——这个顺序保证回合尾部的事件绝不会丢失。

---

## 2. Surfaces: One Service, Many Adapters | 入口层：一个服务，多种适配器

- **WebSocket `/ws`:** frames like `start_turn`, `resume_from`, `cancel_turn`, `submit_user_reply`, `ping`; every command gets a `command_ack`.  
  **WebSocket `/ws`：** 使用 `start_turn`、`resume_from`、`cancel_turn`、`submit_user_reply`、`ping` 等帧，每条命令都会收到 `command_ack` 回执。
- **CLI `--format json`:** prints NDJSON events to stdout and logs to stderr, so other agents can pipe it through `jq`. In headless mode `ask_user` gets an empty answer instead of hanging.  
  **CLI `--format json`：** 事件以 NDJSON 写到 stdout、日志写到 stderr，其他 Agent 可直接用 `jq` 解析。无头模式下 `ask_user` 自动以空回答继续，不会挂起。
- **Python SDK:** `MiniTutorApp.run(content, on_event=..., on_ask_user=...)` wraps start + subscribe + reply.  
  **Python SDK：** `MiniTutorApp.run(...)` 封装了“提交 + 订阅 + 回答”。
- **Settings API:** returns `api_key` as `***`; when the UI sends `***` back unchanged, the stored secret is kept.  
  **设置接口：** 返回时把 `api_key` 脱敏为 `***`；前端原样回传 `***` 时保留已存储的密钥。

---

## 3. Frontend: A Seq-Cursor Client | 前端：基于序号游标的回合客户端

The frontend `TurnClient` turns an unreliable WebSocket into a reliable event stream:

前端 `TurnClient` 把不可靠的 WebSocket 变成可靠的事件流：

| Situation | Client Behavior |
| :--- | :--- |
| `seq <= lastSeq`<br>序号不大于游标 | Drop it (overlap from a replay).<br>丢弃（回放与直播的重叠部分）。 |
| `seq == lastSeq + 1`<br>恰好是下一个序号 | Deliver it, then drain any buffered `seq+1, seq+2, ...`.<br>投递，并依次冲刷缓冲区中后续连续的事件。 |
| `seq > lastSeq + 1`<br>出现缺口 | Buffer it; if the gap exceeds 32, clear the buffer and send `resume_from(lastSeq)`.<br>放入缓冲；缺口超过 32 时清空缓冲并主动 `resume_from(lastSeq)`。 |
| Socket closed with an active turn<br>有活跃回合时断线 | Reconnect forever with exponential backoff (cap 10 s), then `resume_from` every active turn and resend un-acked commands.<br>指数退避无限重连（上限 10 秒），连上后对所有活跃回合 `resume_from` 并重发未回执的命令。 |
| No events for 5 s on an active turn<br>活跃回合 5 秒无事件 | Send a `resume_from` probe (connection alive but stream stuck).<br>发送 `resume_from` 探测（连接存活但流卡住的情况）。 |

Two UI rules from production: pair `tool_call` / `tool_result` by `metadata.call_id` so parallel tools update the right card, and ignore Enter while an IME is composing (`e.nativeEvent.isComposing`) so Chinese input does not send half-typed messages.

两条来自生产环境的界面规则：按 `metadata.call_id` 配对 `tool_call` 与 `tool_result`，让并行工具更新正确的卡片；输入法组字期间（`e.nativeEvent.isComposing`）忽略回车，避免中文输入时发送半截消息。

---

## 4. Runnable Example: Turn Runtime + Seq-Cursor Client | 可运行示例：回合运行时与序号游标客户端

This standard-library script (`minitutor_turn_runtime.py`) implements an in-memory coordinator (lease, live channel, command queue), an executor that sequences, journals, and terminates turns, an idempotent application service with replay-then-follow subscription, and a Python port of the frontend seq-cursor logic. It verifies five behaviors: replay from `after_seq`, idempotent double submission, `ask_user` answered via a command, cancellation producing `DONE(cancelled)`, and the client reordering out-of-order events while dropping duplicates.

下面的标准库脚本（`minitutor_turn_runtime.py`）实现了内存协调器（租约、直播通道、命令队列）、负责编号/落库/补发终态的执行器、支持“先回放再跟随”的幂等应用服务，以及前端序号游标逻辑的 Python 移植版。它验证五个行为：从 `after_seq` 回放、重复提交幂等、通过命令回答 `ask_user`、取消后得到 `DONE(cancelled)`，以及客户端对乱序事件重新排序并丢弃重复事件。

```bash
python3 minitutor_turn_runtime.py
```

```python
# minitutor_turn_runtime.py
import asyncio
import contextlib
import hashlib
import json
import uuid
from dataclasses import dataclass
from typing import Any, AsyncIterator, Awaitable, Callable


# ---------------- Durable store (stands in for SQLite turn_events / turns / submissions) ----------------
class Store:
    def __init__(self) -> None:
        self.events: dict[str, dict[int, dict]] = {}
        self.turns: dict[str, dict] = {}
        self.submissions: dict[str, dict] = {}

    async def append_events(self, turn_id: str, events: list[dict]) -> None:
        bucket = self.events.setdefault(turn_id, {})
        for e in events:
            bucket.setdefault(e["seq"], e)  # (turn_id, seq) INSERT OR IGNORE

    async def events_after(self, turn_id: str, after: int) -> list[dict]:
        return [e for s, e in sorted(self.events.get(turn_id, {}).items()) if s > after]


# ---------------- Coordinator: lease + live channel + commands ----------------
@dataclass
class Command:
    kind: str
    payload: dict
    command_id: str


class Coordinator:
    def __init__(self) -> None:
        self.leases: dict[str, str] = {}          # turn_id -> session_id
        self.session_turn: dict[str, str] = {}
        self.live: dict[str, list[dict]] = {}
        self.cond: dict[str, asyncio.Condition] = {}
        self.commands: dict[str, asyncio.Queue] = {}
        self.seen_cmds: dict[str, set[str]] = {}

    def acquire(self, turn_id: str, session_id: str) -> bool:
        if session_id in self.session_turn:
            return False
        self.leases[turn_id] = session_id
        self.session_turn[session_id] = turn_id
        self.live[turn_id], self.cond[turn_id] = [], asyncio.Condition()
        self.commands[turn_id], self.seen_cmds[turn_id] = asyncio.Queue(), set()
        return True

    async def release(self, turn_id: str) -> None:
        sid = self.leases.pop(turn_id, None)
        self.session_turn.pop(sid, None)
        async with self.cond[turn_id]:
            self.cond[turn_id].notify_all()

    async def publish(self, turn_id: str, event: dict) -> None:
        async with self.cond[turn_id]:
            self.live[turn_id].append(event)
            self.cond[turn_id].notify_all()

    async def read(self, turn_id: str, after: int, timeout: float = 0.2) -> list[dict]:
        cond = self.cond.get(turn_id)
        if cond is None:
            return []
        async with cond:
            fresh = [e for e in self.live[turn_id] if e["seq"] > after]
            if not fresh and turn_id in self.leases:
                with contextlib.suppress(asyncio.TimeoutError):
                    await asyncio.wait_for(cond.wait(), timeout)
                fresh = [e for e in self.live[turn_id] if e["seq"] > after]
            return fresh

    async def submit(self, turn_id: str, kind: str, payload: dict, command_id: str) -> bool:
        if turn_id not in self.leases:
            return False
        if command_id in self.seen_cmds[turn_id]:
            return True  # duplicate command: idempotent / 重复命令幂等
        self.seen_cmds[turn_id].add(command_id)
        await self.commands[turn_id].put(Command(kind, payload, command_id))
        return True


# ---------------- Executor ----------------
Capability = Callable[[Callable[[str, str, dict], Awaitable[None]], Callable[[], Awaitable[dict]]], Awaitable[None]]


class Executor:
    def __init__(self, store: Store, coord: Coordinator) -> None:
        self.store, self.coord = store, coord
        self.tasks: dict[str, asyncio.Task] = {}

    async def start(self, session_id: str, capability: Capability) -> dict:
        turn = {"id": uuid.uuid4().hex[:8], "session_id": session_id, "status": "running"}
        if not self.coord.acquire(turn["id"], session_id):
            raise RuntimeError("active_turn_conflict")
        self.store.turns[turn["id"]] = turn
        self.tasks[turn["id"]] = asyncio.create_task(self._run(turn, capability))
        return turn

    async def _run(self, turn: dict, capability: Capability) -> None:
        tid, seq, done_seen, status = turn["id"], 0, False, "completed"
        buffer: list[dict] = []
        replies: asyncio.Queue = asyncio.Queue()

        async def emit(etype: str, content: str = "", meta: dict | None = None) -> None:
            nonlocal seq, done_seen
            seq += 1
            event = {"turn_id": tid, "seq": seq, "type": etype, "content": content, "metadata": meta or {}}
            await self.coord.publish(tid, event)   # live first / 先直播
            buffer.append(event)                   # then journal / 再落库
            done_seen = done_seen or etype == "done"

        async def wait_reply() -> dict:
            return await replies.get()

        run = asyncio.create_task(capability(emit, wait_reply))

        async def watch() -> None:
            while True:
                cmd = await self.coord.commands[tid].get()
                if cmd.kind == "cancel":
                    run.cancel()
                    return
                await replies.put(cmd.payload)

        watcher = asyncio.create_task(watch())
        try:
            await run
        except asyncio.CancelledError:
            status = "cancelled"
        except Exception as exc:  # noqa: BLE001
            status = "failed"
            await emit("error", str(exc))
        finally:
            watcher.cancel()
            if not done_seen:  # synthesize the terminal event / 补发终态
                await emit("error", status, {"turn_terminal": True})
                await emit("done", "", {"status": status})
            await self.store.append_events(tid, buffer)  # flush BEFORE releasing / 释放租约前先落库
            turn["status"] = status
            await self.coord.release(tid)


# ---------------- Application service ----------------
class TurnService:
    def __init__(self, store: Store, coord: Coordinator, executor: Executor) -> None:
        self.store, self.coord, self.executor = store, coord, executor

    async def start_turn(self, req: dict, capability: Capability) -> dict:
        digest = hashlib.sha256(json.dumps({k: v for k, v in req.items() if k != "session_id"},
                                           sort_keys=True).encode()).hexdigest()
        csid = req.get("client_submission_id")
        if csid and csid in self.store.submissions:
            prior = self.store.submissions[csid]
            if prior["digest"] != digest:
                raise ValueError("client_submission_id reused with different content")
            return self.store.turns[prior["turn_id"]]
        turn = await self.executor.start(req.get("session_id") or uuid.uuid4().hex[:8], capability)
        if csid:
            self.store.submissions[csid] = {"digest": digest, "turn_id": turn["id"]}
        return turn

    async def subscribe(self, turn_id: str, after_seq: int = 0) -> AsyncIterator[dict]:
        last = after_seq
        for e in await self.store.events_after(turn_id, last):
            yield e
            last = e["seq"]
        while True:
            alive = turn_id in self.coord.leases       # check BEFORE reading / 读取前先看租约
            fresh = await self.coord.read(turn_id, last)
            for e in fresh:
                yield e
                last = e["seq"]
            if not fresh and not alive:
                for e in await self.store.events_after(turn_id, last):
                    yield e
                    last = e["seq"]
                return


# ---------------- Frontend seq-cursor logic (Python port of TurnClient) ----------------
class SeqCursor:
    MAX_GAP = 32

    def __init__(self) -> None:
        self.last = 0
        self.buffer: dict[int, dict] = {}
        self.delivered: list[int] = []
        self.resume_requests: list[int] = []

    def on_event(self, e: dict) -> None:
        if e["seq"] <= self.last:
            return                                      # overlap: drop / 重叠事件丢弃
        if e["seq"] > self.last + 1:
            self.buffer[e["seq"]] = e                   # gap: buffer / 缺口缓冲
            if e["seq"] - self.last > self.MAX_GAP:
                self.buffer.clear()
                self.resume_requests.append(self.last)
            return
        self._deliver(e)
        while self.last + 1 in self.buffer:
            self._deliver(self.buffer.pop(self.last + 1))

    def _deliver(self, e: dict) -> None:
        self.last = e["seq"]
        self.delivered.append(e["seq"])


# ---------------- Demo capabilities ----------------
async def answer_capability(emit, wait_reply) -> None:
    for word in ["Bayes", "updates", "beliefs", "with", "evidence."]:
        await emit("content", word + " ")
    await emit("done", "", {"status": "completed"})


async def ask_user_capability(emit, wait_reply) -> None:
    await emit("wait_for_input", "Which level?", {"options": ["beginner", "advanced"]})
    reply = await wait_reply()
    await emit("content", f"Explaining at {reply['selected']} level.")
    await emit("done", "", {"status": "completed"})


async def slow_capability(emit, wait_reply) -> None:
    await emit("content", "Researching...")
    await asyncio.sleep(30)


async def main() -> None:
    store, coord = Store(), Coordinator()
    svc = TurnService(store, coord, Executor(store, coord))

    # 1. Full run, then replay from after_seq=3
    t1 = await svc.start_turn({"content": "explain bayes"}, answer_capability)
    full = [e async for e in svc.subscribe(t1["id"])]
    replay = [e["seq"] async for e in svc.subscribe(t1["id"], after_seq=3)]
    assert [e["seq"] for e in full] == list(range(1, len(full) + 1)) and full[-1]["type"] == "done"
    assert replay == [4, 5, 6]
    print("1. seqs:", [e["seq"] for e in full], "| replay after 3:", replay)

    # 2. Idempotent double submission
    req = {"content": "same", "client_submission_id": "csid-1"}
    a = await svc.start_turn(req, answer_capability)
    b = await svc.start_turn(req, answer_capability)
    _ = [e async for e in svc.subscribe(a["id"])]
    assert a["id"] == b["id"]
    print("2. double submit -> same turn:", a["id"] == b["id"])

    # 3. ask_user answered through a command (as if from another tab)
    t3 = await svc.start_turn({"content": "teach me"}, ask_user_capability)
    seen = []
    async for e in svc.subscribe(t3["id"]):
        seen.append(e["type"])
        if e["type"] == "wait_for_input":
            await coord.submit(t3["id"], "reply", {"selected": "beginner"}, "cmd-1")
            await coord.submit(t3["id"], "reply", {"selected": "beginner"}, "cmd-1")  # duplicate ignored
    assert seen[-1] == "done" and store.turns[t3["id"]]["status"] == "completed"
    print("3. ask_user flow:", seen)

    # 4. Cancellation produces DONE(cancelled)
    t4 = await svc.start_turn({"content": "slow"}, slow_capability)
    await asyncio.sleep(0.05)
    await coord.submit(t4["id"], "cancel", {}, "cmd-cancel")
    events4 = [e async for e in svc.subscribe(t4["id"])]
    assert events4[-1]["metadata"]["status"] == "cancelled" and store.turns[t4["id"]]["status"] == "cancelled"
    print("4. cancel ->", [(e["type"], e["metadata"].get("status")) for e in events4[-2:]])

    # 5. Frontend cursor: out-of-order + duplicates
    cur = SeqCursor()
    for s in [1, 3, 2, 2, 5, 4, 6]:
        cur.on_event({"seq": s})
    assert cur.delivered == [1, 2, 3, 4, 5, 6]
    cur.on_event({"seq": 60})
    assert cur.resume_requests == [6]
    print("5. cursor delivered:", cur.delivered, "| resume_from requested at seq", cur.resume_requests[0])


if __name__ == "__main__":
    asyncio.run(main())
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"A user refreshes the page during a five-minute research turn. Walk through how the answer survives."**  
   **“用户在一个五分钟的研究回合中刷新了页面，请讲清答案是如何保住的。”**  
   *Hint: the turn runs in its own task holding a lease; events are published live and journaled; the reloaded page calls `resume_from(turn_id, 0)`, replays persisted events, then follows the live channel until `DONE`.*  
   *提示：回合在持有租约的独立任务中运行；事件先直播再落库；刷新后的页面调用 `resume_from(turn_id, 0)`，先回放已落库事件，再跟随直播直到 `DONE`。*
2. **"Why must the executor flush events to the database before releasing the lease?"**  
   **“为什么执行器必须在释放租约之前把事件刷入数据库？”**  
   *Hint: subscribers treat a released lease as end-of-stream and do one last database replay; any event still in the memory buffer would be lost forever.*  
   *提示：订阅方把租约释放视为流结束并做最后一次数据库回放；仍留在内存缓冲中的事件会永久丢失。*
3. **"What does a fencing token protect against in a multi-worker Redis deployment?"**  
   **“在多 worker 的 Redis 部署中，fencing token 防御的是什么问题？”**  
   *Hint: a worker that paused (GC, network partition) past its lease TTL may still believe it owns the turn; every write carries the token, and writes with a stale token are rejected so the new owner's results are never overwritten.*  
   *提示：某个 worker 因 GC 停顿或网络分区超过租约 TTL 后，可能仍以为自己拥有该回合；每次写入都携带 token，过期 token 的写入会被拒绝，新 owner 的结果因此不会被覆盖。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can name the four runtime primitives and the failure each one prevents.  
      我能说出四个运行时原语，以及每个原语防御的故障场景。
- [ ] I can explain "replay, then follow" and why the lease is checked before reading.  
      我能讲清“先回放再跟随”的订阅方式，以及为什么要在读取前检查租约。
- [ ] I ran `minitutor_turn_runtime.py` and saw replay from `after_seq`, idempotent submission, the `ask_user` reply, `DONE(cancelled)`, and the cursor reordering events.  
      我运行了 `minitutor_turn_runtime.py`，看到了按序号回放、幂等提交、追问回答、取消终态以及游标对乱序事件的重新排序。

## 📚 References | 参考资料

1. HKUDS — *DeepTutor `app/`, `runtime/coordination/`, `services/session/` and `web/features/chat/transport/` source code*. <https://github.com/HKUDS/DeepTutor>  
   DeepTutor 回合运行时、协调器与前端传输层源码。
2. Martin Kleppmann — *How to do distributed locking* (fencing tokens). <https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html>  
   分布式锁与 fencing token 原理。
