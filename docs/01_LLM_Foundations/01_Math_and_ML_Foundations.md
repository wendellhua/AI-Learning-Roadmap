# Math & ML/DL Fundamentals | AI 数学基础与深度学习核心原理

> **First-Principles Insight | 第一性原理洞察**  
> Neural networks cannot read text or see images directly; they only multiply matrices of floating-point numbers and apply non-linear functions. **Linear algebra** turns meaning into geometry, **calculus (backpropagation)** assigns blame for errors so weights can be updated, and **probability (softmax and sampling)** decides which token comes next.  
> 神经网络无法直接“读懂”文字或“看到”图像，它只会做浮点矩阵乘法和非线性变换。**线性代数**把语义变成几何坐标，**微积分（反向传播）**把误差归因到每个权重以便更新，**概率论（Softmax 与采样）**则决定下一个词元如何生成。

---

## 1. Four Waves of AI & Three Pillars | AI 四次技术浪潮与智能三要素

### 1.1 From Symbolism to Foundation Models | 从符号主义到大模型

| Wave | Era | Paradigm | Mechanism & Limitation |
| :--- | :--- | :--- | :--- |
| **1** | 1950s–1970s | Symbolism & expert systems<br>符号主义与专家系统 | Hand-written rules; brittle and impossible to enumerate for open-world problems.<br>依赖人工编写规则，脆弱且无法穷举开放世界的情况。 |
| **2** | 1980s–1990s | Statistical machine learning<br>统计机器学习 | Learn patterns from data instead of writing rules (SVMs, decision trees, shallow nets).<br>从“写规则”转向“从数据中学规律”（支持向量机、决策树、浅层网络）。 |
| **3** | 2000s–2010s | Deep learning (perception)<br>深度学习与感知智能 | CNNs for vision and RNN/LSTMs for sequences surpass humans in recognition tasks.<br>CNN 处理视觉、RNN/LSTM 处理序列，在识别任务上超越人类。 |
| **4** | 2020s– | LLMs & agents<br>大语言模型与智能体 | Transformer + trillion-token pre-training + RL post-training unlock reasoning and tool use.<br>Transformer + 万亿级预训练 + 强化学习后训练，带来推理与工具调用能力。 |

### 1.2 The Three Pillars | 智能的三大支柱

1. **Algorithms.** The Transformer architecture sets the ceiling of what the model can represent.  
   **算法。** Transformer 架构决定了模型表征能力的上限。
2. **Data.** Trillions of tokens from books, encyclopedias, papers, and code repositories.  
   **数据。** 来自书籍、百科、论文与代码仓库的数万亿 Token。
3. **Compute.** Tens of thousands of accelerators (NVIDIA H100/B200, Ascend 910B) training for weeks or months.  
   **算力。** 数万张加速卡（如 NVIDIA H100/B200、昇腾 910B）连续训练数周到数月。

---

## 2. Linear Algebra: Meaning as Geometry | 线性代数：语义即几何

### 2.1 Tokens and Embeddings | 分词与词向量

In 2003 Yoshua Bengio's *A Neural Probabilistic Language Model* introduced learned word embeddings. A tokenizer splits text into tokens, and an embedding layer maps each token ID to a dense vector—1,024 dimensions in `Qwen3-Embedding-0.6B`, 4,096 in `Qwen3-Embedding-8B`, and 12,288 in GPT-3.

2003 年，Yoshua Bengio 在论文《A Neural Probabilistic Language Model》中提出可学习的词向量。分词器先把文本切成 Token，嵌入层再把每个 Token 编号映射成稠密向量——`Qwen3-Embedding-0.6B` 为 1024 维，`Qwen3-Embedding-8B` 为 4096 维，GPT-3 为 12288 维。

### 2.2 Directions Encode Relationships | 向量方向编码语义关系

After training, directions in the space capture relationships between concepts:

训练完成后，向量空间中的方向会编码概念之间的关系：

$$
\vec{v}(\text{woman}) - \vec{v}(\text{man}) \approx \vec{v}(\text{queen}) - \vec{v}(\text{king}) \approx \vec{v}(\text{mother}) - \vec{v}(\text{father})
$$

So analogies can be solved with vector arithmetic:

因此，类比推理可以直接通过向量加减完成：

$$
\vec{v}(\text{father}) + \big(\vec{v}(\text{woman}) - \vec{v}(\text{man})\big) \approx \vec{v}(\text{mother})
$$

