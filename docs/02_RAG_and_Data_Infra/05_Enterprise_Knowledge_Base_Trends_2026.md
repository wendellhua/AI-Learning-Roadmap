# Enterprise AI Knowledge Base Trends & CodeWiki Architecture | 企业级 AI 知识库建设趋势与代码知识库架构

> **Bottom Line Up Front | 结论先行**  
> 1. **RAG is not dead; single-pass naive RAG is.** RAG has become one part of **context engineering**, alongside agentic hybrid retrieval, GraphRAG, cache-augmented generation (CAG), memory, and Karpathy-style LLM wikis.  
>    **RAG 没有过时，过时的是“单次朴素检索”。** RAG 已成为**上下文工程**的一部分，与 Agentic 混合检索、GraphRAG、缓存增强生成（CAG）、记忆系统以及 Karpathy 式 LLM Wiki 并列。  
> 2. **Retrieval narrows; long context synthesizes.** For large corpora, retrieval stays far cheaper and faster than stuffing everything into every prompt.  
>    **检索负责缩小范围，长上下文负责综合推理。** 对于大规模语料，检索依然比把所有内容塞进每次提示词便宜得多、快得多。  
> 3. **Code needs syntax-aware pipelines.** Splitting code by character count cuts functions in half; production code knowledge bases use AST chunking, lexical + vector + symbol search, and line-level citations.  
>    **代码需要语法感知的流水线。** 按字符数切分代码会把函数拦腰截断；生产级代码知识库采用 AST 分块、关键词 + 向量 + 符号三路检索，以及行级引用溯源。

---

## 1. Context Engineering and Karpathy's LLM Wiki | 上下文工程与 Karpathy 的 LLM Wiki

### 1.1 What the LLM Wiki Pattern Actually Proposes | LLM Wiki 模式的真实含义

In April 2026 Andrej Karpathy shared an "LLM Knowledge Bases" pattern (with an accompanying `llm-wiki` gist). Some headlines framed it as "the end of RAG", but Karpathy scoped it to **curated, medium-sized personal or team research collections (roughly 100 sources, up to about 400,000 words)**, not large multi-tenant enterprise data.

2026 年 4 月，Andrej Karpathy 分享了“LLM 知识库”模式（并附有 `llm-wiki` gist）。部分媒体把它渲染成“RAG 的终结”，但 Karpathy 明确把它限定在**精选的、中等规模的个人或团队研究资料（约 100 篇来源、最多约 40 万词）**，而不是大规模多租户的企业数据。

The core idea is to let the LLM act as a **librarian that compiles knowledge once**, rather than a reader that skims raw chunks on every question.

它的核心思想是：让大模型充当**一次性整理知识的图书管理员**，而不是每次提问时才临时翻阅原始片段的读者。

| Dimension | Traditional RAG | LLM Wiki Pattern |
| :--- | :--- | :--- |
| **Model's role**<br>模型角色 | Reads retrieved chunks at query time.<br>在提问时阅读检索到的片段。 | Compiles sources into linked Markdown pages at ingest time.<br>在导入时把资料编译成相互链接的 Markdown 页面。 |
| **Knowledge growth**<br>知识积累 | Starts from scratch on every query.<br>每次查询都从零开始。 | Each new source updates related pages and flags contradictions.<br>每个新来源都会更新相关页面并标注矛盾。 |
| **Operations**<br>核心操作 | Chunk → embed → retrieve → generate.<br>分块 → 向量化 → 检索 → 生成。 | **Ingest** (update `wiki/` and `index.md`), **Query** (route via the index, write good answers back), **Lint** (fix contradictions, stale claims, orphan pages).<br>**导入**（更新 `wiki/` 与 `index.md`）、**查询**（通过索引定位并回填优质答案）、**体检**（修复矛盾、过时内容与孤立页面）。 |
| **Scale**<br>适用规模 | Millions to billions of chunks, multi-tenant, frequent change.<br>数百万到数十亿片段、多租户、频繁变更。 | Up to ~400K words, single team or topic.<br>约 40 万词以内，单一团队或主题。 |

