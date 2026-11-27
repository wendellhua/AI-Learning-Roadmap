# 🗄️ Module 02: RAG, Knowledge Engineering & Data Infra | 知识库工程、RAG 与数据基座

> **"Retrieval quality is 90% determined by document parsing, structure-aware chunking, hybrid recall (Dense + BM25), and Cross-Encoder reranking—not by swapping in a more expensive LLM. When retrieval is accurate, a small model answers brilliantly; when retrieval returns garbage, even the largest model hallucinates."**  
> **“知识库问答质量的 90% 取决于『深度文档解析 + 结构感知分块 + 稠密/稀疏混合召回 + Cross-Encoder 精排』，而不是盲目更换更昂贵的大模型。检索准了，轻量模型也能精准作答；检索全是噪音，再强大的模型也难逃幻觉。”**

Many AI tutorials treat RAG as a 10-line toy script (`load_pdf -> split -> chroma -> llm`). In real-world production, however, building a high-precision, low-latency knowledge engine requires a rock-solid **Data & Storage Infrastructure**. This module bridges **modern Python engineering (`uv` & `Jupyter`)**, **production relational/analytical storage (`PostgreSQL`, `Redis`, `DuckDB-Wasm`)**, **billion-scale Vector Databases (`Milvus`, `Qdrant`, `pgvector`)**, **Agentic RAG & GraphRAG (`MinerU`, `RAGFlow`, `LightRAG`)**, and **2026 Context Engineering (`Karpathy LLM-Wiki` & `tree-sitter` Code Knowledge Bases)**.

市面上大多数教程将 RAG 简化为十几行玩具代码，但在企业级生产环境中，高可靠知识引擎的背后是一整套严密的**数据与存储基础设施**。本模块从**现代 Python 研发底座（`uv` 与 `Jupyter` 内核）**出发，贯通**生产级关系型/缓存/分析型存储（`MySQL`/`PostgreSQL`/`Redis`/`DuckDB-Wasm` 千万级客户端 OLAP）**、**向量数据库与混合检索重排序（`Milvus`/`Qdrant` + `BM25` + `RRF` + `Cross-Encoder`）**、**复杂文档解析与自愈式 Agentic RAG / GraphRAG**，直至 **2026 上下文工程（Context Engineering）、Karpathy 式 `LLM-Wiki` 与 AST 代码知识库架构**。

---

## 🗺️ Module Architecture | 本模块知识图谱

```mermaid
graph TD
    D1[01. Modern Python Toolchain<br/>Astral uv (PubGrub/CAS) & Jupyter ZeroMQ] --> D2[02. Production Storage & DuckDB OLAP<br/>MySQL/PG Internals, Redis CDC & DuckDB-Wasm 10M-Row Engine]
    D2 --> D3[03. Vector Databases & Hybrid Search<br/>Milvus/Qdrant/pgvector, Dense+BM25, RRF & Reranker]
    D3 --> D4[04. From Naive RAG to Agentic & GraphRAG<br/>MinerU/RAGFlow, Structure Chunking, Corrective LangGraph RAG]
    D4 --> D5[05. 2026 Knowledge Trends & CodeWiki<br/>Context Engineering, CAG, Karpathy LLM-Wiki & tree-sitter cAST]
```

---

## 📂 Chapters in This Module | 本模块章节列表

| Chapter | Title (EN / ZH) | Key Engineering Topics |
| :--- | :--- | :--- |
| **[01](./01_Modern_Python_Toolchain_uv_Jupyter.md)** | **Modern AI Python Toolchain: `uv` & Jupyter Engineering**<br>现代 AI 研发环境底座：`uv` 极速包管理与 Jupyter 工程手册 | Astral `uv` (HTTP Range Metadata Fast-Path, CAS Hardlinks, PEP 723, Multi-Stage Docker), Jupyter ZeroMQ 5-Channel Protocol, Git `jupytext` & VRAM Cleanup |
| **[02](./02_Production_Storage_and_DuckDB_OLAP.md)** | **Production Database Storage & DuckDB Client-Side OLAP**<br>现代生产级存储指南与 DuckDB 千万级数据分析引擎架构 | InnoDB WAL/MVCC/Gap-Lock Deadlocks, PG Vacuum & GIN/HNSW, Redis SingleFlight & Binlog CDC, DuckDB-Wasm + OPFS + Arrow 10M-Row Browser OLAP |
| **[03](./03_Vector_Databases_Milvus_Qdrant.md)** | **Vector Databases & Hybrid Search: Milvus & Qdrant**<br>向量数据库底层原理、选型框架与 Milvus/Qdrant 混合检索重排序实战 | 4-Ruler Vector DB Selection, `FLAT`/`IVF`/`HNSW` Trade-offs, Dense vs. Sparse (`BM25`), `pymilvus` Hybrid Search (`WeightedRanker` vs. `RRFRanker` vs. `Cross-Encoder`) |
| **[04](./04_RAG_Evolution_to_Agentic_and_GraphRAG.md)** | **From Naive RAG to Agentic RAG & GraphRAG**<br>RAG 架构演进：从基础检索、RAGFlow 到 Agentic RAG 与 GraphRAG | Offline/Online Asymmetric Retrieval, `MinerU` & `RAGFlow DeepDoc`, Fixing `strip_headers` Chunking Trap, `2-Step` vs. Corrective `Agentic RAG` in LangGraph |
| **[05](./05_Enterprise_Knowledge_Base_Trends_2026.md)** | **2026 Enterprise AI Knowledge Base & CodeWiki Architecture**<br>2026 企业级 AI 知识库建设深度调研与代码知识库选型报告 | Context Engineering Pyramid, Karpathy's `LLM-Wiki` (Ingest/Query/Lint), CAG vs. RAG, Blue-Green Index Switching, RAG Triad Evals, and `tree-sitter` cAST Code Knowledge Base |
