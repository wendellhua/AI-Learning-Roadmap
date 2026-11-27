# From Naive RAG to Agentic RAG & GraphRAG | RAG 架构演进：从基础检索、RAGFlow 到 Agentic RAG 与 GraphRAG

> **First-Principles Insight | 第一性原理洞察**  
> **Naive RAG** is an open loop: `query → embed → top-k → generate`. If the first retrieval returns noise, the model hallucinates or gives up. Modern RAG improves every stage: **layout-aware parsing** (MinerU, RAGFlow DeepDoc) keeps tables and reading order intact; **structure-aware chunking** keeps semantic units together; **agentic RAG** grades evidence and rewrites the query until it finds good chunks; and **GraphRAG** (LightRAG) answers multi-hop questions across documents.  
> **朴素 RAG** 是一条开环流水线：`查询 → 向量化 → 取前 k 条 → 生成`。只要第一次检索返回的是噪音，模型就只能胡编或放弃。现代 RAG 在每个环节都做了升级：**版面感知解析**（MinerU、RAGFlow DeepDoc）保留表格与阅读顺序；**结构感知分块**让语义单元保持完整；**Agentic RAG** 会评估证据质量并改写查询，直到找到可靠片段；**GraphRAG**（LightRAG）则能回答跨文档的多跳问题。

---

## 1. The Two-Phase Pipeline | RAG 双阶段全流程

```mermaid
graph TD
    subgraph "Offline ingestion 离线构建"
        Raw["PDF / Word / Excel / wiki<br/>多源文档"] -->|"1. layout-aware parse<br/>版面级解析"| MD["Structured Markdown + tables<br/>结构化 Markdown 与表格"]
        MD -->|"2. structure-aware split<br/>结构感知分块"| Ch["Chunks with header context + hash IDs<br/>带标题上下文与哈希 ID 的片段"]
        Ch -->|"3. embed_documents + BM25<br/>文档向量化与稀疏索引"| VS[("Hybrid vector store<br/>混合向量库")]
    end
    subgraph "Online answering 在线问答"
        Q["Question 问题"] -->|"embed_query"| R["Hybrid recall → rerank<br/>混合召回 → 精排"]
        VS <--> R
        R --> G{"Grade evidence<br/>证据是否相关充分？"}
        G -->|"no 否: rewrite 改写查询"| Q
        G -->|"yes 是"| A["Cited answer<br/>带引用的回答"]
    end
```

### 1.1 Three Rules for Embeddings | 向量化的三条铁律

1. **Use `embed_query` for questions and `embed_documents` for passages.** Many embedding models (Qwen3-Embedding, BGE, E5) are asymmetric: queries get an instruction prefix and passages do not. Embedding a query as a document noticeably hurts recall.  
   **问题用 `embed_query`，文档用 `embed_documents`。** 许多向量模型（Qwen3-Embedding、BGE、E5）是非对称的：查询会加指令前缀，文档不会。把查询当作文档来向量化会明显降低召回率。
2. **Make updates idempotent with content hashes.** Random UUIDs or sequential IDs leave stale chunks behind when a document is revised. Derive IDs such as `sha256(source:chunk_index:content_hash)` and delete old chunks by `source` before inserting the new version.  
   **用内容哈希实现幂等更新。** 随机 UUID 或顺序编号会在文档修订后遗留过期片段。应使用 `sha256(来源:片段序号:内容哈希)` 这类确定性 ID，并在写入新版本前按 `source` 删除旧片段。
3. **Switch embedding models with blue-green indexes.** Vectors from different models live in different spaces. Build the new collection in the background, validate it on your evaluation set, then switch the active index pointer atomically.  
   **用蓝绿索引切换向量模型。** 不同模型的向量处于不同空间。应在后台构建新集合，用评测集验证后，再原子地切换当前生效的索引指针。

---

## 2. Parsing and Chunking | 文档解析与分块

### 2.1 Why Basic PDF Loaders Fall Short | 为什么基础 PDF 解析器不够用

Simple text extractors such as `pypdf` read PDFs linearly. They scramble two-column layouts, break merged-cell tables, and drop formulas and diagrams.

`pypdf` 这类简单文本提取器按线性顺序读取 PDF，会打乱双栏排版、破坏合并单元格表格，并丢失公式和图表。

| Tool | License | Strengths |
| :--- | :---: | :--- |
| **MinerU** (OpenDataLab) | Apache-2.0 | Strong on Chinese, academic, and financial PDFs: layout detection, formula recognition, table reconstruction, header/footer removal.<br>擅长中文、学术与财报类 PDF：版面检测、公式识别、表格还原、去除页眉页脚。 |
| **RAGFlow DeepDoc** | Apache-2.0 | Visual layout parsing, domain chunking templates (Laws, Paper, Manual, Table, Q&A), and citation highlighting.<br>视觉版面解析，提供法律、论文、手册、表格、问答等分块模板，并支持引用高亮。 |
| **Docling** (IBM) | MIT | Multi-format parsing (PDF, DOCX, PPTX, XLSX, HTML) with good table extraction.<br>支持多种格式解析（PDF、DOCX、PPTX、XLSX、HTML），表格提取能力强。 |