### 2.3 Similarity Metrics | 三种相似度度量

| Metric | Formula | Meaning & Use |
| :--- | :--- | :--- |
| **Dot product**<br>点积 | $\vec{A}\cdot\vec{B}=\sum_i A_iB_i$ | Fastest to compute, but sensitive to vector length.<br>计算最快，但受向量长度影响。 |
| **Euclidean (L2)**<br>欧氏距离 | $\sqrt{\sum_i (A_i-B_i)^2}$ | Straight-line distance between endpoints; also length-sensitive.<br>两点之间的直线距离，同样受长度影响。 |
| **Cosine similarity**<br>余弦相似度 | $\dfrac{\vec{A}\cdot\vec{B}}{\lVert\vec{A}\rVert\,\lVert\vec{B}\rVert}$ | Measures only the angle between vectors; the default for semantic search.<br>只衡量夹角方向，是语义检索的默认选择。 |

> **Equivalence under normalization | 归一化后的等价关系**  
> Most embedding models (`Qwen3-Embedding`, `BGE-M3`, `text-embedding-3`) output L2-normalized vectors, so $\lVert\vec{A}\rVert=\lVert\vec{B}\rVert=1$. Then cosine similarity equals the dot product, and  
> 主流向量模型（`Qwen3-Embedding`、`BGE-M3`、`text-embedding-3`）输出的向量已做 L2 归一化，即 $\lVert\vec{A}\rVert=\lVert\vec{B}\rVert=1$。此时余弦相似度等于点积，并且：
>
> $$ d_{L_2}^2 = \lVert\vec{A}\rVert^2 + \lVert\vec{B}\rVert^2 - 2\,\vec{A}\cdot\vec{B} = 2 - 2\cos\theta $$
>
> Ranking by smallest L2 distance, largest cosine, or largest dot product gives the same order; the dot product is the cheapest to compute.  
> 因此按 L2 距离最小、余弦最大或点积最大排序，结果完全一致；其中点积的计算开销最小。

---

## 3. Neural Networks & Backpropagation | 神经网络与反向传播

### 3.1 The Artificial Neuron | 人工神经元

A neuron computes a weighted sum of its inputs plus a bias, then applies a non-linear activation:

一个神经元对输入做加权求和、加上偏置，再经过非线性激活函数输出：

$$
z = \sum_{i=1}^{n} w_i x_i + b, \qquad y = f(z)
$$

> **Why non-linearity is required | 为什么必须有非线性激活**  
> Without $f$, stacking 1,000 layers still collapses into a single matrix product $W_{\text{eff}}\,x$, no more expressive than linear regression. Activations such as ReLU, GELU, and SwiGLU (used in LLaMA, Qwen, DeepSeek) give depth its power.  
> 如果去掉 $f$，即使堆叠 1000 层，也会在代数上坍缩成一个矩阵乘法 $W_{\text{eff}}\,x$，表达能力与线性回归无异。正是 ReLU、GELU、SwiGLU（LLaMA、Qwen、DeepSeek 使用）等激活函数让“深度”有了意义。

### 3.2 How Hidden Layers Build Features (MNIST) | 隐藏层如何逐层抽象特征（MNIST 示例）

A 28×28 grayscale digit is flattened into 784 input values between 0 and 1.

一张 28×28 的灰度手写数字被展平为 784 个取值在 0 到 1 之间的输入。

```mermaid
graph LR
    In["Input: 784 pixels<br/>输入层：784 个像素"] --> H1["Hidden 1: short edges & arcs<br/>隐藏层1：短边与弧线"]
    H1 --> H2["Hidden 2: loop + stem<br/>隐藏层2：上方圆环 + 右侧竖线"]
    H2 --> Out["Output: 10 classes → '9'<br/>输出层：10 个类别 → 数字 9"]
```

- Neurons in the first hidden layer give positive weights to pixels that form a particular edge and negative weights to pixels that should be empty.  
  第一隐藏层的神经元会给构成某段笔画的像素正权重，给应当空白的区域负权重。
- The second layer combines those edges into parts such as an upper loop and a vertical stem.  
  第二隐藏层把这些笔画组合成“上方圆环”“右侧竖线”等部件。
- The output layer combines the parts and activates the neuron for "9".  
  输出层再把部件组合起来，点亮代表“9”的神经元。

### 3.3 The 4-Step Training Loop | 反向传播四步闭环

