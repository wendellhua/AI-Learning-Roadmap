# 🚀 AI Learning Roadmap 2.0: The First-Principles Path to AI Engineering | 从第一性原理出发的 AI 工程终极指南

> **"First-principles thinking is the act of boiling a problem down to its fundamental truths and reasoning up from there. In AI Engineering: the model handles probabilistic judgment; engineering enforces deterministic boundaries."**  
> **“第一性原理是将复杂问题拆解至最基本的事实原语，再由此向上重构。在 AI 工程中：模型负责不确定的概率判断，工程负责确定的系统边界。”**

Welcome to **AI Learning Roadmap 2.0**. Unlike superficial link aggregators or toy tutorial collections, this repository is an industrial-grade, bilingual (English & Chinese) engineering blueprint designed to take you from **mathematical and silicon foundations** all the way to **production-grade AI Agents, Spec-Driven Development (SDD), source-code architecture deconstruction, and top-tier AI engineering interviews**.

欢迎来到 **AI Learning Roadmap 2.0**。不同于市面上浮于表面的资料汇总或玩具级 Demo 教程，本项目是一套面向全球开发者的**工业级中英双语 AI 工程蓝图**。我们将从底层的**数学直觉与算力硅片**出发，层层递进至**现代数据与知识库基座（RAG/GraphRAG）、生产级 AI Agent 全栈开发、规范驱动的 AI 编程（SDD）、顶级开源项目源码级拆解，以及 2026 最新 AI Agent 高频面试与评测体系**。

---

## 🗺️ Mission Architecture | 2.0 全景任务地图

Our curriculum is organized into **5 progressive layers and 7 core modules (00–06)**, reflecting the real-world competency pyramid of a Principal AI Engineer:
课程体系按资深 AI 架构师的能力金字塔划分为 **5 大认知演进层、7 个核心模块（00–06）**：

```mermaid
graph TD
    subgraph Layer 0: Cognitive Bedrock | 思维基座层
        M0[00. First Principles & AI-Native Mindset<br/>第一性原理与 AI 原生思维]
    end
    subgraph Layer 1: Models & Data Infrastructure | 模型与数据基座层
        M0 --> M1[01. LLM Foundations & Model Engineering<br/>大模型知识与模型工程]
        M1 --> M2[02. RAG, Knowledge Eng & Data Infra<br/>知识库工程、RAG 与数据基座]
    end
    subgraph Layer 2: Autonomous Agents & SDD | 智能体与研发范式层
        M2 --> M3[03. AI Agent Full-Stack Development<br/>AI Agent 全栈开发体系]
        M3 --> M4[04. AI Coding & Spec-Driven Dev<br/>AI 编程与规范驱动开发 SDD]
    end
    subgraph Layer 3: Architecture Deep-Dive | 源码内功与架构拆解层
        M3 --> M5[05. High-Value Open-Source Deep Dive<br/>AI 高价值开源项目深度拆解]
        M4 --> M5
    end
    subgraph Layer 4: Verification & Career | 评测检验与职业跃迁层
        M5 --> M6[06. AI Interview, Evals & Career<br/>AI 面试、评测体系与职业跃迁]
    end
    style M3 fill:#303f9f,color:#fff,stroke:#00e5ff,stroke-width:2px
    style M6 fill:#c2185b,color:#fff,stroke:#ff80ab,stroke-width:2px
```

---

## 🎯 Role-Based Learning Tracks | 四类读者的定制化高效学习路径

Not sure where to start? Pick the track that matches your current background and goal:
面对庞大的知识体系不知从何下手？请根据您的当前技术背景与核心目标，选择最高杠杆的定制化阅读路线：