### 1.2 Three Switches for Choosing an Architecture | 选择架构的三个开关

Instead of asking "RAG or long context?", check three properties of your corpus: **scale, rate of change, and access control**.

不要问“用 RAG 还是长上下文”，而是检查语料的三个属性：**规模、变化频率与权限控制**。

```mermaid
graph TD
    S["Corpus properties 语料特征"] --> A{"Small, stable, no per-user permissions?<br/>小、稳定、无细粒度权限？"}
    A -->|"Yes 是"| CAG["CAG / long context<br/>缓存长提示词，无需检索"]
    A -->|"Medium, curated research<br/>中等规模、精选资料"| Wiki["LLM Wiki<br/>一次编译、持续体检"]
    A -->|"Large, changing, or permissioned<br/>大规模、常变化或有权限"| B{"Many multi-hop questions?<br/>多跳问题多吗？"}
    B -->|"No 否"| H["Agentic hybrid RAG<br/>Agentic 混合检索"]
    B -->|"Yes 是"| G["GraphRAG + hybrid retrieval<br/>图谱增强 + 混合检索"]
```

- **CAG (cache-augmented generation):** preload a small, stable corpus into a cached prompt; with prompt caching, repeated reads are billed at a large discount.  
  **CAG（缓存增强生成）：**把小而稳定的语料预先放进可缓存的提示词，借助前缀缓存，重复读取的费用大幅降低。
- **Retrieval remains cheaper at scale.** Public analyses report retrieval to be roughly an order of magnitude or more cheaper than long-context stuffing for typical workloads; measure on your own data.  
  **规模大时检索依然更便宜。** 公开分析显示，在典型负载下检索比长上下文硬塞便宜一个数量级以上；具体请用自己的数据测算。

---

## 2. Enterprise Knowledge Base Practices | 企业级知识库工程实践

### 2.1 Open-Source Platforms | 主流开源平台

| Project | License | Positioning | Notable Features |
| :--- | :---: | :--- | :--- |
| **RAGFlow** | Apache-2.0 | RAG engine focused on deep document understanding.<br>以深度文档理解为核心的 RAG 引擎。 | DeepDoc parsing, domain chunking templates, chunk-level citations, built-in GraphRAG.<br>DeepDoc 解析、领域分块模板、片段级引用、内置 GraphRAG。 |
| **Dify** | Apache-2.0 | Low-code LLM app and agent platform.<br>低代码大模型应用与 Agent 平台。 | Visual workflows, model routing, team permissions; can use RAGFlow as an external knowledge source.<br>可视化工作流、模型路由、团队权限；可将 RAGFlow 作为外部知识库接入。 |
| **LightRAG** | MIT | Lightweight graph-based RAG.<br>轻量级图谱 RAG。 | Local entity + global theme retrieval, incremental graph updates.<br>局部实体检索 + 全局主题检索，支持增量更新图谱。 |
| **WeKnora** | Open source | Enterprise knowledge platform with an auto-maintained wiki mode.<br>带自动维护 Wiki 模式的企业知识平台。 | RAG + ReAct agent + wiki mode, multi-tenant RBAC, IM connectors.<br>RAG + ReAct Agent + Wiki 模式，多租户权限，对接 IM 工具。 |

### 2.2 Three Engineering Practices | 三项核心工程实践

1. **Separate control, data, and governance planes.** The control plane handles tenants, model routing, and index versions; the data plane runs async ingestion separately from low-latency retrieval; the governance plane covers tracing, cost tracking, and regression gates.  
   **控制面、数据面、治理面分离。** 控制面负责租户、模型路由与索引版本；数据面把异步导入与低延迟检索分开；治理面负责链路追踪、成本统计与回归门禁。
2. **Isolate tenants at every layer.** Enforce `tenant_id` at the API gateway (from the JWT), in object storage paths, and as a vector-search pre-filter.  
   **在每一层隔离租户。** 在 API 网关（从 JWT 获取）、对象存储路径以及向量检索的前置过滤中都强制使用 `tenant_id`。
