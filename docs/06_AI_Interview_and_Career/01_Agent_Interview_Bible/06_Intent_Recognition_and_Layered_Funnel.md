# Agent Interview Bible (6): Multi-Intent Recognition & The Industrial 3-Layer Funnel | AI Agent 面试宝典（六）：多意图识别与工业级三层流量漏斗

> **First-Principles Insight | 第一性原理洞察**  
> Two questions define intent engineering at scale: **(1) What if one sentence carries multiple intents?** (*"Check tomorrow's flights to Shanghai and book a hotel near the venue"*)—a `softmax` classifier forces probabilities to sum to 1 so intents crush each other; the fix is decoupling the output head into independent `sigmoid` binary classifiers trained with `BCE / Focal Loss` and calibrated per-class thresholds. **(2) Should every user utterance hit an LLM?** Never—sending *"Thanks"* or *"Check my balance"* to a 70B model blows up P99 latency and GPU bills during peak traffic. Production systems route traffic through a **3-Layer Complexity Funnel**: **L1 Memory Rules (~60%, <1 ms)** $\rightarrow$ **L2 Stateful Context + Small Model (~35%, ~50–100 ms)** $\rightarrow$ **L3 LLM DAG Planner (~5% long tail, ~1 s)**.  
> 工业级意图识别的核心就两件事：**（1）一句话包含多个意图怎么训、怎么推？** 传统 `softmax` 强制所有标签概率和为 1，会导致多意图互相挤压漏检；正确解法是将输出层解耦为独立的 `sigmoid` 二分类头，配合 `BCE / Focal Loss` 抑制长尾不平衡，并用验证集 PR 曲线标定每类动态阈值。**（2）能不能把每一句话都送进大模型？** 绝对不能——早晚高峰把“谢谢”“查余额”送进大模型会瞬间打满显存、引发超时重试雪崩。生产系统必须构建**三层复杂度分流漏斗**：**L1 内存规则层（承接约 60% 流量，<1 ms）** $\rightarrow$ **L2 对话状态跟踪（DST）+ 轻量小模型层（承接约 35%，50–100 ms）** $\rightarrow$ **L3 大模型结构化 DAG 兜底层（仅处理约 5% 复杂长尾，约 1 s）**。

---

## 1. Multi-Intent Classification: Why `Softmax` Fails & How `Sigmoid + Focal Loss` Works | 多意图识别：从 `Softmax` 互斥到 `Sigmoid` 解耦

| Component 环节 | Naive Single-Intent / Prompt Approach 朴素做法的缺陷 | Production Multi-Intent Engineering 工业级多意图方案 |
| :--- | :--- | :--- |
| **Output Head**<br>**输出层激活函数** | `Softmax` ($\sum_i p_i = 1$): two valid intents split probability mass (e.g., 0.48 vs. 0.47) and one is dropped.<br>`Softmax` 概率和为 1，两个真意图互相分流挤压导致漏检。 | **Independent `Sigmoid` per label** ($p_i = \sigma(z_i) \in (0,1)$): each intent is evaluated as a separate binary decision.<br>**每个标签独立 `Sigmoid` 二分类**，互不挤压。 |
| **Loss Function**<br>**损失函数与长尾处理** | Standard cross-entropy: head intents (95% of traffic) drown out rare but critical intents.<br>普通交叉熵被高频意图主导，长尾意图梯度消失。 | **Binary Cross-Entropy (BCE) + Focal Loss** ($(1-p_t)^\gamma$): down-weights easy negatives and focuses gradients on hard/rare intents.<br>**BCE + Focal Loss**：压低简单样本权重，聚焦难样本与稀有长尾意图。 |
| **Inference Threshold**<br>**推理阈值标定** | Hardcoded `argmax` or fixed `0.5` across all classes.<br>拍脑袋用 `argmax` 或全局固定 `0.5`。 | **Per-class dynamic threshold $\tau_i$** tuned on validation PR curves to maximize $F_1$ / Jaccard.<br>**按类别独立标定阈值 $\tau_i$**（基于验证集 PR 曲线寻优）。 |
| **Label Co-occurrence**<br>**意图共现关系** | Treats `"check_flight"` and `"book_hotel"` as unrelated.<br>忽略意图间的共现规律。 | **Classifier Chains or GNN label graph** to model co-occurring intents.<br>用**分类器链或标签共现图**显式建模联动意图。 |

---

## 2. The Industrial 3-Layer Intent Funnel | 工业级三层意图识别漏斗

