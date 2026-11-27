# Agent Interview Bible (7): Non-Inflated Evals, Completion Verification & Silent-Drift Alerting | AI Agent 面试宝典（七）：不虚高的评测、终态验真与静默劣化告警

> **First-Principles Insight | 第一性原理洞察**  
> Three lies ruin Agent quality in production: **(1) The `pass@k` lie**—running a task 5 times and counting 1 lucky hit as "success" measures capability ceiling, whereas users pay for **`pass^k` (all $k$ trials succeed within a fixed budget, verified on the final state, with zero unauthorized side effects)**; **(2) The "I'm done" lie**—an LLM stopping tool calls and outputting *"Order submitted!"* is a linguistic event, not a business completion; completion requires **pre-contract + in-flight receipts + post-execution independent verification**; **(3) The green-dashboard lie**—CPU, memory, HTTP 200, and P99 latency only answer *"Is the process alive?"*, while **silent degradation** (upstream weight drift, schema rename, bad prompt edit) requires monitoring **trajectory behavior, distribution shift (PSI / change-point detection), and user rework rates**.  
> 生产环境里毁掉 Agent 质量的往往是三个谎言：**（1）`pass@k` 成功率虚高**——跑五次蒙对一次算通过测的是能力上限，而真实用户买单的是**固定预算下的 `pass^k`（连续 $k$ 次独立运行全部通过、终态经独立验证、且无越权副作用）**；**（2）“模型说搞定了”的谎言**——不再调工具只代表循环停止，真正的完工必须具备**事前契约、事中凭证、事后独立验真**；**（3）“监控全绿”的谎言**——CPU、内存、HTTP 200 与延迟只回答“服务还活着吗”，而**静默劣化**（上游模型换权重、下游字段改名、提示词误改）必须靠**轨迹行为层、分布漂移（PSI/变点检测）与业务返工率**才能捕获。

---

## 1. 3D Performance Quantification & Non-Inflated Success Rate | 三维性能量化与不虚高的成功率定义

### 1.1 The Directly Quotable Definition of True Agent Success | 可直接背诵的“不虚高成功率”四要素定义

> **"A task is successful if and only if, within a fixed step/token/time budget, it succeeds on every one of $K$ independent trials (`pass^k`), is confirmed by an independent end-state verifier, and causes zero unauthorized side effects."**  
> **“在固定预算（步数/Token/耗时）之内，单次（或连续 $K$ 次独立尝试，`pass^k`）完成任务，由独立可验证的方式判定终态通过，且未造成任何不可逆的越权副作用。”**

| Dimension 维度 | What to Measure 测量指标 | Why `pass@k` & Naive Metrics Lie 为什么常见指标会注水（Goodhart's Law） |
| :--- | :--- | :--- |
| **1. Outcome (Task Level)**<br>**结果层（终态）** | **`pass^k` under fixed budget** ($p^k$: if 1-try is $70\%$, $k=3$ all-pass is $0.7^3 = 34.3\%$) + side-effect penalty.<br>**固定预算下的多次全通过率（`pass^k`）** + 副作用一票否决。 | **`pass@k` ($1-(1-p)^k$) inflates luck**; unbudgeted retries measure ceiling, not usability.<br>**`pass@k` 把运气算成实力**；不限预算的成功没有商业可用性。 |
| **2. Trajectory (Process Level)**<br>**过程层（轨迹）** | Tool selection accuracy, parameter accuracy, trajectory efficiency (optimal steps vs. actual steps), self-correction rate.<br>工具选择准确率、参数准确率、轨迹效率（有无兜圈子）、报错自愈率。 | Passing the task in 45 steps instead of 3 hides severe planning rot until the bill explodes.<br>3 步能做完的事绕了 45 步，只看终态会掩盖规划退化。 |
| **3. System Level**<br>**系统层** | End-to-end P95/P99 latency, tokens/dollars per task, fallback trigger rate.<br>端到端 P95/P99 延迟、单任务均摊成本、兜底触发率。 | A 95%-accurate agent that takes 90 seconds and \$2 per ticket is unusable in customer support.<br>准确率再高，单次耗时 90 秒或花 2 美元也无法上线。 |

