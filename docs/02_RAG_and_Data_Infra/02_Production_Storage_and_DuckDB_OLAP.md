# Production Database Storage & DuckDB Client-Side OLAP | 现代生产级存储指南与 DuckDB 千万级数据分析引擎架构

> **First-Principles Insight | 第一性原理洞察**  
> An AI application needs more than a vector database. It needs a **transactional database** (PostgreSQL or MySQL) for sessions, permissions, and business records; an **in-memory store** (Redis) for rate limiting and hot data; and a **columnar analytics engine** (ClickHouse or DuckDB) for fast aggregation over millions of rows.  
> AI 应用需要的远不止一个向量数据库。它需要**事务型数据库**（PostgreSQL 或 MySQL）存放会话、权限与业务记录；需要**内存数据库**（Redis）承担限流与热点数据；还需要**列式分析引擎**（ClickHouse 或 DuckDB）对数百万行数据做快速聚合。

---

## 1. Choosing a Storage Engine | 存储引擎选型决策树

```mermaid
graph TD
    Start["Storage choice 存储选型"] --> ACID{"Need multi-table ACID transactions?<br/>需要跨表强事务吗？"}
    ACID -->|"Yes 是"| Scale{"Size and write load<br/>数据量与写入压力"}
    Scale -->|"< 30M rows/table, < 5K TPS"| RDB["PostgreSQL 16+ / MySQL 8<br/>primary + replicas 主从高可用"]
    Scale -->|"> 50M rows/table, > 20K TPS"| NewSQL["Distributed SQL<br/>TiDB / OceanBase / CockroachDB"]
    ACID -->|"No 否"| Pattern{"Access pattern 访问模式"}
    Pattern -->|"sub-ms KV, locks, counters"| Cache["Redis / Dragonfly"]
    Pattern -->|"embeddings"| Vec["Milvus / Qdrant / pgvector"]
    Pattern -->|"server-side log analytics"| CH["ClickHouse"]
    Pattern -->|"local or in-browser analytics"| Duck["DuckDB / DuckDB-Wasm"]
```

---

## 2. Relational Internals | 关系型数据库内核

### 2.1 Three Core Mechanisms | 三个核心机制

1. **Write-ahead logging (WAL).** Changes are appended sequentially to the redo log (InnoDB) or WAL (PostgreSQL) before data pages are flushed. Sequential writes are much faster than random page writes.  
   **预写日志（WAL）。** 修改先顺序追加到 Redo Log（InnoDB）或 WAL（PostgreSQL），再异步刷数据页。顺序写比随机写页快得多。
2. **Doublewrite buffer (InnoDB).** Pages are 16 KB but the OS writes 4 KB blocks, so a crash can leave a half-written page. InnoDB writes pages to a doublewrite area first so they can be recovered.  
   **双写缓冲（InnoDB）。** 数据页是 16KB，而操作系统按 4KB 写入，崩溃时可能出现半页损坏。InnoDB 先把页写入双写区，以便恢复。
3. **MVCC.** InnoDB updates rows in place and keeps old versions in the undo log; PostgreSQL appends new row versions and relies on autovacuum to clean up dead tuples, which causes table bloat if vacuum falls behind.  
   **多版本并发控制（MVCC）。** InnoDB 原地更新行，旧版本保存在 Undo Log；PostgreSQL 追加新版本行，依赖 autovacuum 清理旧版本，清理不及时就会造成表膨胀。

PostgreSQL is often the better default for AI backends thanks to JSONB with GIN indexes, BRIN for time-series, and the `pgvector` extension.

对于 AI 后端，PostgreSQL 往往是更好的默认选择：它有支持 GIN 索引的 JSONB、适合时序数据的 BRIN 索引，以及 `pgvector` 扩展。

### 2.2 Case Study: Gap-Lock Deadlocks in MySQL | 案例：MySQL 间隙锁死锁

**The pattern.** Two concurrent transactions under `REPEATABLE READ` run "update, and insert if nothing was updated":

**问题写法。** 两个并发事务在 `REPEATABLE READ` 隔离级别下执行“先更新，更新不到再插入”：

```sql
UPDATE user_coupons SET status = 1 WHERE user_id = 1088 AND coupon_id = 501;
-- if 0 rows affected / 如果影响行数为 0:
INSERT INTO user_coupons (user_id, coupon_id, status) VALUES (1088, 501, 1);
```

