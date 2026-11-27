# Frontier Models Benchmark & Selection Strategy | 前沿大模型深度对比与选型策略（通用 vs 领域专家）

> **First-Principles Insight | 第一性原理洞察**  
> Competition among frontier models has moved from raw parameter count to three directions: **RL-trained reasoning** (DeepSeek-R1, OpenAI o-series), **agentic tool use and coding** (Claude, GPT-5), and **native multimodality with very long context** (Gemini). Choosing a model in production is a trade-off between **capability, latency, cost, and data sovereignty**.  
> 前沿大模型的竞争已从比拼参数规模，转向三个方向：**强化学习训练的推理能力**（DeepSeek-R1、OpenAI o 系列）、**智能体工具调用与编程能力**（Claude、GPT-5），以及**原生多模态与超长上下文**（Gemini）。生产环境的模型选型，本质是在**能力、延迟、成本与数据主权**之间做权衡。

> **Freshness note | 时效说明**  
> Model versions change every few months. This page focuses on durable selection principles; always check each vendor's current model list and pricing before deciding.  
> 模型版本每隔几个月就会更新。本页重点讲长期有效的选型原则；做决策前请务必核对各厂商当前的模型列表与价格。

---

## 1. The Model Landscape | 主流大模型全景

| Family | Representative Models | Core Strength | Best Fit | Open Weights |
| :--- | :--- | :--- | :--- | :---: |
| **DeepSeek** | DeepSeek-V3.x, DeepSeek-R1 | MoE + MLA + large-scale RL; strong math and reasoning at low cost.<br>MoE + MLA + 大规模强化学习，低成本下数学与推理能力突出。 | High-volume agents, Chinese NLP, private deployment.<br>大规模 Agent、中文场景、私有化部署。 | ✅ |
| **Claude** (Anthropic) | Sonnet / Opus 4.x series | Reliable instruction following, tool use, and large-codebase editing.<br>指令遵循、工具调用与大型代码库修改非常稳定。 | Software engineering agents, multi-step tool workflows, technical writing.<br>软件工程 Agent、多步工具流程、技术写作。 | ❌ |
| **GPT / o-series** (OpenAI) | GPT-5, GPT-4o, o3 | Broad general capability, native multimodality, strong reasoning variants.<br>综合能力强，原生多模态，并有专门的推理模型。 | General assistants, complex reasoning, real-time voice and vision.<br>通用助手、复杂推理、实时语音与视觉交互。 | ❌ |
| **Gemini** (Google) | Gemini 2.5 / 3 Pro, Flash | Native multimodality and context windows of 1M tokens or more.<br>原生多模态，上下文窗口达百万 Token 以上。 | Multi-document synthesis, video/audio analysis, low-cost routing with Flash.<br>多文档综合分析、音视频理解、用 Flash 做低成本路由。 | ❌ |
| **Qwen** (Alibaba) | Qwen3 (0.6B–235B MoE), QwQ, Qwen3-Embedding | Full open-weight lineup, strong Chinese and coding ability, plus embedding and rerank models.<br>开源型号齐全，中文与编程能力强，并提供向量与重排模型。 | Private deployment, QLoRA fine-tuning, hybrid cloud–edge routing.<br>私有化部署、QLoRA 微调、端云混合路由。 | ✅ (most) |
| **Other domestic models** | Doubao, Kimi, GLM, Hunyuan, ERNIE, PanGu | Ecosystem integration, long Chinese documents, adaptation to domestic chips.<br>生态集成、中文长文档处理、国产芯片适配。 | Consumer apps, enterprise IM bots, domestic compliance scenarios.<br>消费级应用、企业 IM 机器人、国产化合规场景。 | Partial |

---

## 2. Reasoning Benchmarks vs. Agentic Benchmarks | 推理基准与智能体基准

A common mistake is treating math-competition scores as a proxy for production agent reliability. The two groups of benchmarks measure different skills.

常见误区是把数学竞赛分数等同于生产级 Agent 的可靠性。这两类基准测的是完全不同的能力。

