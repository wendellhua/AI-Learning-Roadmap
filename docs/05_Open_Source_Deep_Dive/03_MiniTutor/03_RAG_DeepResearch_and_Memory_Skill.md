# MiniTutor (3): Versioned RAG, Deep Research Citations & Auditable 3-Layer Memory | MiniTutor 拆解（三）：版本化 RAG、深度研究引用重编号与三层可审计记忆

> **First-Principles Insight | 第一性原理洞察**  
> Personalization and trustworthy answers both fail for the same reason: **the system cannot show its evidence**. DeepTutor attacks this on three fronts. Its **knowledge base** publishes every index as an immutable `version-N/` directory stamped with the embedding signature, so a failed rebuild never breaks search and a changed embedding model never silently returns garbage. Its **deep research** pipeline cites with stable `CIT-block-seq` IDs during parallel research and renumbers them to `[1] [2]` only while streaming the final report. Its **memory** is plain Markdown in three layers—raw trace (L1), per-surface facts (L2), cross-surface profile (L3)—where the LLM may only *propose* `add/edit/delete` operations, and any fact without evidence is rejected.  
> 个性化与可信回答失败的根源往往相同：**系统拿不出证据**。DeepTutor 从三个方向解决这一问题：**知识库**把每次索引发布为带嵌入模型签名的不可变 `version-N/` 目录，重建失败绝不破坏现有检索，换了嵌入模型也不会悄悄返回错乱结果；**深度研究**在并行调研阶段使用稳定的 `CIT-块号-序号` 引用编号，直到流式输出最终报告时才重编号为 `[1] [2]`；**记忆系统**是三层纯 Markdown——原始轨迹（L1）、分场景事实（L2）、跨场景画像（L3），大模型只能*提议* `add/edit/delete` 操作，没有证据引用的事实一律拒绝。

---

## 1. Versioned Hybrid RAG | 版本化混合检索知识库

```mermaid
graph LR
    U["Upload / re-index<br/>上传或重建"] --> W["Write version-N/ (docstore + vectors + bm25)<br/>写入新版本目录"]
    W --> M["Write meta.json LAST (ready=true, embedding_signature)<br/>最后才写 meta.json"]
    M --> P["Publish: kb.json active_version = N<br/>切换激活版本，保留最近 3 个版本"]
    Q["Search<br/>检索"] --> S{"signature matches?<br/>嵌入签名一致？"}
    S -->|no 否| E["Return 're-index needed' error<br/>返回需重建提示"]
    S -->|yes 是| F["Vector top-2k ∪ BM25 top-2k → RRF → top-k<br/>向量与 BM25 双路召回后 RRF 融合"]
```

| Engineering Decision | Failure It Prevents | How It Works |
| :--- | :--- | :--- |
| **`meta.json` written last**<br>最后写 `meta.json` | A crash mid-build leaving a half-written index that search would load.<br>构建中途崩溃，留下被检索误加载的半成品索引。 | A directory without `meta.json` (`ready: true`) is never considered a usable version; on error the directory is deleted and `active_version` stays unchanged.<br>没有 `meta.json` 的目录永远不会被视为可用版本；出错时删除该目录，`active_version` 保持不变。 |
| **Embedding signature**<br>嵌入模型签名 | Switching from a 1024-dim to a 1536-dim model and getting nonsense matches.<br>从 1024 维换成 1536 维模型后检索出一堆错乱结果。 | Each version stores `base_url \| model \| dimension`; search compares it with the current config and refuses to run on a mismatch.<br>每个版本记录 `base_url \| model \| dimension`，检索时与当前配置比对，不一致则拒绝执行。 |
| **Hybrid retrieval + RRF**<br>混合检索与 RRF 融合 | Vector search missing exact terms (formula names, API identifiers); BM25 missing paraphrases.<br>向量检索漏掉精确术语（公式名、代码标识符），BM25 漏掉同义表达。 | Fuse ranks, not scores: $\text{RRF}(d)=\sum_i \frac{1}{k + \text{rank}_i(d)}$, so the two retrievers' incompatible score scales do not matter.<br>融合排名而非分数，两路检索器分数量纲不同也无所谓。 |
| **Loud degradation**<br>降级必须显式告警 | Users unknowingly running vector-only search for months because a BM25 package was missing.<br>因缺少 BM25 依赖，用户几个月都不知道自己只在跑纯向量检索。 | Fall back to vector-only, but log at **WARNING**, not INFO.<br>回退为纯向量检索，但必须以 **WARNING** 级别记录日志。 |

