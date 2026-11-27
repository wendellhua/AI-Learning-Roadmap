# AI Hardware Landscape & Local Workstation Guide | 全球 AI 算力硬件格局与本地工作站选型配置

> **First-Principles Insight | 第一性原理洞察**  
> LLM token generation is mostly **memory-bandwidth bound**, while prompt prefill is **compute bound**. Choosing hardware is therefore less about GPU names and more about accounting for **model weights + KV cache + runtime overhead**, so the whole model stays in fast VRAM instead of spilling into slow system RAM.  
> 大模型逐词生成阶段主要受**显存带宽**限制，而提示词预填充阶段主要受**算力**限制。因此硬件选型的关键不在于记显卡型号，而在于算清**模型权重 + KV Cache + 运行时开销**这本账，确保模型完整留在高速显存里，而不是溢出到慢速的系统内存。

---

## 1. Global AI Accelerator Landscape | 全球 AI 算力芯片格局

| Company | Region | Representative Hardware | Positioning |
| :--- | :---: | :--- | :--- |
| **NVIDIA** | US | B200 (Blackwell), H100/H200, RTX 4090/5090 | Market leader; HBM bandwidth, NVLink, and the CUDA software ecosystem form its moat.<br>市场领导者，凭借高带宽显存、NVLink 互联与 CUDA 生态建立壁垒。 |
| **AMD** | US | Instinct MI300X / MI355X | Main data-center challenger with very large HBM capacity and a maturing ROCm stack.<br>数据中心主要挑战者，单卡显存容量大，ROCm 生态逐渐成熟。 |
| **Google** | US | TPU v5p / v6e (Trillium) | Custom accelerators tightly integrated with JAX and Google Cloud.<br>与 JAX 和谷歌云深度集成的定制加速芯片。 |
| **AWS** | US | Trainium 2, Inferentia 2 | Cloud-native chips optimized for price-performance on AWS.<br>为 AWS 云上性价比优化的自研芯片。 |
| **Huawei** | CN | Ascend 910B / 910C | Leading domestic accelerator in China, built around the CANN software stack.<br>国内算力生态的领军者，围绕 CANN 软件栈构建。 |
| **Cerebras** | US | WSE-3 (wafer-scale) | Wafer-scale chip with large on-chip SRAM for very fast inference.<br>晶圆级芯片，片上 SRAM 巨大，推理速度极快。 |
| **Intel** | US | Gaudi 3, Xeon 6 | Cost-oriented accelerator with integrated Ethernet networking.<br>主打性价比的加速卡，集成以太网互联。 |
| **Qualcomm** | US | Cloud AI 100, Snapdragon NPUs | Low-power inference at the edge and on devices.<br>聚焦边缘与终端的低功耗推理。 |
| **Cambricon** | CN | MLU370 / MLU590 | Domestic cloud and edge AI chips.<br>国产云端与边缘 AI 芯片。 |
| **Alibaba T-Head** | CN | Hanguang 800 | Data-center inference ASIC for cloud workloads.<br>面向云业务的数据中心推理芯片。 |

---

## 2. VRAM Accounting: Why Models Run Out of Memory | 显存核算：模型为什么会爆显存

A common mistake is assuming that a 4-bit 14B model (about 9 GB on disk) will run a long context on a 12 GB GPU. During inference, VRAM is consumed by three parts:

常见误区是：14B 模型 4-bit 量化后文件只有约 9GB，就以为 12GB 显卡也能跑长上下文。实际上推理时显存由三部分组成：

$$
\text{VRAM}_{\text{total}} = \text{VRAM}_{\text{weights}} + \text{VRAM}_{\text{KV cache}} + \text{VRAM}_{\text{overhead}}
$$

### 2.1 Weights | 模型权重

$$
\text{VRAM}_{\text{weights}} \approx \text{params (billions)} \times \frac{\text{bits per weight}}{8} \times 1.1
$$

- **FP16/BF16:** about 2 GB per billion parameters (7B ≈ 15 GB, 14B ≈ 30 GB).  
  **FP16/BF16：**每 10 亿参数约 2GB（7B 约 15GB，14B 约 30GB）。
- **Q8_0:** about 1.1 GB per billion parameters (14B ≈ 15.5 GB).  
  **Q8_0：**每 10 亿参数约 1.1GB（14B 约 15.5GB）。
- **Q4_K_M:** about 0.65 GB per billion parameters (7B ≈ 5 GB, 14B ≈ 9.3 GB, 70B ≈ 42 GB).  
  **Q4_K_M：**每 10 亿参数约 0.65GB（7B 约 5GB，14B 约 9.3GB，70B 约 42GB）。

### 2.2 KV Cache — the Hidden Cost | KV Cache：容易被忽视的成本

