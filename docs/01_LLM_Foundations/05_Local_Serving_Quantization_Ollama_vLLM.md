# Local Deployment, Quantization & High-Concurrency Serving | 本地部署、模型量化原理与高并发推理（Ollama & vLLM）

> **First-Principles Insight | 第一性原理洞察**  
> Deploying an LLM means balancing **data sovereignty, memory footprint, and throughput**. **Quantization** shrinks weights so a large model fits on one GPU; **Ollama** gives a simple single-machine runtime for development; **vLLM** uses PagedAttention and continuous batching for high-concurrency serving; and **prefix caching** reduces the cost of resending conversation history to a stateless API.  
> 部署大模型，本质是在**数据主权、显存占用与吞吐量**之间取得平衡。**量化**压缩权重，让大模型能装进一张显卡；**Ollama** 提供简单的单机运行环境，适合开发调试；**vLLM** 借助 PagedAttention 与连续批处理支撑高并发服务；**前缀缓存**则降低了向无状态 API 重复发送对话历史的成本。

---

## 1. Cloud API vs. Private Deployment | 公共云 API 与私有化部署

### 1.1 Three Ways to Get Model Access | 获取模型服务的三种途径

1. **Aggregator clouds** such as Alibaba Cloud Bailian, Volcengine Ark, AWS Bedrock, or OpenRouter: one key gives access to many models.  
   **聚合云平台**，如阿里云百炼、火山方舟、AWS Bedrock、OpenRouter：一个密钥即可调用多家模型。
2. **First-party vendor platforms** such as DeepSeek, OpenAI, Anthropic, or Moonshot: direct access to each vendor's newest models and native features.  
   **模型厂商官方平台**，如 DeepSeek、OpenAI、Anthropic、Moonshot：直接使用厂商最新模型与原生特性。
3. **Private deployment** of open-weight models (Qwen3, DeepSeek, LLaMA) on your own GPUs via Ollama or vLLM.  
   **私有化部署**：在自有 GPU 服务器上，通过 Ollama 或 vLLM 运行开源权重模型（Qwen3、DeepSeek、LLaMA）。

| Dimension | Public Cloud API | Private Deployment |
| :--- | :--- | :--- |
| **Upfront cost**<br>前期投入 | Almost none; pay per token.<br>几乎为零，按 Token 计费。 | High: GPU hardware and operations.<br>高：需采购 GPU 并承担运维。 |
| **Marginal cost**<br>边际成本 | Grows linearly with usage.<br>随调用量线性增长。 | Mostly fixed: power and depreciation.<br>基本固定：电费与折旧。 |
| **Data privacy**<br>数据隐私 | Data leaves your network.<br>数据需要发往外部网络。 | Data stays inside your network.<br>数据完全留在内网。 |
| **Customization**<br>定制能力 | Limited to prompting and hosted fine-tuning.<br>仅限提示词与平台托管微调。 | Full control, including fine-tuning and constrained decoding.<br>完全可控，包括微调与约束解码。 |
| **Best for**<br>适用阶段 | MVPs, bursty traffic, the largest models.<br>MVP 验证、突发流量、超大模型。 | Regulated industries, steady high-volume internal workloads.<br>强监管行业、稳定的高频内部任务。 |

---

## 2. Quantization | 模型量化

### 2.1 Precision Levels | 精度等级

Quantization stores weights with fewer bits. Because token generation is limited by how fast weights move from VRAM to compute units, 4-bit weights save memory and usually speed up single-request decoding.

量化就是用更少的比特存储权重。由于逐词生成的瓶颈在于权重从显存搬到计算单元的速度，4-bit 权重不仅省显存，通常还能加快单请求的生成速度。

| Type | Bits | Size vs. FP16 | Quality Loss | When to Use |
| :--- | :---: | :---: | :---: | :--- |
| **FP16 / BF16** | 16 | 1× | Negligible<br>可忽略 | Standard training and full-precision serving.<br>标准训练与全精度推理。 |
| **Q8_0 / INT8** | 8 | ~0.5× | Very small<br>极小 | When VRAM allows and quality matters most.<br>显存充足且对质量要求最高时。 |
| **Q4_K_M / AWQ-4bit** | ~4 | ~0.3× | Small<br>较小 | The usual sweet spot; sensitive layers keep higher precision.<br>常用的平衡点，敏感层保留更高精度。 |
| **Q2_K / IQ2** | ~2 | ~0.15× | Large<br>明显 | Extreme edge devices only; avoid for tool calling.<br>仅用于极端受限设备，不要用于工具调用。 |

