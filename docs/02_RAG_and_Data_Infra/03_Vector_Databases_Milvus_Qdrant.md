# Vector Databases & Hybrid Search: Milvus & Qdrant | 向量数据库底层原理、选型框架与 Milvus/Qdrant 混合检索重排序实战

> **First-Principles Insight | 第一性原理洞察**  
> **Dense vectors** capture synonyms and meaning but often miss exact error codes (`SQLSTATE 53300`), product SKUs, and closely related medical or legal terms. **Sparse BM25 vectors** match exact words but miss paraphrases. Production retrieval therefore combines both: **dense + BM25 recall (top 20–50 each) → rank fusion → cross-encoder reranking (top 3–5)**.  
> **稠密向量**擅长理解同义改写与语义，但常常漏掉精确的错误码（如 `SQLSTATE 53300`）、产品型号，以及“甲状腺乳头状癌”与“髓样癌”这类仅一字之差的专业术语。**BM25 稀疏向量**擅长字面精确匹配，却无法理解同义改写。因此生产级检索会把两者结合：**稠密 + BM25 双路召回（各取前 20–50）→ 排序融合 → 交叉编码器精排（取前 3–5）**。

---

## 1. Four Rulers for Choosing a Vector Database | 向量库选型的四把尺子

Listing product names is not an answer. Measure against four constraints:

只罗列产品名称不算回答。选型要用以下四把尺子衡量：

1. **Scale:** under 1M, 10–50M, or 100M+ vectors?  
   **数据规模：**100 万以下、1000 万–5000 万，还是上亿？
2. **Write pattern:** mostly static, or frequent upserts and deletes? Frequent upserts create tombstones that need background compaction.  
   **写入形态：**基本静态，还是频繁增删改？频繁 upsert 会产生墓碑数据，需要后台合并。
3. **Filtering:** pure similarity, or combined with tenant, permission, time, and keyword filters?  
   **过滤复杂度：**纯相似度检索，还是要叠加租户、权限、时间和关键词过滤？
4. **Operations:** does the team have people to run a distributed cluster?  
   **运维能力：**团队是否有人维护分布式集群？

| Stage | Recommendation | Rationale & Limits |
| :--- | :--- | :--- |
| **Prototype / local**<br>原型与本地 | FAISS, Chroma, Milvus Lite | FAISS is an algorithm library without persistence or permissions; Chroma and Milvus Lite are fine below about 1M vectors but not for multi-tenant HA production.<br>FAISS 是算法库，没有持久化与权限管理；Chroma 与 Milvus Lite 适合约 100 万以下向量，不适合多租户高可用生产环境。 |
| **Small–mid production with PostgreSQL**<br>已有 PostgreSQL 的中小规模生产 | pgvector | No new component; vectors, business tables, permissions, and full-text search in one SQL query. HNSW is memory-hungry, so 10M+ high-dimensional vectors become hard.<br>不引入新组件，向量、业务表、权限与全文检索可在一条 SQL 中完成。HNSW 很吃内存，上千万高维向量时会吃力。 |
| **Heavy filtering, multi-tenant**<br>强过滤与多租户 | Qdrant | Rust engine with strong payload filtering, native dense + sparse vectors, and lightweight tenant isolation.<br>Rust 实现，载荷过滤能力强，原生支持稠密与稀疏向量，租户隔离轻量。 |
| **Search-first with complex ACLs**<br>以搜索为主且权限复杂 | Elasticsearch / OpenSearch | kNN + BM25 + built-in RRF in one request; best when enterprise search already exists.<br>一次请求即可完成 kNN、BM25 与内置 RRF 融合，适合已有企业搜索体系的场景。 |
| **10M to billions of vectors**<br>千万到十亿级 | Milvus | Separates compute and storage, scales query, index, and data nodes independently; supports HNSW, IVF_PQ, DiskANN, and GPU indexes.<br>存算分离，查询、索引、数据节点独立扩展，支持 HNSW、IVF_PQ、DiskANN 与 GPU 索引。 |

---

## 2. Index Algorithms and Dense vs. Sparse | 索引算法与稠密/稀疏原理

### 2.1 ANN Index Trade-offs | ANN 索引权衡