Backpropagation was popularized by Rumelhart, Hinton, and Williams in 1986. Training starts from random weights and repeats four steps.

反向传播由 Rumelhart、Hinton 与 Williams 于 1986 年推广普及。训练从随机权重开始，不断重复以下四步：

1. **Forward pass:** compute the prediction $\hat{y}$ from input $x$.  
   **前向传播：**由输入 $x$ 逐层计算出预测值 $\hat{y}$。
2. **Loss:** measure the error between $\hat{y}$ and the label $y$, for example with cross-entropy.  
   **计算误差：**用交叉熵等损失函数衡量 $\hat{y}$ 与真实标签 $y$ 的差距。
3. **Backward pass:** use the chain rule to compute each weight's gradient $\partial \mathcal{L} / \partial w$.  
   **反向追责：**用链式法则计算每个权重对误差的贡献，即梯度 $\partial \mathcal{L} / \partial w$。
4. **Update:** move each weight against its gradient with learning rate $\eta$:  
   **更新权重：**按学习率 $\eta$ 沿梯度反方向调整每个权重：

$$
w \leftarrow w - \eta \, \frac{\partial \mathcal{L}}{\partial w}
$$

> **Training vs. inference | 训练态与推理态的区别**  
> When your application calls an LLM API, the model only runs the forward pass with frozen weights; no backpropagation happens. Chatting with a model many times does not make it permanently learn your company rules—you must supply them via context (RAG, memory) or run a separate fine-tuning job.  
> 应用调用大模型 API 时，模型只用冻结的权重做前向传播，不会发生反向传播。和模型聊再多次，它也不会把公司规则永久“学进”权重里——只能通过上下文（RAG、记忆）提供，或单独进行微调。

---

## 4. Probability: Softmax, Temperature & Top-p | 概率论：Softmax、温度与核采样

### 4.1 Softmax with Temperature | 带温度的 Softmax

The final layer produces a score (logit) $z_i$ for every token in the vocabulary (often around 150,000 tokens). Temperature $T$ rescales the logits before softmax:

模型最后一层会为词表中的每个 Token（通常约 15 万个）输出一个得分 $z_i$。温度 $T$ 会在 Softmax 之前缩放这些得分：

$$
P(w_i \mid w_{<t}) = \frac{\exp(z_i / T)}{\sum_{j} \exp(z_j / T)}
$$

- **Low temperature (0–0.2):** the top token dominates, close to greedy decoding. Use it for code, SQL/JSON extraction, and tool calling.  
  **低温（0–0.2）：**最高分的 Token 几乎独占概率，接近贪心解码。适合代码、SQL/JSON 提取与工具调用。
- **Higher temperature (0.8–1.2):** the distribution flattens, so synonyms get sampled more often. Use it for creative writing and brainstorming; above about 1.8 the output tends to become incoherent.  
  **较高温度（0.8–1.2）：**分布变平，同义词更容易被采样，适合创意写作与头脑风暴；超过约 1.8 时输出容易语无伦次。

### 4.2 Nucleus Sampling (top_p) | 核采样（top_p）

`top_p` keeps only the smallest set of top tokens whose cumulative probability reaches $p$ (for example 0.9) and drops the long tail.

`top_p` 只保留累计概率达到 $p$（例如 0.9）的最小头部候选集合，丢弃低概率长尾。

> **Tuning rule | 调参准则:** adjust either `temperature` or `top_p`, not both. Combining `temperature=1.8` (flatten) with `top_p=0.1` (truncate) produces conflicting behavior.  
> 只调 `temperature` 或 `top_p` 其中之一，不要同时调。把 `temperature=1.8`（拉平分布）与 `top_p=0.1`（大幅截断）组合使用，会产生相互冲突的采样行为。

### 4.3 Why temperature 0 Is Not Fully Deterministic | 为什么 temperature=0 仍不保证完全一致

Identical requests with `temperature=0` can still return slightly different outputs:

即使设置 `temperature=0`，相同请求仍可能返回略有差异的结果：

1. **MoE routing under batching.** In mixture-of-experts models, other requests in the same batch can affect expert capacity and routing.  
   **批处理下的 MoE 路由。** 在混合专家模型中，同一批次里的其他请求会影响专家容量与路由结果。
2. **Floating-point non-associativity.** GPU reductions in FP16/BF16 are order-dependent, $(a+b)+c \ne a+(b+c)$, and dynamic batching changes the order.  
   **浮点运算不满足结合律。** GPU 上 FP16/BF16 的并行归约依赖计算顺序，$(a+b)+c \ne a+(b+c)$，而动态批处理会改变这一顺序。