```mermaid
graph TD
    U["User Utterance 用户输入"] --> L1["L1: In-Memory Rule Layer 内存规则层 (~60% traffic, <1 ms)<br/>Aho-Corasick / Trie + Slot Regex + FSM"]
    L1 -->|"Exact unambiguous hit 强确定命中"| E1["Direct Execute 直接执行"]
    L1 -->|"Miss / Ambiguous 未命中或存疑"| L2["L2: Stateful Context Layer 上下文状态层 (~35% traffic, ~50-100 ms)<br/>DST Slot Merge + Fine-Tuned Small Model (DistilBERT / Bi-Encoder)"]
    L2 -->|"Confidence ≥ τ (e.g. 0.85)"| E2["Execute with Merged Slots 带补全槽位执行"]
    L2 -->|"Confidence < τ or Multi-Domain"| L3["L3: LLM Fallback Planner 大模型兜底层 (~5% traffic, ~1 s)<br/>Strict Function Calling / MCP Schema → Emit Executable DAG"]
    L3 --> E3["Backend DAG Runner / Timeout Graceful Degrade"]
```

### 2.1 Layer 1 — In-Memory Rules: Governance Against "Regex Rot" | 第一层（内存规则层）：准入、CI 冲突检测与定期清退

- **What belongs in L1:** High-frequency, zero-ambiguity commands (*"transfer to human"*, *"log out"*, *"check balance"*), matched via **Trie / Aho-Corasick** (<1 ms), plus **compiled regexes for slot extraction** (phone numbers, tracking IDs) and **FSMs** for locked order states.  
  **L1 只收什么：** 高频且零歧义的指令（“转人工”“查余额”），用 **Trie / AC 自动机**在内存 1 毫秒内命中，配合正则提取运单号/手机号槽位。
- **How to prevent Regex Rot (防规则库腐烂三步法):** The first 50 rules cover ~80% of head traffic; the next 500 ad-hoc patches add 2% coverage and 90% of conflicts. Enforce **(1) Strict Admission** (high-frequency + unambiguous only), **(2) CI Conflict Regression** (block any new rule that overlaps existing corpus labels), and **(3) Quarterly Pruning** (demote ambiguous rules to L2).  
  **防规则膨胀三步法：** 前 50 条规则覆盖 80% 高频流量，后 500 条补丁只涨 2% 却制造 90% 冲突。必须执行 **① 严控准入、② CI 语料冲突回归拦截、③ 定期清退歧义规则下沉到 L2**。

### 2.2 Layer 2 — Dialogue State Tracking (DST) + Small Model | 第二层（上下文状态层）：指代消解、语义省略与三道保鲜阀

Single-sentence classifiers fail on *"Can that one get a price match?"* (coreference to item `#98124` from turn 1) or *"Never mind"* after *"Confirm ticket refund?"* (semantic ellipsis meaning **cancel the refund and keep the flight**).

单句分类器在多轮对话中必挂：例如“那个能价保吗”（指代上一轮商品 `#98124`），或在系统问“确认退票吗”之后答“还是算了吧”（语义省略：真意是**放弃退票、保留原航班**）。

- **DST (Dialogue State Tracking) holds 3 compact fields:** `active_intent`, `filled_and_missing_slots`, and `last_system_prompt_act`.  
  **DST 维护三项紧凑状态：** 当前激活意图、已填与待补槽位、系统上一句询问动作。
- **Three Freshness Valves to Prevent Dirty-State Hallucination | 防止脏状态污染的三道保鲜阀：**
  1. **Explicit exit reset:** Phrases like *"start over"* / *"never mind"* immediately clear active slots.  
     **显式退出立即重置：** 识别到“算了/重新来”立刻清空旧槽位。
  2. **Idle TTL expiration:** Clear session slots after e.g. 15 minutes of inactivity so yesterday's refund ticket doesn't pollute today's bill inquiry.  
     **空闲超时释放（如 15 分钟）：** 防止昨天的售后槽位污染今天的账单查询。
  3. **Turn-decay weighting:** Exponentially decay older turn weights so attention follows the newest topic switch.  
     **轮次权重衰减：** 越早的轮次权重越低，确保话题切换时及时脱钩。

### 2.3 Layer 3 — LLM DAG Planner & 4 Production Observability Metrics | 第三层（大模型兜底层）：严禁自由文本与四大监控指标

