# graphify (1): Architecture, the Data Contract & AST Extraction | graphify 拆解（一）：整体架构、数据契约与 AST 抽取

> **First-Principles Insight | 第一性原理洞察**  
> A coding assistant that greps a repository every session pays the same cost forever: read the file, guess the structure, forget it, repeat. `graphify` converts that recurring cost into a one-off one—**parse the repository once into a graph, then answer questions by querying the graph**. Three decisions make it trustworthy: code is parsed with `tree-sitter` **locally and deterministically** (never sent to a model), every edge declares **how it was obtained** (`EXTRACTED` / `INFERRED` / `AMBIGUOUS` with a score), and **one function owns the ID algorithm** so the AST pass, the LLM pass and the builder cannot disagree about what a node *is*.  
> 一个每个会话都 grep 一遍仓库的编程助手，代价是永久重复的：读文件、猜结构、忘掉、再来一次。`graphify` 把这个重复成本换成一次性成本——**把仓库解析成一张图，之后靠查图回答问题**。三个决定让它值得信任：代码用 `tree-sitter` **本地、确定性地**解析（从不送给模型）；每条边都声明**它是怎么来的**（`EXTRACTED` / `INFERRED` / `AMBIGUOUS` 加分数）；**ID 算法只有一个实现**，所以 AST 层、LLM 层与构建器不可能对“某个节点是什么”产生分歧。

!!! info "Analysis baseline | 分析基线"
    | Item 项目 | Value 取值 |
    | :--- | :--- |
    | Repository 仓库 | `Graphify-Labs/graphify`, Apache-2.0 / MIT dual-licensed 双许可 |
    | Branch & commit 分支与提交 | `v8` @ `c588b72` (2026-10-22), version 0.9.94 |
    | Distribution 分发 | PyPI package **`graphifyy`** (double *y*), CLI `graphify` |
    | Popularity 热度 | ≈133k stars / 12.7k forks / ~2,500 commits, **as of the baseline date 截至基线日期** |

---

## 1. What the Three Outputs Are For | 三个产物各自做什么

```mermaid
graph LR
    A["/graphify ."] --> B["graph.json<br/>the full graph 完整图谱"]
    A --> C["GRAPH_REPORT.md<br/>god nodes · surprises · questions"]
    A --> D["graph.html<br/>interactive 可交互"]
    B --> E["graphify query 子图（受 token 预算约束）"]
    B --> F["graphify path 最短路径"]
    B --> G["graphify explain 单点全部连接"]
```

The important consequence: **`graph.json` is the product, the report is a summary, and the HTML is a convenience.** The assistant consumes `graph.json` through `query / path / explain`, which return *text*—`NODE …` / `EDGE A --calls [EXTRACTED]--> B at=file:line`—so the facts land in a context window instead of an image.

关键推论：**`graph.json` 才是产品**，报告是摘要，HTML 只是方便。助手通过 `query / path / explain` 消费 `graph.json`，返回的是*文本*——`NODE …` / `EDGE A --calls [EXTRACTED]--> B at=file:line`——这样事实进入的是上下文窗口而不是一张图片。

| Pain point 痛点 | Vector-RAG answer 向量 RAG 的做法 | graphify |
| :--- | :--- | :--- |
| The assistant re-reads the repo every session.<br>助手每个会话重读仓库。 | Embed chunks, re-rank, still re-read.<br>嵌入切片、重排，仍然要重读。 | Build once, query many times; the project reports **71.5× fewer tokens** per query on a 52-file corpus.<br>一次建图、多次查询；项目方称在 52 文件语料上每次查询少用 **71.5 倍** token。 |
| "Why is this related?"<br>“为什么相关？” | Cosine similarity says *similar*, not *why*.<br>余弦只说“相似”，说不出“为什么”。 | A real graph: traversable, path-findable, every edge typed.<br>真正的图：可遍历、可求路径、每条边有类型。 |
| Model-guessed relations are unverifiable.<br>模型推断的关系无法核实。 | One undifferentiated blob.<br>一律当作等价。 | Three confidence tiers + `source_file:Lnn` on every edge.<br>三级置信度 + 每条边带 `source_file:Lnn`。 |
| Privacy and cost.<br>隐私与成本。 | Upload the code.<br>上传代码。 | Code never leaves the machine; **zero LLM calls** for a pure-code repo.<br>代码不出本机；纯代码仓库 **零 LLM 调用**。 |