**Why it deadlocks.** The row does not exist yet, so each `UPDATE` takes a gap lock on the same index range. Gap locks do not conflict with each other, but each `INSERT` needs an insert-intention lock, which conflicts with the other transaction's gap lock. Both wait, and InnoDB rolls one back.

**为什么会死锁。** 记录尚不存在，两个事务的 `UPDATE` 都会在同一索引区间加间隙锁。间隙锁之间互不冲突，但随后的 `INSERT` 需要插入意向锁，它与对方持有的间隙锁冲突。双方互相等待，InnoDB 只能回滚其中一个。

**Fix.** Add a unique index on `(user_id, coupon_id)` and use a single atomic upsert; consider `READ COMMITTED` for this workload.

**解决方案。** 在 `(user_id, coupon_id)` 上建唯一索引，改用一条原子的 upsert 语句；该类业务也可考虑使用 `READ COMMITTED`。

```sql
-- MySQL
INSERT INTO user_coupons (user_id, coupon_id, status) VALUES (1088, 501, 1)
ON DUPLICATE KEY UPDATE status = VALUES(status);
-- PostgreSQL
INSERT INTO user_coupons (user_id, coupon_id, status) VALUES (1088, 501, 1)
ON CONFLICT (user_id, coupon_id) DO UPDATE SET status = EXCLUDED.status;
```

---

## 3. Redis Caching and Consistency | Redis 缓存与一致性

### 3.1 Four Classic Cache Failures | 四类经典缓存故障

| Failure | Trigger | Fix |
| :--- | :--- | :--- |
| **Penetration**<br>缓存穿透 | Requests for keys that exist in neither cache nor database hit the DB every time.<br>请求缓存和数据库中都不存在的数据，每次都打到数据库。 | Bloom filter in front, plus caching empty results for 30–60 s.<br>前置布隆过滤器，并对空结果缓存 30–60 秒。 |
| **Breakdown**<br>缓存击穿 | A hot key expires and thousands of requests hit the DB at once.<br>热点 Key 过期，成千上万请求同时打到数据库。 | Request coalescing (single-flight), a mutex, or logical expiry with background refresh.<br>请求合并（single-flight）、互斥锁，或逻辑过期加后台刷新。 |
| **Avalanche**<br>缓存雪崩 | Many keys expire at the same moment, or the cache cluster goes down.<br>大量 Key 同时过期，或缓存集群整体宕机。 | Add random jitter to TTLs, plus multi-level caching and high availability.<br>过期时间加随机抖动，配合多级缓存与高可用部署。 |
| **Big / hot keys**<br>大 Key 与热 Key | A huge value blocks Redis; one key saturates a single node.<br>超大 Value 阻塞 Redis，单个 Key 打满一个节点。 | Split big keys, delete with `UNLINK`, absorb hot keys with a local in-process cache.<br>拆分大 Key，用 `UNLINK` 异步删除，用进程内本地缓存承接热 Key。 |

### 3.2 Keeping Cache and Database Consistent | 缓存与数据库的最终一致性

Avoid "write cache, then write DB": if the DB write fails, the cache stays wrong. A robust pattern is: the application writes only to the database, a CDC tool reads the binlog/WAL, and a worker deletes the affected cache keys with retries.

不要采用“先写缓存再写数据库”：一旦数据库写失败，缓存就会长期错误。更稳妥的模式是：应用只写数据库，由 CDC 工具读取 binlog/WAL，再由消费者带重试地删除对应缓存。

```mermaid
graph LR
    App["Service 业务服务"] -->|"1. commit 提交事务"| DB[("MySQL / PostgreSQL")]
    DB -->|"2. binlog / WAL"| CDC["Canal / Debezium"]
    CDC -->|"3. change event 变更事件"| MQ[["Kafka / RocketMQ"]]
    MQ -->|"4. consume with retry 带重试消费"| W["Invalidator 失效服务"]
    W -->|"5. DEL / UNLINK"| R[("Redis")]
```

---

## 4. DuckDB and In-Browser Analytics | DuckDB 与浏览器端千万级分析

### 4.1 DuckDB: An Embedded Analytics Database | DuckDB：嵌入式分析数据库

SQLite is row-oriented and built for transactions; **DuckDB** is an in-process, column-oriented, vectorized engine built for analytics.

