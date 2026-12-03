# 🧪 Hardcore Lab | 开发者实验室

> **Every example in this site is a complete, copy-paste-runnable Python file; 41 of the 64 also end in real assertions.** This page is the index.
> **站内每个示例都是完整、可直接复制运行的 Python 文件，其中 41 个还以真实断言收尾。** 本页是它们的总索引。

> Examples that call a model, a database or another live service cannot assert on a fixed output, so they print results for you to inspect instead.
> 需要调用模型、数据库等外部服务的示例无法对固定输出做断言，因此只打印结果供你检查。

**64 examples · 39 need only the Python standard library · 25 need a few `pip install`s.**
**共 64 个示例 · 其中 39 个仅需 Python 标准库 · 其余 25 个需要少量 `pip install`。**

---

## 🚀 How to Run | 如何运行

1. Open the chapter and copy the `python` code block that starts with `# <name>.py`.
   打开对应章节，复制以 `# <名称>.py` 开头的 `python` 代码块。
2. Save it under that file name and run `python3 <name>.py`.
   以该名称保存并运行 `python3 <名称>.py`。
3. If the table lists a `pip install`, install it first. Examples that call a model need your own API key in `.env`.
   若表中标有 `pip install`，请先安装；需要调用模型的示例要在 `.env` 中配置你自己的 API Key。

> The standard-library-only examples are the best place to start: they run offline and finish in seconds.
> 仅标准库的示例最适合入门：可离线运行，几秒内出结果。

---

## 🗂️ Index by Module | 按模块索引

### 01 · LLM Foundations | 大模型知识与模型工程  (7)

| Example 示例 | Chapter 所在章节 | Dependencies 依赖 |
| :--- | :--- | :--- |
| `verify_similarity.py` | [Math & ML/DL Fundamentals](../01_LLM_Foundations/01_Math_and_ML_Foundations.md) | `pip install numpy` |
| `count_tokens.py` | [Transformer Architecture & Emergent Intelligence](../01_LLM_Foundations/02_Transformer_and_Emergence.md) | `pip install tiktoken` |
| `inspect_text.py` | [AI Hardware Landscape & Local Workstation Guide](../01_LLM_Foundations/03_AI_Hardware_and_Workstation.md) | `pip install pandas requests tqdm` |
| `router.py` | [Frontier Models Benchmark & Selection Strategy](../01_LLM_Foundations/04_Frontier_Models_Benchmark_and_Selection.md) | `pip install openai python-dotenv` |
| `safe_chat.py` | [Local Deployment, Quantization & High-Concurrency Serving](../01_LLM_Foundations/05_Local_Serving_Quantization_Ollama_vLLM.md) | `pip install openai python-dotenv` |
| `structured_prompt.py` | [Structured Prompt Engineering & System Prompts Reverse Analysis](../01_LLM_Foundations/06_Prompt_Engineering_and_System_Prompts.md) | `pip install openai python-dotenv` |
| `guard_demo.py` | [AI Safety, Alignment & Frontier World Models](../01_LLM_Foundations/08_Safety_Alignment_and_World_Models.md) | Standard library only<br>仅标准库 |

### 02 · RAG & Data Infra | 知识库、RAG 与数据基座  (5)

| Example 示例 | Chapter 所在章节 | Dependencies 依赖 |
| :--- | :--- | :--- |
| `agent_trace_stats.py` | [Production Database Storage & DuckDB Client-Side OLAP](../02_RAG_and_Data_Infra/02_Production_Storage_and_DuckDB_OLAP.md) | `pip install duckdb pandas` |
| `hybrid_search.py` | [Vector Databases & Hybrid Search: Milvus & Qdrant](../02_RAG_and_Data_Infra/03_Vector_Databases_Milvus_Qdrant.md) | `pip install openai pymilvus python-dotenv` |
| `split_with_headers.py` | [From Naive RAG to Agentic RAG & GraphRAG](../02_RAG_and_Data_Infra/04_RAG_Evolution_to_Agentic_and_GraphRAG.md) | `pip install langchain-core langchain-text-splitters` |
| `corrective_rag.py` | [From Naive RAG to Agentic RAG & GraphRAG](../02_RAG_and_Data_Infra/04_RAG_Evolution_to_Agentic_and_GraphRAG.md) | `pip install langchain-openai langgraph pydantic python-dotenv` |
| `ast_chunk.py` | [Enterprise AI Knowledge Base Trends & CodeWiki Architecture](../02_RAG_and_Data_Infra/05_Enterprise_Knowledge_Base_Trends_2026.md) | `pip install tree-sitter tree-sitter-python` |

