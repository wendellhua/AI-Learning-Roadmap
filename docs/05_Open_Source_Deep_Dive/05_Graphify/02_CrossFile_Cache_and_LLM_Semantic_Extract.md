# graphify (2): Cross-File Resolution, Caching & LLM Semantic Extraction | graphify 拆解（二）：跨文件解析的保守策略、缓存与 LLM 语义抽取

> **First-Principles Insight | 第一性原理洞察**  
> A single-file AST is easy; the value is in the **edges between files**, and that is where a naive implementation quietly fabricates. `init`, `get`, `run` exist in every module—so linking a call to the only same-named function you happen to have seen produces a graph that looks rich and is wrong. graphify's rule is **better missing than wrong**: connect only when exactly one candidate survives disambiguation, otherwise drop the edge; and record *how* each edge was won (`EXTRACTED 1.0` with import evidence, `INFERRED 0.85` without) so a reader can tell a fact from a guess.  
> 单文件 AST 不难；价值在**文件之间的边**——也正是朴素实现容易悄悄编造的地方。`init`、`get`、`run` 在每个模块里都有，于是“把调用连到恰好见过的那个同名函数”会产出一张看起来丰富、实际错误的图。graphify 的规则是**宁缺毋滥**：只有唯一候选存留时才连边，否则丢弃，并记录每条边是*怎么*赢的（有导入证据 `EXTRACTED 1.0`，没有则 `INFERRED 0.85`），让读者能区分事实与猜测。

---

## 1. The Disambiguation Ladder | 消歧阶梯

```mermaid
graph TD
    A["A call site: name(id)"] --> B["Candidates: same-name symbols 同名符号候选"]
    B --> C{"How many? 几个"}
    C -->|0 零| D["Drop: never invent 丢弃，绝不编造"]
    C -->|1 一个| E["Connect 连边"]
    C -->|many 多个| F["Import evidence? 有导入证据吗"]
    F -->|yes 有| G["EXTRACTED 1.0"]
    F -->|no 无| H["Module imports + non-test + path proximity<br/>模块导入 + 非测试优先 + 路径接近度"]
    H --> I{"Unique now? 唯一了吗"}
    I -->|yes 是| J["INFERRED 0.85"]
    I -->|no 否| K["Drop: ambiguous 丢弃"]
```

| Rule 规则 | Why it matters 为什么重要 |
| :--- | :--- |
| **Import evidence first.** `from shop.utils import validate_order` makes the target a fact, not a guess.<br>**导入证据优先。** `from shop.utils import validate_order` 让目标成为事实而非猜测。 | It is the only signal that is *written down* rather than inferred from names.<br>这是唯一被*写下来*、而非从名字推断的信号。 |
| **Same-file calls are facts; a unique name elsewhere is not.**<br>**同文件调用是事实；别处唯一同名不算。** | The candidate set is limited by what we indexed, not by what the language allows—a file outside the corpus can share the name.<br>候选集受限于我们索引了什么，而不是语言允许什么——语料之外的文件也可能同名。 |
| **Prefer non-test files, then path proximity.**<br>**非测试文件优先，再看路径接近度。** | `tests/` mirrors production names on purpose, so a test helper must not win by name alone.<br>`tests/` 本就刻意与生产代码同名，测试辅助函数不能仅凭同名胜出。 |
| **Abandon rather than pick.**<br>**宁可放弃，不要乱选。** | A wrong edge is worse than a missing one: the assistant will follow it and reason from a false premise.<br>错误的边比缺失的边更糟：助手会沿着它推理，建立在假前提上。 |
| **Never link across language families.**<br>**绝不跨语言族连边。** | A Python `run` and a Rust `run` are unrelated; such "phantom edges" are pure noise.<br>Python 的 `run` 与 Rust 的 `run` 无关；这类“幻影边”纯属噪声。 |
| **Blacklist built-ins (`len`, `String`, `Date`…).**<br>**内置名进黑名单。** | Otherwise the most-connected node in every repository is `len`, and God Nodes become meaningless.<br>否则每个仓库里连接度最高的都是 `len`，God Nodes 彻底失去意义。 |

---

## 2. Caching: Two Different Caches for Two Different Costs | 两种缓存对应两种成本

