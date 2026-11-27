# Agent Interview Bible (5): Long-Term Memory, Conflict Resolution & Cross-Session Ledgers | AI Agent 面试宝典（五）：长周期记忆、事实冲突消解与跨会话进度台账

> **First-Principles Insight | 第一性原理洞察**  
> The classic interview trap on memory is: *"Three years ago the user said they loved sweet coffee; six months ago they said they quit sugar. Both are retrieved—which one wins, and can you still answer what they liked three years ago?"* Saying *"Put everything in a vector database and take top-1 cosine similarity"* fails immediately: two phone numbers or two conflicting preferences have nearly identical embeddings. Production memory requires **four cognitive tiers (COALA)**, **bi-temporal soft invalidation** (`valid_from` / `valid_until` instead of blind append or destructive delete), **dual-channel retrieval** (exact SQL for IDs/amounts vs. `Relevance × Recency × Importance` for semantics), and **structured task ledgers** for cross-session progress.  
> 记忆系统的经典面试杀手题是：*“用户三年前说喜欢喝甜咖啡，半年前说戒糖了。两条都被召回时信哪条？如果用户接着问‘我三年前喜欢什么口味’，还能答出来吗？”* 只答“存向量库取余弦相似度最高”会直接挂掉——两个只差一位的订单号或两条相反的口味偏好，在向量空间里几乎重合。生产级记忆系统必须具备四项工程设计：**COALA 四类认知记忆分层**、**带有效期的软失效冲突消解**（`valid_from` / `valid_until`，既不盲目追加打架，也不物理删除丢历史）、**精确与语义双通道检索**（单号/金额走结构化精确匹配，偏好走相关性×时间衰减×重要性加权），以及用**结构化任务台账**替代跨会话聊天回放。

---

## 1. COALA 4-Tier Memory & 4 Storage Lifetimes | COALA 四类认知记忆与四层存储寿命

Never lump all "memory" into a single vector store—items with different lifetimes and query semantics belong in different stores:

切忌把所有“记忆”全扔进同一个向量库——寿命不同、查询语义不同的信息必须分层存储：

| Cognitive Type (COALA) 认知记忆分类 | Storage Layer & Lifetime 存储层与寿命 | What It Holds 存放内容 | Retrieval Mode 检索方式 |
| :--- | :--- | :--- | :--- |
| **1. Working Memory**<br>**工作记忆** | Active Context Window + `Checkpointer` (`thread_id`)<br>当前窗口 + 线程检查点（分钟/单次任务级） | Recent turns, in-flight tool outputs, current slot values.<br>最近几轮原文、工具返回、当前槽位与走到第几步。 | Direct in-window access.<br>窗口内直接读取。 |
| **2. Episodic Memory**<br>**情景记忆** | Rolling Summary + Event Store<br>近期摘要与事件归档（天/周/跨会话级） | Timestamped past events & decisions (*"Revised Q3 schedule last Wednesday"*).<br>带时间戳的过往事件与当时的决策。 | Metadata filter (`user_id`, time range) + hybrid search.<br>元数据硬过滤 + 混合检索。 |
| **3. Semantic Memory**<br>**语义记忆（用户底座）** | Structured Profile DB + `Store` namespace<br>用户底座表 + 命名空间存储（月/年级） | Distilled stable facts & preferences (*"Allergic to peanuts"*, *"Quit sugar"*).<br>提炼后的稳定事实、过敏史、长期偏好。 | **Exact SQL** for IDs/numbers; **Weighted Semantic** for preferences.<br>精确字段走 SQL，偏好走加权语义。 |
| **4. Procedural Memory**<br>**程序性记忆** | System Prompt + `Skill.md` / Tool SOPs<br>系统提示词与技能库（版本级） | How to perform tasks (*"How our team deploys to staging"*).<br>做事的套路、发布规范与排障 SOP。 | Two-stage skill router.<br>两段式技能路由。 |

---

## 2. Write Triggers, Conflict Resolution & Bi-Temporal Forgetting | 写入触发、冲突消解与双时态遗忘机制