### 03 · AI Agent Development | AI Agent 全栈开发  (12)

| Example 示例 | Chapter 所在章节 | Dependencies 依赖 |
| :--- | :--- | :--- |
| `first_agent.py` | [2026 Agent Tech Stack & Framework Selection](../03_AI_Agent_Development/01_2026_Agent_Tech_Stack_and_Frameworks.md) | `pip install langchain langchain-openai python-dotenv` |
| `structured_output.py` | [Async Engineering, Model Invocation & Structured Output](../03_AI_Agent_Development/02_Model_Invocation_and_Structured_Output.md) | `pip install langchain langchain-openai pydantic python-dotenv` |
| `context_engineering.py` | [Context Engineering: Messages, Dynamic Prompts & Trimming](../03_AI_Agent_Development/03_Context_Engineering_and_Trimming.md) | `pip install langchain langchain-core langchain-openai langgraph python-dotenv` |
| `tools_and_sandbox.py` | [Tool Calling, Custom Tools & Secure Sandboxes](../03_AI_Agent_Development/04_Tool_System_and_Secure_Sandboxes.md) | `pip install langchain langchain-core langchain-openai langgraph python-dotenv` |
| `agent_memory.py` | [Agent Memory: Short-Term State, Long-Term Store & PostgreSQL](../03_AI_Agent_Development/05_Agent_Memory_Architecture_and_Postgres.md) | `pip install langchain langchain-openai langgraph python-dotenv` |
| `runtime_and_middleware.py` | [LangGraph Runtime (Context, State, Store) & Middleware](../03_AI_Agent_Development/06_LangGraph_Runtime_and_Middleware.md) | `pip install langchain langchain-core langchain-openai langgraph python-dotenv` |
| `graph_and_hitl.py` | [Dynamic Graph Control Flow & Human-in-the-Loop](../03_AI_Agent_Development/07_Dynamic_Graph_Control_and_HITL.md) | `pip install langgraph python-dotenv` |
| `mcp_fullstack.py` | [Model Context Protocol (MCP): Architecture, Client & Server](../03_AI_Agent_Development/08_MCP_Protocol_FullStack_Practice.md) | `pip install langchain_mcp_adapters mcp python-dotenv` |
| `progressive_skills.py` | [Agent Skills Architecture & Domain-Specific Skill Engineering](../03_AI_Agent_Development/09_Agent_Skills_Design_and_Engineering.md) | `pip install langchain python-dotenv yaml` |
| `multi_agent_patterns.py` | [Multi-Agent Collaboration Patterns & Low-Code Workflows (Dify)](../03_AI_Agent_Development/10_Multi_Agent_Orchestration_and_Dify.md) | `pip install langchain langchain-core langgraph python-dotenv` |
| `observability_and_sse.py` | [Agent Observability, Tracing & Production Serving](../03_AI_Agent_Development/11_Observability_Tracing_and_Deployment.md) | `pip install langchain langchain-core langgraph python-dotenv` |
| `check_env.py` | [🤖 Module 03: AI Agent Full-Stack Development](../03_AI_Agent_Development/index.md) | `pip install langchain-openai python-dotenv` |

### 04 · AI Coding & SDD | AI 编程与规范驱动开发  (3)