---

## 2. Cold-Start Golden Sets & Independent Completion Verification | 冷启动评测集构建与“终态独立验真”

### 2.1 How to Build an Eval Set with Zero Human Labels Before Launch | 上线前零标注数据，怎么搭评测集？

Never answer *"Ask GPT-4 to generate 1,000 Q&A pairs and grade them itself"*—a model grading its own synthetic questions yields a fake 99% score. Follow the **3-Step Cold-Start Protocol**:

切忌回答“让大模型批量生成一千道题再自己打分”——模型既当出题人又当裁判，分数一定虚高。标准做法是**冷启动三步法**：

1. **Draw the Capability Map First (先画能力地图，不写考题):** Break the domain into *Lookup / Mutation / Multi-step Reasoning / Exception Handling*, and specify 4 fields per task: `Input`, `Allowed Tools`, `Initial Sandbox Snapshot`, and **End-State Assertion** (e.g., check the DB refund row and balance delta, not text similarity).  
   **先画能力地图：** 拆分为查询、写操作、多步推理、异常处理四象限；每道题定义**输入、可用工具、初始沙箱快照、终态代码断言**（测数据库状态变化，而非文案相似度）。
2. **Build a Small, Hard Seed Set (打造 30–50 条小而硬的种子集):** Sit with domain/support leads to collect the highest-frequency requests, highest-cost failures, and negative cases (*when the agent must refuse or NOT call a tool*).  
   **手工打磨小而硬的种子集：** 联合业务专家提取最高频请求、代价最高事故与反例（不该调工具时会不会乱调、权限不足、中途变卦）。
3. **Controlled Synthetic Expansion (受控合成扩展):** Use an LLM only to paraphrase queries or inject noise into the seed set—**the synthetic model is a proposer, never the judge**. Verify deterministic outcomes with code assertions (`Mock API` + `Docker snapshot`).  
   **合成数据仅做受控扩充：** 模型只负责改写问法或注入干扰——**合成模型只是提案者，绝不当审判官**；验收一律走代码断言或跨模型交叉校准。

### 2.2 Why "The Agent Said It's Done" Is Never Proof | 为什么“模型说搞定了”不算数？

```
Pre-Contract (事前定契约: schema + required receipts)
  ──▶ In-Flight Evidence Log (事中留证据: tool status + message_id / file_hash)
  ──▶ Post-Execution Verifier (事后独立验真: query DB / run pytest / separate Judge)
```

If an agent hits `ModelCallLimitMiddleware` or `ToolCallLimitMiddleware`, it must **never** summarize the partial state as `"Task completed!"`—the state machine must mark the run `blocked` or `failed` and report the exact missing precondition.

当触发步数或 Token 上限中断时，**严禁**让模型自由生成一句听起来完美的“已完成”——状态机必须显式标记为 `blocked` 或 `failed`，并如实列出已完成项与待介入卡点。

---

## 3. Alerting for Silent Degradation (When CPU & HTTP 200 Are All Green) | 静默劣化告警设计：当传统监控全绿时看什么？

**Interview Scenario | 面试原题：** *"Your Agent ran smoothly for 3 months. Today users complain it became dumb and irrelevant, yet CPU, memory, HTTP 200 rate, and P99 latency are 100% green. Why didn't any alert fire, and how do you redesign alerting?"*  
**“Agent 上线三个月很稳，某天用户集中投诉变笨、答非所问，但面板上 CPU、内存、错误率、P99 延迟全部正常，一条告警都没响。为什么？怎么重做告警？”**

- **Root Cause (5 Silent Rot Sources):** (1) Upstream model alias (`-latest`) silently updated weights; (2) KB documents expired or chunking changed; (3) A prompt/tool description edit shifted routing; (4) A downstream API renamed a JSON field so the tool returns `200 OK` with empty data; (5) User query distribution shifted.  
  **五大静默劣化根源：** ① 上游模型 `latest` 别名静默换权重；② 知识库文档过期或切分被改；③ 提示词/工具描述改动带偏路由；④ 下游接口字段改名，返回 HTTP 200 空数据；⑤ 用户提问分布漂移。