SQLite 是面向事务的行式数据库；**DuckDB** 则是面向分析的进程内、列式、向量化执行引擎。

- **No server.** It runs inside your Python process—no host, port, or user setup.  
  **无需服务端。** 直接运行在 Python 进程中，不需要配置地址、端口或账号。
- **Query files and DataFrames directly.** Run SQL over Parquet, CSV, JSON, and pandas/Polars/Arrow data without importing it first.  
  **直接查询文件与 DataFrame。** 无需导入，就能对 Parquet、CSV、JSON 以及 pandas/Polars/Arrow 数据执行 SQL。
- **Vectorized execution.** It processes batches of values at a time, which is often much faster than pandas for large aggregations and uses less memory.  
  **向量化执行。** 一次处理一批数据，在大规模聚合上通常比 pandas 快得多，内存占用也更低。

```bash
uv init duck-demo && cd duck-demo
uv add duckdb pandas
```

```python
# agent_trace_stats.py
import duckdb
import pandas as pd


def main() -> None:
    traces = pd.DataFrame({
        "agent": ["router", "coder", "router", "reviewer", "coder"],
        "latency_ms": [120, 1850, 95, 640, 2100],
        "tokens": [150, 2400, 110, 890, 2600],
    })

    # SQL directly over the in-memory DataFrame / 直接对内存中的 DataFrame 执行 SQL
    summary = duckdb.sql("""
        SELECT agent,
               COUNT(*)                   AS calls,
               ROUND(AVG(latency_ms), 1)  AS avg_latency_ms,
               SUM(tokens)                AS total_tokens
        FROM traces
        GROUP BY agent
        ORDER BY total_tokens DESC
    """).df()
    print(summary)

    # Write to Parquet and query the file without loading it into pandas
    # 写成 Parquet 后直接查询文件，无需加载到 pandas
    duckdb.sql("COPY (SELECT * FROM traces) TO 'traces.parquet' (FORMAT PARQUET)")
    print(duckdb.sql("SELECT agent, MAX(latency_ms) FROM 'traces.parquet' GROUP BY agent").df())


if __name__ == "__main__":
    main()
```

```bash
uv run agent_trace_stats.py
```

### 4.2 Architecture: 10M-Row Analytics in the Browser | 架构：浏览器端千万行数据分析

With **DuckDB-Wasm**, the **Origin Private File System (OPFS)**, and **Apache Arrow**, a web app can explore 1–10 million rows locally, with no backend compute and no data leaving the user's machine.

借助 **DuckDB-Wasm**、**源私有文件系统（OPFS）**与 **Apache Arrow**，网页应用可以在本地探索 100 万到 1000 万行数据，既不需要后端算力，数据也不会离开用户电脑。

```mermaid
graph TD
    Remote["Remote Parquet (e.g. 200 MB, 10M rows)<br/>远程 Parquet 文件"] -->|"first open: HTTP range reads<br/>首次打开：按需范围读取"| W
    subgraph "Web Worker 独立工作线程"
        OPFS[("OPFS cache<br/>本地私有文件缓存")] <-->|"next open: local reads<br/>再次打开：本地读取"| Eng["DuckDB-Wasm<br/>out-of-core engine 外存计算"]
        W["Cache layer 缓存层"] --> OPFS
    end
    Eng -->|"Arrow buffer, transferred<br/>零拷贝传递 Arrow 缓冲区"| UI["Main thread: virtualized grid / canvas charts<br/>主线程：虚拟滚动表格与画布图表"]
```

1. **Stay under the Wasm memory ceiling.** 32-bit WebAssembly is limited to 4 GB, and mobile Safari tabs may fail far earlier. Do not `INSERT` 10M rows into memory; query the Parquet file directly so DuckDB loads only the needed columns and row groups, and cap memory with `SET memory_limit='512MB'`.  
   **控制在 Wasm 内存上限之内。** 32 位 WebAssembly 最多 4GB 内存，移动端 Safari 往往更早崩溃。不要把 1000 万行 `INSERT` 进内存，而是直接查询 Parquet 文件，让 DuckDB 只加载需要的列和行组，并用 `SET memory_limit='512MB'` 限制内存。