| Reader Persona (读者画像) | Recommended Priority Path (推荐重点突击路线) | Core Goal & Expected Outcome (预期收获) |
| :--- | :--- | :--- |
| **1. Backend / Full-Stack Engineers**<br>后端/全栈转型 AI 应用工程师 | `Module 01 (04~06)` $\rightarrow$ `Module 02 (01~05)` $\rightarrow$ `Module 03 (All)` $\rightarrow$ `Module 05 (Claude Code & OpenAI Agents)` | Bridge existing DB/microservice skills (`PostgreSQL`, `Redis`, `uv`) into production `Hybrid RAG` and `LangGraph` Agent engineering.<br>将现有的数据库与微服务功底无缝迁移至生产级混合 RAG 与 LangGraph 智能体开发。 |
| **2. QA / Test & Efficiency Engineers**<br>测试/质量保障转型智能体与评测工程师 | `Module 00` $\rightarrow$ `Module 01 (03, 06, 08)` $\rightarrow$ `Module 02 (04~05)` $\rightarrow$ `Module 03 (04, 11)` $\rightarrow$ `Module 06 (All)` | Turn testing mindset into an unbeatable moat in **RAG Triad Evals (`RAGAS`/`DeepEval`), Prompt Injection Red-Teaming, and Agent Reliability Auditing**.<br>将质量保障思维转化为 AI 时代的稀缺护城河：精通 RAG 评测三角、红蓝对抗防注入与 Agent 完成态独立验收。 |
| **3. Solo Developers & AI-Native Builders**<br>独立开发者与“单兵工作室”实践者 | `Module 00 (01~02)` $\rightarrow$ `Module 01 (05~06)` $\rightarrow$ `Module 04 (AI SDD)` $\rightarrow$ `Module 05 (next-ai-draw-io & paperclip)` | Master **Spec-Driven Development (`Cursor` + `Claude Code` + `CodeBuddy` + `OpenSpec`)** to build and ship complex full-stack products as a one-person army.<br>掌握规范驱动开发（AI SDD）与顶级开源项目骨架，实现“一人成军”的高质量复杂工程交付。 |
| **4. Job Seekers & Interview Candidates**<br>急需在 1~2 周内突击 AI Agent 面试的求职者 | `Module 06 (6.1 Agent Interview Bible)` $\rightarrow$ `Module 02 (03~04)` $\rightarrow$ `Module 03 (05~09)` $\rightarrow$ `Chapter-End Self-Checklists` | Master the **"1-Sentence Essence $\rightarrow$ Layered Architecture $\rightarrow$ Trade-off & Verification"** high-score answer framework and pass every chapter's interview deep-dive.<br>掌握高分面试三步答题骨架，逐个击破各章节末尾的「面试官连环追问」与自检清单。 |

---

## 📚 Complete Syllabus | 全站模块导航

### 🧭 [00. First Principles & AI-Native Mindset | 第一性原理与 AI 原生思维](./00_First_Principles/index.md)
- **System Decomposition**: Atomic breakdown, MECE + Pyramid + MVC modeling, and 30 structured reasoning frameworks for Prompt & Context design.
  <br>**系统拆解与推理框架**：万物原子化拆解、MECE + 金字塔 + MVC 系统建模，以及赋能 AI 深度推理的 30 种逻辑思维框架。
- **AI-Native Technical Research SOP**: The 5-method research methodology (Shopping, Controlled Diff, Reverse Engineering, Red-Blue Teaming, Agentic SOP) and the 80/20 time leverage model.
  <br>**AI 原生技术研究方法论**：五步深度调研法（超市选购法、控制变量对比法、系统提示词逆向法、红蓝对抗评估法、SOP 自动化法）与时间杠杆重构。

### 🧠 [01. LLM Foundations & Model Engineering | 大模型知识与模型工程](./01_LLM_Foundations/index.md)
- **Math, Neural Networks & Transformer**: Vector geometry, Backpropagation, Self-Attention ($Q, K, V$), MoE, MLA, and "Compression is Intelligence".
  <br>**数学、神经网络与 Transformer**：高维向量几何、反向传播四步法、自注意力机制、混合专家（MoE）、多头潜在注意力（MLA）与“压缩即智能”涌现机制。
- **Hardware, Local Serving & Fine-Tuning**: Global compute landscape, VRAM calculation formulas (Weights + KV Cache), Ollama & vLLM serving, System Prompt reverse engineering, and LLaMA-Factory QLoRA (4-bit) fine-tuning.
  <br>**算力硬件、本地推理与微调**：全球芯片格局、显存精确核算公式（权重 + KV Cache 溢出排障）、Ollama 与 vLLM 高并发部署、顶级工具系统提示词逆向、LLaMA-Factory QLoRA 微调实战。

### 🗄️ [02. RAG, Knowledge Engineering & Data Infra | 知识库工程、RAG 与数据基座](./02_RAG_and_Data_Infra/index.md)
- **Modern Toolchain & Storage Engines**: Astral `uv` (PubGrub + CAS hardlinks), Jupyter ZeroMQ architecture, MySQL/PostgreSQL internals, Redis consistency, and DuckDB-Wasm client-side OLAP for 10M+ rows.
  <br>**现代工具链与存储引擎**：Astral `uv` 极速包管理原理、Jupyter ZeroMQ 五通道架构、MySQL/PG 存储内核、Redis 双写一致性，以及 DuckDB-Wasm 浏览器端千万级数据分析架构。
- **Vector DBs, Agentic RAG & Context Engineering**: Milvus/Qdrant/pgvector selection, Dense + Sparse (BM25) Hybrid Search with RRF & Cross-Encoder Reranking, MinerU/RAGFlow/LightRAG, Code Knowledge Bases (`tree-sitter` cAST), and Karpathy's LLM-Wiki paradigm.
  <br>**向量库、Agentic RAG 与上下文工程**：Milvus/Qdrant/pgvector 四维选型、稠密+稀疏双路召回与 RRF/Cross-Encoder 精排、MinerU/RAGFlow/LightRAG 深度对比、基于 AST 的代码知识库，以及 2026 上下文工程演进趋势。