**Tables and figures | 表格与图片的处理**

1. **Do not let a character splitter cut a table in half.** Keep the table as one chunk, or index an LLM-written summary while storing the full table in metadata for generation.  
   **不要让字符切分器把表格切成两半。** 要么把整张表作为一个片段，要么为表格生成摘要用于检索，同时把完整表格存入元数据供生成使用。
2. **Turn diagrams into text.** During ingestion, run a vision-language model to describe each figure and index that description with the image link.  
   **把图片转成文字。** 在离线构建时用视觉语言模型为每张图生成描述，并把描述与图片链接一起入库。

### 2.2 Fixing the Missing-Header Problem | 修复标题丢失问题

With `strip_headers=True` (the default), `MarkdownHeaderTextSplitter` moves headings into metadata and leaves only body text in `page_content`. Vector stores embed only `page_content`, so a chunk under "### Confucius' educational ideas" that never mentions Confucius in its body becomes hard to retrieve.

`MarkdownHeaderTextSplitter` 默认 `strip_headers=True`，会把标题移到元数据，只在 `page_content` 中保留正文。而向量库只对 `page_content` 做向量化，于是“### 孔子的教育思想”下面那段正文如果没有出现“孔子”二字，就很难被检索到。

The fix is to put the header path back into the text before embedding:

解决方法是在向量化之前，把标题路径重新写回正文：

```bash
uv init chunk-demo && cd chunk-demo
uv add langchain-text-splitters
```

```python
# split_with_headers.py
from langchain_core.documents import Document
from langchain_text_splitters import MarkdownHeaderTextSplitter, RecursiveCharacterTextSplitter

SAMPLE = """# Chapter 1 Education Overview
## Section 3 Classical Educators
### Confucius' educational ideas
He advocated teaching without discrimination and teaching students according to their aptitude.
The goal of education was to cultivate gentlemen of virtue.
"""


def split_markdown_with_context(text: str, source: str) -> list[Document]:
    by_header = MarkdownHeaderTextSplitter(
        headers_to_split_on=[("#", "h1"), ("##", "h2"), ("###", "h3")], strip_headers=True
    ).split_text(text)
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=500, chunk_overlap=80, separators=["\n\n", "\n", "。", ".", " "]
    )
    chunks = []
    for doc in splitter.split_documents(by_header):
        path = " > ".join(doc.metadata[k] for k in ("h1", "h2", "h3") if k in doc.metadata)
        doc.page_content = f"[Section: {path}]\n{doc.page_content}" if path else doc.page_content
        doc.metadata["source"] = source
        chunks.append(doc)
    return chunks


def main() -> None:
    for c in split_markdown_with_context(SAMPLE, "education.md"):
        print(c.page_content, "\n---")


if __name__ == "__main__":
    main()
```

```bash
uv run split_with_headers.py   # each chunk now starts with its header path / 每个片段都带上了标题路径
```

---

## 3. Three Generations of RAG Orchestration | 三代 RAG 编排架构

| Architecture | How It Works | Pros & Cons | Best For |
| :--- | :--- | :--- | :--- |
| **2-step RAG**<br>两步固定式 | Always retrieve, augment the prompt, then generate (one model call).<br>每次都先检索、拼接提示词，再生成（一次模型调用）。 | Fast and predictable, but searches even for "hello" and struggles with follow-ups like "what about him?" without a query-rewriting step.<br>快速可控，但连“你好”也会检索；没有查询改写时难以处理“那他呢？”这类追问。 | High-QPS single-turn FAQ bots.<br>高并发单轮 FAQ 机器人。 |
| **Tool-based agentic RAG**<br>工具化自主检索 | Retrieval is a tool; the model decides when to search and rewrites the query.<br>把检索封装为工具，由模型决定何时检索并改写查询。 | Skips needless searches and handles pronouns; latency varies.<br>可跳过不必要的检索并处理指代，但延迟不固定。 | Assistants mixing RAG with other tools.<br>同时需要检索与其他工具的助手。 |
| **Corrective agentic RAG**<br>状态图自愈闭环 | Graph: retrieve → grade evidence → rewrite and retry (bounded) → cited answer.<br>状态图：检索 → 评估证据 → 改写重试（有上限）→ 带引用回答。 | Highest precision; a retry limit prevents loops.<br>精度最高；重试上限防止死循环。 | Technical support, legal, medical, compliance Q&A.<br>技术支持、法律、医疗、合规问答。 |
| **GraphRAG** (LightRAG, RAGFlow) | Extracts entities and relations at ingest time and combines graph traversal with vector search.<br>构建时抽取实体与关系，查询时结合图遍历与向量检索。 | Strong on multi-hop and cross-document questions; extraction is costly.<br>擅长多跳与跨文档问题，但抽取成本较高。 | Investigations, dependency tracing, organizational knowledge.<br>调查分析、依赖追踪、组织知识。 |

