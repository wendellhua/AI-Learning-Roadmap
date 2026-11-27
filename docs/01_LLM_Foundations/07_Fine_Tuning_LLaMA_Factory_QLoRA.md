# Fine-Tuning in Action: LLaMA-Factory & QLoRA (4-bit) | 大模型微调实战：LLaMA-Factory 与 QLoRA 4-bit 调优指南

> **First-Principles Insight | 第一性原理洞察**  
> **RAG is an open-book exam; fine-tuning is skill training.** Do not use fine-tuning to inject facts that change often—that is RAG's job. Fine-tune with SFT or DPO via LoRA/QLoRA when you need a **strict output format, consistent domain judgment, shorter prompts at inference time, or a small specialist model that imitates a larger teacher**.  
> **RAG 相当于开卷考试，微调相当于技能训练。** 不要用微调去灌输经常变化的事实，那是 RAG 的职责。当你需要**固定严格的输出格式、稳定的领域判断标准、更短的推理提示词，或让小模型模仿大模型的能力**时，才适合用 LoRA/QLoRA 做 SFT 或 DPO 微调。

---

## 1. RAG or Fine-Tuning? | 何时用 RAG，何时用微调

| Dimension | RAG | Fine-Tuning | RAG + Fine-Tuned Model |
| :--- | :--- | :--- | :--- |
| **Goal**<br>目标 | Inject external, changing, verifiable facts.<br>注入外部的、会变化的、可核实的事实。 | Teach behavior, style, format, or domain judgment.<br>教会模型行为方式、风格、格式或领域判断。 | A domain-tuned model reasoning over live facts.<br>领域微调模型基于实时事实推理。 |
| **Update speed**<br>更新速度 | Seconds: upsert new chunks.<br>秒级：写入新的文档片段即可。 | Days: curate data, train, redeploy.<br>数天：整理数据、训练、重新部署。 | Facts in seconds, skills in days.<br>事实秒级更新，技能按天更新。 |
| **Attribution**<br>可溯源性 | Can cite exact sources.<br>可以引用具体来源。 | No citations; facts are stored lossily in weights.<br>无法引用，事实以有损方式存储在权重中。 | Citations from the retrieval layer.<br>由检索层提供引用。 |
| **Access control**<br>权限控制 | Filter by tenant or role at query time.<br>查询时按租户或角色过滤。 | Impossible to hide facts per user once trained in.<br>一旦训练进权重，就无法按用户隐藏。 | Enforced by retrieval.<br>由检索层实施。 |
| **Inference tokens**<br>推理 Token | More input tokens for retrieved context.<br>需要额外的检索上下文 Token。 | Fewer: rules are internalized, no long few-shot prompt.<br>更少：规则已内化，无需冗长示例。 | Balanced.<br>两者折中。 |

---

## 2. Full Fine-Tuning vs. LoRA vs. QLoRA | 全量微调、LoRA 与 QLoRA 原理

### 2.1 Why Full Fine-Tuning Needs So Much Memory | 为什么全量微调需要大量显存

Full fine-tuning updates every weight. For an 8B model in 16-bit, the weights (≈16 GB), gradients (≈16 GB), and AdamW optimizer states (≈32 GB) plus activations need more than 64–80 GB of VRAM.

全量微调会更新所有权重。以 16-bit 的 8B 模型为例，权重约 16GB、梯度约 16GB、AdamW 优化器状态约 32GB，再加上激活值，总共需要 64–80GB 以上的显存。

### 2.2 LoRA: Freeze the Base, Train a Small Bypass | LoRA：冻结主干，只训练小旁路

LoRA (Hu et al., Microsoft) freezes the pre-trained matrix $W_0$ and adds two small low-rank matrices $A \in \mathbb{R}^{r \times k}$ and $B \in \mathbb{R}^{d \times r}$, with rank $r$ much smaller than the hidden size (typically 8–32 versus 4,096):

LoRA（微软 Hu 等人提出）冻结预训练权重 $W_0$，并在旁边加上两个很小的低秩矩阵 $A \in \mathbb{R}^{r \times k}$ 与 $B \in \mathbb{R}^{d \times r}$，秩 $r$ 远小于隐藏层维度（通常是 8–32，对比 4096）：

$$
h = W_0 x + \frac{\alpha}{r} B A x
$$

- For a 4,096 × 4,096 layer, full training updates about 16.7M parameters, while LoRA with $r = 8$ trains $2 \times 4096 \times 8 = 65{,}536$—about 0.39%.  
  对于 4096 × 4096 的层，全量训练要更新约 1670 万个参数，而 $r = 8$ 的 LoRA 只训练 $2 \times 4096 \times 8 = 65{,}536$ 个，约占 0.39%。
