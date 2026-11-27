# 🧠 Module 01: LLM Foundations & Model Engineering | 大模型知识与模型工程

> **"Intelligence is the product of extreme data compression. To predict the next token accurately across all human text, a neural network is forced to discover the underlying laws of logic, syntax, and causality."**  
> **“智能是极致数据压缩的产物。为了在全人类语料的任何语境下准确预测下一个词元，神经网络被迫习得了数据背后潜藏的语法、逻辑与世界运行规律。”**

This module consolidates and upgrades the foundational layers of Artificial Intelligence—from **linear algebra, backpropagation, and the Transformer architecture** to **2026 compute hardware, frontier model selection, local quantization serving (Ollama & vLLM), system prompt reverse-engineering, QLoRA fine-tuning, and AI safety/world models**.

本模块将大模型的核心底座知识进行了体系化重构与 2026 基线升级——从底层的**数学几何直觉、反向传播与 Transformer 架构（含 MoE 与 MLA）**，延伸至**算力芯片与显存核算公式、2026 前沿模型基准对比、本地量化与高并发部署（Ollama & vLLM）、顶级工具系统提示词逆向剖析、LLaMA-Factory QLoRA 微调实战，以及 AI 安全对齐与世界模型前沿**。

---

## 🗺️ Module Architecture | 本模块知识图谱

```mermaid
graph TD
    C1[01. Math & ML/DL Foundations<br/>向量几何、神经网络与反向传播] --> C2[02. Transformer & Emergence<br/>自注意力、MoE/MLA 与智能涌现]
    C2 --> C3[03. AI Hardware & VRAM Math<br/>全球算力芯片、显存公式与本地工作站]
    C3 --> C4[04. 2026 Frontier Models Selection<br/>推理基准 vs 代理基准、System 1/2 选型]
    C4 --> C5[05. Local Serving & Quantization<br/>GGUF 量化、Ollama、vLLM 与原生 API]
    C5 --> C6[06. Prompt Eng & System Prompts<br/>结构化提示词与顶级 AI 工具逆向剖析]
    C6 --> C7[07. Fine-Tuning with LLaMA-Factory<br/>SFT/DPO 与 QLoRA 4-bit 垂直微调实战]
    C7 --> C8[08. Safety, Alignment & World Models<br/>注入防御、HHH 对齐、世界模型与具身智能]
```

---

## 📂 Chapters in This Module | 本模块章节列表

| Chapter | Title (EN / ZH) | Key Engineering Topics |
| :--- | :--- | :--- |
| **[01](./01_Math_and_ML_Foundations.md)** | **Math & ML/DL Fundamentals**<br>AI 数学基础与深度学习核心原理 | Word Embedding Geometry ($12288$-D), Cosine vs. L2 Distance, MNIST Feature Extraction, 4-Step Backpropagation, Softmax & Temperature/Top-P Sampling |
| **[02](./02_Transformer_and_Emergence.md)** | **Transformer Architecture & Emergent Intelligence**<br>Transformer 架构深度解析与大模型智能涌现机制 | Q/K/V Self-Attention, Multi-Head Attention, MoE & MLA, Pre-training $\rightarrow$ SFT $\rightarrow$ RLHF, "Compression is Intelligence", GPT vs. ChatGPT Hybrid Architecture |
| **[03](./03_AI_Hardware_and_Workstation.md)** | **AI Hardware Landscape & Local Workstation Guide**<br>全球 AI 算力硬件格局与本地工作站选型配置 | Top 10 Global AI Chips (Blackwell, Ascend, TPU), Exact VRAM Calculation Formula (Weights + KV Cache), RTX 3060 128K Context CPU-Fallback Debugging Case |
| **[04](./04_Frontier_Models_Benchmark_and_Selection.md)** | **2026 Frontier Models Benchmark & Selection Strategy**<br>2026 前沿大模型深度对比与选型策略（通用 vs 领域专家） | DeepSeek-V3.2/R1 vs. GPT-5/o3 vs. Claude 4.5/4.6 vs. Gemini 3.0 vs. Qwen3, Reasoning vs. Agentic Benchmarks, System 1 vs. System 2 Selection |
| **[05](./05_Local_Serving_Quantization_Ollama_vLLM.md)** | **Local Deployment, Quantization & High-Concurrency Serving**<br>本地部署、模型量化原理与高并发推理（Ollama & vLLM） | FP16/INT8/Q4_K_M Quantization, `llama.cpp` GGUF Conversion, Ollama CLI & Modelfile, vLLM PagedAttention, Stateless OpenAI API & Context Caching |
| **[06](./06_Prompt_Engineering_and_System_Prompts.md)** | **Structured Prompt Engineering & System Prompts Reverse Analysis**<br>结构化提示词工程与顶级 AI 工具系统提示词逆向剖析 | CRISPE/TRACE/CoT/ToT/PoT Frameworks, XML Tagging (`<thinking>`, `<rules>`), Reverse-Engineering Cursor, v0 & Claude Artifacts System Prompts |
| **[07](./07_Fine_Tuning_LLaMA_Factory_QLoRA.md)** | **Fine-Tuning in Action: LLaMA-Factory & QLoRA (4-bit)**<br>大模型微调实战：LLaMA-Factory 与 QLoRA 4-bit 调优指南 | RAG vs. Fine-Tuning Decision Boundary, Alpaca/ShareGPT Data Prep, LoRA/QLoRA/DPO Configs, Consumer GPU (12GB–24GB) OOM Tuning & GGUF Export |
| **[08](./08_Safety_Alignment_and_World_Models.md)** | **AI Safety, Alignment & Frontier World Models**<br>AI 安全对齐、提示注入防御与世界模型/具身智能前沿 | HHH & Constitutional AI, Direct/Indirect Prompt Injection Defense, Sora vs. V-JEPA World Models, and VLA Embodied AI Robotics |