### 2.1 Three Write Triggers (Don't Store Every Sentence) | 三条写入触发规则（不存闲聊废话）

1. **Explicit user command (Highest Priority):** *"Remember I am allergic to peanuts"* $\rightarrow$ immediate synchronous write with `importance=1.0, source="user_explicit"`.  
   **用户显式指令（最高优）：** “记住我对花生过敏” $\rightarrow$ 立即同步落库，标明最高重要度与显式来源。
2. **End-of-session distillation:** Extract structured `(entity, attribute, value, confidence, timestamp)` tuples at session close instead of dumping raw chat logs.  
   **会话结束异步提炼：** 会话结束时抽取结构化事实三元组，而非将整段聊天原文入库。
3. **Background consolidation:** Periodically merge duplicates and archive cold episodic notes.  
   **后台空闲归并：** 定期合并同类项并归档低频情景记录。

### 2.2 Solving the "Sweet Coffee vs. Quit Sugar" Conflict | 彻底解决“三年前爱甜 vs 半年前戒糖”冲突

```mermaid
graph LR
    W["New Fact: 'Quit sugar' (t=2026-05)<br/>新事实：戒糖"] --> D{"Conflict Detector 冲突检测<br/>Same (user, slot='sugar_pref')?"}
    D -->|"Match found 命中旧记录"| S["Soft-Invalidate Old Record 软失效旧记录<br/>Old: valid_from=2023, valid_until=2026-05, active=False"]
    S --> I["Insert New Active Record 写入新记录<br/>New: valid_from=2026-05, valid_until=None, active=True"]
```

| Conflict Strategy 冲突消解路线 | Mechanism 做法 | Trade-off 工程权衡 |
| :--- | :--- | :--- |
| **Route A: In-place Overwrite**<br>**就地覆盖更新** | `UPDATE` the existing preference row with the new value and timestamp.<br>直接用新值和时间戳覆盖旧记录。 | Keeps the DB tiny and prevents conflicting recalls, **but loses history** (cannot answer *"What did I like 3 years ago?"*).<br>库干净、绝不打架，但**丢失历史**（答不出“我三年前喜欢什么”）。 |
| **Route B: Bi-Temporal Soft Invalidation (Recommended)**<br>**双时态软失效（工业推荐）** | Set `valid_until = now, is_active = False` on the superseded fact (`sweet_coffee`), and insert the new fact (`sugar_free`) with `is_active = True`.<br>给被推翻的旧事实打上 `valid_until` 与 `is_active=False`，不做物理删除，同时插入 `is_active=True` 的新事实。 | Default queries filter `is_active = True` (so current coffee orders are sugar-free); historical queries (*"3 years ago"*) query by time interval `valid_from <= t < valid_until`.<br>默认查询只看 `is_active=True`（现在点单绝不加糖）；历史追问则按时间区间精确回溯。 |

### 2.3 Scoring & Active Forgetting | 检索加权公式与主动遗忘

When retrieving semantic/episodic memories, rank candidates by the **Generative Agents composite score** rather than raw cosine similarity alone:

检索非精确记忆时，绝不能只按向量余弦相似度排序，而应采用**相关性 × 时间衰减 × 重要性**综合打分：

$$\text{Score}(m, q, t_{\text{now}}) = \alpha \cdot \text{Sim}(m, q) + \beta \cdot \exp\!\big(-\lambda \cdot \Delta t_{\text{days}}\big) + \gamma \cdot \text{Importance}(m)$$

- **Exact vs. Fuzzy Split (查得准 vs 查得像):** Order numbers (`ORD-98124`), phone numbers, and dollar amounts must go through **exact SQL / KV lookup**—never vector search.  
  **精确与模糊分流：** 订单号、手机号、金额必须走**结构化表精确匹配**，严禁走向量近似检索。