3. **Gate releases with the RAG triad.** Before switching to a new chunking strategy or embedding model, run 50–100 evaluation questions and check context recall and precision, faithfulness, and answer relevance with tools such as RAGAS or DeepEval.  
   **用 RAG 评测三角把关发布。** 在切换分块策略或向量模型之前，用 50–100 道评测题，借助 RAGAS 或 DeepEval 检查上下文召回与精度、忠实度和答案相关性。

---

## 3. Code Knowledge Bases (CodeWiki) | 代码知识库（CodeWiki）

Turning a large repository into a reliable knowledge base for coding agents and engineering Q&A needs a pipeline that understands code structure.

要把大型代码仓库变成可供编码 Agent 与工程问答使用的可靠知识库，需要一条理解代码结构的流水线。

```mermaid
graph LR
    Git["Git repo 代码仓库"] -->|"1. incremental trigger<br/>增量触发：git hook + 哈希比对"| AST["2. tree-sitter parse<br/>语法树解析"]
    AST -->|"3. AST chunking + scope header<br/>按函数/类分块并附作用域信息"| Idx[("4. lexical + vector + symbol index<br/>关键词 + 向量 + 符号三路索引")]
    Idx -->|"5. hybrid recall + RRF<br/>混合召回与融合"| Rr["6. rerank 精排"]
    Rr -->|"7. answer with file:line citations<br/>带文件与行号引用的回答"| Out["Verified answer 已校验答案"]
```

1. **AST-aware chunking.** `tree-sitter` parses 40+ languages and tolerates broken files. Splitting along functions and classes and prepending file path, class, imports, and line range to each chunk improved retrieval and code-generation benchmarks in the cAST paper (ACL Findings 2025).  
   **基于语法树的分块。** `tree-sitter` 支持 40 多种语言，并能容忍语法不完整的文件。按函数和类切分，并在每个片段前加上文件路径、所属类、导入与行号范围——cAST 论文（ACL Findings 2025）表明这能提升检索与代码生成基准成绩。
2. **Three retrieval paths.** Dense code embeddings for natural-language questions, lexical or trigram search (BM25, Zoekt) for exact identifiers, and a symbol or call graph for questions like "who calls `process_payment()`?".  
   **三路检索。** 用代码向量回答自然语言问题，用关键词或三元组检索（BM25、Zoekt）匹配精确的标识符，用符号或调用图回答“谁调用了 `process_payment()`”这类问题。
3. **Incremental freshness.** Git hooks plus file-hash comparison re-parse and re-embed only changed files, keeping the index current within seconds to minutes.  
   **增量保鲜。** 通过 Git 钩子与文件哈希比对，只重新解析和向量化变更的文件，让索引在秒级到分钟级保持最新。
4. **Mechanical citation checks.** Require every claim to cite `path:start-end` (optionally with a commit SHA), and verify in code that the cited range exists in the retrieved chunks.  
   **机械化引用校验。** 要求每个结论都引用 `路径:起始行-结束行`（可附提交哈希），并用代码校验引用范围确实存在于检索到的片段中。
5. **Tool choices.** A self-hosted open-source stack can combine Onyx (Q&A with citations), Tabby (repository-aware code assistant), and Zoekt (fast code search), or a custom `tree-sitter` + embeddings + vector DB + LangGraph pipeline. Check that projects are still actively maintained before adopting them.  
   **工具选择。** 可自托管的开源组合包括 Onyx（带引用的问答）、Tabby（仓库感知的编码助手）与 Zoekt（快速代码搜索），也可以自建 `tree-sitter` + 向量模型 + 向量库 + LangGraph 流水线。采用前请确认项目仍在积极维护。

### 3.1 Runnable Example: AST Chunking with tree-sitter | 可运行示例：用 tree-sitter 做语法树分块

```bash
uv init ast-chunk && cd ast-chunk
uv add "tree-sitter>=0.22" tree-sitter-python
```

