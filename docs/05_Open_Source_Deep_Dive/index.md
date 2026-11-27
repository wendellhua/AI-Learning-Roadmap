# 🔬 Module 05: High-Value Open Source AI Projects | AI 高价值开源项目深度拆解

> **"Reading tutorials teaches you how to call APIs; dissecting top open-source repositories teaches you how world-class engineers design protocols, state loops, memory compression, and fault-tolerant architectures."**  
> **“读教程只能学会调 API；拆解顶级开源项目源码，才能真正习得一流架构师如何设计通信协议、状态循环、上下文压缩与高可用容错底座。”**

---

## 🗺️ Six Flagship Dissections & GitHub Tour | 六大源码级深度拆解与 GitHub 巡礼

| Sub-Series 子系列 | Project 项目 | Core Architectural Focus 核心架构看点 | Chapters 章节导航 |
| :--- | :--- | :--- | :--- |
| **5.1** | **`Claude Code`** | System prompt & context assembly, `AgentSkills` standard, `CLAUDE.md` rule/memory hierarchy, `MCP` & dynamic `ToolSearch`<br>系统提示词与上下文组装、`AgentSkills` 标准、`CLAUDE.md` 规则记忆层级、权限管线与 `ToolSearch` 动态按需加载 | 1. [Architecture & Context Assembly](01_Claude_Code/01_Architecture_and_Context_Assembly.md)<br>2. [AgentSkills & CLAUDE.md Memory](01_Claude_Code/02_AgentSkills_and_CLAUDE_md_Memory.md)<br>3. [Permissions, MCP & ToolSearch](01_Claude_Code/03_MCP_and_ToolSearch_Mechanism.md) |
| **5.2** | **`openai_agents_impl`** | Multi-model type adapter, prompt assembly, core Agent loop, session memory compression, `MCP` client & Handoff guardrails<br>多模型类型适配器、提示词组装、核心 Agent 循环、会话记忆无损压缩、`MCP` 客户端与 Handoff 安全护栏 | 1. [Architecture, Model & Prompt](02_OpenAI_Agents_Impl/01_Architecture_Model_and_Prompt.md)<br>2. [Agent Loop & Memory Compression](02_OpenAI_Agents_Impl/02_Agent_Loop_and_Memory_Compression.md)<br>3. [MCP, Handoff & Guardrails](02_OpenAI_Agents_Impl/03_MCP_Client_and_Handoff_Guardrails.md) |
| **5.3** | **`MiniTutor`** | Async event-stream protocol, Agent loop & capability orchestrator, RAG + Deep Research quiz engine, personalized memory skill<br>15 种异步事件流协议、双模循环与能力编排器、版本化混合 RAG、深度研究引用重编号、三层证据门控记忆与回合租约 | 1. [Architecture & Event Protocol](03_MiniTutor/01_Architecture_and_Event_Protocol.md)<br>2. [Loop & Capability Orchestrator](03_MiniTutor/02_Agent_Loop_and_Capability_Orchestrator.md)<br>3. [RAG, Deep Research & Memory](03_MiniTutor/03_RAG_DeepResearch_and_Memory_Skill.md)<br>4. [Turn Runtime & Web Frontend](03_MiniTutor/04_Session_Runtime_API_and_Web_Frontend.md) |
| **5.4** | **`next-ai-draw-io`** | Compact Draw.io XML notation & auto-repair, canvas context, client-side tool execution, visual self-validation & `MCP` server<br>Draw.io 紧凑记法与有序修复流水线、规范化指纹、浏览器侧工具执行、流式预览、VLM 视觉自校验与信箱轮询 `MCP` | 1. [Architecture & Compact XML](04_Next_AI_Draw_IO/01_Architecture_and_Compact_XML_Engine.md)<br>2. [Chat Engine & Client Tools](04_Next_AI_Draw_IO/02_Chat_Engine_and_Client_Tool_Execution.md)<br>3. [Validation, Security, MCP & Desktop](04_Next_AI_Draw_IO/03_Visual_Validation_MCP_and_Desktop.md) |
| **5.5** | **`graphify`** | `tree-sitter` AST extraction, cross-file conservative resolution, LLM semantic extraction, entity deduplication, communities & `MCP`<br>`tree-sitter` 确定性 AST 抽取、五级跨文件保守消歧、双层缓存與二分重试、幽灵节点合并、枢纽守卫查询引擎与 `MCP` | 1. [Architecture & AST Contract](05_Graphify/01_Architecture_and_TreeSitter_AST.md)<br>2. [Cross-File Resolution & LLM Extract](05_Graphify/02_CrossFile_Cache_and_LLM_Semantic_Extract.md)<br>3. [Graph Build & Communities](05_Graphify/03_Graph_Build_Deduplication_and_Community.md)<br>4. [Query Engine, Reports & MCP](05_Graphify/04_Query_Engine_Visualization_and_MCP.md) |
| **5.6** | **`paperclip`** | Autonomous multi-agent company control plane, shared contract/DB layer, atomic checkout & Heartbeat engine, adapters & budget hard-stops<br>多智能体自治公司控制平面、5 条核心不变量、条件 `UPDATE` 原子签出、唤醒合并与心跳引擎、适配器与 UTC 月度预算硬停 | 1. [Architecture, Contract & DB](06_Paperclip/01_Architecture_Shared_Contract_and_DB.md)<br>2. [Task Model & Heartbeat Engine](06_Paperclip/02_Agent_Company_Task_and_Heartbeat_Engine.md)<br>3. [Adapters, Cost & Governance](06_Paperclip/03_Adapters_Cost_Governance_and_Kanban_UI.md) |
| **5.7** | **GitHub Curated Tour** | `Scira`, `NoteGen`, `MetaGPT`, `ByteBot`, `Folo`, `aella-data-explorer`, `OpenNana`, `build-your-own-x`, `awesome-llm-apps`, `system-design-primer`<br>7 大 AI 原生开源应用架构精读 + 10 大计算机系统与大模型硬核工程资源库实战导览 | 1. [AI-Native Open Source Apps](07_GitHub_Curated/01_AI_Native_Open_Source_Apps.md)<br>2. [Hardcore CS & AI Repositories](07_GitHub_Curated/02_Hardcore_CS_and_AI_Repositories.md) |