$$
\text{RRF}(d) \;=\; \sum_{i \in \{\text{vector},\,\text{bm25}\}} \frac{1}{k + \text{rank}_i(d)}, \qquad k = 60
$$

---

## 2. Deep Research: Dynamic Topic Queue & Citation Renumbering | 深度研究：动态主题队列与引用重编号

The `deep_research` capability runs four stages—**rephrase → decompose → parallel block research → cited report**. Two mechanisms make it different from a simple "search then summarize" chain:

`deep_research` 能力分四个阶段运行——**改写主题 → 拆解子主题 → 并行分块研究 → 带引用的报告**。它与简单的“先搜后总结”链路有两点本质区别：

1. **`APPEND` grows the queue mid-research.** A researcher working on block #2 can emit `` ``APPEND`` `` with a new sub-topic. The queue accepts it only if it is under `max_length` and not too similar (character-bigram Jaccard $\ge 0.6$) to an existing block; otherwise the rejection reason is fed back so the researcher continues.  
   **`APPEND` 让队列在研究中动态增长。** 负责第 2 块的研究员可以用 `` ``APPEND`` `` 提出新子主题。只有未超过队列上限、且与已有块相似度（字符二元组 Jaccard）低于 0.6 时才会被接受；否则把拒绝原因反馈给研究员，让它继续当前研究。
2. **Two citation ID systems.** Parallel blocks register evidence as `CIT-{block}-{seq:02d}` under an `asyncio.Lock`, so IDs never collide. While streaming the report, `CitationRewriter` converts `[CIT-2-03]` to `[1]`, `[2]`... in order of first appearance, **drops IDs that were never registered** (hallucinated citations), and holds back an unclosed `[CIT-` that was split across two chunks.  
   **两套引用编号。** 并行研究块在 `asyncio.Lock` 保护下把证据登记为 `CIT-{块号}-{序号}`，编号永不冲突。流式输出报告时，`CitationRewriter` 按首次出现顺序把 `[CIT-2-03]` 改写为 `[1]`、`[2]`……，**删除从未登记过的编号**（模型编造的引用），并暂存被切在两个分片之间、尚未闭合的 `[CIT-`。

---

## 3. Auditable Three-Layer Memory | 三层可审计记忆

```text
L1  trace/<surface>/<YYYY-MM-DD>.jsonl   append-only raw events (evidence, never rewritten by the LLM)
         │  consolidator.update_l2(surface): LLM proposes ops with refs to L1 event ids
         ▼
L2  L2/<surface>.md                      per-surface facts:  - fact text <!--m_id|chat:evt1,chat:evt2-->
         │  consolidator.update_l3(): LLM synthesizes across L2 surfaces
         ▼
L3  L3/profile.md · recent.md · scope.md · preferences.md (preferences: only explicit user statements)
```

| Design Rule | Why |
| :--- | :--- |
| **Ops, not rewrites**<br>提议操作而非整篇重写 | The LLM returns `add` / `edit` / `delete` operations. Untouched entries can never be "accidentally improved", and every change is auditable and undoable.<br>大模型只返回增、改、删操作，未涉及的条目不会被“顺手改坏”，每次变更都可审计、可撤销。 |
| **Evidence or reject**<br>无证据即拒绝 | An `add` whose `refs` do not point to real L1 event IDs from the current batch is rejected; `edit` / `delete` must target an existing entry ID.<br>`add` 操作的引用必须指向本批真实存在的 L1 事件 ID，否则拒绝；`edit` / `delete` 必须指向已存在的条目。 |
| **Invisible IDs**<br>不可见的条目 ID | IDs and refs live in HTML comments (`<!--m_id\|refs-->`), invisible when rendered but machine-parseable; the prompt-facing view strips them.<br>条目 ID 与引用写在 HTML 注释里，渲染时不可见但可被程序解析；注入提示词时会去掉它们。 |
| **Preferences are protected**<br>明确偏好受保护 | `preferences.md` is written only by the `write_memory` tool when the user explicitly states a preference, and automatic consolidation never overwrites it.<br>`preferences.md` 只在用户明确表达偏好时由 `write_memory` 工具写入，自动整合永远不会覆盖它。 |
| **Memory never breaks a turn**<br>记忆失败不影响回合 | Trace writes catch all exceptions and log a warning; a full disk must not make a tutoring answer fail.<br>写入轨迹时捕获所有异常并记录警告；磁盘写满也不能让一次辅导回答失败。 |