- After training, merge $W_0 + \frac{\alpha}{r}BA$ into one matrix, so inference has no extra latency.  
  训练完成后可以把 $W_0 + \frac{\alpha}{r}BA$ 合并成一个矩阵，推理时没有额外延迟。

### 2.3 QLoRA: Train 7B–14B Models on a 12 GB GPU | QLoRA：在 12GB 显卡上训练 7B–14B 模型

QLoRA (Dettmers et al.) adds three memory savings:

QLoRA（Dettmers 等人提出）在 LoRA 基础上增加了三项省显存技术：

1. **4-bit NF4 base weights** cut base-model memory by about 75% (a 7B base needs about 4.5 GB).  
   **4-bit NF4 基座权重**：基座显存减少约 75%（7B 基座约需 4.5GB）。
2. **Double quantization** also quantizes the quantization constants, saving roughly another 0.4 GB for a 7B model.  
   **双重量化**：对量化常数本身再做量化，7B 模型可再省约 0.4GB。
3. **Paged optimizers** move optimizer states to CPU memory during spikes, avoiding out-of-memory crashes.  
   **分页优化器**：在显存峰值时把优化器状态换到 CPU 内存，避免爆显存崩溃。

| Method | Trainable Params | Base Precision | VRAM for 7B–8B | Use Case |
| :--- | :---: | :---: | :---: | :--- |
| **Full** | 100% | BF16 | 64–80 GB+ | Continued pre-training or large domain shifts.<br>继续预训练或大幅领域迁移。 |
| **LoRA** | 0.5–2% | BF16/FP16 | 18–24 GB | Standard instruction tuning and DPO.<br>常规指令微调与 DPO 对齐。 |
| **QLoRA** | 0.5–2% | 4-bit NF4 | 8–12 GB | Budget GPUs and fast adapter iteration.<br>预算有限的显卡与快速迭代适配器。 |

---

## 3. End-to-End Pipeline with LLaMA-Factory | 基于 LLaMA-Factory 的全流程微调