| Cache 缓存 | Key 键 | What it avoids 省掉什么 |
| :--- | :--- | :--- |
| **AST cache** | content SHA-256 + extractor version + schema version + grammar fingerprint, in versioned directories.<br>内容 SHA-256 + 抽取器版本 + schema 版本 + 语法指纹，按版本分目录。 | Re-parsing unchanged files. Pure CPU, so a `stat` fast path is enough for the common case.<br>重复解析未变文件。纯 CPU，常见情形下 `stat` 快速路径就够。 |
| **Semantic cache** | A fingerprint of the **prompt** (chunk text + schema + backend + model).<br>**提示词**的指纹（切片文本 + schema + 后端 + 模型）。 | Re-spending tokens on the same document. Money, so the key must include everything that could change the answer.<br>对同一文档重复花 token。这是钱，键必须包含任何可能改变答案的因素。 |

The parallel layer is a process pool over files, with results **sorted before merging**—otherwise the completion order of workers leaks into the graph and every build differs.

并行层是面向文件的进程池，结果在**合并前排序**——否则工作进程的完成顺序会渗进图里，每次构建都不一样。

```python
# the shape of extract()
def extract(files, *, root, parallel=True):
    cached = {f: cache.get(f) for f in files}          # SHA-256 keyed
    todo = [f for f in files if cached[f] is None]
    fresh = parallel_map(parse_one, todo) if parallel else [parse_one(f) for f in todo]
    for path, result in fresh:
        cache.put(path, result)
    merged = {**{f: cached[f] for f in files if cached[f]}, **dict(fresh)}
    return merge_in_sorted_order(merged)               # determinism lives here
```

---

## 3. The LLM Pass Is Defensive, Not Trusting | LLM 这一段是防御性的，不是信任式的

Everything in Pass 3 assumes the model will misbehave in predictable ways:

Pass 3 的一切都假定模型会以可预测的方式出错：

| Failure 失败模式 | Guard 防护 |
| :--- | :--- |
| Output exceeds the context/output limit<br>输出超出上限 | Split by token count; on truncation, **bisect the chunk** and retry the halves (adaptive).<br>按 token 切块；截断时**二分该块**分别重试（自适应）。 |
| Malformed JSON (trailing comma, unescaped quote)<br>JSON 格式坏了 | Repair pass before parse; if still broken, retry the chunk once, then record the failure rather than dropping the document silently.<br>解析前先修复；仍失败则重试该块一次，再记录失败，而不是静默丢掉整份文档。 |
| IDs that do not match the AST's<br>ID 与 AST 不一致 | The prompt **contains the ID rule** and the builder re-normalizes and aligns afterwards.<br>提示词**内含 ID 规则**，构建器之后再归一化对齐。 |
| Confident nonsense<br>自信的胡话 | Relations must come from a fixed vocabulary; scores must come from the five rungs; anything else becomes `AMBIGUOUS`.<br>关系必须取自固定词表；分数必须取自五档；其余降为 `AMBIGUOUS`。 |

> **Why chunk-and-bisect instead of "just use a bigger model"?** Because the failure is structural: output length is bounded by the provider, not by capability. Bisecting turns one impossible request into two possible ones—and the cache means the halves are not paid for twice.
> **为什么二分而不是“换个更大的模型”？** 因为这是结构性限制：输出长度由供应商封顶，与能力无关。二分把一个不可能完成的请求拆成两个可能的请求——而缓存保证两半不会被重复计费。

---

## 4. Runnable Example: Conservative Resolution, Both Caches, and Bisect Retry | 可运行示例：保守消歧、两种缓存与二分重试

The script builds a symbol table from three small "files", resolves calls under the ladder above, then exercises the two caches and the bisect-on-truncation path. It uses only the standard library and no real model—the LLM is a stub that fails in the two ways that matter.

脚本从三个小“文件”建符号表，按上面的阶梯解析调用，然后验证两种缓存与“截断即二分”的路径。只用标准库、不接真实模型——那个 LLM 是个会在两种关键方式上失败的桩。

```bash
python3 resolution_and_semantics.py
```