```python
# ast_chunk.py
import tree_sitter_python as tspython
from tree_sitter import Language, Parser

SOURCE = '''
import os

class PaymentService:
    def process_payment(self, order_id: int) -> bool:
        return self._charge(order_id)

    def _charge(self, order_id: int) -> bool:
        return True

def main():
    print(PaymentService().process_payment(1))
'''

CHUNK_TYPES = {"function_definition", "class_definition", "decorated_definition"}


def chunk_python(path: str, source: str) -> list[dict]:
    parser = Parser(Language(tspython.language()))
    tree = parser.parse(source.encode("utf-8"))
    imports = [n.text.decode() for n in tree.root_node.children if n.type.startswith("import")]
    chunks = []
    for node in tree.root_node.children:
        if node.type in CHUNK_TYPES:
            start, end = node.start_point[0] + 1, node.end_point[0] + 1
            header = f"# file: {path} lines {start}-{end}\n# imports: {', '.join(imports) or 'none'}\n"
            chunks.append({"citation": f"{path}:{start}-{end}", "text": header + node.text.decode()})
    return chunks


def main() -> None:
    for c in chunk_python("payment.py", SOURCE):
        print(c["citation"])
        print(c["text"], "\n---")


if __name__ == "__main__":
    main()
```

```bash
uv run ast_chunk.py   # each class or function becomes one chunk with a citation / 每个类或函数成为一个带引用的片段
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Does a 1M-token context window make RAG obsolete?"**  
   **“百万 Token 上下文窗口是否让 RAG 过时了？”**  
   *Hint: no for large, changing, or permissioned corpora; yes-ish for small stable ones (CAG).*  
   *提示：对大规模、常变化或有权限的语料并不会；对小而稳定的语料可考虑 CAG。*
2. **"When would you choose an LLM wiki over a vector-based RAG system?"**  
   **“什么时候会选择 LLM Wiki 而不是向量检索式 RAG？”**  
   *Hint: curated, medium-sized research topics that benefit from compiled, cross-linked synthesis.*  
   *提示：精选的、中等规模的研究主题，适合编译成相互链接的综合知识。*
3. **"Why does fixed-size chunking hurt code retrieval, and what do you do instead?"**  
   **“为什么固定长度分块会损害代码检索？应该怎么做？”**  
   *Hint: it splits functions and loses scope; use AST chunks with scope headers.*  
   *提示：它会切断函数并丢失作用域信息；应使用带作用域头信息的语法树分块。*
4. **"How do you prevent a code assistant from citing lines that do not exist?"**  
   **“如何防止代码助手引用根本不存在的代码行？”**  
   *Hint: require `path:start-end` citations and verify them against retrieved chunks in code.*  
   *提示：强制使用 `路径:起止行` 引用，并用代码校验其是否存在于检索结果中。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can apply the three switches (scale, change, permissions) to choose between CAG, LLM wiki, hybrid RAG, and GraphRAG.  
      我能用三个开关（规模、变化、权限）在 CAG、LLM Wiki、混合 RAG 与 GraphRAG 之间做选择。
- [ ] I can explain the ingest, query, and lint operations of the LLM wiki pattern.  
      我能解释 LLM Wiki 的导入、查询与体检三种操作。
- [ ] I can describe the control, data, and governance planes of a knowledge platform.  
      我能描述知识平台的控制面、数据面与治理面。
- [ ] I ran `ast_chunk.py` and got one chunk per class or function with citations.  
      我运行了 `ast_chunk.py`，并得到了按类或函数切分、带引用的片段。

## 📚 References | 参考资料

1. Anthropic — *Effective context engineering for AI agents*. <https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents>
   上下文选取、压缩与裁剪的官方实践总结。
2. Anthropic — *Introducing Contextual Retrieval*. <https://www.anthropic.com/news/contextual-retrieval>
   为分块补充上下文以提升检索命中的做法。
3. Lewis et al. — *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*, 2020. <https://arxiv.org/abs/2005.11401>
   RAG 概念的原始论文。
4. Microsoft — *GraphRAG*. <https://github.com/microsoft/graphrag>
   面向复杂知识库的图增强检索官方实现。
