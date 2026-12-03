# 🎯 Module 06: AI Interview, Evaluation & Career | AI 面试、评测体系与职业跃迁

> **Master Formula for Senior AI Interviews | 高分面试通用三步骨架:**  
> **1. One-Sentence Essence** (Define the boundary) $\rightarrow$ **2. Layered Engineering Architecture** (`Harness / Graph / Loop`, failure branches & state contracts) $\rightarrow$ **3. Trade-off & Independent Verification** (Why not the naive approach, and how to prove it works via `pass^k`).  
> **1. 一句话定性**（划清本质边界）$\rightarrow$ **2. 分层工程架构**（`Harness / Graph / Loop`、异常分支与状态契约）$\rightarrow$ **3. 权衡与独立验真**（为什么不用朴素方案，以及如何通过 `pass^k` 与终态断言证明可靠）。

---

## 🗺️ Module Syllabus | 模块全景导航（共 15 篇核心专题）

### 6.1 2026 AI Agent High-Frequency Interview Bible | 2026 AI Agent 高频面试通关宝典（9 篇）

| # | Chapter 专题章节 | High-Frequency Interview Questions 覆盖高频面试母题 |
| :--- | :--- | :--- |
| **01** | [Definition, Autonomy Spectrum & 3-Layer Architecture](01_Agent_Interview_Bible/01_Architecture_and_Selection.md)<br>Agent 定义、决策权边界与三层工程架构 | Pure LLM vs. Workflow vs. Agent decision authority; parallel read (`Send`) vs. serial write hidden assumption conflicts; `Harness → Graph → Loop` outside-in debugging.<br>纯 LLM/Workflow/Agent 决策权归属、并行隐性假设冲突、三层嵌套架构由外向内排障。 |
| **02** | [`API / MCP / Skill` Foundation & Dynamic Skill Routing](01_Agent_Interview_Bible/02_Skills_MCP_and_Retrieval_Routing.md)<br>`API / MCP / Skill` 三层底座与技能动态路由 | Chef/Socket/Recipe division of labor; Agentic RAG vs. Naive RAG; 2-stage progressive skill routing (**Retriever Coarse Top-$K$ $\to$ LLM Fine Selector**).<br>`API/MCP/Skill` 职责边界、Agentic RAG 三大落地坑与解法、两段式渐进技能路由。 |
| **03** | [Tool Reliability, External Idempotency & Loop Defense](01_Agent_Interview_Bible/03_Tool_Reliability_Idempotency_and_Loops.md)<br>工具调用可靠性、外部幂等与死循环防御 | 4 defenses for 99.9% valid JSON; 5-class failure triage & circuit breakers; deterministic `hash(run_id, step_seq, tool_name, canonical_args)` + 3-state atomic ledger; 5-layer loop brakes.<br>结构化输出四道防线、五类失败分流、模型外部三态幂等锁、五层死循环刹车。 |
| **04** | [Context Engineering & Multi-Agent Handoff Contracts](01_Agent_Interview_Bible/04_Context_Engineering_and_MultiAgent.md)<br>上下文工程、无损状态压缩与多 Agent 委派契约 | Why 1M windows still rot; `Select-Structure-Compact-Persist`; 4-category non-compressible whitelist; 7-field handoff brief & 6-clause delegation contract.<br>百万窗口腐烂机理、不可摘要白名单、多 Agent 七字段交接简报与六条款委派合同。 |
| **05** | [Long-Term Memory, Conflict Resolution & Task Ledgers](01_Agent_Interview_Bible/05_Memory_System_and_CrossSession_State.md)<br>长周期记忆、事实冲突消解与跨会话进度台账 | COALA 4 cognitive memory types; **"Sweet coffee 3 years ago vs. Quit sugar 6 months ago"** bi-temporal soft invalidation; exact SQL vs. weighted semantic recall; cross-session task ledgers.<br>COALA 四类记忆、双时态软失效解决“三年前爱甜 vs 半年前戒糖”、跨会话结构化任务台账。 |
| **06** | [Multi-Intent Recognition & Industrial 3-Layer Funnel](01_Agent_Interview_Bible/06_Intent_Recognition_and_Layered_Funnel.md)<br>多意图识别与工业级三层流量漏斗 | Why `Softmax` crushes co-occurring intents $\to$ `Sigmoid + BCE/Focal Loss + PR Thresholds`; **L1 Rule (~60%, <1ms) $\to$ L2 DST+Small Model (~35%) $\to$ L3 LLM DAG (~5%)**.<br>`Sigmoid + Focal Loss` 多意图解耦、工业级三层意图识别漏斗与防脏状态污染三阀门。 |
| **07** | [Non-Inflated Evals, Completion Verification & Alerting](01_Agent_Interview_Bible/07_Evaluation_Alerting_and_Completion.md)<br>不虚高的评测、终态验真与静默劣化告警 | `pass@k` vs. fixed-budget **`pass^k`**; 3-step cold-start golden set; why *"The LLM said Done"* is not proof; **PSI + CUSUM alerting** when CPU & HTTP 200 are all green.<br>`pass^k` 不虚高成功率、冷启动评测集三步法、终态独立验真、HTTP 200 下的静默劣化告警。 |
| **08** | [Cost Governance, Durable Checkpointing & Industrial Laws](01_Agent_Interview_Bible/08_Cost_Control_Checkpointing_and_Production.md)<br>成本失控治理、断点续跑与工业级落地铁律 | 3 causes of 10× token explosion & fixes; 4-component `Checkpoint` + 5-step crash resume without re-spending 100k tokens; 4 iron laws of industrial equipment Agents.<br>Token 暴涨三大黑洞治理、10 万 Token 任务断点续跑五步法、工业现场四大铁律与规则审批闸门。 |
| **09** | [The 4 Rulers of Vector DB Selection & Trade-offs](01_Agent_Interview_Bible/09_Vector_DB_Selection_and_Tradeoffs.md)<br>向量数据库选型四把尺子与生产环境权衡 | Scale, Write Pattern, Filter Complexity, Ops Budget across `FAISS/Chroma`, `pgvector`, `Elasticsearch/OpenSearch`, and `Milvus`; `HNSW/SQ8/DiskANN` RAM math; 3-store separation.<br>四把尺子选型（`pgvector` vs `ES` vs `Milvus`）、千万向量内存账本与三套存储分离铁律。 |