---

## 4. Runnable Example: RRF Fusion, Citation Rewriter & Evidence-Gated Memory | 可运行示例：RRF 融合、引用重编号与证据门控记忆

The standard-library script (`minitutor_rag_research_memory.py`) verifies four mechanisms: RRF fusion surfacing a document both retrievers agree on, a topic queue rejecting a near-duplicate `APPEND`, streaming citation renumbering across split chunks with a hallucinated ID removed, and memory ops where an `add` without valid evidence is rejected and the document round-trips through its Markdown format.

下面的标准库脚本（`minitutor_rag_research_memory.py`）验证四个机制：RRF 融合使两路检索都命中的文档排在单路命中文档之前、主题队列拒绝近似重复的 `APPEND`、跨分片流式引用重编号并删除编造编号，以及记忆操作中无有效证据的 `add` 被拒绝、文档可在 Markdown 格式中往返解析。

```bash
python3 minitutor_rag_research_memory.py
```

```python
# minitutor_rag_research_memory.py
import asyncio
import re
import uuid
from dataclasses import dataclass, field


# ---------------- 1. Reciprocal Rank Fusion ----------------
def rrf_fuse(rankings: list[list[str]], k: int = 60, top_k: int = 3) -> list[tuple[str, float]]:
    scores: dict[str, float] = {}
    for ranking in rankings:
        for rank, doc in enumerate(ranking, start=1):
            scores[doc] = scores.get(doc, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda kv: kv[1], reverse=True)[:top_k]


# ---------------- 2. Dynamic topic queue ----------------
def _bigrams(text: str) -> set[str]:
    t = "".join(text.lower().split())
    return {t[i:i + 2] for i in range(len(t) - 1)} or {t}


@dataclass
class TopicBlock:
    num: int
    title: str
    status: str = "pending"


class DynamicTopicQueue:
    def __init__(self, max_length: int = 6) -> None:
        self.blocks: list[TopicBlock] = []
        self.max_length = max_length

    def add(self, title: str) -> TopicBlock:
        block = TopicBlock(len(self.blocks) + 1, title)
        self.blocks.append(block)
        return block

    def try_append(self, title: str, threshold: float = 0.6) -> tuple[bool, str]:
        if len(self.blocks) >= self.max_length:
            return False, f"queue full ({self.max_length})"
        a = _bigrams(title)
        for b in self.blocks:
            bb = _bigrams(b.title)
            if len(a & bb) / max(1, len(a | bb)) >= threshold:
                return False, f"too similar to block #{b.num} '{b.title}'"
        return True, f"block #{self.add(title).num} queued"


# ---------------- 3. Citation manager + streaming rewriter ----------------
class CitationManager:
    def __init__(self) -> None:
        self._items: dict[str, str] = {}
        self._counters: dict[int, int] = {}
        self._lock = asyncio.Lock()

    async def add(self, block: int, label: str) -> str:
        async with self._lock:  # parallel blocks register concurrently / 并行块并发登记
            seq = self._counters.get(block, 0) + 1
            self._counters[block] = seq
            cid = f"CIT-{block}-{seq:02d}"
            self._items[cid] = label
            return cid

    def get(self, cid: str) -> str | None:
        return self._items.get(cid)


_CIT_GROUP = re.compile(r"\[(CIT-\d+-\d+(?:\s*[,，;；]\s*CIT-\d+-\d+)*)\]")


class CitationRewriter:
    def __init__(self, manager: CitationManager) -> None:
        self.manager = manager
        self.order: list[str] = []
        self._buf = ""

    def _sub(self, m: re.Match) -> str:
        nums = []
        for cid in re.split(r"\s*[,，;；]\s*", m.group(1)):
            if self.manager.get(cid) is None:
                continue  # hallucinated id: drop it / 编造的编号直接删除
            if cid not in self.order:
                self.order.append(cid)
            nums.append(self.order.index(cid) + 1)
        return "".join(f"[{n}]" for n in sorted(set(nums)))

    def feed(self, text: str) -> str:
        self._buf += text
        cut = len(self._buf)
        last_open = self._buf.rfind("[")
        if last_open != -1 and "]" not in self._buf[last_open:] and len(self._buf) - last_open < 64:
            cut = last_open  # hold back an unclosed "[CIT-" / 暂存未闭合的引用
        ready, self._buf = self._buf[:cut], self._buf[cut:]
        return _CIT_GROUP.sub(self._sub, ready)

    def flush(self) -> str:
        ready, self._buf = self._buf, ""
        return _CIT_GROUP.sub(self._sub, ready)

    def references(self) -> list[str]:
        return [f"[{i}] {self.manager.get(cid)}" for i, cid in enumerate(self.order, 1)]


# ---------------- 4. Evidence-gated memory ops ----------------
_ENTRY = re.compile(r"^- (?P<text>.*?)\s*<!--(?P<id>m_[0-9a-f]+)(?:\|(?P<refs>[^>]*?))?-->\s*$")


@dataclass
class Entry:
    id: str
    text: str
    refs: list[str] = field(default_factory=list)


@dataclass
class Document:
    title: str = ""
    sections: dict[str, list[Entry]] = field(default_factory=dict)

    def find(self, entry_id: str) -> tuple[str, int] | None:
        for sec, items in self.sections.items():
            for i, e in enumerate(items):
                if e.id == entry_id:
                    return sec, i
        return None


def serialize(doc: Document) -> str:
    lines = [f"# {doc.title}", ""]
    for sec, items in doc.sections.items():
        if items:
            lines.append(f"## {sec}")
            lines += [f"- {e.text} <!--{e.id}{'|' + ','.join(e.refs) if e.refs else ''}-->" for e in items]
            lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def parse(md: str) -> Document:
    doc, current = Document(), None
    for line in md.splitlines():
        if line.startswith("# ") and not doc.title:
            doc.title = line[2:].strip()
        elif line.startswith("## "):
            current = line[3:].strip()
            doc.sections.setdefault(current, [])
        elif current and (m := _ENTRY.match(line.strip())):
            doc.sections[current].append(Entry(m["id"], m["text"], [r for r in (m["refs"] or "").split(",") if r]))
    return doc


def apply_ops(doc: Document, ops: list[dict], valid_refs: set[str]) -> dict[str, list]:
    applied, rejected = [], []
    for op in ops:
        if op["op"] == "add":
            refs = [r for r in op.get("refs", []) if r in valid_refs]
            if not refs:
                rejected.append({"op": "add", "text": op["text"], "reason": "no valid evidence"})
                continue
            entry = Entry(f"m_{uuid.uuid4().hex[:10]}", op["text"][:300], refs)
            doc.sections.setdefault(op.get("section", "Other"), []).append(entry)
            applied.append({"op": "add", "id": entry.id})
        else:
            loc = doc.find(op["entry_id"])
            if loc is None:
                rejected.append({"op": op["op"], "id": op["entry_id"], "reason": "unknown entry"})
                continue
            sec, idx = loc
            if op["op"] == "delete":
                doc.sections[sec].pop(idx)
            else:
                entry = doc.sections[sec][idx]
                entry.text = op["text"][:300]
                entry.refs = sorted(set(entry.refs) | {r for r in op.get("refs", []) if r in valid_refs})
            applied.append({"op": op["op"], "id": op["entry_id"]})
    return {"applied": applied, "rejected": rejected}


async def main() -> None:
    # 1. RRF: documents found by BOTH retrievers outrank documents found by only one
    #    两路检索都命中的文档，排名高于只被一路命中的文档
    vector = ["intro.pdf#p1", "attention.pdf#p4", "blog.md"]
    bm25 = ["formula.md", "attention.pdf#p4", "intro.pdf#p1"]
    fused = rrf_fuse([vector, bm25])
    assert {d for d, _ in fused[:2]} == {"intro.pdf#p1", "attention.pdf#p4"}
    print("1. RRF fusion top-3:", [(d, round(s, 5)) for d, s in fused])

    # 2. Dynamic queue rejects near-duplicate APPEND
    queue = DynamicTopicQueue(max_length=4)
    queue.add("长上下文注意力机制优化")
    ok_dup, why_dup = queue.try_append("长上下文注意力机制的优化")
    ok_new, why_new = queue.try_append("KV Cache 量化压缩")
    assert not ok_dup and ok_new
    print("2. Topic queue:", why_dup, "|", why_new)

    # 3. Citation renumbering across split chunks, hallucinated id removed
    cm = CitationManager()
    a, b = await asyncio.gather(cm.add(1, "Vaswani et al. 2017"), cm.add(2, "FlashAttention paper"))
    rw = CitationRewriter(cm)
    out = rw.feed(f"Scaling helps [{b}] and fused kernels [CIT-") + rw.feed(f"{a[4:]}] cut memory [CIT-9-99].") + rw.flush()
    assert out == "Scaling helps [1] and fused kernels [2] cut memory ."
    print("3. Rewritten report:", out, "| refs:", rw.references())

    # 4. Evidence-gated memory ops + Markdown round trip
    doc = Document(title="L2 · chat")
    report = apply_ops(doc, [
        {"op": "add", "section": "Goals", "text": "Preparing for the 2027 graduate math exam", "refs": ["chat:evt1"]},
        {"op": "add", "section": "Goals", "text": "Guessed: wants a PhD", "refs": ["chat:fake"]},
        {"op": "delete", "entry_id": "m_doesnotexist"},
    ], valid_refs={"chat:evt1"})
    again = parse(serialize(doc))
    assert len(report["applied"]) == 1 and len(report["rejected"]) == 2
    assert again.sections["Goals"][0].refs == ["chat:evt1"]
    print("4. Memory ops:", report["rejected"], "\n   stored Markdown:\n" + serialize(doc))


if __name__ == "__main__":
    asyncio.run(main())
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"A user rebuilds a knowledge base and the job crashes halfway. Why does search keep working in DeepTutor?"**  
   **“用户重建知识库时任务中途崩溃，为什么 DeepTutor 的检索依然正常？”**  
   *Hint: the rebuild writes into a new `version-N/` directory and writes `meta.json` last; `active_version` only switches after a complete, ready version exists.*  
   *提示：重建写入新的 `version-N/` 目录且最后才写 `meta.json`；只有完整就绪的版本存在后才切换 `active_version`。*
2. **"Why not let the research agent number citations `[1] [2]` directly?"**  
   **“为什么不让研究 Agent 直接用 `[1] [2]` 给引用编号？”**  
   *Hint: blocks research in parallel and would collide; final numbering depends on first appearance in the report, which is only known while streaming it. Stable internal IDs also let you delete hallucinated citations.*  
   *提示：多个研究块并行运行会导致编号冲突；最终编号取决于报告中的首次出现顺序，只有在流式输出时才能确定。稳定的内部编号还能用来识别并删除编造的引用。*
3. **"Why does DeepTutor store memory as Markdown with evidence refs instead of a vector database?"**  
   **“为什么 DeepTutor 用带证据引用的 Markdown 存储记忆，而不是向量数据库？”**  
   *Hint: users can read, edit, and audit what the system believes; every fact traces back to raw events, wrong memories can be located and deleted, and the profile is injected whole instead of depending on embedding recall quality.*  
   *提示：用户可以阅读、编辑和审计系统对自己的“认知”；每条事实都能追溯到原始事件，错误记忆可以被定位删除，画像整体注入，不依赖向量召回质量。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain versioned index publishing and why `meta.json` must be written last.  
      我能讲清版本化索引的发布流程，以及为什么 `meta.json` 必须最后写入。
- [ ] I can explain the two citation ID systems and how hallucinated citations are removed.  
      我能讲清两套引用编号体系，以及编造的引用是如何被删除的。
- [ ] I ran `minitutor_rag_research_memory.py` and saw RRF fusion, the duplicate `APPEND` rejected, citations renumbered, and the evidence-less memory `add` rejected.  
      我运行了 `minitutor_rag_research_memory.py`，看到了 RRF 融合、重复 `APPEND` 被拒、引用重编号以及无证据的记忆写入被拒绝。

## 📚 References | 参考资料

1. Cormack, Clarke & Büttcher — *Reciprocal Rank Fusion outperforms Condorcet and individual rank learning methods*, SIGIR 2009. <https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf>  
   RRF 倒数排名融合原始论文。
2. HKUDS — *DeepTutor `services/rag/`, `agents/research/`, `services/memory/` source code*. <https://github.com/HKUDS/DeepTutor>  
   DeepTutor 知识库、深度研究与记忆模块源码。