To avoid recomputing keys and values for earlier tokens, the engine caches them:

为了避免每生成一个新词都重新计算之前所有 Token 的键和值，推理引擎会把它们缓存在显存中：

$$
\text{VRAM}_{\text{KV}} = 2 \times n_{\text{layers}} \times n_{\text{kv heads}} \times d_{\text{head}} \times L_{\text{ctx}} \times B \times \text{bytes per element}
$$

**Worked example.** For a typical 14B configuration (40 layers, 8 KV heads, head dimension 128, FP16), each token needs $2 \times 40 \times 8 \times 128 \times 2 = 163{,}840$ bytes ≈ 160 KB:

**计算示例。**以典型 14B 配置为例（40 层、8 个 KV 头、头维度 128、FP16），每个 Token 需要 $2 \times 40 \times 8 \times 128 \times 2 = 163{,}840$ 字节，约 160KB：

| Context length `num_ctx` | KV cache (batch 1, FP16) |
| :--- | :--- |
| 4,096 | ≈ 0.6 GB |
| 8,192 | ≈ 1.3 GB |
| 131,072 (128K) | ≈ 20 GB |

The KV cache grows **linearly** with context length and batch size. Runtimes can shrink it with quantized or paged caches, but the trend is the same.

KV Cache 随上下文长度和并发数**线性增长**。推理引擎可以通过量化缓存或分页缓存来压缩，但增长趋势不会改变。

---

## 3. Local Hardware Tiers | 本地硬件档位与模型选择

| Tier | Typical Specs | Recommended Models | Typical Use |
| :--- | :--- | :--- | :--- |
| **Entry**<br>入门级 | RTX 3060 12GB / RTX 4060 Ti 16GB, 32–64GB RAM | 7B–8B at FP16/Q8; 14B at Q4_K_M with `num_ctx ≤ 8192`.<br>7B–8B 用 FP16/Q8；14B 用 Q4_K_M 且 `num_ctx ≤ 8192`。 | Prototyping, batch ETL, offline coding help, QLoRA on 7B.<br>原型验证、批量数据处理、离线编码助手、7B 模型 QLoRA 微调。 |
| **Workstation**<br>进阶工作站 | RTX 4090 24GB / RTX 5090 32GB, or Apple Silicon with 64–128GB unified memory | 14B–32B at Q4/Q8; 70B at Q4 on 48GB+.<br>14B–32B 用 Q4/Q8；48GB 以上可跑 70B Q4。 | High-quality local reasoning, multi-tool agents, small-team serving.<br>高质量本地推理、多工具 Agent、小团队内部服务。 |
| **Data center**<br>企业集群 | 2–8× A100/H100/H200 or Ascend 910B | 70B–671B with vLLM tensor parallelism.<br>用 vLLM 张量并行运行 70B–671B 模型。 | High-concurrency serving, full fine-tuning, air-gapped RAG.<br>高并发服务、全量微调、内网隔离的知识库。 |

---

## 4. Debugging Case: 12 GB GPU Falls Back to CPU | 排障实战：12GB 显卡为何退化到 CPU 推理

### 4.1 Symptom | 故障现象

A workstation with an RTX 3060 (12 GB) and 64 GB RAM was used to inspect a 70 MB configuration spreadsheet with a local model. After loading `qwen3:14b-q4_K_M` in Ollama, generation slowed to 2–3 tokens/s and `ollama ps` showed:

一台配备 RTX 3060（12GB）和 64GB 内存的工作站，用本地模型检查一个 70MB 的配置表。用 Ollama 加载 `qwen3:14b-q4_K_M` 后，生成速度降到每秒 2–3 个 Token，`ollama ps` 显示如下：

```text
NAME                SIZE     PROCESSOR          CONTEXT
qwen3:14b-q4_K_M    16 GB    88% CPU / 12% GPU  131072
```

### 4.2 Root Cause | 根因分析

```mermaid
graph LR
    A["Weights ≈ 9.3 GB<br/>权重约 9.3GB"] --> C["Total ≈ 16 GB<br/>总需求约 16GB"]
    B["KV cache for CONTEXT=131072<br/>128K 上下文的 KV Cache"] --> C
    C -->|"> 12 GB VRAM 超出显存"| D["Most layers offloaded to CPU<br/>大部分层被卸载到 CPU"]
```

1. The weights alone (about 9.3 GB) fit in 12 GB.  
   单看权重（约 9.3GB）是能放进 12GB 显存的。
2. The context was left at the model's maximum of 131,072 tokens, so Ollama reserved a large KV cache.  
   但上下文长度保持了模型最大值 131072，Ollama 因此预留了很大的 KV Cache。