- **Evaluation (`LongMemEval` / Next-Day Exam):** Test memory with a **next-day paraphrased exam** covering 5 dimensions: information extraction, cross-session reasoning, temporal reasoning, knowledge update (conflict override), and abstention.  
  **记忆评测（隔天考卷 / `LongMemEval`）：** 重点考五件事：信息抽取、跨会话推理、时间推理、知识更新（新事实推翻旧事实）与未知拒答。

---

## 3. Cross-Session Progress: Structured Task Ledgers, Not Chat Replay | 跨会话记住进度：靠结构化任务台账，而非回放闲聊

**Interview Question | 面试原题：** *"A complex task spans 5 sessions over a week. How does the Agent remember progress without stuffing 5 days of chat logs into the prompt?"*  
**“一个复杂任务跨度一周、历经五次会话，怎么让 Agent 记住进度而不用把五天的聊天记录全塞进上下文？”**

> **Core Principle | 核心定性：** *History is for on-demand audit lookup; structured state is what drives execution.*  
> **历史日志仅用于按需回溯取证；真正驱动跨会话续跑的是结构化任务状态台账。**

1. **Task State Ledger (保住入口):** Persist a structured row per task: `goal_version`, `completed_steps` (with artifact pointers), `failed_attempts` (with error codes), `pending_confirmations`, and `permissions_scope`.  
   **结构化任务台账：** 落表保存目标版本、已完成节点、失败尝试、待确认项与权限范围，绝不让模型从聊天散文里猜进度。
2. **Evidence Chain (留住原始凭证):** Store raw tool receipts (order IDs, file checksums, API status codes) alongside each step—never rely on an LLM's prose summary as proof of step completion.  
   **证据链固化：** 每一步保存工具返回单号与业务校验凭证，不拿模型摘要当完成依据。
3. **Re-validate Stale State on Resume (跨天续跑先验鲜):** When resuming a task after days, re-verify external state (e.g., inventory, approval status) and require explicit `interrupt()` confirmation before irreversible actions (contracts, payments, bulk deletes).  
   **续跑先验鲜与高危重确认：** 隔天续跑时先校验外部状态是否过期；涉及资金、合同、批量删改时宁可多一次人工确认，也绝不凭旧记忆直接下发。

---

## 4. Runnable Example: Bi-Temporal Memory Store & Cross-Session Task Ledger | 可运行示例：双时态冲突消解记忆库与跨会话台账

```bash
python3 memory_and_ledger.py
```

