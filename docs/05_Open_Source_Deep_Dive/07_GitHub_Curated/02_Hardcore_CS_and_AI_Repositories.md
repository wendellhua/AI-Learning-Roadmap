# GitHub Curated (2): Hardcore CS & AI Engineering Repositories | GitHub 精选巡礼（二）：十大硬核计算机与 AI 工程资源库导览

> **First-Principles Insight | 第一性原理洞察**  
> Calling high-level frameworks (`LangChain`, `vLLM`, `Playwright`) teaches you *what* knob to turn; building a toy version in 500 lines (`build-your-own-x`, `LLMs-from-scratch`, `500lines`) teaches you *why* the system breaks when that knob is pushed to the limit. The repositories in this guide form a two-layer pyramid: **Layer A (CS & Systems Foundations)** demystifies operating systems, networks, distributed trade-offs, and fuzzing payloads; **Layer B (AI & LLM Engineering)** takes you from pure-PyTorch attention and C++ quantized inference (`llama.cpp`) to runnable RAG/Agent blueprints (`awesome-llm-apps`).  
> 调用高层框架（`LangChain`、`vLLM`、`Playwright`）只能教会你“拧哪个旋钮”；用 500 行代码亲手造一个最小轮子（`build-your-own-x`、`LLMs-from-scratch`、`500lines`），才能让你看清旋钮拧到极限时系统**为什么会崩**。本篇导览的硬核仓库构成双层金字塔：**A 层（计算机与系统内功）**对操作系统、网络同步、分布式权衡与安全模糊测试去魅；**B 层（AI 与大模型工程）**带你从纯 PyTorch 手写注意力与 C++ 量化推理（`llama.cpp`）一路走到可运行的 RAG/Agent 蓝图（`awesome-llm-apps`）。

---

## 1. The Two-Layer Hardcore Repository Matrix | 双层硬核仓库全景矩阵

```mermaid
graph TD
    subgraph L2["Layer B: AI & LLM Engineering 大模型与智能体工程层"]
        B1["rasbt/LLMs-from-scratch · mlabonne/llm-course<br/>From-scratch GPT & full-stack LLM roadmap"]
        B2["ggerganov/llama.cpp · microsoft/DeepSpeed<br/>Quantized C++ inference & ZeRO distributed training"]
        B3["Shubhamsaboo/awesome-llm-apps · chiphuyen/dmls-book<br/>Runnable RAG/Agent recipes & ML systems design"]
    end
    subgraph L1["Layer A: CS & Systems Foundations 计算机与系统底座层"]
        A1["codecrafters-io/build-your-own-x · aosabook/500lines<br/>Demystify engines, interpreters, DBs & CI in <500 LOC"]
        A2["donnemartin/system-design-primer · papers-we-love<br/>Distributed scalability, caches, queues & classic papers"]
        A3["ossu/computer-science · jwasham/coding-interview-university<br/>OS/Network fundamentals & algorithmic data structures"]
        A4["jlevy/the-art-of-command-line · danielmiessler/SecLists<br/>Linux diagnostics & fuzzing / injection payload arsenals"]
    end
    L1 --> L2
```

### 1.1 Layer A — CS Foundations, Systems & Security | A 层：计算机底层、系统设计与安全军火库