- **Red line in L3:** **Never let the LLM return free-form prose for backend routing.** Require structured Function Calling / MCP output, or ask the LLM to emit a **JSON DAG** (`fetch_bills → filter_max → categorize → export_pdf`) that the deterministic backend executes.  
  **L3 红线：严禁让大模型输出自由文本供后端解析。** 必须走 Function Calling / MCP Schema，或让大模型只输出**结构化任务 DAG**，生成完毕立刻交由后端确定性执行。
- **4 Funnel Observability Metrics (四大漏斗监控指标):** **(1) Layer traffic distribution** (alert immediately if L3 share spikes above 10%—an upstream rule/model gap opened), **(2) Per-layer P95/P99 latency**, **(3) Average tokens/cost per request**, **(4) Daily drift sampling** to promote new recurring patterns from L3 up to L2/L1.  
  **四大监控指标：** ① **各层流量占比**（若 L3 占比突增超 10%，说明上层漏斗破洞，立即告警）、② **分层 P95/P99 时延**、③ **单请求均摊 Token 成本**、④ **每日语料漂移抽检**（将高频长尾反哺回 L2/L1）。

---

## 3. Runnable Example: Multi-Intent Sigmoid Calibrator & 3-Layer Intent Funnel | 可运行示例：多意图阈值标定与三层意图漏斗

```bash
python3 intent_funnel_engine.py
```