> **Small quantized models and tool calling | 小参数量化模型与工具调用**  
> A 4B or 7B Q4 model may chat fluently but often breaks when given ten or more tools or deeply nested JSON schemas. For local agent work on a 12–24 GB GPU, start from a 14B or 32B Q4_K_M model and enable JSON or grammar-constrained output.  
> 4B 或 7B 的 Q4 模型聊天可能很流畅，但挂载 10 个以上工具或要求深层嵌套 JSON 时容易出错。在 12–24GB 显卡上做本地 Agent 开发，建议从 14B 或 32B 的 Q4_K_M 起步，并开启 JSON 或语法约束输出。

### 2.2 Two Practical Quantization Paths | 两条实操路径

```mermaid
graph LR
    HF["HuggingFace weights (.safetensors)<br/>原始权重"] -->|convert_hf_to_gguf.py| F16["model-f16.gguf"]
    F16 -->|"llama-quantize Q4_K_M"| Q4["model-q4_k_m.gguf"]
    Q4 -->|"ollama create"| Run["Ollama :11434"]
```

**Path A — Let Ollama quantize for you.** If you have an FP16 GGUF or a supported safetensors directory, Ollama can quantize during `create`:

**路径 A：让 Ollama 直接量化。** 如果你有 FP16 的 GGUF 文件或受支持的 safetensors 目录，Ollama 可以在 `create` 时完成量化：

```bash
cat > Modelfile <<'EOF'
FROM ./my-model-f16.gguf
PARAMETER num_ctx 8192
EOF
ollama create my-model-q4 --quantize q4_K_M -f Modelfile
ollama run my-model-q4 "hello"
```

**Path B — Convert and quantize with `llama.cpp`.** This gives full control over formats:

**路径 B：用 `llama.cpp` 转换并量化。** 这种方式对格式有完全的控制权：

```bash
git clone https://github.com/ggml-org/llama.cpp && cd llama.cpp
uv venv && uv pip install -r requirements.txt
cmake -B build && cmake --build build --config Release

# HuggingFace safetensors -> FP16 GGUF
uv run python convert_hf_to_gguf.py /path/to/hf_model --outtype f16 --outfile ./my-model-f16.gguf

# FP16 GGUF -> Q4_K_M GGUF
./build/bin/llama-quantize ./my-model-f16.gguf ./my-model-q4_k_m.gguf Q4_K_M

cat > Modelfile <<'EOF'
FROM ./my-model-q4_k_m.gguf
PARAMETER num_ctx 8192
PARAMETER temperature 0.2
EOF
ollama create my-custom-llm -f Modelfile
```

Always re-run your own evaluation set after quantization—quality loss depends on the task.

量化后务必重新跑一遍自己的评测集，因为质量损失因任务而异。

---

## 3. Ollama vs. vLLM | Ollama 与 vLLM 的工程边界

### 3.1 Ollama Essentials | Ollama 基础运维

1. **Keep models off the system disk.** On Windows install with `OllamaSetup.exe /DIR=D:\ollama`, and set the `OLLAMA_MODELS` environment variable to a large disk on any OS.  
   **把模型放在系统盘以外。** Windows 可用 `OllamaSetup.exe /DIR=D:\ollama` 指定安装目录；任何系统都可以通过 `OLLAMA_MODELS` 环境变量把模型存到大容量磁盘。
2. **Core commands work like Docker.** `pull`/`run` downloads and starts a model, `list` shows downloaded models, `ps` shows loaded models with their CPU/GPU split and context size, and `stop`/`rm` free VRAM or disk.  
   **核心命令与 Docker 类似。** `pull`/`run` 下载并运行模型，`list` 查看已下载模型，`ps` 查看已加载模型及其 CPU/GPU 占比与上下文大小，`stop`/`rm` 释放显存或磁盘。
3. **Never expose port 11434 publicly.** Ollama has no authentication by default; put it behind an authenticating reverse proxy if remote access is needed.  
   **不要把 11434 端口暴露到公网。** Ollama 默认没有鉴权，如需远程访问，必须放在带鉴权的反向代理之后。

### 3.2 Why Production Concurrency Needs vLLM | 为什么高并发生产环境需要 vLLM