| Repository 仓库 | Core Focus 核心定位 | High-Leverage Engineering Use 工程师高价值用法 |
| :--- | :--- | :--- |
| **`codecrafters-io/build-your-own-x`** | Rebuild 30+ technologies from scratch (Docker, Git, DB, Regex, Physics/Game Engine, Bot).<br>从零手写 30+ 类核心技术（容器、Git、数据库、正则、物理引擎、Bot）。 | **Turn black-box bugs into white-box root causes**: write a 200-line raycaster/physics loop to see why low FPS causes high-speed collision tunneling; write a regex/interpreter to spot script injection.<br>**把黑盒现象转化为白盒根因**：手写 200 行物理循环即可秒懂低帧率下的高速穿模（Tunneling）；手写解释器即可定位脚本注入边界。 |
| **`donnemartin/system-design-primer`** | The canonical blueprint for distributed systems (load balancers, cache stampede, sharding, queues).<br>分布式系统设计权威指南（负载均衡、缓存雪崩、分库分表、消息队列）。 | **Design load tests & architecture reviews that hit real bottlenecks**: test cache-aside invalidation races, hot-key thundering herds, and read-replica lag instead of blindly ramping QPS.<br>**设计直击瓶颈的压测与架构评审**：针对缓存击穿、热 Key 惊群与主从延迟设计实验，而非盲目堆并发。 |
| **`aosabook/500lines`** | *500 Lines or Less*: world-class engineers build a CI system, web server, DB, or template engine in <500 LOC.<br>《500 行以内》：顶尖专家用不到 500 行代码实现 CI 系统、Web 服务器与模板引擎。 | **Read the *Continuous Integration* and *Crawler* chapters** to see how a distributed job runner + observer pattern works under the hood before writing custom CI/Agent plugins.<br>**精读《持续集成》与《异步爬虫》章节**，在写自定义流水线或 Agent 调度器前吃透任务分发与容错本质。 |
| **`ossu/computer-science` & `coding-interview-university`** | Complete MIT/Stanford-grade CS curriculum + algorithmic data-structure mastery.<br>MIT/Stanford 级开源计算机学位课程 + 算法与数据结构体系梳理。 | **Skip cover-to-cover reading; target *Operating Systems*, *Networking*, and *Hash/Graph structures*** to diagnose CPU context-switch storms, TCP/UDP trade-offs, and $O(N^2)$ log deduplication bottlenecks.<br>**切忌从头啃到尾；精准攻坚《操作系统》《计算机网络》与哈希/图结构**，解决上下文切换风暴、TCP/UDP 取舍与海量日志去重耗时。 |
| **`jlevy/the-art-of-command-line` & `danielmiessler/SecLists`** | Production Linux one-liners (`awk`, `strace`, `lsof`) + the industry-standard fuzzing/injection wordlists.<br>Linux 线上排障神技 + 安全与模糊测试（Fuzzing）工业级字典库。 | **Combine `SecLists` payloads with automated harnesses** to fuzz chat inputs, prompt templates, URL parsers, and JSON APIs; use `lsof`/`strace` to catch FD leaks and hung syscalls in seconds.<br>**用 `SecLists` 字典驱动自动化 Fuzzing**，轰炸输入框、Prompt 模板与 API 边界；用 `lsof`/`strace` 秒抓文件描述符泄漏与卡死系统调用。 |
| **`gothinkster/realworld` & `papers-we-love`** | Identical Medium-clone spec across 50+ stacks + foundational CS papers (Raft, Dynamo, Attention).<br>50+ 技术栈同构实现的对照工程 + 计算机科学经典论文库。 | Use `realworld` as a **Rosetta Stone** when migrating stacks (e.g., Java → Go); read *Raft*/*Dynamo* in `papers-we-love` to understand state-machine replication and eventual consistency.<br>跨语言迁移时把 `realworld` 当**罗塞塔石碑**；精读 Raft/Dynamo 论文理解状态机复制与一致性边界。 |

---

### 1.2 Layer B — AI & LLM Engineering From Scratch to Production | B 层：从手写注意力到生产级 AI 应用

| Repository 仓库 | Core Focus 核心定位 | High-Leverage Engineering Use 工程师高价值用法 |
| :--- | :--- | :--- |
| **`rasbt/LLMs-from-scratch` & `mlabonne/llm-course`** | Pure-PyTorch GPT implementation + end-to-end roadmap (quantization, QLoRA, DPO, RAG).<br>纯 PyTorch 从零实现 GPT + 覆盖量化/微调/对齐/RAG 的完整路线图。 | Step through causal self-attention tensor shapes `(B, H, T, D)` and KV-cache growth by hand once—after that, context-length OOMs and RoPE scaling are never mysterious again.<br>亲手单步跑通因果自注意力张量维度 `(B, H, T, D)` 与 KV Cache 增长，彻底告别对长上下文 OOM 的玄学猜测。 |
| **`Shubhamsaboo/awesome-llm-apps`** | Runnable source code for 100+ RAG, Multi-Agent, Voice, and Multimodal apps.<br>100+ 个带完整源码、可直接运行的 RAG、多智能体与多模态应用食谱。 | Follow the **Copy → Run → Mutate** loop: swap the cloud API for local `Ollama`, replace naive chunking with hybrid retrieval, and add evaluation assertions.<br>遵循 **“跑通 → 换底座 → 加评测”** 三步法：将云端模型替换为本地 `Ollama`，把朴素切块升级为混合检索并补齐断言。 |
| **`ggerganov/llama.cpp` & `microsoft/DeepSpeed`** | Dependency-free C/C++ quantized inference (`GGUF`) + ZeRO distributed training engine.<br>零依赖 C/C++ 量化推理引擎（`GGUF`）+ ZeRO 超大模型分布式训练框架。 | Understand how `Q4_K_M` / `Q8_0` quantization trades bits per weight for memory bandwidth on edge CPUs/GPUs, and how ZeRO-1/2/3 shards optimizer states, gradients, and parameters.<br>吃透 `Q4_K_M` 等量化格式如何用权重位宽换取内存带宽，以及 ZeRO-1/2/3 如何分片优化器状态、梯度与参数。 |
| **`chiphuyen/dmls-book` & `HandsOnLLM`** | Production ML systems design (data drift, evals, shadow deploy, latency SLOs).<br>生产级机器学习系统设计（数据漂移、评测闭环、影子发布、延迟 SLO）。 | Use it as your **production readiness checklist**: never ship an LLM app without offline golden sets, online guardrails, and fallback routing.<br>作为**上线前工程检查单**：任何大模型应用上线前必须具备离线黄金集、在线护栏与降级路由。 |

---

## 2. Three High-ROI Study Workflows | 三条高投产比实战路径

1. **The "Demystify by Rebuilding" Loop (`build-your-own-x` + `500lines`):**  
   **“造轮子去魅”闭环：**
   - Pick **one** subsystem that hurts you at work (e.g., physics tunneling, flaky CI runners, or slow regex filters).  
     挑**一个**工作中真正困扰你的子系统（例如物理穿模、CI 调度偶发卡死、正则过滤慢）。
   - Build a 150-line toy version in a weekend, then intentionally break it (drop frame rate to 5 FPS, inject malformed payloads from `SecLists`, kill a worker mid-job).  
     用周末写出 150 行最小实现，然后**故意搞垮它**（把帧率压到 5 FPS、注入 `SecLists` 畸形载荷、中途强杀工作进程）。
2. **The "Copy → Run → Mutate" Loop (`awesome-llm-apps`):**  
   **“跑通 → 魔改 → 压测”闭环：**
   - **Level 1 (RAG):** Run a *Chat with PDF* app, then inspect the exact retrieved chunks when it answers wrong.  
     **第一关（RAG）：** 跑通 PDF 对话应用，在答错时打印它实际召回的切片。
   - **Level 2 (Tool-Using Agent):** Run a *Research / Finance Agent*, then swap the model or inject a failing tool to see if the loop terminates cleanly.  
     **第二关（工具 Agent）：** 跑通研究/金融智能体，替换模型或注入工具报错，观察循环能否优雅收敛。
   - **Level 3 (Multimodal & Local):** Point the base URL at local `Ollama` (`llama.cpp` under the hood) and measure latency vs. quantization level.  
     **第三关（多模态与本地化）：** 将 Base URL 指向本地 `Ollama`（底层即 `llama.cpp`），实测不同量化等级下的延迟与精度损益。
3. **The "Architecture & Fuzzing" Loop (`system-design-primer` + `SecLists`):**  
   **“架构推演与模糊轰炸”闭环：**
   - Before any load or security test, draw the request path across CDN → Load Balancer → Cache → DB/Vector Store, mark the single points of contention, and feed boundary strings (null bytes, deeply nested JSON, prompt-injection payloads) into every parser.  
     在任何压测或安全测试前，先画出“接入层 → 缓存 → 数据库/向量库”链路并标出竞争热点，再用边界载荷（空字节、超深嵌套 JSON、提示词注入串）对每个解析器做自动化回归。

---

## 3. Runnable Example: Demystifying Three Classic "Black Boxes" in ~130 Lines | 可运行示例：约 130 行代码拆穿三个经典“黑盒”

Why does `build-your-own-x` change how you debug and interview? The script below (`demystify_by_building.py`) builds three miniature engines in pure Python and proves the exact failure modes discussed above:

为什么说亲手写一遍最小实现能彻底改变你排查故障和回答面试题的方式？下面的脚本（`demystify_by_building.py`）用纯 Python 实现了三个微型底座，并实测复现上述三类核心工程规律：

1. **Discrete vs. Swept Collision Detection (`build-your-own-physics-engine`):** proves why dropping from 60 FPS to 5 FPS makes a fast bullet tunnel straight through a wall without a continuous swept check;  
   **离散碰撞 vs 连续扫掠检测（手写物理循环）：** 复现为什么帧率从 60 FPS 掉到 5 FPS 时，高速物体会直接“穿墙”（Tunneling），以及连续扫掠检测如何根治它；
2. **Single-Flight Cache Stampede Protection (`system-design-primer`):** proves how 50 concurrent requests on an expired hot key cause 50 DB queries under naive cache-aside, vs. **1** query with a per-key in-flight lock;  
   **Single-Flight 防缓存击穿（系统设计圣经）：** 对比热点 Key 过期瞬间 50 个并发请求在朴素 Cache-Aside 下打穿数据库 50 次，而加上按 Key 合并锁后只查库 **1** 次；
3. **Int8 Symmetric Quantization (`llama.cpp` / `LLMs-from-scratch`):** quantizes a floating-point weight vector to `int8` ($4\times$ smaller than `fp32`) and verifies the reconstruction error bound.  
   **Int8 对称量化与反量化（手写量化底座）：** 将浮点权重压缩为 `int8`（体积缩小为 `fp32` 的 $1/4$），并验证矩阵乘法的重构误差上界。

```bash
python3 demystify_by_building.py
```

```python
# demystify_by_building.py
import math
import threading
import time


# ---------------- 1. Physics loop: discrete tunneling vs. swept CCD ----------------
def simulate_bullet(fps: int, *, continuous: bool = False) -> bool:
    """Bullet starts at x=0 moving at v=120 units/s; thin wall sits at x in [9.0, 9.5]."""
    x, v = 0.0, 120.0
    wall_min, wall_max = 9.0, 9.5
    dt = 1.0 / fps
    for _ in range(fps):
        next_x = x + v * dt
        if continuous:
            # Continuous Collision Detection (swept segment [x, next_x] vs [wall_min, wall_max])
            if max(x, wall_min) <= min(next_x, wall_max):
                return True
        else:
            # Naive discrete check: only inspects the endpoint of each frame
            if wall_min <= next_x <= wall_max:
                return True
        x = next_x
    return False


# ---------------- 2. System design: naive cache-aside vs. single-flight ----------------
class HotKeyCache:
    def __init__(self, *, single_flight: bool):
        self.single_flight = single_flight
        self.store: dict[str, str] = {}
        self.key_locks: dict[str, threading.Lock] = {}
        self.meta_lock = threading.Lock()
        self.db_Hits = 0

    def _query_db(self, key: str) -> str:
        time.sleep(0.01)                       # simulate slow DB/LLM upstream
        with self.meta_lock:
            self.db_Hits += 1
        return f"value_for_{key}"

    def get(self, key: str) -> str:
        if key in self.store:
            return self.store[key]
        if not self.single_flight:             # stampede: every thread misses and hits the DB
            val = self._query_db(key)
            self.store[key] = val
            return val
        with self.meta_lock:
            lock = self.key_locks.setdefault(key, threading.Lock())
        with lock:                             # single-flight: waiters re-check cache after lock
            if key in self.store:
                return self.store[key]
            val = self._query_db(key)
            self.store[key] = val
            return val


# ---------------- 3. LLM inference: symmetric int8 weight quantization ----------------
def quantize_int8(weights: list[float]) -> tuple[list[int], float]:
    """Map fp32 weights into [-127, 127] with scale = max(|w|) / 127."""
    max_abs = max(abs(w) for w in weights) or 1.0
    scale = max_abs / 127.0
    q = [max(-127, min(127, round(w / scale))) for w in weights]
    return q, scale


def dequantize_int8(q: list[int], scale: float) -> list[float]:
    return [val * scale for val in q]


def dot(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def main() -> None:
    # 1. At 60 FPS (dt=16.7ms, step=2.0), let's test a thin wall [9.0, 9.5]:
    #    At 240 FPS (step=0.5), discrete hits x=9.0; at 5 FPS (step=24.0), discrete jumps 0 -> 24 and tunnels!
    assert simulate_bullet(240, continuous=False) is True
    assert simulate_bullet(5, continuous=False) is False      # BUG: tunneled through the wall at 5 FPS!
    assert simulate_bullet(5, continuous=True) is True        # FIXED: swept segment catches the hit at 5 FPS
    print("1. Physics engine: discrete check hits at 240 FPS, tunnels at 5 FPS; swept CCD catches both")

    # 2. 40 concurrent callers on a cold key: stampede vs. single-flight lock
    naive = HotKeyCache(single_flight=False)
    guarded = HotKeyCache(single_flight=True)
    for cache in (naive, guarded):
        threads = [threading.Thread(target=cache.get, args=("hot_prompt",)) for _ in range(40)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
    assert naive.db_Hits > 1 and guarded.db_Hits == 1
    print(f"2. Cache stampede: 40 concurrent misses caused {naive.db_Hits} DB hits (naive) vs {guarded.db_Hits} (single-flight)")

    # 3. Int8 quantization: 4x memory reduction with < 1% relative dot-product error
    weights = [0.84, -1.27, 0.05, 0.62, -0.39, 1.10, -0.73, 0.28]
    activations = [1.0, -0.5, 0.2, 0.8, -1.1, 0.4, 0.3, -0.9]
    q, scale = quantize_int8(weights)
    reconstructed = dequantize_int8(q, scale)
    exact_out = dot(weights, activations)
    quant_out = dot(reconstructed, activations)
    rel_err = abs(exact_out - quant_out) / abs(exact_out)
    assert all(-127 <= v <= 127 for v in q) and rel_err < 0.01
    print(f"3. Int8 quantization: 32-bit -> 8-bit (4x smaller), dot-product relative error = {rel_err:.4%}")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"When a high-concurrency AI service experiences a sudden latency spike right as a popular cache key expires, what is happening and how do you fix it?"**  
   **“当高并发 AI 服务在某个热门缓存 Key 过期的瞬间出现延迟毛刺甚至下游被打挂，本质原因是什么？如何根治？”**  
   *Hint: cache stampede (thundering herd)—hundreds of concurrent workers miss the cache simultaneously and all trigger expensive DB/LLM recomputation. Fix it with a per-key single-flight lock (or request coalescing), logical expiration with background refresh, and jittered TTLs.*  
   *提示：本质是缓存击穿（惊群效应）——数百个并发请求同时未命中并同时穿透到底层数据库或大模型。解法是按 Key 加 Single-Flight 互斥/请求合并、逻辑过期配合后台异步刷新，以及给 TTL 增加随机抖动。*
2. **"Why does a game or physics simulation exhibit 'tunneling' (objects passing through walls) on low-end devices, and how do you test for it?"**  
   **“为什么游戏或物理仿真在低端机掉帧时容易出现‘穿模/穿墙（Tunneling）’？测试与工程上如何定位和防范？”**  
   *Hint: when `dt` grows large at low FPS, discrete position updates `x + v * dt` step completely across thin colliders between two frames without overlapping them. Test by throttling FPS while firing high-velocity entities; fix with sub-stepping or Continuous Collision Detection (swept ray/AABB).*  
   *提示：低帧率下时间步长 `dt` 变大，离散位置更新 `x + v * dt` 在两帧之间直接跨过薄碰撞体而未发生重叠。测试时可通过限帧（如压到 5–10 FPS）配合高速移动实体触发；工程上用物理子步（Sub-stepping）或连续碰撞检测（扫掠射线/AABB）根治。*
3. **"How does `llama.cpp` run a 7B/8B model on a consumer laptop CPU, and what is the trade-off of `Q4` / `Q8` quantization?"**  
   **“为什么 `llama.cpp` 能在普通笔记本 CPU 上流畅运行 7B/8B 模型？`Q4` / `Q8` 量化的核心权衡是什么？”**  
   *Hint: autoregressive token generation (batch size 1) is **memory-bandwidth bound**, not compute bound—every token requires reading all model weights from RAM. Quantizing weights from 16-bit to 8-bit or 4-bit cuts memory traffic by 2–4×, trading a tiny, bounded reconstruction error for a nearly linear speedup.*  
   *提示：自回归单并发生成（Batch=1）是典型的**内存带宽受限（Memory-bound）**而非算力受限——每生成一个 Token 都要把全部权重从内存读一遍。将权重从 16 位量化到 8 位或 4 位直接把内存带宽开销砍掉 2–4 倍，用极小且有界的重构误差换取接近线性的推理加速。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can map a production bug (tunneling, cache stampede, OOM) to the underlying CS/LLM layer in the two-layer repository matrix.  
      我能将线上疑难问题（穿模、缓存击穿、显存 OOM）映射到双层硬核仓库矩阵对应的底层原理。
- [ ] I can implement a per-key Single-Flight cache guard and explain how it differs from a global lock.  
      我能手写按 Key 粒度的 Single-Flight 防击穿锁，并说清它与全局锁的性能差异。
- [ ] I can explain symmetric `int8` quantization (`scale = max(|w|)/127`) and why batch-1 LLM decoding is memory-bandwidth bound.  
      我能解释对称 `int8` 量化公式及为什么单并发大模型解码受限于内存带宽。
- [ ] I ran `demystify_by_building.py` and verified all three experiments.  
      我已运行 `demystify_by_building.py` 并验证全部三项实验输出。

## 📚 References | 参考资料

1. CodeCrafters — *build-your-own-x: Master programming by recreating your favorite technologies from scratch*. <https://github.com/codecrafters-io/build-your-own-x>  
   build-your-own-x 官方仓库。
2. Donne Martin — *The System Design Primer*. <https://github.com/donnemartin/system-design-primer>  
   分布式系统设计权威指南仓库。
3. Shubham Saboo — *Awesome LLM Apps: Collection of awesome LLM apps with RAG and AI agents*. <https://github.com/Shubhamsaboo/awesome-llm-apps>  
   awesome-llm-apps 可运行大模型应用合集仓库。
4. Sebastian Raschka — *LLMs-from-scratch: Implement a ChatGPT-like LLM in PyTorch from scratch*. <https://github.com/rasbt/LLMs-from-scratch>  
   从零手写大模型官方代码仓库。
5. Georgi Gerganov — *llama.cpp: LLM inference in C/C++*. <https://github.com/ggerganov/llama.cpp>  
   llama.cpp 量化推理引擎仓库。