```python
# resolution_and_semantics.py
import hashlib
import json
import re
from dataclasses import dataclass, field

# ---------------- toy "parsed files": what an AST pass would hand over ----------------
FILES = {
    "shop/utils.py": {
        "imports": {},
        "defs": ["validate_order", "validate_email"],
        "calls": [("validate_order", "validate_email")],      # caller -> callee name
    },
    "shop/legacy/utils.py": {
        "imports": {},
        "defs": ["validate_order"],
        "calls": [],
    },
    "shop/services.py": {
        "imports": {"validate_order": "shop/utils.py", "u": "shop/utils.py"},
        "defs": ["OrderService.create", "OrderService.notify"],
        "calls": [("OrderService.create", "validate_order"), ("OrderService.notify", "validate_email")],
    },
    "tests/test_services.py": {
        "imports": {},
        "defs": ["validate_order"],                            # a test helper with the same name
        "calls": [],
    },
}

BUILTINS = {"len", "str", "int", "dict", "list", "print", "String", "Date"}
TEST_DIRS = ("tests/", "test/", "__tests__/")


def is_test(path: str) -> bool:
    return path.startswith(TEST_DIRS)


# ---------------- 1. the disambiguation ladder ----------------
def resolve_call(caller_file: str, name: str, tables: dict) -> tuple[str | None, str, float]:
    """(target_file, confidence, score). No target means the edge is dropped.

    EXTRACTED is reserved for evidence that is WRITTEN DOWN: an explicit import, or a call in
    the caller's own file. A unique name elsewhere is still only an inference (0.85) - the
    candidate set is limited by what we happened to index, not by what the language allows.
    """
    if name in BUILTINS:
        return None, "DROP", 0.0
    candidates = [f for f, t in tables.items() if name in t["defs"]]
    if not candidates:
        return None, "DROP", 0.0

    if name in tables[caller_file]["defs"]:
        return caller_file, "EXTRACTED", 1.0                    # same file: only one possible target
    explicit = tables[caller_file]["imports"].get(name)         # from x import name
    if explicit:
        return explicit, "EXTRACTED", 1.0                       # written down: a fact
    for module_file in tables[caller_file]["imports"].values(): # import x as u; u.name()
        if module_file in candidates:
            return module_file, "INFERRED", 0.85
    if len(candidates) == 1:
        return candidates[0], "INFERRED", 0.85                  # unique, but never written down

    # non-test first, then closest directory, then give up
    pool = [c for c in candidates if not is_test(c)] or candidates
    caller_dir = caller_file.rsplit("/", 1)[0] if "/" in caller_file else ""
    pool.sort(key=lambda c: (0 if c.rsplit("/", 1)[0] == caller_dir else 1, c))
    if len(pool) == 1:
        return pool[0], "INFERRED", 0.85
    shared = pool[0].rsplit("/", 1)[0]
    if all(c.rsplit("/", 1)[0] != shared for c in pool[1:]):
        return pool[0], "INFERRED", 0.85                        # a unique winner by proximity
    return None, "DROP", 0.0                                    # still ambiguous: abandon


def extract_edges(tables: dict) -> list[dict]:
    edges = []
    for path in sorted(tables):                                 # sorted: determinism
        for caller, callee in tables[path]["calls"]:
            target_file, confidence, score = resolve_call(path, callee, tables)
            if target_file is None:
                continue
            edges.append({"source": f"{path}::{caller}", "target": f"{target_file}::{callee}",
                          "relation": "calls", "confidence": confidence,
                          "confidence_score": score, "source_file": path})
    return sorted(edges, key=lambda e: (e["source"], e["target"]))


# ---------------- 2. AST cache: content-addressed, versioned ----------------
class AstCache:
    def __init__(self):
        self.store: dict[tuple, dict] = {}
        self.hits = self.misses = 0

    @staticmethod
    def key(text: str, extractor_version: str, schema_version: int) -> tuple:
        digest = hashlib.sha256(text.encode()).hexdigest()[:16]
        return (digest, extractor_version, schema_version)

    def get(self, text, extractor_version, schema_version):
        key = self.key(text, extractor_version, schema_version)
        if key in self.store:
            self.hits += 1
            return self.store[key]
        self.misses += 1
        return None

    def put(self, text, extractor_version, schema_version, value):
        self.store[self.key(text, extractor_version, schema_version)] = value


# ---------------- 3. semantic cache + bisect on truncation ----------------
class Truncated(Exception):
    pass


class StubLlm:
    """Fails the two ways that matter: a hard output ceiling, and occasional broken JSON.

    The ceiling applies to the SIZE OF THE ANSWER, not to a requested budget: providers refuse
    when the answer would exceed their limit, which is why the fix is a smaller chunk.
    """

    def __init__(self, limit: int = 60, broken: int = 0):
        self.limit = limit                  # characters of answer this backend can emit
        self.broken = broken
        self.calls = 0
        self.chunks_seen: list[int] = []

    def extract(self, chunk: str) -> dict:
        self.calls += 1
        if len(chunk) > self.limit:         # the answer would not fit: the provider refuses
            raise Truncated(f"answer for {len(chunk)} chars exceeds the {self.limit} limit")
        self.chunks_seen.append(len(chunk))   # only answers that actually fit are recorded
        if self.broken:                     # trailing comma: repairable
            self.broken -= 1
            raw = '{"nodes": [{"id": "a", "label": "A", "file_type": "concept", "source_file": "",}], "edges": []}'
        else:
            raw = json.dumps({"nodes": [{"id": f"n{len(chunk)}", "label": chunk[:20],
                                         "file_type": "concept", "source_file": ""}], "edges": []})
        return json.loads(repair_json(raw))


def repair_json(text: str) -> str:
    """Only the mechanical repairs; a model that writes prose still fails, loudly."""
    text = text.strip()
    text = re.sub(r",\s*([}\]])", r"\1", text)                     # trailing commas
    text = re.sub(r"(?<=\d),(\d{3})\b", r"\1", text)               # 1,000 inside numbers
    return text


def chunk_by_tokens(text: str, max_tokens: int = 400) -> list[str]:
    words = text.split()
    return [" ".join(words[i:i + max_tokens]) for i in range(0, len(words), max_tokens)] or [text]


def extract_chunk(llm: StubLlm, chunk: str, *, depth: int = 0) -> list[dict]:
    """Bisect on truncation: one impossible request becomes two possible ones."""
    try:
        return [llm.extract(chunk)]
    except Truncated:
        words = chunk.split()
        if len(words) < 2 or depth >= 5:
            raise                                       # a single token that still will not fit
        mid = len(words) // 2
        return (extract_chunk(llm, " ".join(words[:mid]), depth=depth + 1)
                + extract_chunk(llm, " ".join(words[mid:]), depth=depth + 1))


class SemanticCache:
    def __init__(self):
        self.store: dict[str, list[dict]] = {}

    @staticmethod
    def key(chunk: str, backend: str, model: str) -> str:
        # everything that could change the answer belongs in the key
        return hashlib.sha256(f"{backend}|{model}|{chunk}".encode()).hexdigest()

    def cached_extract(self, llm: StubLlm, chunk: str, backend: str, model: str) -> list[dict]:
        key = self.key(chunk, backend, model)
        if key in self.store:
            return self.store[key]
        result = extract_chunk(llm, chunk)
        self.store[key] = result
        return result


def main() -> None:
    tables = FILES

    # 1. resolution: import evidence beats name matching, tests never win, ambiguity is dropped
    edges = extract_edges(tables)
    by_pair = {(e["source"], e["target"]): e for e in edges}
    svc = "shop/services.py"
    assert by_pair[(f"{svc}::OrderService.create", "shop/utils.py::validate_order")]["confidence"] == "EXTRACTED"
    assert by_pair[(f"{svc}::OrderService.notify", "shop/utils.py::validate_email")]["confidence"] == "INFERRED"
    # validate_order also exists in legacy/ and tests/: only the imported one may be linked
    targets = {t for (s, t) in by_pair if s == f"{svc}::OrderService.create"}
    assert targets == {"shop/utils.py::validate_order"}, targets
    assert not any("tests/" in t for (_, t) in by_pair)
    print("1. Resolution: 3 edges, import evidence wins, no test-file target, no phantom edges")

    # 2. a call with no candidate and a built-in produce nothing
    empty = {"a.py": {"imports": {}, "defs": ["f"], "calls": [("f", "len"), ("f", "nowhere")]}}
    assert extract_edges(empty) == []
    print("2. Built-ins and unknown names produce no edge (better missing than wrong)")

    # 3. ambiguity is abandoned, not guessed
    two = {"pkg/a.py": {"imports": {}, "defs": ["init"], "calls": []},
           "pkg/b.py": {"imports": {}, "defs": ["init"], "calls": []},
           "pkg/c.py": {"imports": {}, "defs": ["main"], "calls": [("main", "init")]}}
    two["pkg/a.py"]["calls"] = []
    # same directory for both candidates: proximity cannot decide
    assert resolve_call("pkg/c.py", "init", two) == (None, "DROP", 0.0)
    print("3. Two equally close candidates: the edge is dropped instead of guessed")

    # 4. AST cache: content-addressed, version-aware
    cache = AstCache()
    text = "def f():\n    return 1\n"
    assert cache.get(text, "extract-1", 1) is None
    cache.put(text, "extract-1", 1, {"nodes": ["f"]})
    assert cache.get(text, "extract-1", 1) == {"nodes": ["f"]}
    assert cache.get(text, "extract-2", 1) is None       # a new extractor must not reuse old output
    assert cache.get(text, "extract-1", 2) is None       # nor may a schema change
    assert (cache.hits, cache.misses) == (1, 3)
    print("4. AST cache: hit on identical content, miss when extractor or schema version changes")

    # 5. semantic cache: same document is not paid for twice
    llm, scache = StubLlm(limit=500), SemanticCache()
    first = scache.cached_extract(llm, "Leiden detects communities", "openai", "gpt-x")
    calls_after_first = llm.calls
    second = scache.cached_extract(llm, "Leiden detects communities", "openai", "gpt-x")
    assert first == second and llm.calls == calls_after_first
    scache.cached_extract(llm, "Leiden detects communities", "anthropic", "claude-x")
    assert llm.calls == calls_after_first + 1            # a different backend is a different answer
    print("5. Semantic cache: second identical chunk costs zero calls; a new backend costs one")

    # 6. bisect: a chunk that cannot fit is split until every piece fits
    llm = StubLlm(limit=60)
    big = " ".join(f"word{i}" for i in range(120))
    pieces = extract_chunk(llm, big)
    assert len(pieces) > 1 and all(p["nodes"] for p in pieces)
    assert all(n <= 60 for n in llm.chunks_seen)          # every chunk fit, no budget was raised
    assert llm.calls > len(pieces)                        # the refusals cost calls too
    assert len(pieces) == len(llm.chunks_seen)            # one successful answer per piece
    print("6. Bisect: 1 impossible request ->", len(pieces), "requests that each fit")

    # 7. broken JSON is repaired, not silently dropped
    llm = StubLlm(broken=1)
    assert llm.extract("x")["nodes"][0]["label"] == "A"
    print("7. Trailing comma repaired before parsing; real prose would still fail loudly")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"You have two candidates for a call and one is closer in the directory tree. Why not just take it?"**  
   **“一个调用有两个候选，其中一个目录更近，为什么不直接选它？”**  
   *Hint: proximity is a heuristic about how people organise code, not evidence about this call. A wrong edge propagates: the assistant follows it and reasons from a false premise, which costs more than the missing edge.*  
   *提示：路径接近度只是关于“人怎么放文件”的启发式，不是关于这次调用的证据。错误的边会传播：助手沿它推理，建立在假前提上，代价高于少一条边。*
2. **"Why does the AST cache key include the extractor version and the schema version?"**  
   **“AST 缓存的键为什么包含抽取器版本与 schema 版本？”**  
   *Hint: the cache stores *derived* data. If the code that derives it changes, a content hash alone would happily serve output from the old algorithm—an upgrade would silently change nothing.*  
   *提示：缓存存的是*派生*数据。若派生它的代码变了，仅凭内容哈希会把旧算法的产物原样返回——升级会静默失效。*
3. **"What does bisecting on truncation buy you over requesting a larger output budget?"**  
   **“截断就二分，比直接要求更大的输出上限强在哪？”**  
   *Hint: the ceiling belongs to the provider—asking for more is refused with a 400, not granted. Bisecting converts one impossible request into two feasible ones, and the semantic cache means the halves are not billed twice on a rerun.*  
   *提示：上限由供应商设定，要求更多只会被 400 拒绝，不会获批。二分把一个不可能完成的请求变成两个可行的请求，而语义缓存保证重跑时两半不会被重复计费。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can state the five rungs of the disambiguation ladder in order.  
      我能按顺序说出消歧阶梯的五级。
- [ ] I can explain why `EXTRACTED` is 1.0 with import evidence while a unique name match is `INFERRED 0.85`.  
      我能解释为何有导入证据是 `EXTRACTED 1.0`，而唯一同名匹配只是 `INFERRED 0.85`。
- [ ] I know what goes into each of the two cache keys and what breaks without it.  
      我知道两种缓存键各含什么，缺了会怎样。
- [ ] I ran the script and saw ambiguity dropped, both caches working, and bisect producing feasible requests.  
      我运行了脚本，看到歧义被丢弃、两种缓存生效、二分产出可行请求。

## 📚 References | 参考资料

1. Graphify Labs — *graphify: `extractors/resolution.py`, `extract.py`, `cache.py`, `llm.py` (Apache-2.0 / MIT)*. <https://github.com/Graphify-Labs/graphify>  
   graphify 的跨文件解析、缓存与语义抽取实现。
2. tree-sitter — *Parser and query API documentation*. <https://tree-sitter.github.io/tree-sitter/>  
   tree-sitter 的解析器与查询 API 文档。