3. The total (about 16 GB) exceeded VRAM, so Ollama moved most layers to system RAM, and every token had to wait on slow memory.  
   总需求（约 16GB）超过显存，Ollama 把大部分层放到系统内存，每生成一个 Token 都要等慢速内存。

### 4.3 Fix | 解决方案

Each batch of 10–20 spreadsheet rows only needs about 4K–8K tokens of context, so cap `num_ctx`:

每批 10–20 行数据只需要约 4K–8K 的上下文，因此应限制 `num_ctx`：

```dockerfile
# Modelfile
FROM qwen3:14b-q4_K_M
PARAMETER num_ctx 8192
PARAMETER temperature 0.1
```

```bash
ollama create qwen-inspector -f Modelfile
ollama run qwen-inspector "hello"
ollama ps   # expect about 10 GB, 100% GPU, CONTEXT 8192 / 预期约 10GB、100% GPU、上下文 8192
```

In the original case, generation speed rose by more than 10× after this change.

在原始案例中，做完这一调整后生成速度提升了 10 倍以上。

### 4.4 Complete Batch Inspection Script | 完整批量质检脚本

The script below reads one sheet and one text column, sends rows to a local model in small batches with a fixed `num_ctx`, and writes the findings to an Excel report. It includes a `--demo` flag that creates sample data, so you can run it without your own file.

下面的脚本读取指定工作表的文本列，以固定 `num_ctx` 分批发送给本地模型，并把问题汇总写入 Excel 报告。脚本带有 `--demo` 参数，可自动生成示例数据，没有自己的文件也能直接运行。

```bash
# 1. Install dependencies / 安装依赖
uv init text-inspector && cd text-inspector
uv add pandas openpyxl requests tqdm

# 2. Start Ollama and pull a model / 启动 Ollama 并拉取模型
ollama pull qwen2.5:14b
```

```python
# inspect_text.py
import argparse
import json
import math

import pandas as pd
import requests
from tqdm import tqdm

OLLAMA_URL = "http://localhost:11434/api/generate"


def build_prompt(batch: dict[int, str]) -> str:
    return (
        "You are a senior technical editor. Check each string for typos, inconsistent terminology, "
        "and unclear wording. Return ONLY rows with problems as a JSON object: "
        '{"issues": [{"line_no": 12, "original": "...", "issue": "...", "suggestion": "..."}]}. '
        'If there are no problems, return {"issues": []}.\n\n'
        f"Rows (line_no -> text):\n{json.dumps(batch, ensure_ascii=False, indent=2)}"
    )


def inspect_batch(batch: dict[int, str], model: str) -> list[dict]:
    payload = {
        "model": model,
        "prompt": build_prompt(batch),
        "stream": False,
        "format": "json",
        "options": {"num_ctx": 4096, "temperature": 0.1},  # cap KV cache to stay on GPU
    }
    resp = requests.post(OLLAMA_URL, json=payload, timeout=120)
    resp.raise_for_status()
    try:
        data = json.loads(resp.json().get("response", "{}"))
    except json.JSONDecodeError:
        return []
    issues = data.get("issues", []) if isinstance(data, dict) else data
    return [i for i in issues if isinstance(i, dict)]


def make_demo_file(path: str, sheet: str, column: str) -> None:
    rows = [
        "Equipping the sword increases Critcal Hit damage by 50%.",
        "Warning: insufficient stamina. Please use a Stamina Potion.",
        "Teh server will restart in 5 minutes.",
        "Your inventory is full; discard items to continue.",
    ]
    pd.DataFrame({"ID": range(1, len(rows) + 1), column: rows}).to_excel(path, sheet_name=sheet, index=False)


def main() -> None:
    parser = argparse.ArgumentParser(description="Batch text inspection with a local LLM")
    parser.add_argument("--input", default="config.xlsx")
    parser.add_argument("--sheet", default="Sheet1")
    parser.add_argument("--column", default="Description")
    parser.add_argument("--output", default="check_report.xlsx")
    parser.add_argument("--model", default="qwen2.5:14b")
    parser.add_argument("--batch-size", type=int, default=15)
    parser.add_argument("--demo", action="store_true", help="generate a sample input file first")
    args = parser.parse_args()

    if args.demo:
        make_demo_file(args.input, args.sheet, args.column)

    df = pd.read_excel(args.input, sheet_name=args.sheet)
    if args.column not in df.columns:
        raise SystemExit(f"Column '{args.column}' not found. Available: {list(df.columns)}")

    # Keep non-empty text rows and remember the Excel row number (header is row 1)
    texts = df[df[args.column].apply(lambda x: isinstance(x, str) and len(x.strip()) > 1)].copy()
    texts["excel_row"] = texts.index + 2

    all_issues: list[dict] = []
    batches = math.ceil(len(texts) / args.batch_size)
    for i in tqdm(range(batches), desc="Inspecting"):
        chunk = texts.iloc[i * args.batch_size:(i + 1) * args.batch_size]
        batch = {int(r.excel_row): r[args.column] for _, r in chunk.iterrows()}
        all_issues.extend(inspect_batch(batch, args.model))

    cols = ["line_no", "original", "issue", "suggestion"]
    report = pd.DataFrame(all_issues).reindex(columns=cols)
    report.columns = ["Row 行号", "Original 原文", "Issue 问题说明", "Suggestion 修改建议"]
    report.to_excel(args.output, index=False)
    print(f"Checked {len(texts)} rows, found {len(report)} issues -> {args.output}")


if __name__ == "__main__":
    main()
```