| Index | Mechanism | Recall | Memory | When to Use |
| :--- | :--- | :---: | :---: | :--- |
| **FLAT** | Exhaustive scan, $O(N)$.<br>暴力扫描。 | 100% | Medium<br>中 | Under ~50K vectors or as ground truth.<br>约 5 万以下，或作为基准真值。 |
| **IVF_FLAT** | K-means clusters (`nlist`); search the `nprobe` nearest clusters.<br>K-means 聚类，只搜索最近的若干簇。 | High<br>高 | Medium<br>中 | 1–10M vectors with balanced cost.<br>100 万–1000 万向量，成本均衡。 |
| **IVF_PQ** | IVF plus product quantization of sub-vectors.<br>在 IVF 基础上对子向量做乘积量化。 | Moderate<br>中 | Very low<br>极低 | Memory-limited servers with 50M+ vectors.<br>内存受限且向量超过 5000 万。 |
| **HNSW** | Layered navigable small-world graph, tuned by `M`, `efConstruction`, `ef`.<br>分层可导航小世界图，通过 `M`、`efConstruction`、`ef` 调参。 | Very high<br>很高 | High<br>高 | Default for low latency when RAM allows.<br>内存允许时追求低延迟的默认选择。 |
| **DiskANN** | Graph on SSD with compressed vectors in RAM.<br>图结构放在 SSD，内存中只保留压缩向量。 | High<br>高 | Low RAM<br>内存低 | 100M–1B+ vectors where HNSW RAM is too costly.<br>1 亿到 10 亿以上、HNSW 内存成本过高时。 |

### 2.2 Why BM25 Beats Raw Term Frequency | 为什么 BM25 优于简单词频

```mermaid
graph TD
    Q["Query: 'How to fix PostgreSQL error 53300 too many clients?'<br/>查询：如何解决 PostgreSQL 53300 连接数过多"] --> D["Dense path 稠密路径<br/>captures 'connection pool exhausted'<br/>捕捉“连接池耗尽”的语义"]
    Q --> S["BM25 path 稀疏路径<br/>locks onto the rare token '53300'<br/>锁定稀有词“53300”"]
    D -->|"top 30"| F["RRF fusion → cross-encoder rerank → top 5<br/>RRF 融合 → 交叉编码器精排 → 前 5"]
    S -->|"top 30"| F
```

1. **IDF (inverse document frequency):** rare terms such as `53300` get high weight, while common words such as "how" or "system" get almost none.  
   **IDF（逆文档频率）：**像 `53300` 这样的稀有词权重很高，而“如何”“系统”这类常见词几乎没有权重。
2. **Term-frequency saturation ($k_1$):** a word appearing ten times does not score ten times higher than appearing twice.  
   **词频饱和（$k_1$）：**一个词出现 10 次，得分不会是出现 2 次的 5 倍，而是逐渐饱和。
3. **Length normalization ($b$):** long documents do not win just because they contain more words.  
   **长度归一化（$b$）：**长文档不会仅仅因为字数多就占便宜。

---

## 3. Runnable Milvus Hybrid Search | 可运行的 Milvus 混合检索实战

### 3.1 Start Milvus Standalone | 启动 Milvus 单机版

Milvus standalone runs four containers: `etcd` (metadata), `minio` (vector segments and index files), `milvus-standalone` (engine, port 19530), and optionally `attu` (web UI, port 3000).

Milvus 单机版由几个容器组成：`etcd`（元数据）、`minio`（向量分段与索引文件）、`milvus-standalone`（核心引擎，端口 19530），以及可选的 `attu`（可视化界面，端口 3000）。

```bash
# Download the compose file for the release you use (check the Milvus releases page for the latest)
# 下载对应版本的 compose 文件（最新版本请查看 Milvus 发布页）
curl -L https://github.com/milvus-io/milvus/releases/download/v2.5.4/milvus-standalone-docker-compose.yml -o docker-compose.yml
docker compose up -d
docker compose ps    # all services should be healthy / 所有服务应为 healthy
```

> **UTF-8 length pitfall | UTF-8 长度陷阱**  
> `max_length` for `VARCHAR` counts **bytes**, not characters. A Chinese character takes 3 bytes in UTF-8, so a 1,000-character chunk needs about 3,000 bytes. Set content fields to at least 4,096–8,192.  
> `VARCHAR` 的 `max_length` 按**字节**计算，而不是字符。一个汉字在 UTF-8 中占 3 字节，1000 字的片段约需 3000 字节。正文字段至少设置为 4096–8192。