---

## 🧭 Recommended Reading Order | 推荐阅读路线

1. **Single-Agent Harness & Runtime (`5.1 Claude Code` → `5.2 openai_agents_impl`):** Master how a production coding agent assembles context, loads skills on demand (`ToolSearch`), compresses session history, and enforces handoff guardrails.  
   **单智能体底座与运行时（`5.1` → `5.2`）：** 先掌握工业级编程智能体如何组装上下文、按需加载技能（`ToolSearch`）、无损压缩历史会话并执行交接护栏。
2. **Domain-Specific Full-Stack Agents (`5.3 MiniTutor` → `5.4 next-ai-draw-io` → `5.5 graphify`):** See how streaming protocols, compact domain notations, AST-first knowledge graphs, and visual self-validation turn fragile LLM outputs into deterministic products.  
   **垂直领域全栈智能体（`5.3` → `5.4` → `5.5`）：** 深入事件流游标续传、领域紧凑记法、AST 优先代码知识图谱与多模态视觉自校验，看清如何把脆弱的模型输出变成确定性产品。
3. **Multi-Agent Control Plane & Ecosystem (`5.6 paperclip` → `5.7 GitHub Curated Tour`):** Step up to organization-level orchestration—atomic task checkouts, wake coalescing, token budget hard-stops, and the broader open-source landscape.  
   **多智能体控制平面与开源生态（`5.6` → `5.7`）：** 跃升至组织级控制平面——原子任务签出、唤醒合并、Token 预算硬停，以及 GitHub 顶级开源生态横向对比。