[LLaMA-Factory](https://github.com/hiyouga/LLaMA-Factory) supports 100+ models (Qwen, DeepSeek, LLaMA) and training stages from pre-training to SFT, reward modeling, PPO, DPO, and KTO, via YAML/CLI or a web UI.

[LLaMA-Factory](https://github.com/hiyouga/LLaMA-Factory) 支持 100 多种模型（Qwen、DeepSeek、LLaMA），覆盖预训练、SFT、奖励模型、PPO、DPO、KTO 等训练阶段，可通过 YAML 命令行或网页界面操作。

```mermaid
graph LR
    S1["1. Prepare data<br/>准备并注册数据集"] --> S2["2. Configure QLoRA<br/>配置 QLoRA 参数"]
    S2 --> S3["3. Train & watch loss<br/>训练并观察损失曲线"]
    S3 --> S4["4. Evaluate & merge<br/>评测并合并权重"]
    S4 --> S5["5. Serve<br/>部署为 API 或 GGUF"]
```

### Step 1: Install | 第一步：安装环境

```bash
git clone --depth 1 https://github.com/hiyouga/LLaMA-Factory.git
cd LLaMA-Factory
uv venv --python 3.11 && source .venv/bin/activate
uv pip install -e ".[torch,metrics]" bitsandbytes

# Optional mirror for users in mainland China / 国内网络可选镜像
export HF_ENDPOINT=https://hf-mirror.com
```

### Step 2: Prepare and Register a Dataset | 第二步：准备并注册数据集

The example trains a **localization text auditor** that returns strict JSON without a long system prompt. Aim for 500–2,000 clean, varied samples, and include clean `PASS` examples so the model does not over-report problems.

示例目标是训练一个**本地化文本质检模型**，无需冗长系统提示词即可输出严格 JSON。建议准备 500–2000 条干净且多样的样本，并加入无问题的 `PASS` 样本，避免模型过度报错。

Create `data/text_qa.json` (Alpaca format):

创建 `data/text_qa.json`（Alpaca 格式）：

```json
[
  {
    "instruction": "Inspect this string for terminology and formatting errors. Output strict JSON.",
    "input": "Equipping the Dragon Sword increases your Critcal Strike damage by 50%.",
    "output": "{\"status\": \"ISSUE\", \"category\": \"Terminology & Typo\", \"detail\": \"'Critcal Strike' is misspelled and the glossary term is 'Critical Hit'.\", \"suggestion\": \"Equipping the Dragon Sword increases your Critical Hit damage by 50%.\"}"
  },
  {
    "instruction": "Inspect this string for terminology and formatting errors. Output strict JSON.",
    "input": "Warning: insufficient stamina. Please use a Stamina Potion to continue.",
    "output": "{\"status\": \"PASS\", \"category\": \"None\", \"detail\": \"No issues found.\", \"suggestion\": \"\"}"
  }
]
```

Add it to `data/dataset_info.json` (keep the existing entries):

在 `data/dataset_info.json` 中追加注册（保留原有条目）：

```json
"text_qa": {
  "file_name": "text_qa.json",
  "formatting": "alpaca",
  "columns": { "prompt": "instruction", "query": "input", "response": "output" }
}
```

### Step 3: QLoRA Training Config | 第三步：QLoRA 训练配置

This configuration fits in about 8–10 GB of VRAM on an RTX 3060 12 GB or larger card.

以下配置在 RTX 3060 12GB 及以上显卡上约占用 8–10GB 显存。

```yaml
# qwen25_7b_qlora_sft.yaml
### model / 模型
model_name_or_path: Qwen/Qwen2.5-7B-Instruct
trust_remote_code: true
quantization_bit: 4            # enable 4-bit QLoRA / 开启 4-bit QLoRA
quantization_method: bitsandbytes

### method / 训练方法
stage: sft
do_train: true
finetuning_type: lora
lora_rank: 16
lora_alpha: 32                 # common rule: alpha = 2 × rank / 常用经验：alpha = 2 × rank
lora_target: all

### data / 数据
dataset: text_qa
template: qwen                 # must match the model family / 必须与模型家族一致
cutoff_len: 1024
overwrite_cache: true
preprocessing_num_workers: 8

### training / 训练参数
per_device_train_batch_size: 1
gradient_accumulation_steps: 8 # effective batch size 8 / 等效批大小 8
learning_rate: 1.0e-4          # LoRA/QLoRA: 1e-4 to 2e-4; full FT: ~1e-5
num_train_epochs: 3.0
lr_scheduler_type: cosine
warmup_ratio: 0.1
bf16: true                     # use fp16: true on GPUs without bf16 / 不支持 bf16 的显卡改用 fp16
gradient_checkpointing: true

### output / 输出
output_dir: saves/qwen25-7b/qlora_text_qa
logging_steps: 10
save_steps: 100
plot_loss: true
```

```bash
llamafactory-cli train qwen25_7b_qlora_sft.yaml   # CLI / 命令行
llamafactory-cli webui                            # or web UI at http://localhost:7860 / 或使用网页界面
```

A healthy run shows the loss dropping smoothly (for example from about 2.0 to below 0.5) without going to zero, which would suggest overfitting.

正常的训练会看到损失平滑下降（例如从约 2.0 降到 0.5 以下），但不会降到接近 0——那通常意味着过拟合。

### Step 4: Merge and Serve | 第四步：合并权重并部署

Merge the adapter into the **original 16-bit base model**, not into a 4-bit model. Then serve the merged model.

请把适配器合并到**原始 16-bit 基座模型**上，而不是合并到 4-bit 模型上。合并后再部署。

```yaml
# export_merged.yaml
model_name_or_path: Qwen/Qwen2.5-7B-Instruct
adapter_name_or_path: saves/qwen25-7b/qlora_text_qa
template: qwen
finetuning_type: lora
export_dir: models/qwen25-7b-text-qa-merged
export_size: 4
export_device: cpu              # merge on CPU if VRAM < 16 GB / 显存不足 16GB 时用 CPU 合并
export_legacy_format: false
```

```yaml
# serve_merged.yaml
model_name_or_path: models/qwen25-7b-text-qa-merged
template: qwen
infer_backend: huggingface      # or vllm if installed / 已安装 vLLM 时可改为 vllm
```

```bash
llamafactory-cli export export_merged.yaml
llamafactory-cli api serve_merged.yaml          # OpenAI-compatible API on :8000 / 在 8000 端口提供兼容接口
```

```bash
# Quick check with an unseen sample / 用训练集外的样本快速验证
curl -s http://localhost:8000/v1/chat/completions -H "Content-Type: application/json" -d '{
  "model": "qwen",
  "messages": [{"role": "user", "content": "Inspect this string for terminology and formatting errors. Output strict JSON.\nTeh server restarts in 5 minutes."}]
}'
```

---

## 4. Troubleshooting | 常见问题排查

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| **CUDA out of memory**<br>显存溢出 | Sequence too long, batch too large, or 4-bit not enabled.<br>序列过长、批次过大或未开启 4-bit。 | Set `quantization_bit: 4`, batch size 1, gradient checkpointing, and reduce `cutoff_len` to 1024 or 512.<br>开启 4-bit、批大小设为 1、开启梯度检查点，并把 `cutoff_len` 降到 1024 或 512。 |
| **Loss flat or output garbled**<br>损失不降或输出乱码 | Wrong chat template or malformed dataset.<br>对话模板不匹配或数据格式错误。 | Make sure `template` matches the model (for Qwen: `qwen`) and validate the JSON.<br>确认 `template` 与模型匹配（Qwen 用 `qwen`），并校验 JSON 格式。 |
| **Catastrophic forgetting**<br>灾难性遗忘 | Too many epochs on narrow data.<br>在窄数据上训练轮数过多。 | Use 2–3 epochs, mix in 10–15% general instruction data, lower the learning rate to 5e-5.<br>训练 2–3 轮，混入 10–15% 通用指令数据，学习率降到 5e-5。 |
| **Right format, weak phrasing**<br>格式对但措辞欠佳 | SFT taught the format but not preferences.<br>SFT 学会了格式，但没学到偏好。 | Run a second DPO stage with `stage: dpo`, learning rate 5e-6, and chosen/rejected pairs.<br>追加 DPO 阶段：`stage: dpo`，学习率 5e-6，使用 chosen/rejected 偏好数据。 |

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Your manager wants to fine-tune the model on the company handbook so it 'knows' policies. What do you recommend?"**  
   **“领导想用公司手册微调模型，让它‘记住’制度，你会怎么建议？”**  
   *Hint: use RAG for changing facts, access control, and citations; fine-tune only for format or judgment.*  
   *提示：会变化的事实、权限控制与引用溯源用 RAG；只有格式或判断标准才需要微调。*
2. **"Explain why LoRA adds no inference latency after training."**  
   **“为什么 LoRA 训练完成后不会增加推理延迟？”**  
   *Hint: $BA$ can be merged into $W_0$.*  
   *提示：$BA$ 可以合并进 $W_0$。*
3. **"Why should you merge LoRA into the 16-bit base rather than the 4-bit model?"**  
   **“为什么要把 LoRA 合并到 16-bit 基座，而不是 4-bit 模型？”**  
   *Hint: merging into quantized weights compounds rounding error; quantize after merging.*  
   *提示：合并到量化权重会叠加舍入误差，应先合并再量化。*
4. **"After fine-tuning, general ability dropped. What happened and how do you prevent it?"**  
   **“微调后模型的通用能力下降了，原因是什么？如何避免？”**  
   *Hint: catastrophic forgetting; fewer epochs, mixed general data, lower learning rate.*  
   *提示：灾难性遗忘；减少训练轮数、混入通用数据、降低学习率。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can decide between RAG and fine-tuning using the five dimensions above.  
      我能用上述五个维度判断该用 RAG 还是微调。
- [ ] I can compute LoRA's trainable parameter count for a given layer size and rank.  
      我能根据层大小与秩计算 LoRA 的可训练参数量。
- [ ] I can prepare an Alpaca dataset, register it, and start a QLoRA run.  
      我能准备 Alpaca 数据集、完成注册并启动 QLoRA 训练。
- [ ] I merged an adapter and called the merged model through the API.  
      我完成了权重合并，并通过 API 调用了合并后的模型。

## 📚 References | 参考资料

1. Hu et al. — *LoRA: Low-Rank Adaptation of Large Language Models*, 2021. <https://arxiv.org/abs/2106.09685>
   低秩适配的原始论文。
2. Dettmers et al. — *QLoRA: Efficient Finetuning of Quantized LLMs*, 2023. <https://arxiv.org/abs/2305.14314>
   4 比特量化底座加 LoRA，消费级显卡微调的关键。
3. Rafailov et al. — *Direct Preference Optimization: Your Language Model is Secretly a Reward Model*, 2023. <https://arxiv.org/abs/2305.18290>
   无需显式奖励模型的偏好对齐方法 DPO。
4. Zheng et al. — *LlamaFactory: Unified Efficient Fine-Tuning of 100+ Language Models*, 2024. <https://arxiv.org/abs/2403.13372>
   LLaMA-Factory 的系统论文。
5. hiyouga — *LLaMA-Factory*. <https://github.com/hiyouga/LLaMA-Factory>
   本章流程所用工具的上游仓库。
6. Ovadia et al. — *Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs*, 2023. <https://arxiv.org/abs/2312.05934>
   “该微调还是该检索”的对比实验。