2. **Fast first and second opens.** On first open, DuckDB reads only the Parquet footer via range requests and renders the schema quickly, then streams needed row groups while caching the file to OPFS in the background. On later opens, a synchronous OPFS handle in the worker reads locally, which is typically several times faster than IndexedDB.  
   **首次与再次打开都要快。** 首次打开时，DuckDB 通过范围请求只读取 Parquet 尾部元数据，快速渲染表结构，然后按需加载行组，同时在后台把文件缓存到 OPFS。再次打开时，Worker 中的 OPFS 同步句柄直接本地读取，通常比 IndexedDB 快数倍。
3. **Avoid JSON between threads.** Serializing millions of cells to JSON freezes the page. Return Arrow buffers and transfer ownership with `postMessage(buf, [buf])`, then render with a virtualized grid or a canvas-based chart.  
   **线程间不要传 JSON。** 把数百万个单元格序列化成 JSON 会卡死页面。应返回 Arrow 缓冲区，用 `postMessage(buf, [buf])` 转移所有权，再交给虚拟滚动表格或画布图表渲染。
4. **Degrade gracefully for huge files.** If metadata shows more rows than the device can handle, show a sample (`USING SAMPLE 10% (reservoir, seed=42)`) for exploration while still allowing exact aggregates on demand.  
   **超大文件要优雅降级。** 若元数据显示行数超出设备承受能力，先展示采样数据（`USING SAMPLE 10% (reservoir, seed=42)`）供探索，需要时再执行精确聚合。
5. **Handle browser differences.** Multi-threaded DuckDB-Wasm needs `SharedArrayBuffer`, which requires the COOP/COEP headers; check `self.crossOriginIsolated` and fall back to the single-threaded build when they are missing.  
   **处理浏览器差异。** 多线程版 DuckDB-Wasm 依赖 `SharedArrayBuffer`，需要配置 COOP/COEP 响应头；运行时检查 `self.crossOriginIsolated`，缺失时回退到单线程版本。

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Walk through why 'update then insert' deadlocks under REPEATABLE READ."**  
   **“讲讲为什么在 REPEATABLE READ 下‘先更新后插入’会死锁。”**  
   *Hint: shared gap locks on a missing key, then conflicting insert-intention locks.*  
   *提示：在不存在的记录上加了相互兼容的间隙锁，随后的插入意向锁与之冲突。*
2. **"How do you keep Redis and the database consistent without distributed transactions?"**  
   **“不用分布式事务，如何保证 Redis 与数据库的一致性？”**  
   *Hint: write the DB only, delete cache via CDC + message queue with retries.*  
   *提示：只写数据库，通过 CDC + 消息队列带重试地删除缓存。*
3. **"Why not load 10M rows into DuckDB-Wasm with INSERT?"**  
   **“为什么不能把 1000 万行用 INSERT 导入 DuckDB-Wasm？”**  
   *Hint: the 4 GB Wasm limit and mobile memory caps; query Parquet out-of-core instead.*  
   *提示：Wasm 有 4GB 上限且移动端更低，应直接以外存方式查询 Parquet。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can pick a storage engine for a new workload using the decision tree.  
      我能用决策树为新业务选择存储引擎。
- [ ] I can explain WAL, the doublewrite buffer, and MVCC differences between MySQL and PostgreSQL.  
      我能解释 WAL、双写缓冲，以及 MySQL 与 PostgreSQL 的 MVCC 差异。
- [ ] I can name a fix for each of the four cache failures.  
      我能为四类缓存故障各说出一种解决方案。
- [ ] I ran `agent_trace_stats.py` and queried a Parquet file with DuckDB.  
      我运行了 `agent_trace_stats.py`，并用 DuckDB 查询了 Parquet 文件。

## 📚 References | 参考资料

1. Kleppmann — *Designing Data-Intensive Applications*, O'Reilly. <https://dataintensive.net/>
   存储引擎、索引、事务与缓存一致性的权威参考。
2. PostgreSQL — *Documentation*. <https://www.postgresql.org/docs/current/>
   生产级关系存储的官方文档。
3. Redis — *Documentation*. <https://redis.io/docs/>
   缓存与数据结构的官方文档。
4. DuckDB — *Documentation*. <https://duckdb.org/docs/>
   嵌入式 OLAP 引擎的官方文档。
5. DuckDB — *duckdb-wasm*. <https://github.com/duckdb/duckdb-wasm>
   浏览器内运行 DuckDB 的上游实现。