| Benchmark | What It Measures | Reported Leaders |
| :--- | :--- | :--- |
| **AIME / HMMT 2025** | Competition math, single attempt.<br>竞赛数学，一次作答正确率。 | DeepSeek-V3.2-Speciale (96.0 / 99.2), Gemini 3 Pro, GPT-5 High |
| **HLE** (Humanity's Last Exam) | Very hard multi-discipline questions.<br>跨学科极限难题。 | Gemini 3 Pro (37.7) |
| **Codeforces** | Algorithm-contest rating.<br>算法竞赛评分。 | Gemini 3 Pro (2708), DeepSeek-V3.2-Speciale (2701) |
| **SWE-bench Verified** | Fixing real GitHub issues in real repositories.<br>修复真实仓库中的 GitHub Issue。 | Claude Sonnet 4.5 (77.2), Gemini 3 Pro (76.2), GPT-5 High (74.9) |
| **Terminal-Bench 2.0** | Multi-step work in a Linux shell.<br>在 Linux 终端中完成多步操作。 | Gemini 3 Pro (54.2), DeepSeek-V3.2-Thinking (46.4) |
| **τ²-Bench** | Tool use in interactive environments.<br>交互环境中的工具调用与规划。 | Gemini 3 Pro (85.4), Claude Sonnet 4.5 (84.7) |
| **Tool Decathlon** | Using many different APIs correctly.<br>正确使用多种不同 API。 | Claude Sonnet 4.5 (38.6), Gemini 3 Pro (36.4) |

*Source: comparison chart published with the DeepSeek-V3.2 technical report (late 2025). Scores differ across evaluation setups—check the original report before quoting them.*  
*数据来源：DeepSeek-V3.2 技术报告（2025 年底）附带的对比图。不同评测设置下分数会有差异，引用前请核对原始报告。*

**What this tells us | 这些数据说明了什么**

1. **Algorithm contests are not software engineering.** A model can lead on Codeforces yet trail on SWE-bench and tool benchmarks, because real engineering needs schema adherence, multi-file edits, and reacting to environment feedback.  
   **算法竞赛不等于软件工程。** 一个模型可能在 Codeforces 上领先，却在 SWE-bench 和工具类基准上落后，因为真实工程需要严格遵守格式、跨文件修改，并能根据环境反馈调整。
2. **Shell and environment tasks reward explicit planning.** Models with visible reasoning tend to avoid destructive command sequences.  
   **终端与环境类任务更看重显式规划。** 具备可见推理过程的模型更不容易执行破坏性的命令序列。
3. **Never rely on a single leaderboard.** Evaluate candidates on your own task set, measuring tool-selection accuracy, schema validity, latency, and cost.  
   **不要只看一张排行榜。** 用你自己的业务评测集去测候选模型，衡量工具选择准确率、格式合法率、延迟与成本。

---

## 3. Fast Instruct Models vs. Reasoning Models | 快速指令模型与推理模型

Even models built on the same base (for example `Qwen3-8B` and `DeepSeek-R1-0528-Qwen3-8B`, or `deepseek-chat` and `deepseek-reasoner`) behave differently because of post-training.

即使基于同一个底座（例如 `Qwen3-8B` 与 `DeepSeek-R1-0528-Qwen3-8B`，或 `deepseek-chat` 与 `deepseek-reasoner`），后训练方式不同也会让它们表现迥异。

| Dimension | Instruct model ("System 1") | Reasoning model ("System 2") |
| :--- | :--- | :--- |
| **Training**<br>训练方式 | Pre-training + SFT + preference alignment.<br>预训练 + 有监督微调 + 偏好对齐。 | Large-scale RL on verifiable math, code, and logic tasks.<br>在可验证的数学、代码、逻辑任务上做大规模强化学习。 |
| **Output**<br>输出方式 | Answers directly.<br>直接给出答案。 | Produces a reasoning trace (`reasoning_content`) before the answer.<br>先输出推理过程，再给出最终答案。 |
| **Latency**<br>首字延迟 | Low (sub-second to ~1 s).<br>低（亚秒级到约 1 秒）。 | High (several seconds to a minute).<br>高（数秒到一分钟）。 |
| **Cost**<br>成本 | Billed for the answer tokens.<br>按回答 Token 计费。 | Reasoning tokens are billed as output, so cost is higher.<br>推理 Token 也按输出计费，成本更高。 |
| **Prompting**<br>提示词 | Benefits from detailed system prompts and examples.<br>适合详细的系统提示词与示例。 | Prefers short, clear prompts; do not send previous `reasoning_content` back in history.<br>适合简洁明确的提示词；不要把上一轮的推理内容放回历史消息。 |
| **Use cases**<br>适用场景 | Chat, intent classification, simple tool routing, summarization.<br>对话、意图分类、简单工具路由、摘要。 | Architecture design, root-cause analysis, proofs, multi-constraint planning.<br>架构设计、根因分析、证明题、多约束规划。 |

---

## 4. Tiered Hybrid Routing | 分层端云混合路由

Sending every request to the most expensive model is slow and costly; sending sensitive data to a public API may violate policy. Mature teams route requests by data sensitivity and task complexity.

把所有请求都发给最贵的模型，既慢又贵；把敏感数据发给公有云 API 又可能违反合规要求。成熟团队会按数据敏感度与任务复杂度分层路由。

```mermaid
graph TD
    Req["Request 请求"] --> PII{"Highly sensitive data?<br/>是否包含高敏感数据？"}
    PII -->|"Yes 是"| Local["Private cluster 私有化集群<br/>vLLM + open-weight model<br/>数据不出内网"]
    PII -->|"No 否"| Cx{"Task type 任务类型"}
    Cx -->|"Routing / extraction<br/>分流、提取、摘要"| Fast["Small fast model 轻量快速模型"]
    Cx -->|"Coding / multi-tool<br/>编码、多工具调用"| Agent["Strong agentic model 强工具调用模型"]
    Cx -->|"Deep analysis<br/>深度分析、规划"| Reason["Reasoning model 推理模型"]
```

### Five Selection Rules | 五条选型准则

1. **Choose by the bottleneck.** Very long multimodal inputs → Gemini; reliable multi-step tool use and code edits → Claude or GPT-5; low cost or self-hosting → DeepSeek or Qwen.  
   **按瓶颈选型。** 超长多模态输入选 Gemini；需要稳定的多步工具调用与代码修改选 Claude 或 GPT-5；追求低成本或私有化部署选 DeepSeek 或 Qwen。
2. **Do not use reasoning models for simple routing.** A reasoning model can spend seconds and thousands of tokens on a classification that a small model handles in a few hundred milliseconds.  
   **不要用推理模型做简单路由。** 一个小模型几百毫秒就能完成的分类，推理模型可能要花数秒和上千 Token。
3. **Configure multi-provider failover.** Put an official API and an aggregator (for example Alibaba Cloud Bailian or Volcengine Ark) behind one OpenAI-compatible gateway so traffic can switch on HTTP 429 or outages.  
   **配置多供应商容灾。** 把官方 API 与聚合平台（如阿里云百炼、火山方舟）放在同一个 OpenAI 兼容网关之后，遇到 429 限流或故障时自动切换。
4. **Check open-weight licenses.** Licenses differ (Apache-2.0, MIT, custom community licenses with usage thresholds); review them before commercial use.  
   **核查开源许可证。** 各模型许可证不同（Apache-2.0、MIT、带使用门槛的社区许可），商用前务必确认。
5. **Consider a fine-tuned specialist for narrow, high-volume tasks.** For repetitive formatted tasks, a QLoRA-tuned 7B/14B model can beat a general large model on consistency and total cost.  
   **窄而高频的任务可考虑微调专家小模型。** 对于重复且格式固定的任务，QLoRA 微调后的 7B/14B 模型在一致性和总成本上可能优于通用大模型。

### Runnable Example: A Minimal Tiered Router | 可运行示例：最小分层路由器

```bash
uv init model-router && cd model-router
uv add openai python-dotenv
```

```ini
# .env
DEEPSEEK_API_KEY=sk-your-key
LLM_BASE_URL=https://api.deepseek.com/v1
FAST_MODEL=deepseek-chat
REASONING_MODEL=deepseek-reasoner
```

```python
# router.py
import asyncio
import os

from dotenv import load_dotenv
from openai import AsyncOpenAI

load_dotenv()
client = AsyncOpenAI(api_key=os.environ["DEEPSEEK_API_KEY"], base_url=os.environ["LLM_BASE_URL"])

DEEP_KEYWORDS = ("root cause", "architecture", "prove", "根因", "架构", "证明")


def pick_model(task: str) -> str:
    """Route deep analysis to the reasoning model and everything else to the fast model."""
    if any(k in task.lower() for k in DEEP_KEYWORDS):
        return os.environ["REASONING_MODEL"]
    return os.environ["FAST_MODEL"]


async def run(task: str) -> None:
    model = pick_model(task)
    resp = await client.chat.completions.create(model=model, messages=[{"role": "user", "content": task}])
    print(f"[{model}] {resp.choices[0].message.content[:200]}\n")


async def main() -> None:
    await run("Classify this ticket: 'I cannot log in after resetting my password.'")
    await run("Analyze the root cause of a connection pool exhaustion under peak traffic.")


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run router.py
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"A model tops Codeforces but performs poorly as a coding agent. Why?"**  
   **“某个模型在 Codeforces 排名第一，但做编程 Agent 效果很差，为什么？”**  
   *Hint: contests reward single-shot algorithms; agents need tool use, schema adherence, and multi-file changes with feedback.*  
   *提示：竞赛考的是一次性算法题；Agent 需要工具调用、格式遵守以及基于反馈的跨文件修改。*
2. **"When would you put a reasoning model on the critical path, and when would you avoid it?"**  
   **“什么时候会把推理模型放在关键路径上？什么时候要避免？”**  
   *Hint: use it for offline or low-QPS deep analysis; avoid it in latency-sensitive routing and high-QPS paths.*  
   *提示：适合离线或低并发的深度分析；在延迟敏感的路由与高并发链路中应避免。*
3. **"Design a routing strategy that keeps sensitive data on-premises while minimizing cost."**  
   **“设计一个路由策略：敏感数据不出内网，同时尽量降低成本。”**  
   *Hint: classify sensitivity first, then complexity; use a private cluster plus a fast public model with failover.*  
   *提示：先判断敏感级别，再判断复杂度；私有集群 + 公有云快速模型，并配置容灾。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain the difference between reasoning benchmarks and agentic benchmarks.  
      我能讲清推理类基准与智能体类基准的区别。
- [ ] I can compare instruct and reasoning models on latency, cost, and prompting.  
      我能从延迟、成本、提示词方式对比指令模型与推理模型。
- [ ] I can draw a tiered routing diagram for my own product.  
      我能为自己的产品画出分层路由图。
- [ ] I ran `router.py` and saw the two requests go to different models.  
      我运行了 `router.py`，并看到两个请求被分配到不同模型。

## 📚 References | 参考资料

1. Hendrycks et al. — *Measuring Massive Multitask Language Understanding (MMLU)*, 2020. <https://arxiv.org/abs/2009.03300>
   知识类基准的代表。
2. Rein et al. — *GPQA: A Graduate-Level Google-Proof Q&A Benchmark*, 2023. <https://arxiv.org/abs/2311.12022>
   研究生级推理基准的代表。
3. Jimenez et al. — *SWE-bench: Can Language Models Resolve Real-World GitHub Issues?*, 2023. <https://arxiv.org/abs/2310.06770>
   真实代码仓库任务基准的代表。
4. Yao et al. — *τ-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains*, 2024. <https://arxiv.org/abs/2406.12045>
   工具调用与多轮交互的智能体基准，并提出 pass^k 指标。
5. Chiang et al. — *Chatbot Arena: An Open Platform for Evaluating LLMs by Human Preference*, 2024. <https://arxiv.org/abs/2403.04132>
   基于人类偏好投票的评测方法。
6. Ong et al. — *RouteLLM: Learning to Route LLMs with Preference Data*, 2024. <https://arxiv.org/abs/2406.18665>
   按任务难度在强弱模型间路由、降低成本的研究。