---

## 2. Determinism First: The Three-Pass Pipeline | 确定性优先：三段式流水线

```
Pass 1  code structure   tree-sitter AST    local · free · deterministic  → mostly EXTRACTED
Pass 2  audio / video    faster-whisper     local · free                  → transcript becomes a document
Pass 3  docs · papers    LLM semantic pass  costs tokens, cacheable       → mostly INFERRED / AMBIGUOUS
```

Two things about Pass 3 are unusual and worth copying:

Pass 3 有两个不寻常、值得照搬的地方：

1. **Inside the `/graphify` skill, the host assistant *is* the LLM.** The skill instructs the assistant to fan out sub-agents that read documents and emit graph fragments conforming to a fixed JSON schema; `graphify` only merges, validates and caches them. You do not need a second API key for a tool the user already pays for.  
   **在 `/graphify` 技能里，宿主助手*就是*那个 LLM。** 技能指示助手并行派发子代理去读文档、按固定 JSON Schema 输出图片段；`graphify` 只负责合并、校验、缓存。用户已经在为助手付费，不必再配一把 API Key。
2. **A headless backend exists but is optional.** With `GEMINI_API_KEY` / `OPENAI_API_KEY` (or `claude -p`) set, the library calls the API itself so CI can build graphs without a human in the loop.  
   **无头后端存在但可选。** 设置了 `GEMINI_API_KEY` / `OPENAI_API_KEY`（或 `claude -p`）时，库自己调 API，CI 无需人工介入即可建图。

The pipeline itself is deliberately boring—"each stage lives in its own module and they communicate through plain Python dicts and NetworkX graphs":

流水线本身刻意做得平淡——“每个阶段在自己的模块里，阶段之间只通过普通 Python dict 与 NetworkX 图通信”：

```
detect() → extract() → build() → cluster() → analyze() → report() → export()
  │           │           │         │           │            │          │
files+class  {nodes,     nx.Graph  {cid:[ids]}  god/surprise  .md        json/html/svg
             edges}                            /questions
```

That contract is why you can unit-test `build()` without ever running a parser, and why the query engine never needs to know whether a node came from code or from a PDF.

正是这个契约让你可以完全不跑解析器就单测 `build()`，也让查询引擎永远不必知道某个节点来自代码还是 PDF。

---

## 3. The Data Contract: Six File Types, Three Confidences, One ID Rule | 数据契约：六种文件类型、三级置信度、一条 ID 规则

Every extractor—AST, Markdown, LLM—returns the same shape: `{nodes, edges, hyperedges}`.

每个抽取器——AST、Markdown、LLM——返回同一种结构：`{nodes, edges, hyperedges}`。

```json
{"nodes": [{"id": "shop_services_orderservice", "label": "OrderService", "file_type": "code",
            "source_file": "shop/services.py", "source_location": "L7"}],
 "edges": [{"source": "shop_services_orderservice_create", "target": "shop_utils_validate_order",
            "relation": "calls", "confidence": "EXTRACTED", "confidence_score": 1.0,
            "source_file": "shop/services.py", "source_location": "L15"}]}
```

### 3.1 `file_type` is a closed set of six | `file_type` 是封闭的六个值

`code` · `document` · `paper` · `image` · `rationale` · `concept`. Anything else an LLM invents must be mapped by the builder, not silently accepted—otherwise clustering and reporting branch on values nobody defined.

`code` · `document` · `paper` · `image` · `rationale` · `concept`。LLM 编出来的其他值必须由构建器映射，不能默默接受——否则聚类与报告会按没人定义过的值分流。

### 3.2 The discrete confidence scale exists because continuous scores failed | 离散刻度是因为连续分数失效了

| Label 标签 | Meaning 含义 | `confidence_score` |
| :--- | :--- | :--- |
| `EXTRACTED` | Written in the source: an `import`, a direct call, a literal reference.<br>源码里写着：`import`、直接调用、字面引用。 | Always **1.0**.<br>恒为 **1.0**。 |
| `INFERRED` | A reasonable inference: a cross-file call with no import evidence, a shared data shape.<br>合理推断：无导入证据的跨文件调用、共享数据结构。 | One of **0.95 / 0.85 / 0.75 / 0.65 / 0.55** only.<br>只能取这五个值。 |
| `AMBIGUOUS` | Uncertain; kept for review, listed in the report.<br>不确定；保留待审，报告里单列。 | 0.1–0.3 |