| Feature | Ollama (llama.cpp) | vLLM |
| :--- | :--- | :--- |
| **Target**<br>定位 | One developer, local PoC, offline clients.<br>单人开发、本地验证、离线客户端。 | GPU servers handling tens to thousands of concurrent requests.<br>处理数十到上千并发请求的 GPU 服务器。 |
| **KV cache**<br>KV 缓存管理 | Pre-allocated per slot; memory can be wasted.<br>按槽位预分配，容易浪费显存。 | PagedAttention splits the cache into blocks like OS pages, so little memory is wasted and batches can be larger.<br>PagedAttention 像操作系统分页一样分块管理缓存，浪费极少，可容纳更大批次。 |
| **Batching**<br>批处理 | Limited parallel slots (`OLLAMA_NUM_PARALLEL`).<br>有限的并行槽位。 | Continuous batching: new requests join as soon as others finish.<br>连续批处理：有请求完成就立即插入新请求。 |
| **Extras**<br>其他能力 | Basic JSON mode.<br>基础 JSON 模式。 | Grammar-constrained decoding, speculative decoding, tensor parallelism.<br>语法约束解码、投机解码、张量并行。 |

```bash
# Minimal vLLM OpenAI-compatible server / 最小 vLLM 服务
uv pip install vllm
vllm serve Qwen/Qwen2.5-7B-Instruct --max-model-len 8192 --gpu-memory-utilization 0.9
# -> http://localhost:8000/v1/chat/completions
```

---

## 4. Stateless APIs and the Cost of History | 无状态 API 与历史消息成本

### 4.1 The Quadratic Token Bill | 平方级增长的 Token 账单

Chat-completion APIs are stateless: the server forgets each request. To keep memory, the client resends the whole `messages` list every turn.

对话补全 API 是无状态的：服务端不会记住上一次请求。为了保留记忆，客户端每轮都要重发完整的 `messages` 列表。

Suppose each turn adds 500 tokens and the conversation lasts 20 turns. Turn $k$ sends $500k$ input tokens, so the total is:

假设每轮新增 500 Token，共进行 20 轮。第 $k$ 轮发送 $500k$ 个输入 Token，总量为：

$$
500 \times (1 + 2 + \dots + 20) = 500 \times \frac{20 \times 21}{2} = 105{,}000 \text{ tokens}
$$

That is ten times the naive estimate of $20 \times 500 = 10{,}000$.

这是直觉估算值 $20 \times 500 = 10{,}000$ 的十倍多。

**How to reduce it | 如何降低成本**

1. **Use prefix caching.** Keep the system prompt, tool definitions, and earlier messages unchanged so providers such as DeepSeek and Bailian can reuse the cached prefix, which is billed at a large discount and lowers first-token latency.  
   **利用前缀缓存。** 保持系统提示词、工具定义与早期消息不变，DeepSeek、百炼等平台就能复用已缓存的前缀，这部分按大幅折扣计费，并降低首字延迟。
2. **Trim or summarize old turns.** Once history exceeds a threshold, summarize or drop early turns (covered in Module 03).  
   **裁剪或摘要早期对话。** 历史超过阈值后，对早期轮次做摘要或删除（详见模块 03）。

### 4.2 Production Async Calls and `finish_reason` | 生产级异步调用与终止原因校验

Calling the synchronous `OpenAI` client inside an `async def` endpoint (for example in FastAPI) blocks the event loop for seconds, so concurrent users freeze. Use `AsyncOpenAI` in async services, and always check `finish_reason` before trusting the content.

在 `async def` 接口（例如 FastAPI）中调用同步的 `OpenAI` 客户端，会让事件循环阻塞数秒，导致并发用户全部卡住。异步服务中请使用 `AsyncOpenAI`，并在使用返回内容前检查 `finish_reason`。

```bash
uv init llm-client && cd llm-client
uv add openai python-dotenv
```

```ini
# .env  (works for DeepSeek, Bailian, vLLM, or Ollama / 适用于 DeepSeek、百炼、vLLM、Ollama)
LLM_API_KEY=sk-your-key
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
# For local Ollama: LLM_API_KEY=ollama, LLM_BASE_URL=http://localhost:11434/v1, LLM_MODEL=qwen2.5:14b
```