### 3.2 Configure Embeddings | 配置向量模型

This example computes dense vectors in Python, so it works with either a cloud API or a local model, and Milvus computes BM25 vectors on the server.

本示例在 Python 端计算稠密向量，因此既可以用云端 API 也可以用本地模型；BM25 稀疏向量则由 Milvus 在服务端自动生成。

```bash
uv init milvus-hybrid && cd milvus-hybrid
uv add "pymilvus>=2.5" openai python-dotenv
# Optional local reranker / 可选的本地重排模型
uv add sentence-transformers
```

```ini
# .env — Option A: Alibaba Cloud Bailian / 方案 A：阿里云百炼
EMBED_API_KEY=sk-your-dashscope-key
EMBED_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
EMBED_MODEL=text-embedding-v3
EMBED_DIM=1024
MILVUS_URI=http://localhost:19530

# Option B: local Ollama (run `ollama pull qwen3-embedding:0.6b` first) / 方案 B：本地 Ollama
# EMBED_API_KEY=ollama
# EMBED_BASE_URL=http://localhost:11434/v1
# EMBED_MODEL=qwen3-embedding:0.6b
# EMBED_DIM=1024
```

### 3.3 Complete Script: Create, Insert, Search | 完整脚本：建表、写入、检索

```python
# hybrid_search.py
import os

from dotenv import load_dotenv
from openai import OpenAI
from pymilvus import (
    AnnSearchRequest,
    DataType,
    Function,
    FunctionType,
    MilvusClient,
    RRFRanker,
    WeightedRanker,
)

load_dotenv()
COLLECTION = "kb_hybrid_demo"
DIM = int(os.environ["EMBED_DIM"])
milvus = MilvusClient(uri=os.environ["MILVUS_URI"])
embedder = OpenAI(api_key=os.environ["EMBED_API_KEY"], base_url=os.environ["EMBED_BASE_URL"])

DOCS = [
    ("tenant_a", "PostgreSQL 53300", "SQLSTATE 53300 means too many clients: max_connections is reached. Add PgBouncer and cap the pool size."),
    ("tenant_a", "Redis CROSSSLOT", "CROSSSLOT errors in Redis Cluster mean keys hash to different slots. Use hash tags such as {user_1001}."),
    ("tenant_a", "Kubernetes 137", "Exit code 137 means the container was OOM-killed. Check memory limits and reduce per-session state."),
    ("tenant_b", "Office perks", "Free coffee is served every Wednesday afternoon."),
]


def embed(texts: list[str]) -> list[list[float]]:
    # Both recommended models output 1024-d vectors by default; EMBED_DIM must match
    # 两个推荐模型默认都输出 1024 维向量，EMBED_DIM 需与之保持一致
    resp = embedder.embeddings.create(model=os.environ["EMBED_MODEL"], input=texts)
    return [d.embedding for d in resp.data]


def create_collection() -> None:
    if milvus.has_collection(COLLECTION):
        milvus.drop_collection(COLLECTION)

    schema = milvus.create_schema(auto_id=False, enable_dynamic_field=False)
    schema.add_field("id", DataType.INT64, is_primary=True)
    schema.add_field("tenant_id", DataType.VARCHAR, max_length=64)
    schema.add_field("title", DataType.VARCHAR, max_length=512)
    schema.add_field("content", DataType.VARCHAR, max_length=8192,
                     enable_analyzer=True, analyzer_params={"type": "chinese"})
    schema.add_field("dense_vec", DataType.FLOAT_VECTOR, dim=DIM)
    schema.add_field("sparse_vec", DataType.SPARSE_FLOAT_VECTOR)

    # Milvus generates BM25 sparse vectors from `content` automatically
    # Milvus 根据 content 字段自动生成 BM25 稀疏向量
    schema.add_function(Function(
        name="bm25", function_type=FunctionType.BM25,
        input_field_names=["content"], output_field_names=["sparse_vec"],
    ))

    idx = milvus.prepare_index_params()
    idx.add_index("dense_vec", index_type="HNSW", metric_type="COSINE", params={"M": 16, "efConstruction": 128})
    idx.add_index("sparse_vec", index_type="SPARSE_INVERTED_INDEX", metric_type="BM25")
    idx.add_index("tenant_id", index_type="INVERTED")  # speeds up tenant filtering / 加速租户过滤
    milvus.create_collection(COLLECTION, schema=schema, index_params=idx)


def insert_docs() -> None:
    vectors = embed([d[2] for d in DOCS])
    rows = [
        {"id": i, "tenant_id": t, "title": title, "content": body, "dense_vec": v}
        for i, ((t, title, body), v) in enumerate(zip(DOCS, vectors), start=1)
    ]
    milvus.insert(COLLECTION, rows)  # do not pass sparse_vec; the BM25 function fills it / 不要传 sparse_vec


def hybrid_search(query: str, tenant_id: str, recall_k: int = 30, final_k: int = 3, mode: str = "rrf") -> list[dict]:
    expr = f'tenant_id == "{tenant_id}"'
    dense_req = AnnSearchRequest(data=embed([query]), anns_field="dense_vec",
                                 param={"ef": 64}, limit=recall_k, expr=expr)
    sparse_req = AnnSearchRequest(data=[query], anns_field="sparse_vec",
                                  param={"drop_ratio_search": 0.2}, limit=recall_k, expr=expr)
    ranker = WeightedRanker(0.6, 0.4) if mode == "weighted" else RRFRanker(k=60)
    hits = milvus.hybrid_search(COLLECTION, reqs=[dense_req, sparse_req], ranker=ranker,
                                limit=final_k, output_fields=["title", "content"])[0]
    return [{"id": h["id"], "score": h["distance"], **h["entity"]} for h in hits]


def cross_encoder_rerank(query: str, candidates: list[dict], top_k: int = 3) -> list[dict]:
    """Optional local reranker (downloads BAAI/bge-reranker-v2-m3 on first use)."""
    from sentence_transformers import CrossEncoder
    model = CrossEncoder("BAAI/bge-reranker-v2-m3")
    scores = model.predict([(query, c["content"]) for c in candidates])
    ranked = sorted(zip(candidates, scores), key=lambda x: float(x[1]), reverse=True)
    return [{**c, "rerank_score": float(s)} for c, s in ranked[:top_k]]


def main() -> None:
    create_collection()
    insert_docs()
    for q in ["database says 53300 too many clients", "container keeps getting killed for memory"]:
        print(f"\nQuery: {q}")
        for hit in hybrid_search(q, tenant_id="tenant_a"):
            print(f"  [{hit['score']:.4f}] {hit['title']}")
    # Uncomment to try cross-encoder reranking / 取消注释即可体验交叉编码器精排
    # cands = hybrid_search("53300 too many clients", "tenant_a", final_k=10)
    # print(cross_encoder_rerank("53300 too many clients", cands))


if __name__ == "__main__":
    main()
```