The project's own prompt records why: in production the model's free-form 0–1 scores formed a **bimodal** distribution—over 50% landed at exactly 0.5 and over 40% above 0.85. Asking it to *pick one of five* restored the resolution that a continuum pretended to have. The builder therefore **snaps** whatever number arrives onto the rubric.

项目自己的提示词记录了原因：生产环境里模型给出的 0–1 自由分数呈**双峰**分布——超过 50% 正好落在 0.5，超过 40% 在 0.85 以上。改成“从五个值里挑一个”才恢复了连续区间假装拥有的区分度。因此构建器会把拿到的任何数字**吸附**到刻度上。

### 3.3 One ID algorithm, because three producers must agree | 只有一个 ID 算法，因为三个生产者必须一致

```
src/auth/session.py + ValidateToken
  → "src/auth/session_ValidateToken"
  → casefold + NFKC, iterated to a fixpoint
  → non-word runs → "_", collapse, strip
  → "src_auth_session_validatetoken"
```

| Input 输入 | ID |
| :--- | :--- |
| file `shop/services.py`<br>文件 | `shop_services` |
| `shop/services.py::OrderService`<br>类（文件路径 + 符号） | `shop_services_orderservice` |
| `OrderService.create`<br>方法 | `shop_services_orderservice_create` |
| heading `getUser` in `docs/v1/api/README.md`<br>文档标题 | `docs_v1_api_readme_getuser` |
| Chinese `用户Service`<br>中文名 | `用户service` (CJK is `\w`, so it survives<br>CJK 属于 `\w`，因此保留) |

Two design notes that took real bug reports to learn: the ID uses the **whole relative path**, not the file name (two `README.md` files used to collapse into one node), and `casefold`→`NFKC` must be **iterated to a fixpoint** because they do not commute—Turkish `İ` folds into `i` + a combining dot that NFKC can recompose, making the function non-idempotent. A non-idempotent normalizer means `normalize(normalize(x)) != normalize(x)`, so the same entity can still produce two IDs.

两条用真实 bug 换来的设计：ID 用**整条相对路径**而不是文件名（两个 `README.md` 曾撞成一个节点）；`casefold`→`NFKC` 必须**迭代到不动点**，因为二者不可交换——土耳其语 `İ` 折叠成 `i` 加一个组合点，NFKC 可能重新组合它，使函数失去幂等性。规范化不幂等，就意味着 `normalize(normalize(x)) != normalize(x)`，同一实体仍能产生两个 ID。

---

## 4. Direction: An Undirected Graph That Still Remembers Arrows | 方向：一张无向图，却记得箭头

Community detection needs an **undirected** graph; `path` needs to know whether to draw `-->` or `<--`. `networkx` happily reorders `(u, v)`, so `G.edges()` does **not** tell you the direction.

社区发现需要**无向**图；`path` 需要知道该画 `-->` 还是 `<--`。而 `networkx` 会重排 `(u, v)`，所以 `G.edges()` **不**告诉你方向。

| Rule 规则 | Why 原因 |
| :--- | :--- |
| Store `_src` / `_tgt` on every edge at build time.<br>构建时在每条边上写 `_src` / `_tgt`。 | The only place the truth survives an undirected container.<br>这是真相能在无向容器里存活的唯一位置。 |
| In `graph.json`, drop `_src/_tgt` and write `source`/`target`; **arc order in the file *is* the direction**, `"directed": false`.<br>写 `graph.json` 时去掉 `_src/_tgt`，写回 `source`/`target`；**文件里弧的先后顺序*就是*方向**，`"directed": false`。 | Keeps the file a standard node-link document that other tools can read.<br>文件仍是标准 node-link 文档，别的工具能读。 |
| On load, copy `source`/`target` back into `_src`/`_tgt` **before** handing it to `node_link_graph`.<br>读回时先把 `source`/`target` 抄进 `_src/_tgt`，**再**交给 `node_link_graph`。 | Otherwise the loader has already shuffled the endpoints.<br>否则加载器已经把端点打乱了。 |
| Never read direction from `(u, v)`; always `data.get("_src", u)`.<br>绝不从 `(u, v)` 读方向；一律 `data.get("_src", u)`。 | One forgotten call site silently reverses an arrow.<br>漏改一处，箭头就静默反转。 |