```python
# memory_and_ledger.py
import math
import re
from dataclasses import dataclass, field


@dataclass
class MemoryRecord:
    key: str                       # e.g., "drink_sweetness" or "allergy"
    value: str
    text: str
    importance: float              # 0.0 .. 1.0
    created_day: int               # days since epoch
    valid_until_day: int | None = None
    is_active: bool = True


class BiTemporalMemoryStore:
    """Supports conflict soft-invalidation, current vs. historical queries, and composite scoring."""

    def __init__(self):
        self.exact_kv: dict[str, str] = {}                 # exact channel: order_id, phone, etc.
        self.memories: list[MemoryRecord] = []             # semantic/episodic channel

    def put_exact(self, field_name: str, exact_value: str) -> None:
        self.exact_kv[field_name] = exact_value

    def get_exact(self, field_name: str) -> str | None:
        return self.exact_kv.get(field_name)

    def upsert_fact(self, key: str, value: str, text: str, *, day: int, importance: float = 0.7) -> None:
        # Soft-invalidate any active record on the same slot instead of deleting or blind-appending
        for m in self.memories:
            if m.key == key and m.is_active:
                m.is_active = False
                m.valid_until_day = day
        self.memories.append(MemoryRecord(
            key=key, value=value, text=text, importance=importance, created_day=day,
        ))

    def query_current(self, query: str, *, now_day: int, decay_lambda: float = 0.01) -> list[ tuple[float, MemoryRecord] ]:
        q_words = set(re.findall(r"\w+", query.lower()))
        scored = []
        for m in self.memories:
            if not m.is_active:
                continue
            m_words = set(re.findall(r"\w+", f"{m.key} {m.value} {m.text}".lower()))
            sim = len(q_words & m_words) / max(1, len(q_words))
            age_days = max(0, now_day - m.created_day)
            recency = math.exp(-decay_lambda * age_days)
            total = 0.5 * sim + 0.3 * recency + 0.2 * m.importance
            if sim > 0:
                scored.append((round(total, 4), m))
        scored.sort(key=lambda x: -x[0])
        return scored

    def query_at_day(self, key: str, *, target_day: int) -> MemoryRecord | None:
        """Time-travel query: 'What did the user prefer at target_day?'"""
        for m in self.memories:
            if m.key == key and m.created_day <= target_day and (m.valid_until_day is None or target_day < m.valid_until_day):
                return m
        return None


# ---------------- Cross-Session Structured Task Ledger ----------------
@dataclass
class TaskLedger:
    task_id: str
    goal_version: int
    completed_steps: dict[str, str] = field(default_factory=dict)   # step -> evidence_receipt
    failed_attempts: list[str] = field(default_factory=list)
    pending_steps: list[str] = field(default_factory=list)

    def to_resume_prompt(self) -> str:
        """Compact state handoff across sessions without replaying 100 turns of chat."""
        return (
            f"TASK={self.task_id} (v{self.goal_version}) | "
            f"DONE={self.completed_steps} | "
            f"FAILED_DO_NOT_REPEAT={self.failed_attempts} | "
            f"NEXT={self.pending_steps[0] if self.pending_steps else 'NONE'}"
        )


def main() -> None:
    store = BiTemporalMemoryStore()

    # 1. Three years ago (day 0): user loved sweet coffee; 6 months ago (day 900): user quit sugar
    store.upsert_fact("coffee_sugar", "extra_sweet", "User loves sweet caramel coffee", day=0, importance=0.6)
    store.upsert_fact("allergy", "peanuts", "User has severe peanut allergy", day=100, importance=1.0)
    store.upsert_fact("coffee_sugar", "no_sugar", "User quit sugar completely for health", day=900, importance=0.9)

    # Current query at day 1080 returns ONLY 'no_sugar', never the superseded 'extra_sweet'
    current_hits = store.query_current("coffee sugar preference", now_day=1080)
    assert len(current_hits) == 1 and current_hits[0][1].value == "no_sugar"

    # Historical query for day 200 ("3 years ago") still recovers 'extra_sweet'!
    past = store.query_at_day("coffee_sugar", target_day=200)
    assert past is not None and past.value == "extra_sweet"
    print(f"1. Bi-temporal conflict resolution: current='{current_hits[0][1].value}', historical(day=200)='{past.value}'")

    # 2. Exact channel vs. semantic channel: order IDs never go through fuzzy vector similarity
    store.put_exact("latest_order_id", "ORD-2026-98124")
    assert store.get_exact("latest_order_id") == "ORD-2026-98124"
    print("2. Dual-channel lookup: exact KV returned ORD-2026-98124 without vector neighborhood confusion")

    # 3. Cross-session task ledger resumes at step 3 with receipts and dead-end memory
    ledger = TaskLedger(
        task_id="T-501",
        goal_version=2,
        completed_steps={"step1_fetch": "receipt_db_01", "step2_clean": "s3://bucket/clean.parquet"},
        failed_attempts=["step3_train:oom_batch_512"],
        pending_steps=["step3_train_batch_128", "step4_eval"],
    )
    prompt = ledger.to_resume_prompt()
    assert "receipt_db_01" in prompt and "oom_batch_512" in prompt and "NEXT=step3_train_batch_128" in prompt
    print("3. Cross-session ledger:", prompt)


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Three years ago the user said they liked sweet coffee; six months ago they said they quit sugar. Both are in your memory store. How do you ensure the Agent orders sugar-free today while still answering 'What did I like three years ago?'"**  
   **“三年前用户说喜欢甜咖啡，半年前说戒糖了。两条都在记忆库里，怎么保证今天点单一定不加糖，同时用户问‘我三年前喜欢什么’还能答对？”**  
   *Hint: use **bi-temporal soft invalidation** (`valid_from`, `valid_until`, `is_active`). When "quit sugar" arrives on the `coffee_sugar` slot, mark the old record `is_active=False, valid_until=t_update` and insert the new record with `is_active=True`. Default decision queries filter `is_active=True`; historical queries filter by the target time interval `valid_from <= t < valid_until`.*  
   *提示：采用**双时态软失效机制**（`valid_from`、`valid_until`、`is_active`）。当同一槽位写入“戒糖”时，不物理删除旧记录，而是将旧记录标为 `is_active=False, valid_until=t_update` 并插入 `is_active=True` 的新记录。日常决策强制过滤 `is_active=True`；历史回顾问题则按时间区间 `valid_from <= t < valid_until` 检索。*
2. **"Why is pure vector similarity dangerous for retrieving user memories in customer-service or financial Agents?"**  
   **“为什么在客服或金融 Agent 中，单纯靠向量相似度检索记忆非常危险？”**  
   *Hint: two order IDs (`ORD-98124` vs. `ORD-98125`), phone numbers, or dollar amounts have nearly identical embeddings, and opposite preferences ("loves spicy" vs. "never eat spicy") share high lexical/semantic overlap. Split retrieval into **Exact SQL/KV** for identifiers/numbers and **Metadata-Filtered + Time-Decayed Hybrid Search** for semantic preferences.*  
   *提示：两个只差一位的订单号、手机号或金额在向量空间里几乎重合，而相反的偏好（“极爱吃辣”与“绝对不吃辣”）语义重合度也极高。必须把检索拆成两条通道：单号、金额、日期走**结构化表精确匹配**；偏好与背景先做**用户与有效态元数据硬过滤**，再走混合检索与时间衰减重排。*
3. **"In LangGraph, what is the exact division of labor between `Checkpointer` and `Store`?"**  
   **“在 LangGraph 中，`Checkpointer` 与 `Store` 的精确分工是什么？”**  
   *Hint: `Checkpointer` is scoped to a single conversation/task thread (`thread_id`) and snapshots node execution state for pause/resume and fault recovery; `Store` is cross-thread/cross-session (namespaced by `(user_id, memory_type)`) and persists long-term user facts and task ledgers across separate conversations.*  
   *提示：`Checkpointer` 绑定单条会话/任务线程（以 `thread_id` 为游标），负责保存节点级执行快照以支持中断恢复；`Store` 则是跨线程、跨会话的（按 `(user_id, memory_type)` 命名空间隔离），负责沉淀长期用户画像与跨会话任务台账。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can name the 4 COALA memory types and map them to the 4 storage layers with different lifetimes.  
      我能说出 COALA 四类认知记忆，并将它们映射到四种不同寿命的存储层。
- [ ] I can implement bi-temporal soft invalidation so updates never cause conflicting recalls or lose historical facts.  
      我能实现双时态软失效更新，既消除新旧事实冲突，又保留历史时间轴查询能力。
- [ ] I can explain why cross-session task resumption relies on a structured task ledger + raw evidence receipts rather than chat replay.  
      我能解释跨会话续跑为何依赖结构化任务台账与原始凭证，而非回放聊天记录。
- [ ] I ran `memory_and_ledger.py` and verified all three assertions.  
      我已运行 `memory_and_ledger.py` 并验证全部三项断言。

## 📚 References | 参考资料

1. Sumers et al. (Princeton) — *Cognitive Architectures for Language Agents (COALA)*. <https://arxiv.org/abs/2309.02427>  
   COALA 语言智能体四类认知记忆架构论文。
2. Park et al. (Stanford) — *Generative Agents: Interactive Simulacra of Human Behavior* (Recency × Importance × Relevance). <https://arxiv.org/abs/2304.03442>  
   斯坦福 Generative Agents 记忆检索三维加权经典论文。
3. Wu et al. — *LongMemEval: Benchmarking Chat Assistants on Long-Term Interactive Memory*. <https://arxiv.org/abs/2410.10813>  
   长周期交互记忆评测基准 LongMemEval（覆盖知识更新、时间推理与拒答）。