```python
# safe_chat.py
import asyncio
import os

from dotenv import load_dotenv
from openai import AsyncOpenAI

load_dotenv()
client = AsyncOpenAI(api_key=os.environ["LLM_API_KEY"], base_url=os.environ["LLM_BASE_URL"])


async def safe_chat(messages: list[dict]) -> str:
    resp = await client.chat.completions.create(
        model=os.environ["LLM_MODEL"], messages=messages, temperature=0.2, max_tokens=1024
    )
    choice = resp.choices[0]
    if choice.finish_reason == "length":
        raise RuntimeError("Output truncated by max_tokens; JSON or code may be incomplete.")
    if choice.finish_reason == "content_filter":
        raise ValueError("Response blocked by the provider's content filter.")
    if choice.finish_reason == "tool_calls":
        return f"Tool calls requested: {choice.message.tool_calls}"
    return choice.message.content or ""


async def main() -> None:
    history = [{"role": "system", "content": "You are a concise systems architect."}]
    for question in ["What is PagedAttention?", "How does it help concurrency?"]:
        history.append({"role": "user", "content": question})
        answer = await safe_chat(history)
        history.append({"role": "assistant", "content": answer})  # keep memory on the client side
        print(f"Q: {question}\nA: {answer}\n")


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run safe_chat.py
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why does Ollama struggle with 50 concurrent users, and what does vLLM do differently?"**  
   **“为什么 Ollama 难以支撑 50 个并发用户？vLLM 有什么不同？”**  
   *Hint: fixed slots and pre-allocated cache vs. PagedAttention and continuous batching.*  
   *提示：固定槽位与预分配缓存，对比 PagedAttention 与连续批处理。*
2. **"A 20-turn chat costs far more than expected. Explain why and how to fix it."**  
   **“20 轮对话的费用远超预期，解释原因并给出优化方案。”**  
   *Hint: history is resent every turn (quadratic growth); use prefix caching and summarization.*  
   *提示：每轮都重发历史，成本呈平方增长；使用前缀缓存与摘要裁剪。*
3. **"What happens if you call a synchronous LLM client inside a FastAPI async route?"**  
   **“在 FastAPI 的异步路由中调用同步大模型客户端会发生什么？”**  
   *Hint: the event loop blocks; all requests stall.*  
   *提示：事件循环被阻塞，所有请求都会卡住。*
4. **"Why must you check `finish_reason` before parsing a response?"**  
   **“为什么解析响应前必须检查 `finish_reason`？”**  
   *Hint: `length` means truncated JSON/code; `content_filter` and `tool_calls` need different handling.*  
   *提示：`length` 意味着 JSON 或代码被截断；`content_filter` 与 `tool_calls` 需要不同的处理逻辑。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can choose between cloud APIs and private deployment for a given compliance and traffic profile.  
      我能根据合规要求与流量特征，在云 API 与私有化部署之间做选择。
- [ ] I can quantize a model to Q4_K_M with Ollama or llama.cpp and re-evaluate it.  
      我能用 Ollama 或 llama.cpp 把模型量化到 Q4_K_M，并重新评测。
- [ ] I can calculate the cumulative input tokens of an N-turn conversation.  
      我能计算 N 轮对话累计发送的输入 Token 数。
- [ ] I ran `safe_chat.py` against a cloud API or local Ollama.  
      我已用云 API 或本地 Ollama 运行了 `safe_chat.py`。

## 📚 References | 参考资料

1. Dettmers et al. — *LLM.int8(): 8-bit Matrix Multiplication for Transformers at Scale*, 2022. <https://arxiv.org/abs/2208.07339>
   8 比特量化与离群值处理。
2. Frantar et al. — *GPTQ: Accurate Post-Training Quantization for Generative Pre-trained Transformers*, 2022. <https://arxiv.org/abs/2210.17323>
   训练后量化方法 GPTQ。
3. Lin et al. — *AWQ: Activation-aware Weight Quantization for LLM Compression and Acceleration*, 2023. <https://arxiv.org/abs/2306.00978>
   按激活感知保护关键权重的量化方法。
4. Kwon et al. — *Efficient Memory Management for LLM Serving with PagedAttention*, SOSP 2023. <https://arxiv.org/abs/2309.06180>
   vLLM 的核心机制，KV Cache 显存管理。
5. Ollama — *GitHub repository*. <https://github.com/ollama/ollama>
   本地一键运行模型的工具。
6. vLLM — *Documentation*. <https://docs.vllm.ai/>
   高吞吐推理服务的官方文档。
7. ggml-org — *llama.cpp*. <https://github.com/ggml-org/llama.cpp>
   GGUF 格式与 CPU/消费级 GPU 推理的上游实现。