---

### 6.2 Production-Grade LLM & Agent Evaluation Methodology | 大模型与 Agent 生产级评测体系（4 篇）

| # | Chapter 专题章节 | Core Engineering Deliverables 核心工程交付物 |
| :--- | :--- | :--- |
| **01** | [Local LLM Quantized Benchmarking & Multimodal AI App QA](02_Evaluation_Methodology/01_LLM_and_App_Quality_Assurance.md)<br>大模型本地量化测评与多模态 AI 应用全维度质量保障 | Controlled-variable local benchmark protocol + **Dual-Track QA Master Plan** (Track A: Functional, Perf, Stability, Compat, Usability, P0 Red-Team Security; Track B: Statistical Output Evals).<br>本地量化控制变量横评规范 + 双模型多模态 AI 助手“应用本体 + 产出物统计”双轨 QA 方案。 |
| **02** | [Agent Evals, Benchmark Adaptation & Top-5 Industry Platforms](02_Evaluation_Methodology/02_Agent_Evals_and_Top5_Industry_Solutions.md)<br>Agent 评测工程、基准改造与 TOP5 行业平台全景 | 4D Safety-Gated Score, **MVVP Judge Calibration** (AB/BA swap, Cohen's $\kappa$), **Fleiss' $\kappa > 0.75$** annotation QC, *First Divergence Point* trace debugging, and **Top-5 Platforms** (`DeepEval`, `Arize Phoenix`, `Patronus Lynx/GLIDER`, `Galileo Luna`, `LangSmith`).<br>四维门控评分、MVVP 消除裁判三大偏见、首个偏离点轨迹归因、TOP5 评测平台与 2026 六层工具栈。 |
| **03** | [Enterprise Agent Implementation Playbook, PASF Scoring & TCO](02_Evaluation_Methodology/03_Enterprise_Agent_Implementation_Guide.md)<br>企业级 Agent 五阶段实施方法论、适配度评估与选型账本 | Pre-project gate (`ARR` + 7 Red Lines + `PASF` 8D rubric), **5-Phase Implementation Playbook** (20 Discovery Questions, `Agent Charter`, 3-Layer KB, Shadow Mode, 10 Iron Laws), and **3-Year TCO / Botsitting-Adjusted ROI Calculator**.<br>立项门禁（`ARR + PASF`）、五阶段实施方法论、十条避坑铁律与三年 TCO / 真实 ROI 账本。 |
| **04** | [Enterprise Agent Eval-Set Construction: 7-Step System & 7 Agent-Type Blueprints](02_Evaluation_Methodology/04_Enterprise_Agent_Eval_Set_Construction.md)<br>企业级 Agent 评测集构建方案：七步系统方法与七类 Agent 分型蓝图 | Three assets & five splits, label-driven case schema (`L0–L4 × R0–R4`), risk-based mix and **what your sample size can prove** (Wilson, zero-event bound), unbiased `pass^k`, red lines mapped to all 10 **OWASP ASI** risks, and blueprints for **RAG, Transactional, Data, Coding, GUI, Deep-Research and Multi-Agent** agents.<br>三类资产与五个切分、标签驱动的用例 Schema、按风险配比与“样本量能证明什么”、`pass^k` 无偏估计、完整映射 OWASP ASI 的红线，以及七类 Agent 分型评测集蓝图。 |

---

### 6.3 AI Engineer Career Growth & High-Converting Resumes | AI 工程师职业跃迁与简历指南（2 篇）

| # | Chapter 专题章节 | Core Career & Portfolio Value 核心职业跃迁价值 |
| :--- | :--- | :--- |
| **01** | [AI-Era Career Planning, Core Competencies & 4-Stage Evolution](03_Career_and_Resume/01_AI_Era_Career_Planning_and_Competencies.md)<br>AI 时代技术人职业规划、能力模型与四阶段转型路线 | Shift from manual executor to AI-Native Systems/Quality Architect; **6-Pillar Competency Radar**; 3 high-survival career tracks and a runnable 90-day transition planner.<br>从执行者向架构师跃迁、六维核心能力模型、三条高溢价赛道与 90 天定制进阶路线。 |
| **02** | [High-Converting AI Engineer Resume Guide & Building `AI Resume Pro`](03_Career_and_Resume/02_AI_Engineer_Resume_Guide_and_ResumePro.md)<br>高转化率 AI 工程师简历重构指南与 `AI Resume Pro` 实战 | 4 fatal resume traps & Before/After STAR rewrites, copy-ready executive profile & skill templates, plus the full-stack architecture and runnable 6D diagnosis engine of **`AI Resume Pro`**.<br>四大简历误区与高 P 级改写范例、即用型简历模板，以及 `AI Resume Pro` 六维诊断平台全栈拆解。 |