If your business depends on idempotency, add response caching, schema validation, and idempotency keys at the application layer instead of relying on temperature alone.

如果业务依赖幂等性，应在应用层加入响应缓存、Schema 校验与幂等键，而不是只依赖温度参数。

---

## 5. Runnable Example: Verify the Normalization Equivalence | 可运行示例：验证归一化等价关系

```bash
uv init math-demo && cd math-demo
uv add numpy
```

```python
# verify_similarity.py
import numpy as np


def normalize(v: np.ndarray) -> np.ndarray:
    return v / np.linalg.norm(v)


def main() -> None:
    rng = np.random.default_rng(42)
    query = normalize(rng.normal(size=1024))
    docs = [normalize(rng.normal(size=1024)) for _ in range(5)]

    dot_rank = np.argsort([-float(query @ d) for d in docs])
    cos_rank = np.argsort([-float(query @ d / (np.linalg.norm(query) * np.linalg.norm(d))) for d in docs])
    l2_rank = np.argsort([float(np.linalg.norm(query - d)) for d in docs])

    print("dot rank:   ", dot_rank.tolist())
    print("cosine rank:", cos_rank.tolist())
    print("L2 rank:    ", l2_rank.tolist())
    assert dot_rank.tolist() == cos_rank.tolist() == l2_rank.tolist()
    print("All three rankings match for normalized vectors.")


if __name__ == "__main__":
    main()
```

```bash
uv run verify_similarity.py
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"If you remove every activation function, what happens to a 100-layer network?"**  
   **“如果去掉所有激活函数，一个 100 层的网络会怎样？”**  
   *Hint: it collapses into one linear map; depth adds nothing.*  
   *提示：坍缩成一个线性映射，深度不再带来任何能力。*
2. **"When the API is called in production, is the model doing forward or backward propagation? Can it learn from users that way?"**  
   **“生产环境调用 API 时，模型在做前向还是反向传播？它能这样从用户那里学习吗？”**  
   *Hint: forward only; knowledge must come from context or a separate fine-tuning job.*  
   *提示：只有前向传播；新知识只能来自上下文或单独的微调。*
3. **"Your embeddings are L2-normalized. Does it matter whether the vector DB uses cosine, L2, or inner product?"**  
   **“向量已经 L2 归一化了，向量库用余弦、L2 还是内积还有区别吗？”**  
   *Hint: the ranking is identical; inner product is cheapest.*  
   *提示：排序结果完全相同，内积的计算开销最低。*
4. **"Can temperature=0 guarantee identical outputs? How do you handle idempotency?"**  
   **“temperature=0 能保证输出完全一致吗？幂等性如何保障？”**  
   *Hint: no, because of MoE routing and floating-point order; use caching, schema checks, and idempotency keys.*  
   *提示：不能，原因是 MoE 路由与浮点计算顺序；应使用缓存、Schema 校验与幂等键。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain why cosine, L2, and dot product rank identically for normalized vectors.  
      我能解释为什么归一化向量下余弦、L2 与点积的排序一致。
- [ ] I can describe the four steps of backpropagation without notes.  
      我能脱稿讲清反向传播的四个步骤。
- [ ] I can choose temperature or top_p for code generation vs. creative writing and justify the choice.  
      我能为代码生成与创意写作分别选择 temperature 或 top_p，并说明理由。
- [ ] I ran `verify_similarity.py` and saw the three rankings match.  
      我运行了 `verify_similarity.py`，并确认三种排序一致。

## 📚 References | 参考资料

1. Goodfellow, Bengio, Courville — *Deep Learning*, MIT Press. <https://www.deeplearningbook.org/>
   线性代数、概率与神经网络基础的标准教材，可免费在线阅读。
2. Rumelhart, Hinton, Williams — *Learning representations by back-propagating errors*, Nature, 1986. <https://www.nature.com/articles/323533a0>
   反向传播算法的经典论文。
3. Mikolov et al. — *Efficient Estimation of Word Representations in Vector Space*, 2013. <https://arxiv.org/abs/1301.3781>
   词向量把“语义”表示为几何关系的奠基工作。
4. Holtzman et al. — *The Curious Case of Neural Text Degeneration*, 2019. <https://arxiv.org/abs/1904.09751>
   提出 Top-p（核采样），解释温度与截断采样的作用。