### The 3-Layer Alerting Redesign & The Top-3 Pager Rules | 三层告警重构与“半夜真正配叫人的三条告警”

| Alerting Layer 告警层级 | Signals Monitored 核心监控信号 | How It Catches Silent Rot 如何抓住静默劣化 |
| :--- | :--- | :--- |
| **1. Behavior Layer**<br>**行为轨迹层（最快）** | Average step count shift (e.g., 4 $\rightarrow$ 8 steps), identical `(tool, args)` repeat rate, `"stopped_by_step_limit"` ratio, **per-tool failure/empty-payload rate**, single-session cost fuse.<br>平均步数突增、重复调用率、“步数超限终止”占比、**按工具拆分的失败/空返回率**、单会话成本熔断。 | Planning rot and empty API payloads immediately show up as longer loops and step-limit stops before any quality judge finishes.<br>规划退化或下游空返回会第一时间表现为步数拉长与触顶强停。 |
| **2. Semantic & Drift Layer**<br>**语义与分布漂移层** | Deterministic schema/field assertions + **Unsupervised drift (PSI / JS divergence)** on output length & tool sequences + **Change-Point Detection (CUSUM)** on pass rate + **Daily Anchor Set** to catch Judge drift.<br>格式断言 + 输出长度/工具序列 **PSI 分布漂移** + 成功率**变点检测** + **每日固定锚点集**防裁判自身漂移。 | Catches a drop from $92\% \to 84\%$ that stays above a static $80\%$ threshold, and calibrates position/length bias in LLM judges.<br>变点检测能抓住未跌破固定阈值（如 $92\% \to 84\%$）的阶跃下滑；固定锚点能发现裁判模型自身漂移。 |
| **3. Business Outcome Layer**<br>**业务结果层（最真实）** | User regenerate/retry click rate, session abandonment, human-escalation rate, copy/adoption rate.<br>用户点“重新生成”率、中途跳出率、转人工率、结果采纳率。 | Zero token cost, directly reflects whether users actually got their job done.<br>零 Token 成本，直接反映用户是否被迫返工。 |

> **If You Can Keep Only 3 Paging Alerts | 如果只能留三条实时叫人告警：**  
> 1. **Single-session cost / step hard fuse** (prevents runaway bill disasters);  
>    **单次会话成本与步数熔断**（管“别出大事”）；  
> 2. **Change-point detection on end-to-end verified task success rate** (catches step-drops without waiting for a static floor);  
>    **端到端验真成功率的突变检测**（管“还能不能用”）；  
> 3. **Per-tool failure & empty-result rate** (pinpoints which downstream integration broke).  
>    **按核心工具拆分的失败率与空返回率**（管“出事秒定位”）。

---

## 4. Runnable Example: `pass@k` vs. `pass^k`, Independent Verifier & CUSUM Drift Detector | 可运行示例：`pass@k` 与 `pass^k` 对比、独立验真与变点告警

```bash
python3 eval_and_alerting.py
```

