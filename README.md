# 🚀 AI Learning Roadmap 2.0: The First-Principles Path to AI Engineering

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/wendellhua/AI-Learning-Roadmap?style=social)](https://github.com/wendellhua/AI-Learning-Roadmap)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](http://makeapullrequest.com)
[![Bilingual](https://img.shields.io/badge/Lang-EN%20%7C%20ZH-cyan.svg)](https://wendellhua.github.io/AI-Learning-Roadmap/)
![Chapters](https://img.shields.io/badge/chapters-65-blue)
![Runnable Examples](https://img.shields.io/badge/runnable%20examples-64-success)

> **"The model handles probabilistic judgment; engineering enforces deterministic boundaries."**  
> **“模型负责不确定的判断，工程负责确定的边界。”**

**An engineering-first, bilingual (English + 中文) curriculum that takes you from the math inside a Transformer to production AI Agents, source-code-level teardowns of flagship open-source projects, and the interview and evaluation playbook that goes with them.**

**一套工程优先的中英双语 AI 课程：从 Transformer 内部的数学，到生产级 AI Agent，到旗舰开源项目的源码级拆解，再到配套的面试与评测方法论。**

### 🌐 [Read online | 在线阅读 → wendellhua.github.io/AI-Learning-Roadmap](https://wendellhua.github.io/AI-Learning-Roadmap/)

---

## ✨ Why This Repo Is Different | 为什么值得 Star

Most AI "roadmaps" are link lists. This one is a **book you can run**.  
多数 AI 路线图只是链接清单，而这一份是**能跑起来的书**。

| | Typical roadmap 常见路线图 | **This repo 本项目** |
| :--- | :--- | :--- |
| **Depth 深度** | Tool names and tutorials links<br>工具名与教程外链 | 66 chapters, ~20k lines, each built as *one-sentence essence → layered architecture → trade-offs & verification*<br>66 篇正文、约 2 万行，统一为“一句话定性 → 分层架构 → 权衡与验证” |
| **Code 代码** | Snippets that may not run<br>未验证的片段 | **64 self-contained Python examples; 41 end in real `assert`s**, 39 need only the standard library<br>**64 个独立示例**，其中 41 个以真实断言收尾、39 个仅依赖标准库 |
| **Source dives 源码拆解** | "Awesome list" of repos<br>仓库合集 | Mechanism-level teardowns of **Claude Code, OpenAI Agents SDK, MiniTutor, next-ai-draw-io, graphify, paperclip**, each re-implemented in a small script<br>对六个旗舰项目做机制级拆解，并各自用小脚本复现 |
| **Honesty 诚实度** | Everything "just works"<br>一切都“很简单” | Failure modes, CVEs, and the gap between the tutorial version and upstream are written down<br>失败模式、真实 CVE、教学实现与上游的差距都明文写出 |
| **Language 语言** | Pick one<br>二选一 | Paragraph-level EN ↔ 中文 pairing, plus a built-in **bilingual text-to-speech** player<br>段落级中英对照，内置**双语语音朗读** |
| **Career 求职** | None<br>无 | Agent interview bible, evaluation methodology, resume guide<br>Agent 面试宝典、评测体系、简历指南 |

### 🔍 A taste of the depth | 深度示例

Instead of "use Redis for idempotency", Module 06 shows **why a model-generated key breaks and what to do instead**: a deterministic `hash(run_id, step_seq, tool_name, canonical_args)` plus a three-state atomic ledger (`absent / in_flight / completed`), proven with a 20-thread concurrency test.

模块 06 不只说“用 Redis 做幂等”，而是讲清**为什么让模型自己生成幂等键会失效**，给出 `hash(run_id, step_seq, tool_name, canonical_args)` 加三态原子台账（`absent / in_flight / completed`）的做法，并用 20 线程并发测试证明。

Module 05 shows how Paperclip lets **two agents race for one task and exactly one wins** with a single conditional `UPDATE` (no Redis lock), reproduced with real `sqlite3` transactions over 20 rounds.

模块 05 展示 Paperclip 如何仅用一条条件 `UPDATE`（不用 Redis 锁）让**两个智能体争抢一个任务时恰好一个获胜**，并用真实的 `sqlite3` 事务跑 20 轮复现。

---

## 🗺️ Learning Map | 全景知识架构

```mermaid
graph TD
    subgraph L0["Layer 0 · Cognitive Bedrock 思维基座"]
        M0["00 First Principles & AI-Native Mindset<br/>第一性原理与 AI 原生思维"]
    end
    subgraph L1["Layer 1 · Models & Data 模型与数据基座"]
        M0 --> M1["01 LLM Foundations & Model Engineering<br/>大模型知识与模型工程"]
        M1 --> M2["02 RAG, Knowledge Eng & Data Infra<br/>知识库、RAG 与数据基座"]
    end
    subgraph L2["Layer 2 · Agents & SDD 智能体与研发范式"]
        M2 --> M3["03 AI Agent Full-Stack Development<br/>AI Agent 全栈开发"]
        M3 --> M4["04 AI Coding & Spec-Driven Dev<br/>AI 编程与规范驱动开发"]
    end
    subgraph L3["Layer 3 · Architecture Deep-Dive 源码与架构拆解"]
        M3 --> M5["05 Open-Source Deep Dive<br/>开源项目深度拆解"]
        M4 --> M5
    end
    subgraph L4["Layer 4 · Verification & Career 评测与职业"]
        M5 --> M6["06 Interview, Evals & Career<br/>面试、评测与职业跃迁"]
    end
```

## 📚 Modules | 核心模块

| # | Module 模块 | What you will actually learn 你将真正学到什么 | Chapters 篇数 |
| :--- | :--- | :--- | :---: |
| **00** | [First Principles<br>第一性原理](docs/00_First_Principles/index.md) | MECE + Pyramid + MVC decomposition, 30 reasoning frameworks, a 5-method AI technical research SOP<br>MECE + 金字塔 + MVC 拆解、30 种推理框架、五步 AI 技术调研法 | 2 |
| **01** | [LLM Foundations<br>大模型知识与模型工程](docs/01_LLM_Foundations/index.md) | Transformer math, KV-cache VRAM arithmetic, 2026 model selection, Ollama/vLLM serving, system-prompt reverse engineering, QLoRA with LLaMA-Factory<br>Transformer 数学、KV Cache 显存核算、2026 选型、Ollama/vLLM 部署、系统提示词逆向、QLoRA 微调 | 8 |
| **02** | [RAG & Data Infra<br>知识库、RAG 与数据基座](docs/02_RAG_and_Data_Infra/index.md) | `uv` internals, DuckDB-Wasm OLAP, Milvus/Qdrant/pgvector hybrid search + RRF + rerank, Agentic RAG, GraphRAG/LightRAG<br>`uv` 原理、DuckDB-Wasm、向量库混合检索与重排、Agentic RAG、GraphRAG | 5 |
| **03** | [AI Agent Development<br>Agent 全栈开发](docs/03_AI_Agent_Development/index.md) | LangChain/LangGraph production stack, structured output, memory with Postgres, middleware, HITL, MCP, Agent Skills, multi-agent, tracing<br>LangGraph 生产栈、结构化输出、Postgres 记忆、中间件、人机协同、MCP、Skills、多智能体、可观测 | 11 |
| **04** | [AI Coding & SDD<br>AI 编程与规范驱动开发](docs/04_AI_Coding_and_SDD/index.md) | From vibe coding to spec-driven development with Cursor, Claude Code, CodeBuddy and OpenSpec<br>从“凭感觉生成”到规范驱动开发 | 3 |
| **05** | [Open-Source Deep Dive<br>开源项目深度拆解](docs/05_Open_Source_Deep_Dive/index.md) | Source-level teardowns of **Claude Code**, **OpenAI Agents SDK**, **MiniTutor**, **next-ai-draw-io**, **graphify**, **paperclip**, plus a curated GitHub tour<br>六大旗舰项目的源码级拆解，外加 GitHub 精选巡礼 | 22 |
| **06** | [Interview, Evals & Career<br>面试、评测与职业跃迁](docs/06_AI_Interview_and_Career/index.md) | **Agent Interview Bible (9 topics)**, evaluation methodology (4D gated score, MVVP judge calibration, PASF scoring, TCO, eval-set construction for 7 agent types), 6-pillar career model, resume guide<br>**Agent 面试宝典（9 讲）**、评测方法论（四维门控评分、MVVP、PASF、TCO、七类 Agent 评测集构建）、六维职业模型、简历指南 | 15 |

> Every chapter ends with **interview deep-dive questions**, a **self-check checklist** and **references**.  
> 每一章末尾都配有**面试追问**、**自检清单**与**参考资料**。

---

## 🎯 Pick Your Track | 按身份选路线

| You are 你是 | Start here 从这里开始 |
| :--- | :--- |
| **Backend / full-stack engineer** 后端 / 全栈 | `01 (04–06)` → `02 (01–05)` → `03` → `05 (Claude Code, OpenAI Agents SDK)` |
| **QA / test engineer** 测试 / 质量 | `00` → `01 (03, 06, 08)` → `02 (04–05)` → `03 (04, 11)` → `06` |
| **Solo builder** 独立开发者 | `00 (01–02)` → `01 (05–06)` → `04` → `05 (next-ai-draw-io, paperclip)` |
| **Job seeker (1–2 weeks)** 求职冲刺 | `06 / 6.1 Interview Bible` → `02 (03–04)` → `03 (05–09)` |

---

## 🔊 Built-in Bilingual Audio | 内置双语语音

Every page has a floating **Listen** player with three modes: **中文导读**, **English**, and **双语朗读**. Code, formulas and diagrams are skipped automatically, so you can learn on a commute.

每个页面都有悬浮的 **Listen** 控件，支持**中文导读 / English / 双语朗读**三种模式，并自动跳过代码、公式与图表，适合通勤时收听。

---

## 🛠️ Run It Locally | 本地运行

```bash
# 1. Build the site | 构建站点
uv pip install mkdocs-material
mkdocs serve            # live preview at http://127.0.0.1:8000
mkdocs build --strict   # strict production build

# 2. Run any example | 运行任意示例
#    Find it in the Lab index, copy the python block from its chapter, then:
python3 tool_reliability_suite.py   # e.g. the 6.1 idempotency example
```

## 🧪 Example Index | 示例索引

All 64 runnable examples, with their chapter and dependencies, are listed in the [**Hardcore Lab**](docs/lab/index.md).  
全部 64 个可运行示例及其所在章节、依赖，都收录在 [**Hardcore Lab 实验室**](docs/lab/index.md)。

## 🤝 Contributing | 参与贡献

Found an error, a stale benchmark, or a better trade-off? **Issues and PRs are welcome.** Released under the [MIT License](LICENSE). Please keep the house style: bilingual paragraph pairs, runnable examples with real assertions, and an honest "what this example does not cover" note.

发现错误、过期数据或更好的权衡？**欢迎提 Issue 与 PR。** 请保持本项目风格：段落级中英对照、带真实断言的可运行示例，以及诚实的“本示例未覆盖什么”说明。

---

<p align="center">
  <b>If this saves you time, a ⭐ helps other engineers find it.</b><br>
  <b>如果它帮你省下了时间，点一个 ⭐ 能让更多工程师发现它。</b>
</p>