```bash
uv run hybrid_search.py
```

> **Recall funnel rule | 召回漏斗规则**  
> Never set the first-stage `limit` as small as the final result count. If the true answer ranks 5th in the dense path and 4th in the BM25 path, a first-stage limit of 3 drops it before the reranker ever sees it. Recall 20–50 per path, then keep 3–5 after fusion or reranking.  
> 不要把第一阶段的 `limit` 设得和最终结果数一样小。如果正确答案在稠密路径排第 5、在 BM25 路径排第 4，第一阶段只取前 3 就会在重排之前把它丢掉。每路召回 20–50 条，融合或精排后再保留 3–5 条。

> **Server-side functions | 服务端函数（可选）**  
> Recent Milvus versions can also compute dense embeddings and rerank scores on the server via `FunctionType.TEXTEMBEDDING` and `FunctionType.RERANK`, with provider credentials configured in the server's `user.yaml`. Follow the documentation for your exact Milvus version, and prefer client-side embedding for very large batch imports so you control rate limits and retries.  
> 较新的 Milvus 版本也支持通过 `FunctionType.TEXTEMBEDDING` 与 `FunctionType.RERANK` 在服务端计算向量与重排分数，需要在服务端 `user.yaml` 中配置模型厂商凭证。请以所用 Milvus 版本的官方文档为准；大批量导入时建议在客户端计算向量，便于控制限流与重试。

---