| Example 示例 | Chapter 所在章节 | Dependencies 依赖 |
| :--- | :--- | :--- |
| `ai_coding_harness.py` | [Systematic AI Coding for Complex Engineering Projects](../04_AI_Coding_and_SDD/01_Systematic_AI_Coding_Mastery.md) | Standard library only<br>仅标准库 |
| `sdd_contract_gate.py` | [AI SDD (Spec-Driven Development): Cursor + Claude + OpenSpec](../04_AI_Coding_and_SDD/02_AI_SDD_Workflow_Cursor_Claude_OpenSpec.md) | `pip install pydantic` |
| `ide_guardrail_and_workbench.py` | [Hardcore AI IDE Guide: Cursor & CodeBuddy for Solopreneurs](../04_AI_Coding_and_SDD/03_Hardcore_AI_IDEs_Cursor_and_CodeBuddy.md) | Standard library only<br>仅标准库 |

### 05 · Open-Source Deep Dive | 开源项目深度拆解  (22)

| Example 示例 | Chapter 所在章节 | Dependencies 依赖 |
| :--- | :--- | :--- |
| `claude_context_engine.py` | [Claude Code (1): Architecture, System Prompt & Context Assembly](../05_Open_Source_Deep_Dive/01_Claude_Code/01_Architecture_and_Context_Assembly.md) | Standard library only<br>仅标准库 |
| `claude_rules_and_skills.py` | [Claude Code (2): Agent Skills & CLAUDE.md Rules/Memory](../05_Open_Source_Deep_Dive/01_Claude_Code/02_AgentSkills_and_CLAUDE_md_Memory.md) | Standard library only<br>仅标准库 |
| `claude_tools_engine.py` | [Claude Code (3): Tool Permissions, MCP & Tool Search](../05_Open_Source_Deep_Dive/01_Claude_Code/03_MCP_and_ToolSearch_Mechanism.md) | Standard library only<br>仅标准库 |
| `mini_oagents_part1.py` | [OpenAI Agents SDK (1): Architecture, Model Adapter & Dynamic Prompts](../05_Open_Source_Deep_Dive/02_OpenAI_Agents_Impl/01_Architecture_Model_and_Prompt.md) | Standard library only<br>仅标准库 |
| `mini_oagents_part2.py` | [OpenAI Agents SDK (2): Tool Loop & Session Memory Compression](../05_Open_Source_Deep_Dive/02_OpenAI_Agents_Impl/02_Agent_Loop_and_Memory_Compression.md) | Standard library only<br>仅标准库 |
| `mini_oagents_part3.py` | [OpenAI Agents SDK (3): MCP Client, Handoff Guardrails & Structured Output](../05_Open_Source_Deep_Dive/02_OpenAI_Agents_Impl/03_MCP_Client_and_Handoff_Guardrails.md) | `pip install pydantic` |
| `minitutor_core_protocol.py` | [MiniTutor (1): Architecture Overview & Async Event-Stream Protocol](../05_Open_Source_Deep_Dive/03_MiniTutor/01_Architecture_and_Event_Protocol.md) | Standard library only<br>仅标准库 |
| `minitutor_loops_and_solve.py` | [MiniTutor (2): LLM Service, Tool Composition, Agent Loops & Capability Orchestrator](../05_Open_Source_Deep_Dive/03_MiniTutor/02_Agent_Loop_and_Capability_Orchestrator.md) | Standard library only<br>仅标准库 |
| `minitutor_rag_research_memory.py` | [MiniTutor (3): Versioned RAG, Deep Research Citations & Auditable 3-Layer Memory](../05_Open_Source_Deep_Dive/03_MiniTutor/03_RAG_DeepResearch_and_Memory_Skill.md) | Standard library only<br>仅标准库 |
| `minitutor_turn_runtime.py` | [MiniTutor (4): Resumable Turn Runtime, API/CLI & Web Frontend](../05_Open_Source_Deep_Dive/03_MiniTutor/04_Session_Runtime_API_and_Web_Frontend.md) | Standard library only<br>仅标准库 |
| `minidraw_xml_kernel.py` | [Next AI Draw.io (1): Architecture & the Compact XML Kernel](../05_Open_Source_Deep_Dive/04_Next_AI_Draw_IO/01_Architecture_and_Compact_XML_Engine.md) | Standard library only<br>仅标准库 |
| `turn_engine.py` | [Next AI Draw.io (2): The Turn Engine & Browser-Side Tool Execution](../05_Open_Source_Deep_Dive/04_Next_AI_Draw_IO/02_Chat_Engine_and_Client_Tool_Execution.md) | Standard library only<br>仅标准库 |
| `quality_and_guards.py` | [Next AI Draw.io (3): Visual Validation, Security, MCP & Desktop Delivery](../05_Open_Source_Deep_Dive/04_Next_AI_Draw_IO/03_Visual_Validation_MCP_and_Desktop.md) | Standard library only<br>仅标准库 |
| `graph_contract.py` | [graphify (1): Architecture, the Data Contract & AST Extraction](../05_Open_Source_Deep_Dive/05_Graphify/01_Architecture_and_TreeSitter_AST.md) | Standard library only<br>仅标准库 |
| `resolution_and_semantics.py` | [graphify (2): Cross-File Resolution, Caching & LLM Semantic Extraction](../05_Open_Source_Deep_Dive/05_Graphify/02_CrossFile_Cache_and_LLM_Semantic_Extract.md) | Standard library only<br>仅标准库 |
| `build_dedup_cluster.py` | [graphify (3): Graph Building, Entity Deduplication & Communities](../05_Open_Source_Deep_Dive/05_Graphify/03_Graph_Build_Deduplication_and_Community.md) | Standard library only<br>仅标准库 |
| `query_engine.py` | [graphify (4): The Query Engine, Reports, Visualization & MCP](../05_Open_Source_Deep_Dive/05_Graphify/04_Query_Engine_Visualization_and_MCP.md) | Standard library only<br>仅标准库 |
| `control_plane_contract.py` | [Paperclip (1): The Control Plane, Its Invariants & the Shared Contract](../05_Open_Source_Deep_Dive/06_Paperclip/01_Architecture_Shared_Contract_and_DB.md) | Standard library only<br>仅标准库 |
| `checkout_and_heartbeat.py` | [Paperclip (2): Org & Goal Modeling, Atomic Checkout & the Heartbeat Engine](../05_Open_Source_Deep_Dive/06_Paperclip/02_Agent_Company_Task_and_Heartbeat_Engine.md) | Standard library only<br>仅标准库 |
| `cost_and_governance.py` | [Paperclip (3): Adapters, Budget Hard-Stops, Governance & the Kanban](../05_Open_Source_Deep_Dive/06_Paperclip/03_Adapters_Cost_Governance_and_Kanban_UI.md) | Standard library only<br>仅标准库 |
| `ai_native_app_patterns.py` | [GitHub Curated (1): AI-Native Open-Source Applications](../05_Open_Source_Deep_Dive/07_GitHub_Curated/01_AI_Native_Open_Source_Apps.md) | Standard library only<br>仅标准库 |
| `demystify_by_building.py` | [GitHub Curated (2): Hardcore CS & AI Engineering Repositories](../05_Open_Source_Deep_Dive/07_GitHub_Curated/02_Hardcore_CS_and_AI_Repositories.md) | Standard library only<br>仅标准库 |