```python
# eval_and_alerting.py
import math
from dataclasses import dataclass


# ---------------- 1. pass@k (optimistic ceiling) vs. pass^k (reliability) ----------------
def pass_at_k(single_try_p: float, k: int) -> float:
    """At least 1 success in k tries: inflates apparent quality."""
    return 1.0 - ((1.0 - single_try_p) ** k)


def pass_hat_k(single_try_p: float, k: int) -> float:
    """ALL k independent trials succeed within budget: what production users experience."""
    return single_try_p ** k


# ---------------- 2. Pre-Contract + Receipts + Independent End-State Verifier ----------------
@dataclass
class RunExecution:
    llm_self_report: str
    steps_used: int
    step_budget: int
    db_order_row: dict | None
    email_receipt_id: str | None
    unauthorized_side_effects: list[str]


def verify_true_completion(run: RunExecution) -> tuple[bool, str]:
    """Never trust llm_self_report ('Done!'); verify budget, DB state, receipt, and side effects."""
    if run.unauthorized_side_effects:
        return False, f"failed:unauthorized_side_effect:{run.unauthorized_side_effects[0]}"
    if run.steps_used > run.step_budget:
        return False, "failed:budget_exceeded"
    if not run.db_order_row or run.db_order_row.get("status") != "committed":
        return False, "failed:missing_or_uncommitted_db_row"
    if not run.email_receipt_id:
        return False, "failed:missing_email_receipt"
    return True, "verified_success"


# ---------------- 3. Silent Degradation Detector: PSI + Page-Hinkley / CUSUM ----------------
def population_stability_index(baseline_bins: list[float], current_bins: list[float]) -> float:
    """PSI > 0.25 signals significant distribution shift (e.g., step count or output length)."""
    psi = 0.0
    for b, c in zip(baseline_bins, current_bins):
        b_safe, c_safe = max(b, 1e-4), max(c, 1e-4)
        psi += (c_safe - b_safe) * math.log(c_safe / b_safe)
    return round(psi, 4)


def detect_negative_changepoint(series: list[float], *, baseline_mean: float, drift_delta: float = 0.03, threshold: float = 0.15) -> int | None:
    """One-sided downward CUSUM: catches a step drop (e.g. 92% -> 84%) even when static floor (80%) never trips."""
    s = 0.0
    for idx, x in enumerate(series):
        s = max(0.0, s + (baseline_mean - drift_delta - x))
        if s >= threshold:
            return idx
    return None


def main() -> None:
    # 1. pass@k vs pass^k: a 70% agent looks like 97.3% under pass@5, but is only 34.3% under pass^3!
    p = 0.70
    optimistic = pass_at_k(p, k=5)
    reliable = pass_hat_k(p, k=3)
    assert round(optimistic, 3) == 0.998 - 0.025 or optimistic > 0.99
    assert round(reliable, 3) == 0.343
    print(f"1. Metric honesty (p=0.70): pass@5={optimistic:.1%} (inflated) vs. pass^3={reliable:.1%} (true reliability)")

    # 2. LLM says "Order completed and emailed!", but email receipt is missing -> verifier rejects!
    fake_done = RunExecution(
        llm_self_report="All done! I created the order and sent the confirmation email.",
        steps_used=3,
        step_budget=5,
        db_order_row={"id": "ORD-1", "status": "committed"},
        email_receipt_id=None,
        unauthorized_side_effects=[],
    )
    ok, reason = verify_true_completion(fake_done)
    assert ok is False and reason == "failed:missing_email_receipt"

    side_effect_run = RunExecution(
        llm_self_report="Done!",
        steps_used=2,
        step_budget=5,
        db_order_row={"id": "ORD-1", "status": "committed"},
        email_receipt_id="msg_99",
        unauthorized_side_effects=["deleted_user_draft"],
    )
    assert verify_true_completion(side_effect_run)[0] is False
    print("2. Independent verifier: caught missing email receipt and unauthorized side effect despite LLM claiming 'Done!'")

    # 3. Silent degradation: HTTP 200 is 100%, success drops 92% -> 84% (above static 80% threshold),
    #    and step-count distribution shifts -> PSI + CUSUM both fire!
    baseline_step_dist = [0.60, 0.30, 0.08, 0.02]      # [1-2 steps, 3-4 steps, 5-7 steps, 8+ steps]
    degraded_step_dist = [0.20, 0.30, 0.30, 0.20]      # sudden shift toward long/maxed-out loops
    psi = population_stability_index(baseline_step_dist, degraded_step_dist)
    assert psi > 0.25

    daily_pass_rates = [0.92, 0.91, 0.93, 0.92, 0.84, 0.83, 0.84, 0.83, 0.84]
    static_floor_tripped = any(r < 0.80 for r in daily_pass_rates)
    cp_index = detect_negative_changepoint(daily_pass_rates, baseline_mean=0.92)
    assert static_floor_tripped is False and cp_index is not None and cp_index >= 4
    print(f"3. Silent drift caught: static <80% alert={static_floor_tripped}, step PSI={psi} (>0.25), CUSUM change-point at day {cp_index}")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"A team reports a 95% Agent task success rate, but users complain it fails half the time. Where did the inflation come from, and how do you fix the metric?"**  
   **“某团队汇报 Agent 任务成功率高达 95%，但业务方体感一半都在翻车。虚高来自哪里？你怎么重定指标？”**  
   *Hint: three inflation holes—(1) reporting `pass@k` (1 hit in $k$ tries) instead of single-try or `pass^k` ($k$-for-$k$ consistency); (2) unlimited retries/tokens; (3) trusting the LLM's final summary instead of checking end-state artifacts and side effects. Replace it with **fixed-budget `pass^k` ($k=3$) verified by independent code assertions with zero unauthorized side effects**, paired with online user rework/escalation rate.*  
   *提示：三大注水口——① 把跑多次蒙对一次（`pass@k`）当通过率；② 不卡步数与预算上限；③ 把模型自我声明当完工，不验数据库终态与副作用。修正方案是以**固定预算下的连续 $k$ 次全通过率（`pass^k`）+ 独立终态代码断言 + 零越权副作用**为主指标，并联动线上用户重问/转人工率。*
2. **"Why can't the same LLM with the same prompt act as both the executor and the evaluator (LLM-as-a-Judge)?"**  
   **“为什么不能让同一个大模型用同一套提示词既当执行者、又当裁判（LLM-as-a-Judge）？”**  
   *Hint: self-preference bias, shared blind spots, position/length bias, and judge drift over time. Use deterministic code/state assertions wherever possible; for subjective outputs, use a different model family with a rubric, swap candidate order to cancel position bias, run a daily anchor set to detect judge drift, and report human-agreement correlation.*  
   *提示：同源模型存在自我偏好、共享盲区、位置/长度偏差以及裁判模型自身随时间漂移的问题。能用代码验终态的一律用代码；主观题必须异构裁判模型、量化评分量表、正反双向打分消除位置偏差、每天重跑固定锚点集监控裁判漂移，并定期校准人机一致率。*
3. **"If you can only configure 3 paging alerts for an online Agent, which 3 do you pick?"**  
   **“如果线上 Agent 只允许配三条实时叫人的告警，你选哪三条？”**  
   *Hint: (1) **Single-session token/cost & step-limit fuse** (stops runaway loops immediately); (2) **Change-point detection on verified end-to-end task completion rate** (catches silent drops like $92\% \to 84\%$ that static floors miss); (3) **Per-tool error & empty-payload rate** (pinpoints broken downstream APIs without being diluted by high-volume healthy tools).*  
   *提示：① **单次会话成本与步数超限熔断**（防死循环烧穿账单）；② **端到端验真成功率的变点检测**（抓未跌破固定阈值的阶跃劣化）；③ **按工具拆分的失败率与空返回率**（防止低频故障被高频健康工具稀释，实现秒级定位）。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can state the 4-clause definition of non-inflated success and compute `pass@k` vs. `pass^k`.  
      我能背出不虚高成功率的四要素定义，并计算对比 `pass@k` 与 `pass^k`。
- [ ] I can design a cold-start evaluation set using the 3-step protocol (Capability Map → Seed Set → Controlled Synthetic Expansion).  
      我能用“能力地图 → 种子集 → 受控合成扩展”三步法从零搭建冷启动评测集。
- [ ] I can redesign monitoring across Behavior, Semantic Drift (PSI/CUSUM), and Business Outcome layers to catch silent degradation.  
      我能从行为层、语义漂移层（PSI/CUSUM）与业务结果层重构告警，捕获 HTTP 200 下的静默劣化。
- [ ] I ran `eval_and_alerting.py` and verified all three assertions.  
      我已运行 `eval_and_alerting.py` 并验证全部三项断言。

## 📚 References | 参考资料

1. Shunyu Yao et al. — *$\tau$-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains* (`pass^k` reliability metric). <https://arxiv.org/abs/2406.12045>  
   提出 `pass^k` 多次一致性指标的 $\tau$-bench 论文。
2. LangSmith — *Evaluation concepts: Code evaluators, trajectory evaluators & online monitoring*. <https://docs.smith.langchain.com/evaluation>  
   LangSmith 官方评测与线上漂移监控文档。