```bash
# Run with generated sample data / 使用自动生成的示例数据运行
uv run inspect_text.py --demo

# Run on your own file / 运行你自己的文件
uv run inspect_text.py --input my_config.xlsx --sheet Texts --column Content
```

---

## 5. Engineering Takeaways | 工程实践总结

1. **Always set `num_ctx` explicitly for local serving.** Do not reserve a 128K cache for a task that uses 4K per request; right-sizing the context is often the difference between full-GPU speed and CPU fallback.  
   **本地推理务必显式设置 `num_ctx`。** 每次只用 4K 的任务不要预留 128K 缓存；合理设置上下文，往往决定了是满速 GPU 推理还是退化到 CPU。
2. **Pick the model size that fits entirely in VRAM.** On a 12–16 GB GPU, a 14B Q4 model running fully on the GPU usually beats a 32B model that spills into system RAM in both speed and throughput.  
   **选择能完整装进显存的模型规模。** 在 12–16GB 显卡上，完全跑在 GPU 上的 14B Q4 模型，在速度和吞吐上通常都优于溢出到内存的 32B 模型。

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"A 14B Q4 model file is 9 GB and your GPU has 24 GB. Why might it still OOM under load?"**  
   **“14B Q4 模型文件只有 9GB，显卡有 24GB，为什么高并发时仍可能爆显存？”**  
   *Hint: KV cache scales with context length × concurrent requests; plus runtime buffers.*  
   *提示：KV Cache 随“上下文长度 × 并发数”增长，还要加上运行时缓冲。*
2. **"Calculate the KV cache for 32 concurrent 8K-token requests on the 14B configuration above."**  
   **“按上文的 14B 配置，计算 32 个并发、每个 8K Token 请求的 KV Cache。”**  
   *Hint: 160 KB × 8192 × 32 ≈ 42 GB—this is why serving engines use paged and quantized caches.*  
   *提示：160KB × 8192 × 32 ≈ 42GB，这正是推理引擎需要分页缓存和量化缓存的原因。*
3. **"Why is token generation bandwidth-bound while prefill is compute-bound?"**  
   **“为什么生成阶段受带宽限制，而预填充阶段受算力限制？”**  
   *Hint: decode reads all weights to produce one token; prefill processes many tokens per weight read.*  
   *提示：解码时每生成一个 Token 都要读一遍全部权重；预填充时读一次权重可以处理大量 Token。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can estimate weight memory for FP16, Q8, and Q4 models.  
      我能估算 FP16、Q8、Q4 模型的权重显存。
- [ ] I can compute the KV cache for a given layer count, KV heads, head size, and context length.  
      我能根据层数、KV 头数、头维度和上下文长度计算 KV Cache。
- [ ] I know how to read `ollama ps` and spot CPU fallback.  
      我会看 `ollama ps` 的输出，并能识别 CPU 降级。
- [ ] I ran `inspect_text.py --demo` and got a report file.  
      我运行了 `inspect_text.py --demo` 并得到了报告文件。

## 📚 References | 参考资料

1. Kwon et al. — *Efficient Memory Management for LLM Serving with PagedAttention*, SOSP 2023. <https://arxiv.org/abs/2309.06180>
   vLLM 的核心机制，KV Cache 显存管理。
2. Dao et al. — *FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness*, 2022. <https://arxiv.org/abs/2205.14135>
   解释注意力计算为何受显存带宽而非算力限制。
3. Rajbhandari et al. — *ZeRO: Memory Optimizations Toward Training Trillion Parameter Models*, 2019. <https://arxiv.org/abs/1910.02054>
   权重、梯度、优化器状态的显存拆账方法。
4. Hugging Face — *Model memory estimator*. <https://huggingface.co/docs/accelerate/usage_guides/model_size_estimator>
   按参数量与精度估算模型显存占用的官方工具说明。