---

## 5. Runnable Example: The Contract in ~150 Lines | 可运行示例：约 150 行实现这份契约

The script implements the three pieces every later stage depends on: the ID normalizer with its idempotence property, the score rubric with its tie rule, and a `graph.json` round trip that preserves direction.

脚本实现后续每个阶段都依赖的三件事：带幂等性质的 ID 规范化器、带并列规则的分数刻度，以及保住方向的 `graph.json` 往返。

```bash
python3 graph_contract.py
```

```python
# graph_contract.py
import json
import math
import re
import unicodedata

FILE_TYPES = ("code", "document", "paper", "image", "rationale", "concept")
CONFIDENCES = ("EXTRACTED", "INFERRED", "AMBIGUOUS")
INFERRED_SCORES = (0.95, 0.85, 0.75, 0.65, 0.55)
DEFAULT_SCORES = {"EXTRACTED": 1.0, "INFERRED": 0.75, "AMBIGUOUS": 0.2}

_NON_WORD = re.compile(r"[^\w]+", re.UNICODE)
_MULTI_UNDERSCORE = re.compile(r"_+")


# ---------------- 1. one ID algorithm ----------------
def normalize_id(s: str) -> str:
    """Canonical id: idempotent, only word chars and "_", stable under casefold.

    casefold can expand a char into base + combining mark and NFKC can recompose marks; the two
    do not commute, so iterate to a fixpoint BEFORE filtering - otherwise the same entity can
    produce two different ids depending on how many times it passed through.
    """
    cur = s
    for _ in range(6):                       # converges in 1-2 steps; the cap is a termination guard
        nxt = unicodedata.normalize("NFKC", cur.casefold())
        if nxt == cur:
            break
        cur = nxt
    cur = _NON_WORD.sub("_", cur)
    cur = _MULTI_UNDERSCORE.sub("_", cur)
    return cur.strip("_")


def make_id(*parts: str) -> str:
    """Join name parts with "_" then normalize: the only way an id is ever produced."""
    return normalize_id("_".join(p.strip("_.") for p in parts if p))


# ---------------- 2. the confidence rubric ----------------
def snap_score(confidence: str, score) -> float:
    """EXTRACTED is 1.0; INFERRED snaps to one of five; AMBIGUOUS clamps to 0.1-0.3."""
    if confidence == "EXTRACTED":
        return 1.0
    try:
        value = float(score)
    except (TypeError, ValueError):
        return DEFAULT_SCORES[confidence]
    if not math.isfinite(value):
        return DEFAULT_SCORES[confidence]
    if confidence == "AMBIGUOUS":
        return round(min(max(value, 0.1), 0.3), 2)
    # a tie between two rungs resolves UPWARD: -s makes the larger candidate win the min()
    return min(INFERRED_SCORES, key=lambda s: (abs(s - value), -s))


# ---------------- 3. validation: report, never repair ----------------
def validate_extraction(data) -> list[str]:
    """Schema problems as strings. An empty list means valid. Never raises on bad input."""
    if not isinstance(data, dict):
        return ["Extraction must be a JSON object"]
    errors: list[str] = []
    ids: set[str] = set()

    nodes = data.get("nodes")
    if not isinstance(nodes, list):
        return errors + ["'nodes' must be a list"]
    for i, node in enumerate(nodes):
        if not isinstance(node, dict):
            errors.append(f"Node {i} must be an object")
            continue
        for field in ("id", "label", "file_type", "source_file"):
            if field not in node:
                errors.append(f"Node {i} missing required field '{field}'")
        if "id" in node:
            try:
                ids.add(node["id"])
            except TypeError:
                errors.append(f"Node {i} has a non-hashable id - id must be a string")
        if node.get("file_type") not in FILE_TYPES:
            errors.append(f"Node {i} has invalid file_type {node.get('file_type')!r}")

    edges = data.get("edges", data.get("links"))
    if not isinstance(edges, list):
        return errors + ["'edges' must be a list"]
    for i, edge in enumerate(edges):
        if not isinstance(edge, dict):
            errors.append(f"Edge {i} must be an object")
            continue
        for field in ("source", "target", "relation", "confidence", "source_file"):
            if field not in edge:
                errors.append(f"Edge {i} missing required field '{field}'")
        if edge.get("confidence") not in CONFIDENCES:
            errors.append(f"Edge {i} has invalid confidence {edge.get('confidence')!r}")
        for end in ("source", "target"):
            if end in edge and ids and edge[end] not in ids:
                errors.append(f"Edge {i} {end} '{edge[end]}' does not match any node id")
    return errors


# ---------------- 4. graph.json: arc order carries the direction ----------------
def to_graph_json(nodes: dict, edges: list[dict]) -> dict:
    """_src/_tgt become source/target; the link's position in the list is its direction."""
    links = []
    for e in edges:
        # a dict.get default is evaluated eagerly: pick the key explicitly, not e.get("_src", e["source"])
        src = e["_src"] if "_src" in e else e["source"]
        tgt = e["_tgt"] if "_tgt" in e else e["target"]
        links.append({
            "source": src,
            "target": tgt,
            "relation": e["relation"],
            "confidence": e["confidence"],
            "confidence_score": e["confidence_score"],
            "source_file": e["source_file"],
        })
    return {"directed": False, "multigraph": False, "graph": {},
            "nodes": [{"id": nid, **attrs} for nid, attrs in nodes.items()], "links": links}


def from_graph_json(data: dict) -> tuple[dict, list[dict]]:
    """Restore _src/_tgt from the arc order BEFORE any loader touches the endpoints."""
    nodes = {n["id"]: {k: v for k, v in n.items() if k != "id"} for n in data["nodes"]}
    edges = []
    for link in data["links"]:
        e = dict(link)
        e["_src"] = link["source"]          # stamped first: the only reliable record of direction
        e["_tgt"] = link["target"]
        edges.append(e)
    return nodes, edges


def direction_of(edge: dict, u: str, v: str) -> tuple[str, str]:
    """What every display path must use instead of (u, v)."""
    return edge.get("_src", u), edge.get("_tgt", v)


def main() -> None:
    # 1. id cases from the upstream contract
    cases = {
        ("shop/services", "OrderService"): "shop_services_orderservice",
        ("shop/services", "OrderService", "create"): "shop_services_orderservice_create",
        ("setup", "main"): "setup_main",
        ("docs/v1/api/README", "getUser"): "docs_v1_api_readme_getuser",
        ("pkg", "用户Service"): "pkg_用户service",
        ("_private.", "__init__"): "private_init",
    }
    for parts, expected in cases.items():
        got = make_id(*parts)
        assert got == expected, (parts, got, expected)
    print("1. ID cases:", len(cases), "passed; whole relative path, not the file name")

    # idempotence and casefold-stability are properties, not examples
    samples = ["İslemYap", "OrderService.create()", "../weird//path.py", "用户 Service!", "A" * 3, ""]
    for s in samples:
        once = normalize_id(s)
        assert normalize_id(once) == once, s                    # idempotent
        assert normalize_id(s.casefold()) == once, s            # caseless-stable
        assert not once.startswith("_") and not once.endswith("_"), s
        assert re.fullmatch(r"\w*", once), s                    # only word chars and "_"
    print("2. normalize_id is idempotent and caseless-stable on", len(samples), "awkward samples")

    # 2. the rubric: continuous scores collapse onto five rungs, ties resolve upward
    assert snap_score("EXTRACTED", 0.3) == 1.0
    assert snap_score("INFERRED", 0.5) == 0.55
    assert snap_score("INFERRED", 0.9) == 0.95                  # 0.9 is equidistant: take the higher
    assert snap_score("INFERRED", 0.86) == 0.85
    assert snap_score("INFERRED", "not a number") == 0.75        # default, not a crash
    assert snap_score("INFERRED", float("nan")) == 0.75
    assert snap_score("AMBIGUOUS", 0.9) == 0.3                   # clamped
    assert snap_score("AMBIGUOUS", 0.05) == 0.1
    print("3. Rubric: 0.5->0.55, 0.9->0.95 (tie up), NaN->default, AMBIGUOUS clamped")

    # 3. validation reports, never repairs: dangling edges are the builder's problem
    ok = {"nodes": [{"id": "a", "label": "a()", "file_type": "code", "source_file": "a.py"}],
          "edges": [{"source": "a", "target": "b", "relation": "calls",
                     "confidence": "EXTRACTED", "source_file": "a.py"}]}
    errors = validate_extraction(ok)
    assert any("does not match any node id" in e for e in errors)
    bad_type = {"nodes": [{"id": "a", "label": "A", "file_type": "pdf", "source_file": ""}], "edges": []}
    assert any("invalid file_type" in e for e in validate_extraction(bad_type))
    assert validate_extraction({"nodes": [], "edges": []}) == []
    assert validate_extraction("nope") == ["Extraction must be a JSON object"]
    print("4. Validation reports dangling edges and illegal file_type instead of fixing them")

    # 4. direction survives an undirected document
    nodes = {"z_caller": {"label": "z_caller()"}, "a_callee": {"label": "a_callee()"}}
    edges = [{"_src": "z_caller", "_tgt": "a_callee", "relation": "calls", "confidence": "EXTRACTED",
              "confidence_score": 1.0, "source_file": "z.py"}]
    doc = to_graph_json(nodes, edges)
    assert doc["directed"] is False and "links" in doc
    assert doc["links"][0]["source"] == "z_caller"
    n2, e2 = from_graph_json(json.loads(json.dumps(doc)))
    # the archive order, not the alphabetical order, decides the arrow
    assert direction_of(e2[0], "a_callee", "z_caller") == ("z_caller", "a_callee")
    print("5. Direction preserved through graph.json: arc order beats alphabetical order")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why send no code to the LLM at all, when a model can read code perfectly well?"**  
   **“模型明明读得懂代码，为什么一行代码都不送？”**  
   *Hint: it is about determinism and repeatability, not comprehension. An AST yields the same edges on every machine and every run, needs no key, and cannot hallucinate an import; the LLM's value is in docs and images, where no parser exists.*  
   *提示：关键是确定性与可重复性，而非理解能力。AST 在任何机器、任何一次运行都给出同样的边，不需要 Key，也不会编造一个 import；LLM 的价值在文档与图片——那里没有解析器可用。*
2. **"Why must `casefold` and `NFKC` be iterated to a fixpoint instead of applied once?"**  
   **“为什么 `casefold` 与 `NFKC` 要迭代到不动点，而不是各做一次？”**  
   *Hint: they do not commute. `İ`.casefold() produces `i` + a combining dot, and NFKC can recompose marks, so one pass leaves a form that a second pass changes again—breaking idempotence, which is exactly how one entity becomes two nodes.*  
   *提示：二者不可交换。`İ` 经 casefold 变成 `i` 加组合点，而 NFKC 可能重新组合标记，所以一遍处理后得到的形态再过一遍还会变——幂等性被破坏，同一实体就此裂成两个节点。*
3. **"Why does the confidence rubric use five rungs and not a float?"**  
   **“为什么置信度用五档而不是浮点数？”**  
   *Hint: measuring the model's free-form scores showed a bimodal distribution—half the mass at 0.5, most of the rest above 0.85. The continuum was an illusion; five choices force a decision plus a documented meaning per rung.*  
   *提示：统计模型自由给分的结果呈双峰——一半落在 0.5，其余大多在 0.85 以上。连续区间是错觉；五个选项强制做出判断，且每一档都有书面含义。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can name the three passes and say which one is allowed to call a model.  
      我能说出三段式抽取，以及哪一段才允许调用模型。
- [ ] I can explain why `file_type` is a closed set and what breaks when it is not.  
      我能解释 `file_type` 为何是封闭集合，开放后哪里会坏。
- [ ] My `normalize_id` passes the idempotence and casefold-stability checks on awkward input.  
      我的 `normalize_id` 在畸形输入上通过幂等与大小写稳定性检查。
- [ ] I can explain why direction lives in `_src/_tgt` and why `(u, v)` must never be trusted.  
      我能解释方向为何存在 `_src/_tgt` 里，以及为什么绝不能信任 `(u, v)`。

## 📚 References | 参考资料

1. Graphify Labs — *graphify repository, `ARCHITECTURE.md`, `ids.py`, `validate.py`, `docs/how-it-works.md` (Apache-2.0 / MIT)*. <https://github.com/Graphify-Labs/graphify>  
   graphify 官方仓库的架构文档与数据契约实现。
2. NetworkX — *`json_graph.node_link_graph` and the `edges=` parameter (3.4+)*. <https://networkx.org/documentation/stable/reference/readwrite/json_graph.html>  
   NetworkX 的 node-link 读写接口，文中"弧顺序即方向"的约定依赖其 3.4+ 行为。