### 3.1 Runnable Corrective Agentic RAG with LangGraph | 可运行的 LangGraph 自愈式 Agentic RAG

The script uses a tiny in-memory corpus with a simple BM25-like scorer plus RRF, so you only need an API key to run it.

脚本内置了一个小型内存语料库，并用简化的类 BM25 打分加 RRF 融合实现检索，只需配置一个 API Key 即可运行。

```bash
uv init corrective-rag && cd corrective-rag
uv add langgraph langchain-openai pydantic python-dotenv
```

```ini
# .env
LLM_API_KEY=sk-your-key
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
```

```python
# corrective_rag.py
import asyncio
import math
import os
import re
from collections import Counter
from typing import Literal, TypedDict

from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field

load_dotenv()

CORPUS = [
    {"doc_id": "DOC-PG-01", "title": "PostgreSQL 53300 too_many_connections",
     "content": "SQLSTATE 53300 means max_connections is reached. Add PgBouncer, cap the pool at max_size=20, and kill idle-in-transaction sessions.",
     "tags": "database connection pool exhausted postgres 53300"},
    {"doc_id": "DOC-REDIS-02", "title": "Redis CROSSSLOT error",
     "content": "In Redis Cluster, multi-key commands across slots fail with CROSSSLOT. Use hash tags like {user_1001}.",
     "tags": "cache redis cluster slot crossslot"},
    {"doc_id": "DOC-K8S-03", "title": "Kubernetes exit code 137",
     "content": "Exit code 137 means OOMKilled. Check resources.limits.memory and shrink per-session state.",
     "tags": "container k8s memory oom 137 crash"},
    {"doc_id": "DOC-HR-04", "title": "Office perks", "content": "Free coffee every Wednesday afternoon.",
     "tags": "perks coffee"},
]


def tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9_]+|[\u4e00-\u9fa5]", text.lower())


def hybrid_search(query: str, top_k: int = 2, k: int = 60) -> list[dict]:
    q = set(tokenize(query))
    lexical = sorted(CORPUS, key=lambda d: -sum(1 + math.log1p(c) for t, c in Counter(tokenize(d["title"] + " " + d["content"])).items() if t in q))
    semantic = sorted(CORPUS, key=lambda d: -len(q & set(tokenize(d["tags"]))))
    scores: dict[str, float] = {}
    for ranking in (lexical, semantic):
        for rank, doc in enumerate(ranking, start=1):
            scores[doc["doc_id"]] = scores.get(doc["doc_id"], 0.0) + 1.0 / (k + rank)
    by_id = {d["doc_id"]: d for d in CORPUS}
    return [by_id[i] for i in sorted(scores, key=scores.get, reverse=True)[:top_k]]


class State(TypedDict):
    question: str
    query: str
    candidates: list[dict]
    verified: list[dict]
    rewrites: int
    answer: str


class Grade(BaseModel):
    is_relevant: bool = Field(description="True only if the chunk contains evidence that answers the question")
    reason: str


def build_graph(llm: ChatOpenAI):
    # DeepSeek supports function calling but not json_schema, so set the method explicitly
    # DeepSeek 支持函数调用但不支持 json_schema，因此显式指定 method
    grader = llm.with_structured_output(Grade, method="function_calling")

    async def retrieve(s: State) -> dict:
        return {"candidates": hybrid_search(s["query"])}

    async def grade(s: State) -> dict:
        kept = []
        for d in s["candidates"]:
            g: Grade = await grader.ainvoke(f"Question: {s['question']}\nChunk [{d['doc_id']}]: {d['content']}")
            print(f"  grade {d['doc_id']}: {g.is_relevant} ({g.reason})")
            if g.is_relevant:
                kept.append(d)
        return {"verified": kept}

    async def rewrite(s: State) -> dict:
        resp = await llm.ainvoke(f"Rewrite this search query with precise technical terms and error codes. Output only the query.\nQuery: {s['question']}")
        print(f"  rewritten query: {resp.content.strip()}")
        return {"query": resp.content.strip(), "rewrites": s["rewrites"] + 1}

    async def answer(s: State) -> dict:
        if not s["verified"]:
            return {"answer": "Not enough verified evidence in the knowledge base. Escalating to a human."}
        ctx = "\n".join(f"[{d['doc_id']}] {d['content']}" for d in s["verified"])
        resp = await llm.ainvoke(f"Answer using only the evidence and cite IDs like [DOC-PG-01].\n{ctx}\n\nQuestion: {s['question']}")
        return {"answer": resp.content}

    def route(s: State) -> Literal["answer", "rewrite"]:
        return "answer" if s["verified"] or s["rewrites"] >= 2 else "rewrite"  # retry limit / 重试上限

    g = StateGraph(State)
    for name, fn in [("retrieve", retrieve), ("grade", grade), ("rewrite", rewrite), ("answer", answer)]:
        g.add_node(name, fn)
    g.add_edge(START, "retrieve")
    g.add_edge("retrieve", "grade")
    g.add_conditional_edges("grade", route)
    g.add_edge("rewrite", "retrieve")
    g.add_edge("answer", END)
    return g.compile()


async def main() -> None:
    llm = ChatOpenAI(model=os.environ["LLM_MODEL"], api_key=os.environ["LLM_API_KEY"],
                     base_url=os.environ["LLM_BASE_URL"], temperature=0)
    graph = build_graph(llm)
    question = "Our database keeps saying too many clients and refuses connections. How do we fix it?"
    result = await graph.ainvoke({"question": question, "query": question, "candidates": [],
                                  "verified": [], "rewrites": 0, "answer": ""})
    print("\nAnswer:\n", result["answer"])


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run corrective_rag.py
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why do embedding APIs separate `embed_query` from `embed_documents`?"**  
   **“为什么向量接口要区分 `embed_query` 与 `embed_documents`？”**  
   *Hint: asymmetric models add instruction prefixes to queries.*  
   *提示：非对称模型会给查询加上指令前缀。*
2. **"A user asks 'what about his student?' in a 2-step RAG bot and gets junk. Why, and how do you fix it?"**  
   **“用户在两步式 RAG 机器人中追问‘那他的学生呢？’，结果答非所问，原因是什么？怎么改？”**  
   *Hint: the last message lacks the referent; add a history-aware query rewriting step or use agentic RAG.*  
   *提示：最后一条消息缺少指代对象；应增加结合历史的查询改写，或改用 Agentic RAG。*
3. **"How do you stop a corrective RAG loop from running forever?"**  
   **“如何防止自愈式 RAG 无限循环？”**  
   *Hint: a retry counter in state plus a graceful 'not enough evidence' exit.*  
   *提示：在状态中记录重试次数，并设置“证据不足”的兜底出口。*
4. **"How do you upgrade the embedding model for 50M chunks without downtime?"**  
   **“如何在不停机的情况下升级 5000 万片段的向量模型？”**  
   *Hint: build a shadow collection, validate on the evaluation set, then switch the active pointer.*  
   *提示：后台构建影子集合，用评测集验证后再切换生效指针。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can draw the offline and online phases of a RAG system.  
      我能画出 RAG 系统的离线与在线两个阶段。
- [ ] I ran `split_with_headers.py` and confirmed every chunk carries its header path.  
      我运行了 `split_with_headers.py`，并确认每个片段都带有标题路径。
- [ ] I can compare 2-step, agentic, corrective, and graph-based RAG.  
      我能对比两步式、Agentic、自愈式与图谱增强 RAG。
- [ ] I ran `corrective_rag.py` and saw the grading step filter out irrelevant chunks.  
      我运行了 `corrective_rag.py`，并看到评估步骤过滤掉了无关片段。

## 📚 References | 参考资料

1. Lewis et al. — *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*, 2020. <https://arxiv.org/abs/2005.11401>
   RAG 概念的原始论文。
2. Asai et al. — *Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection*, 2023. <https://arxiv.org/abs/2310.11511>
   让模型自行决定何时检索并自我评估。
3. Yan et al. — *Corrective Retrieval Augmented Generation*, 2024. <https://arxiv.org/abs/2401.15884>
   对检索结果打分并纠错（CRAG）。
4. Edge et al. — *From Local to Global: A Graph RAG Approach to Query-Focused Summarization*, 2024. <https://arxiv.org/abs/2404.16130>
   GraphRAG 的原始论文。
5. Guo et al. — *LightRAG: Simple and Fast Retrieval-Augmented Generation*, 2024. <https://arxiv.org/abs/2410.05779>
   轻量图增强检索。
6. Anthropic — *Introducing Contextual Retrieval*. <https://www.anthropic.com/news/contextual-retrieval>
   为分块补充上下文以提升检索命中的做法。
7. Microsoft — *GraphRAG*. <https://github.com/microsoft/graphrag>
   面向复杂知识库的图增强检索官方实现。