## 4. Weighted vs. RRF vs. Cross-Encoder | 三种融合与重排策略对比

| Strategy | How It Works | Pitfall / When to Use |
| :--- | :--- | :--- |
| **WeightedRanker** | Normalizes each path's scores to [0, 1], then computes a weighted sum.<br>把每一路分数归一化到 [0, 1] 再加权求和。 | If a query has no meaningful keywords, BM25 may return weak matches (0.12, 0.11, 0.10); min-max scaling turns 0.12 into 1.0 and pollutes the top results.<br>如果查询没有有效关键词，BM25 可能只返回弱匹配（0.12、0.11、0.10），归一化后 0.12 会变成 1.0，污染排序结果。 |
| **RRFRanker (k = 60)** | Score = $\sum_m 1 / (k + \text{rank}_m)$; uses only ranks.<br>只看名次，不看原始分数。 | A safe default that ignores score scales. A large $k$ keeps one path's first place from overpowering documents that rank well in both paths.<br>不受分数量纲影响，是稳妥的默认选择。较大的 $k$ 可以防止某一路的第一名压过在两路中都排名靠前的文档。 |
| **Cross-encoder reranker** | Reads the query and document together in one transformer pass for fine-grained relevance.<br>把查询和文档拼在一起送入模型，逐词交互计算相关性。 | Highest precision, but cost grows with the number of candidates; run it only on the top 20–50 fused results.<br>精度最高，但开销随候选数量增长，只应对融合后的前 20–50 条使用。 |

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why is pure vector search not enough for an internal technical knowledge base?"**  
   **“为什么企业内部技术知识库不能只用纯向量检索？”**  
   *Hint: error codes, IDs, and near-identical terms need exact lexical matching.*  
   *提示：错误码、编号与近似术语需要字面精确匹配。*
2. **"Your tenant has 10 documents in a 10M-vector collection. What goes wrong with post-filtering?"**  
   **“某租户在 1000 万向量中只有 10 篇文档，先检索后过滤会出什么问题？”**  
   *Hint: the global top-k may contain none of them; use pre-filtering with a scalar index.*  
   *提示：全局前 k 条可能一条都不属于该租户；应使用基于标量索引的前置过滤。*
3. **"Why set recall to 30 per path but return only 3?"**  
   **“为什么每路召回 30 条，最后只返回 3 条？”**  
   *Hint: the reranker can only promote documents it receives.*  
   *提示：重排器只能提升它收到的文档。*
4. **"When would WeightedRanker beat RRF?"**  
   **“什么时候 WeightedRanker 会比 RRF 更好？”**  
   *Hint: when score scales are well calibrated and you want to bias one path, verified on an evaluation set.*  
   *提示：当分数量纲已校准、且需要偏向某一路时，并且要用评测集验证。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can choose a vector database for a given scale, write pattern, filter need, and team.  
      我能根据规模、写入形态、过滤需求与团队能力选择向量库。
- [ ] I can explain the trade-offs between FLAT, IVF, HNSW, and DiskANN.  
      我能讲清 FLAT、IVF、HNSW 与 DiskANN 的取舍。
- [ ] I ran `hybrid_search.py` and saw the error-code query hit the right document.  
      我运行了 `hybrid_search.py`，并看到错误码查询命中了正确文档。
- [ ] I can explain why RRF is robust to score scale differences.  
      我能解释为什么 RRF 不受分数量纲差异影响。

## 📚 References | 参考资料

1. Malkov & Yashunin — *Efficient and robust approximate nearest neighbor search using Hierarchical Navigable Small World graphs*, 2016. <https://arxiv.org/abs/1603.09320>
   HNSW 索引的原始论文。
2. Johnson et al. — *Billion-scale similarity search with GPUs*, 2017. <https://arxiv.org/abs/1702.08734>
   FAISS 与大规模向量检索的基础工作。
3. Cormack et al. — *Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods*, SIGIR 2009. <https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf>
   RRF 融合排名的原始论文。
4. Milvus — *Documentation*. <https://milvus.io/docs>
   Milvus 官方文档。
5. Qdrant — *Documentation*. <https://qdrant.tech/documentation/>
   Qdrant 官方文档。
6. pgvector — *GitHub repository*. <https://github.com/pgvector/pgvector>
   PostgreSQL 向量扩展。