```python
# intent_funnel_engine.py
import math
import re
from dataclasses import dataclass, field


# ---------------- 1. Multi-Intent Sigmoid + Focal Loss + PR Threshold Calibration ----------------
def sigmoid(z: float) -> float:
    return 1.0 / (1.0 + math.exp(-z))


def focal_bce_loss(logit: float, target: int, *, gamma: float = 2.0) -> float:
    """Focal binary cross-entropy: down-weights easy examples by (1 - p_t)^gamma."""
    p = sigmoid(logit)
    p_t = p if target == 1 else (1.0 - p)
    return -((1.0 - p_t) ** gamma) * math.log(max(p_t, 1e-12))


def calibrate_threshold(scores_and_labels: list[tuple[float, int]]) -> float:
    """Pick threshold tau in [0.2, 0.85] that maximizes F1 on a validation fold."""
    best_tau, best_f1 = 0.5, -1.0
    for step in range(20, 86, 5):
        tau = step / 100.0
        tp = sum(1 for s, y in scores_and_labels if s >= tau and y == 1)
        fp = sum(1 for s, y in scores_and_labels if s >= tau and y == 0)
        fn = sum(1 for s, y in scores_and_labels if s < tau and y == 1)
        f1 = (2 * tp) / max(1, 2 * tp + fp + fn)
        if f1 > best_f1:
            best_f1, best_tau = f1, tau
    return best_tau


# ---------------- 2. Industrial 3-Layer Intent Funnel (Rule -> DST+Small -> LLM DAG) ----------------
@dataclass
class DialogueState:
    active_intent: str | None = None
    slots: dict[str, str] = field(default_factory=dict)
    last_system_act: str | None = None
    last_active_ts: float = 0.0

    def reset(self) -> None:
        self.active_intent = None
        self.slots.clear()
        self.last_system_act = None


class ThreeLayerIntentFunnel:
    EXIT_PHRASES = {"never mind", "cancel that", "算了", "还是算了吧", "重新开始"}
    L1_EXACT_RULES = {
        "transfer to human": "route_human_agent",
        "转人工": "route_human_agent",
        "查余额": "query_balance",
        "check balance": "query_balance",
    }
    ORDER_RE = re.compile(r"\b(ORD-\d+)\b")

    def __init__(self, idle_ttl_sec: float = 900.0):
        self.idle_ttl_sec = idle_ttl_sec
        self.stats = {"L1_rule": 0, "L2_context": 0, "L3_llm_dag": 0}

    def route(self, text: str, state: DialogueState, *, now_ts: float) -> dict:
        clean = text.strip().lower()

        # Freshness valve 1: idle timeout clears stale slots
        if state.last_active_ts and (now_ts - state.last_active_ts > self.idle_ttl_sec):
            state.reset()
        state.last_active_ts = now_ts

        # Slot extraction regex (runs in <1 ms alongside L1)
        m = self.ORDER_RE.search(text)
        if m:
            state.slots["order_id"] = m.group(1)

        # L1: In-memory unambiguous command rules (<1 ms)
        if clean in self.L1_EXACT_RULES:
            self.stats["L1_rule"] += 1
            intent = self.L1_EXACT_RULES[clean]
            state.active_intent = intent
            return {"layer": "L1_rule", "intent": intent, "slots": dict(state.slots), "latency_ms": 0.4}

        # L2: Stateful DST + ellipsis/coreference resolution (~50 ms)
        if clean in self.EXIT_PHRASES:
            self.stats["L2_context"] += 1
            aborted = state.active_intent
            state.reset()
            return {"layer": "L2_context", "intent": f"abort:{aborted or 'none'}", "slots": {}, "latency_ms": 12.0}

        if ("price match" in clean or "价保" in clean or "refund" in clean) and "order_id" in state.slots:
            self.stats["L2_context"] += 1
            intent = "apply_price_match" if ("price" in clean or "价保" in clean) else "apply_refund"
            state.active_intent = intent
            return {"layer": "L2_context", "intent": intent, "slots": dict(state.slots), "latency_ms": 45.0}

        # L3: Complex multi-intent / cross-domain -> LLM emits structured DAG (~800 ms)
        self.stats["L3_llm_dag"] += 1
        dag = [
            {"step": 1, "tool": "search_flights", "args": {"city": "Shanghai"}},
            {"step": 2, "tool": "search_hotels", "args": {"near": "venue", "depends_on": 1}},
        ]
        return {"layer": "L3_llm_dag", "intent": "composite_plan", "dag": dag, "latency_ms": 820.0}


def main() -> None:
    # 1. Sigmoid decouples co-occurring intents that Softmax crushes; Focal Loss down-weights easy negatives
    logits = [2.2, 2.0, -3.0]                      # flight (true), hotel (true), refund (false)
    exp_sum = sum(math.exp(z) for z in logits)
    softmax_probs = [math.exp(z) / exp_sum for z in logits]
    sigmoid_probs = [sigmoid(z) for z in logits]
    assert max(softmax_probs) < 0.55               # Softmax splits mass (~0.54 vs ~0.44), hiding co-occurrence!
    assert sigmoid_probs[0] > 0.85 and sigmoid_probs[1] > 0.85 and sigmoid_probs[2] < 0.06
    easy_neg_focal = focal_bce_loss(-4.0, 0, gamma=2.0)
    hard_pos_focal = focal_bce_loss(-1.5, 1, gamma=2.0)
    assert hard_pos_focal / easy_neg_focal > 1000  # Focal loss focuses gradient overwhelmingly on hard examples
    tau = calibrate_threshold([(0.82, 1), (0.76, 1), (0.71, 1), (0.62, 0), (0.40, 0)])
    assert 0.65 <= tau <= 0.75
    print(f"1. Multi-intent Sigmoid={ [round(p, 2) for p in sigmoid_probs] } vs Softmax={ [round(p, 2) for p in softmax_probs] }; calibrated tau={tau}")

    # 2. 3-Layer Funnel: L1 exact hit, L2 coreference + ellipsis abort, TTL expiry, and L3 DAG fallback
    funnel = ThreeLayerIntentFunnel(idle_ttl_sec=900.0)
    st = DialogueState()

    r1 = funnel.route("查余额", st, now_ts=100.0)
    assert r1["layer"] == "L1_rule" and r1["intent"] == "query_balance"

    # Multi-turn coreference: turn 1 mentions ORD-98124, turn 2 asks "那个能价保吗"
    funnel.route("Check order ORD-98124", st, now_ts=200.0)
    r2 = funnel.route("那个能价保吗", st, now_ts=210.0)
    assert r2["layer"] == "L2_context" and r2["intent"] == "apply_price_match" and r2["slots"]["order_id"] == "ORD-98124"

    # Semantic ellipsis: user says "还是算了吧" -> aborts active intent and clears slots
    r3 = funnel.route("还是算了吧", st, now_ts=220.0)
    assert r3["layer"] == "L2_context" and r3["intent"] == "abort:apply_price_match" and st.slots == {}

    # Composite long-tail query falls through to L3 structured DAG
    r4 = funnel.route("Book tomorrow's flight to Shanghai and a hotel near the venue", st, now_ts=230.0)
    assert r4["layer"] == "L3_llm_dag" and len(r4["dag"]) == 2
    print("2. 3-Layer Funnel stats:", funnel.stats, "| L2 resolved coreference & '还是算了吧' abort")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"When a user says 'Check tomorrow's flight to Shanghai and book a nearby hotel', why does a traditional single-label classifier fail, and why can't you just send all traffic to an LLM?"**  
   **“当用户说‘查明天去上海的航班并订附近酒店’时，为什么传统单标签分类会漏掉一半？为什么不能干脆把所有请求都交给大模型？”**  
   *Hint: `softmax` forces class probabilities to sum to 1, so two co-occurring intents suppress each other; replacing `softmax` with independent `sigmoid` heads + `BCE/Focal Loss` + per-class PR-calibrated thresholds $\tau_i$ solves multi-label classification in ~20 ms. Sending 100% of traffic to an LLM causes P99 latency spikes and GPU queue collapse at peak QPS—use the 3-layer funnel so only the ~5% complex long tail hits the LLM.*  
   *提示：`softmax` 强制概率和为 1，两个共现意图会互相挤压；改用独立 `sigmoid` 输出头 + `BCE/Focal Loss` + 按类别 PR 曲线标定动态阈值 $\tau_i$，可在几十毫秒内完成多意图识别。若把 100% 流量全送大模型，早晚高峰必触发显存排队与超时重试雪崩，必须用三层漏斗把大模型控制在约 5% 的长尾流量。*
2. **"In the L1 rule layer, engineers keep adding regex patches until 500 rules conflict with each other. How do you govern a rule engine in production?"**  
   **“在 L1 规则层，工程师每次遇到漏判就加一条正则，半年后 500 条规则互相覆盖冲突。生产上怎么治理？”**  
   *Hint: treat rules as code with a 3-stage lifecycle—(1) **Admission gate**: only high-frequency, zero-ambiguity intents qualify; (2) **CI conflict regression**: every new rule runs against the full golden corpus in CI and is blocked if it collides with existing labels; (3) **Periodic pruning**: demote low-hit or multi-match rules down to the L2 context layer.*  
   *提示：把规则当核心代码做三步生命周期管理——① **准入控制**：只收高频且零歧义指令；② **CI 冲突回归**：新规则合并前自动跑全量回归语料，一旦与既有标签产生交集冲突立即拦截；③ **定期清退**：将低频或多次误碰的规则剔除并下沉给 L2 上下文层。*
3. **"How do you prevent an old slot in Dialogue State Tracking (DST)—like yesterday's refund order ID—from polluting today's billing query?"**  
   **“在对话状态跟踪（DST）中，怎么防止昨天的售后订单槽位污染今天的新查询？”**  
   *Hint: three freshness valves—(1) **Explicit exit reset** (phrases like 'never mind' / 'start over' immediately wipe active slots); (2) **Idle TTL expiration** (e.g., 15 minutes of silence expires the working state); (3) **Turn-decay + topic-switch classification** before merging slots.*  
   *提示：三道状态保鲜阀——① **显式退出重置**（识别到“算了/不办了”立即清空槽位）；② **空闲超时释放**（如 15 分钟无交互自动过期）；③ **轮次衰减与话题切换判定**（判定为新话题时先清旧槽再填新槽）。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain why multi-intent classification requires `Sigmoid + BCE/Focal Loss + per-class PR thresholds` instead of `Softmax + argmax`.  
      我能讲清多意图分类为何必须用 `Sigmoid + BCE/Focal Loss + 按类 PR 阈值` 替代 `Softmax + argmax`。
- [ ] I can draw the 3-layer industrial intent funnel (`Rule ~60% → DST+Small Model ~35% → LLM DAG ~5%`) and state the latency/cost trade-off of each layer.  
      我能画出工业级三层意图漏斗，并说出每层的流量占比、延迟量级与降级条件。
- [ ] I can state the 3 governance rules against regex rot and the 3 freshness valves against dirty DST state.  
      我能说出防规则库膨胀的三步法与防 DST 脏状态污染的三道阀门。
- [ ] I ran `intent_funnel_engine.py` and verified both `Sigmoid` calibration and 3-layer routing.  
      我已运行 `intent_funnel_engine.py` 并验证多意图阈值标定与三层漏斗分流。

## 📚 References | 参考资料

1. Lin et al. — *Focal Loss for Dense Object Detection* (class-imbalance focal weighting). <https://arxiv.org/abs/1708.02002>  
   Focal Loss 原始论文（解决极度类别不平衡与难样本聚焦）。
2. LangGraph — *StateGraph conditional routing & Dialogue State Tracking patterns*. <https://docs.langchain.com/oss/python/langgraph/workflows-agents>  
   LangGraph 条件路由与状态管理文档。