### 🤖 [03. AI Agent Full-Stack Development | AI Agent 全栈开发体系](./03_AI_Agent_Development/index.md)
- **Production Agent Architecture**: 2026 Agent toolchain (E2B, Daytona, Browserbase, LangGraph, CrewAI, PydanticAI), Structured Output, Context Trimming, Short/Long-term Memory (PostgreSQL Checkpointer & Store, Mem0).
  <br>**生产级 Agent 工程栈**：2026 全流程工具链、强类型结构化输出、上下文动态裁剪、长短期分层记忆与 PostgreSQL/Mem0 持久化。
- **LangGraph Runtime, MCP & Agent Skills**: Runtime trinity (`Context`/`State`/`Store`), Onion Middleware, Human-in-the-Loop (HITL), MCP Client/Server protocol, Domain Skill engineering, Multi-Agent patterns, and LangSmith/Langfuse observability.
  <br>**LangGraph 核心机制、MCP 与 Skills**：运行时三剑客、洋葱模型中间件、人机协同中断恢复（HITL）、MCP 协议全栈实战、专业领域 Skills 打磨、多智能体协同与全链路追踪。

### ⚡ [04. AI Coding & Spec-Driven Development (SDD) | AI 编程与规范驱动开发](./04_AI_Coding_and_SDD/index.md)
- **From Vibe Coding to SDD**: Systematic methodologies for generating production-grade complex codebases using **Cursor + Claude + CodeBuddy + OpenSpec**.
  <br>**从凭感觉生成到规范驱动开发（AI SDD）**：掌握让 AI 编写高质量复杂工程代码的系统方法论，打造“单兵全栈工作室”。

### 🔬 [05. High-Value Open Source AI Projects | AI 高价值开源项目深度拆解](./05_Open_Source_Deep_Dive/index.md)
- **Source-Code Dissection of 6 Flagship Projects + a Curated GitHub Tour**:
  1. **Claude Code** (Context assembly, AgentSkills, `CLAUDE.md` memory, `ToolSearch`)
  2. **OpenAI Agents SDK** (Model adapter, Agent loop, memory compression, Handoff guardrails)
  3. **MiniTutor** (Event stream protocol, capability orchestrator, Deep Research, personalized memory)
  4. **next-ai-draw-io** (Compact Draw.io XML engine, client tool execution, visual self-validation, MCP Server)
  5. **graphify** (`tree-sitter` AST extraction, LLM semantic extraction, community detection, MCP integration)
  6. **paperclip** (Autonomous AI company modeling, Heartbeat execution engine, cost governance, Kanban UI)
  7. **GitHub Curated Tour** (Scira, NoteGen, MetaGPT, ByteBot, Folo and the hardcore CS & AI repositories worth building from)

### 🎯 [06. AI Interview, Evaluation & Career | AI 面试、评测体系与职业跃迁](./06_AI_Interview_and_Career/index.md)
- **2026 AI Agent High-Frequency Interview Bible**: 9 core technical modules covering Harness/Loop/Graph architectures, Skill/MCP routing, Tool idempotency & loop defense, Context handoff, 3-year Memory management, Intent funnel, Completion verification, Cost control, and Vector DB trade-offs.
  <br>**2026 AI Agent 高频面试通关宝典**：9 大核心专题与“一句话定性 → 分层架构 → 权衡验证”高分答题骨架。
- **Production Evals**: local LLM benchmarking and dual-track app QA, 4D safety-gated Agent score, `LLM-as-a-Judge` calibration (MVVP), Top-5 evaluation platforms, the enterprise rollout playbook (PASF scoring, 3-year TCO), and an enterprise eval-set construction method with blueprints for 7 agent types.
  <br>**生产级评测体系**：本地大模型量化测评与双轨应用 QA、四维安全门控 Agent 评分、模型裁判校准（MVVP）、TOP5 评测平台，企业级落地方法论（PASF 评分、三年 TCO），以及企业级 Agent 评测集构建方法与七类 Agent 分型蓝图。
- **Career Growth**: the 6-pillar AI engineer competency model, three high-leverage career tracks, and a resume guide with the `AI Resume Pro` diagnosis engine.
  <br>**职业跃迁**：AI 工程师六维能力模型、三条高溢价赛道，以及带 `AI Resume Pro` 诊断引擎的简历指南。

---

## 🔊 Smart Bilingual Accessibility | 智能中英语音导学

Click the floating **`🔊 Listen`** widget at the bottom-right corner of any page to listen on the go. You can switch between **`🇨🇳 中文导读`**, **`🇬🇧 English`**, and **`🌐 双语朗读`** at any time—code blocks, mathematical formulas, and diagram syntax are automatically filtered out for a smooth audio experience.

点击任意页面右下角的 **`🔊 Listen`** 悬浮控件即可开启语音伴学。支持随时切换 **`🇨🇳 中文导读`**、**`🇬🇧 English`** 与 **`🌐 双语朗读`** 三种模式，系统将自动过滤代码块、数学公式与图表符号，提供流畅的通勤听书体验。