### 06 · Interview, Evals & Career | 面试、评测与职业跃迁  (15)

| Example 示例 | Chapter 所在章节 | Dependencies 依赖 |
| :--- | :--- | :--- |
| `harness_graph_loop.py` | [Agent Interview Bible (1): Definition, Autonomy Spectrum & 3-Layer Architecture](../06_AI_Interview_and_Career/01_Agent_Interview_Bible/01_Architecture_and_Selection.md) | Standard library only<br>仅标准库 |
| `skill_router_funnel.py` | [Agent Interview Bible (2): `API / MCP / Skill` Foundation & Dynamic Skill Routing](../06_AI_Interview_and_Career/01_Agent_Interview_Bible/02_Skills_MCP_and_Retrieval_Routing.md) | Standard library only<br>仅标准库 |
| `tool_reliability_suite.py` | [Agent Interview Bible (3): Tool Reliability, Idempotency & Loop Defense](../06_AI_Interview_and_Career/01_Agent_Interview_Bible/03_Tool_Reliability_Idempotency_and_Loops.md) | Standard library only<br>仅标准库 |
| `context_and_handoff.py` | [Agent Interview Bible (4): Context Engineering & Multi-Agent Handoff](../06_AI_Interview_and_Career/01_Agent_Interview_Bible/04_Context_Engineering_and_MultiAgent.md) | Standard library only<br>仅标准库 |
| `memory_and_ledger.py` | [Agent Interview Bible (5): Long-Term Memory, Conflict Resolution & Cross-Session Ledgers](../06_AI_Interview_and_Career/01_Agent_Interview_Bible/05_Memory_System_and_CrossSession_State.md) | Standard library only<br>仅标准库 |
| `intent_funnel_engine.py` | [Agent Interview Bible (6): Multi-Intent Recognition & The Industrial 3-Layer Funnel](../06_AI_Interview_and_Career/01_Agent_Interview_Bible/06_Intent_Recognition_and_Layered_Funnel.md) | Standard library only<br>仅标准库 |
| `eval_and_alerting.py` | [Agent Interview Bible (7): Non-Inflated Evals, Completion Verification & Silent-Drift Alerting](../06_AI_Interview_and_Career/01_Agent_Interview_Bible/07_Evaluation_Alerting_and_Completion.md) | Standard library only<br>仅标准库 |
| `cost_checkpoint_industrial.py` | [Agent Interview Bible (8): Cost Governance, Durable Checkpointing & Industrial Iron Laws](../06_AI_Interview_and_Career/01_Agent_Interview_Bible/08_Cost_Control_Checkpointing_and_Production.md) | Standard library only<br>仅标准库 |
| `vector_db_selector.py` | [Agent Interview Bible (9): The 4 Rulers of Vector DB Selection & Storage Trade-offs](../06_AI_Interview_and_Career/01_Agent_Interview_Bible/09_Vector_DB_Selection_and_Tradeoffs.md) | Standard library only<br>仅标准库 |
| `app_and_output_qa_gate.py` | [Evaluation Methodology (1): Local LLM Quantized Benchmarking & Multimodal AI App QA](../06_AI_Interview_and_Career/02_Evaluation_Methodology/01_LLM_and_App_Quality_Assurance.md) | Standard library only<br>仅标准库 |
| `agent_eval_toolkit.py` | [Evaluation Methodology (2): Agent Evals, Benchmark Adaptation & Top-5 Industry Platforms](../06_AI_Interview_and_Career/02_Evaluation_Methodology/02_Agent_Evals_and_Top5_Industry_Solutions.md) | Standard library only<br>仅标准库 |
| `enterprise_implementation_calc.py` | [Evaluation Methodology (3): Enterprise Agent Implementation Playbook, PASF Scoring & TCO](../06_AI_Interview_and_Career/02_Evaluation_Methodology/03_Enterprise_Agent_Implementation_Guide.md) | Standard library only<br>仅标准库 |
| `eval_set_builder.py` | [Evaluation Methodology (4): Enterprise Agent Eval-Set Construction](../06_AI_Interview_and_Career/02_Evaluation_Methodology/04_Enterprise_Agent_Eval_Set_Construction.md) | Standard library only<br>仅标准库 |
| `career_competency_planner.py` | [Career & Resume (1): AI-Era Career Planning, Core Competencies & 4-Stage Evolution](../06_AI_Interview_and_Career/03_Career_and_Resume/01_AI_Era_Career_Planning_and_Competencies.md) | Standard library only<br>仅标准库 |
| `ai_resume_pro_engine.py` | [Career & Resume (2): High-Converting AI Engineer Resume Guide & Building `AI Resume Pro`](../06_AI_Interview_and_Career/03_Career_and_Resume/02_AI_Engineer_Resume_Guide_and_ResumePro.md) | Standard library only<br>仅标准库 |

---

## 🛡️ Working Principles | 实验原则

- **First principles**: don't just copy code; where an example has assertions, read them: they state what it proves.
  **第一性原理**：别只抄代码；有断言的示例请读断言，它们写明了这个示例要证明什么。
- **Fail fast**: change an input and see which assertion breaks. That is how the mechanism becomes obvious.
  **快速失败**：改一个输入，看哪条断言先失败，机制就一目了然。
- **Share**: found a better trade-off or a bug? Open an issue or a PR.
  **共享**：发现更好的权衡或错误？欢迎提 Issue 或 PR。
