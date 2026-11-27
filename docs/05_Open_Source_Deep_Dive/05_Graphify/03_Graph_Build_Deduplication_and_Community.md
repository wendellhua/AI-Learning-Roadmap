# graphify (3): Graph Building, Entity Deduplication & Communities | graphify 拆解（三）：图构建、实体去重与社区发现

> **First-Principles Insight | 第一性原理洞察**  
> Two independent passes produce nodes for the same entity—the AST calls it `OrderService`, the LLM calls it `orderservice_class`—and a naive merge yields a graph where one class is two disconnected dots. Everything in the builder is about **collapsing those duplicates without collapsing genuinely different things**: align IDs, merge ghosts only when the AST has the same `(file, label)`, keep exactly one edge per node pair by a stated precedence, and refuse to fuzzy-merge code at all (a project once merged `get_user` with `get_users`). The same discipline continues into dedup and clustering: **deterministic ordering** so the same input produces a byte-identical graph.  
> 两个独立阶段会为同一实体各产一个节点——AST 叫它 `OrderService`，LLM 叫它 `orderservice_class`——朴素合并得到的是“一个类变成两个互不相连的点”。构建器的一切都在**合并重复而不误合并不同**：对齐 ID、只在 AST 拥有相同 `(文件, 标签)` 时合并幽灵节点、每对节点只保留一条边且优先级有明文、对代码干脆不做模糊合并（曾有项目把 `get_user` 与 `get_users` 合成了一个）。同一套纪律延伸到去重与聚类：**确定性排序**，让同样的输入产出逐字节相同的图。

---

## 1. What "Dirty Input" Actually Looks Like | “脏输入”到底长什么样

| Symptom 症状 | Source 来源 | Handling 处理 |
| :--- | :--- | :--- |
| `name`/`label`, `from`/`source`, `links`/`edges`<br>字段名不一致 | LLM, older files<br>LLM、旧版文件 | Alias table before anything else.<br>先过别名表。 |
| `file_type: "pdf"` / `"function"`<br>非法类型 | LLM | Synonym table → legal value, fallback `concept`.<br>同义词表→合法值，兜底 `concept`。 |
| `SVC_OrderService!` vs `svc_orderservice`<br>ID 大小写/标点差异 | LLM | Endpoints resolved through `normalize_id` into a lookup table.<br>端点经 `normalize_id` 查表对齐。 |
| The same entity twice<br>同一实体两个节点 | Two passes<br>两个阶段 | **Ghost merge**, AST wins.<br>**幽灵合并**，AST 胜出。 |
| Edges to nodes that do not exist<br>边指向不存在的节点 | Unindexed files, LLM invention<br>未索引文件、LLM 编造 | Import relations → external stub; everything else dropped **and counted**.<br>导入关系→外部桩；其余丢弃**并计数**。 |
| `a --calls--> a`<br>自环 | Recursion, parser artifacts<br>递归、解析伪影 | Keep only recursive `calls`; drop the rest.<br>只保留递归 `calls`，其余丢弃。 |
| Two edges on one pair<br>一对节点两条边 | `method` vs `calls`<br>不同阶段各给一条 | One simple-graph edge, by precedence (§2).<br>简单图只留一条，按第 2 节优先级。 |

---

## 2. Edge Precedence, and Why Edges Are Sorted First | 边的优先级，以及为什么先排序

A simple graph holds **one** edge per pair, so the builder must choose:

简单图每对节点只有**一条**边，所以构建器必须选：

| Candidates on the same pair 同一对上的候选 | Kept 保留 | Reason 理由 |
| :--- | :--- | :--- |
| `method` vs `calls`<br>结构成员 vs 调用 | `method` | Membership is a fact; call information is recoverable elsewhere.<br>成员关系是事实；调用信息可在别处体现。 |
| `calls` (EXTRACTED) vs `uses` (INFERRED)<br>具体 vs 泛化 | `calls` | A specific relation beats a generic one.<br>具体关系胜过泛化关系。 |
| `calls` INFERRED 0.85 vs `calls` EXTRACTED 1.0<br>同关系不同置信度 | EXTRACTED | Same relation: confidence decides.<br>同关系比置信度。 |
| Two EXTRACTED `calls`, one with a line number<br>都有行号差异 | The one with `L42`<br>带行号者 | It can be checked against the source.<br>能回到源码核对。 |

!!! warning "Sort the edges before building, or every build differs | 建图前必须排序，否则每次构建都不同"
    "Ties keep the first arrival" is only deterministic if arrival order is deterministic. In a parallel run the arrival order is the workers' completion order, so `graph.json` would churn on every rebuild—and a file that people commit to a repository would produce a meaningless diff each time. Sorting by `(source, target, relation)` makes the output a pure function of the input.<br>
    “平局保留先到者”只有到达顺序确定时才确定。并行运行时到达顺序就是工作进程的完成顺序，于是 `graph.json` 每次重建都抖动——而这个文件是要提交进仓库供团队共享的，每次都会产生毫无意义的 diff。按 `(source, target, relation)` 排序后，输出成为输入的纯函数。

---

## 3. Deduplication: Only Semantic Nodes, and Only With Evidence | 去重：只对语义节点，且必须有证据

Code nodes are produced deterministically and their IDs are already unique, so fuzzy-matching them is pure risk. Dedup therefore applies to **document / paper / concept** nodes, where the same idea legitimately appears in several files.

代码节点由确定性过程产生、ID 本已唯一，对它做模糊匹配是纯粹的风险。去重因此只作用于**文档 / 论文 / 概念**节点——同一想法确实会出现在多个文件里。

```
exact normalized label  →  merge (rationale only within its own file)
entropy gate            →  labels like "aaa"/"API" (entropy < 2.5) never enter fuzzy matching
MinHash + LSH           →  3-gram shingles → 128 signatures → 32 bands × 4 rows
Jaro(-Winkler) check    →  same file ≥ 0.92; cross-file needs length ≥ 12 and Jaro ≥ 0.92
blocking rules          →  different numbers (Phase 1 / Phase 2), word-prefix extensions
                           (parse config / parse config file), rationale never crosses files
union-find              →  pick a survivor: protected > AST > more edges > shorter id > lexical
```

The blocking rules are the part people skip and then regret: `Phase 1 rollout` and `Phase 2 rollout` are 0.96-similar strings that mean different things, and `parse config` is a strict prefix of `parse config file`—merging them destroys the distinction the documents were making.

阻断规则是最常被省略、事后最后悔的部分：`Phase 1 rollout` 与 `Phase 2 rollout` 字符串相似度 0.96，含义却不同；`parse config` 是 `parse config file` 的严格前缀——合并它们就抹掉了文档本来在做的区分。

---

## 4. Communities and God Nodes: Useful Without a Model | 社区与 God Nodes：没有模型也有用

| Concept 概念 | Deterministic default 确定性默认做法 | Upgrade when a model is present 有模型时的升级 |
| :--- | :--- | :--- |
| Community detection<br>社区发现 | Leiden (Rust `graspologic-native`), fallback Louvain; inputs sorted, fixed seed, IDs assigned by (size desc, members lexical).<br>Leiden（Rust 实现），回退 Louvain；输入排序、固定种子、按（大小降序、成员字典序）编号。 | The assistant names communities after reading a sample of members.<br>助手读成员样本后为社区命名。 |
| Community name<br>社区名 | The highest-degree member—readable, free, stable.<br>度数最高的成员——可读、免费、稳定。 | A short human label, e.g. "Order lifecycle".<br>一句人话标签，如“订单生命周期”。 |
| God Nodes<br>枢纽节点 | Highest degree **after excluding** file nodes, JSON keys, built-ins.<br>**排除**文件节点、JSON 键、内置名后的最高度数。 | — |
| Surprises<br>意外关联 | Edges that cross community boundaries and are `INFERRED`, ranked.<br>跨社区且为 `INFERRED` 的边，排序输出。 | — |
| Suggested questions<br>建议问题 | Questions built from high-degree nodes and their cross-community edges.<br>由高连接度节点及其跨社区边生成。 | — |

**Why exclude file nodes from God Nodes?** Every symbol in a file is connected to that file, so `services.py` outranks every real concept and the "what does everything flow through" question gets a filename as its answer. The exclusion is what makes the metric mean something—and it is the kind of fix that only shows up when you look at real output.

**为什么 God Nodes 要排除文件节点？** 一个文件里的每个符号都连向该文件，于是 `services.py` 会压过所有真实概念，“一切从哪里流过”的答案变成一个文件名。正是这条排除让指标有意义——而这类修正只有看了真实输出才会发现。

---

## 5. Runnable Example: Build, Merge Ghosts, Dedup, Cluster | 可运行示例：建图、幽灵合并、去重、聚类

The script implements the builder's decision rules, the dedup pipeline (with its blocking rules), and a deterministic label-propagation stand-in for Leiden, then verifies the properties that matter: byte-identical output regardless of input order, one edge per pair, ghosts merged, `Phase 1`/`Phase 2` kept apart.

脚本实现构建器的判定规则、去重流水线（含阻断规则）、以及 Leiden 的确定性标签传播替身，然后验证真正重要的性质：输入顺序无关的逐字节一致输出、每对节点一条边、幽灵节点被合并、`Phase 1`/`Phase 2` 不被合并。

```bash
python3 build_dedup_cluster.py
```

```python
# build_dedup_cluster.py
import json
import math
import re
from collections import Counter, defaultdict

STRUCTURAL = {"contains", "method"}
GENERIC = {"references", "uses", "mentions", "conceptually_related_to"}
IMPORT_RELATIONS = {"imports", "imports_from"}
RANK = {"EXTRACTED": 3, "INFERRED": 2, "AMBIGUOUS": 1}
SIM_THRESHOLD = 0.92
ENTROPY_MIN = 2.5
CROSS_FILE_MIN_LEN = 12


def normalize_id(s: str) -> str:
    """Stand-in for the real normalizer (chapter 1): the builder only needs its behaviour."""
    return re.sub(r"_+", "_", re.sub(r"[^\w]+", "_", s.casefold())).strip("_")


def norm_label(label: str) -> str:
    return normalize_id(str(label).strip().removesuffix("()").lstrip("."))


# ---------------- 1. ghost merge ----------------
def ghost_remap(nodes: dict) -> dict:
    """A non-AST node merges into an AST node with the same (source_file, normalized label).

    Two AST nodes sharing a label are a collision, and a collision is NEVER resolved by guessing:
    the pair is skipped, because picking one arbitrarily would attach edges to the wrong symbol.
    """
    canonical: dict[tuple, str] = {}
    collisions: set[tuple] = set()
    for nid, n in sorted(nodes.items()):
        if not n.get("_origin") == "ast" or not n.get("source_file"):
            continue
        key = (n["source_file"], norm_label(n.get("label", "")))
        if key in canonical and canonical[key] != nid:
            collisions.add(key)
        canonical.setdefault(key, nid)
    remap = {}
    for nid, n in sorted(nodes.items()):
        if n.get("_origin") == "ast" or not n.get("source_file"):
            continue
        key = (n["source_file"], norm_label(n.get("label", "")))
        target = None if key in collisions else canonical.get(key)
        if target and target != nid:
            remap[nid] = target
    return remap


# ---------------- 2. edge precedence ----------------
def incoming_wins(existing: dict, incoming: dict) -> bool:
    """Precedence for the single edge a simple graph may keep on a node pair."""
    er, ir = existing["relation"], incoming["relation"]
    rank_e, rank_i = RANK[existing["confidence"]], RANK[incoming["confidence"]]
    if er == ir:
        if rank_e != rank_i:
            return rank_i > rank_e
        if existing.get("source_location") and not incoming.get("source_location"):
            return False                       # the checkable one stays
        return incoming["confidence_score"] > existing["confidence_score"]
    if er in STRUCTURAL:
        return False
    if ir in STRUCTURAL:
        return True
    if (ir in GENERIC) != (er in GENERIC):
        return er in GENERIC                   # specific beats generic
    return rank_i > rank_e


def build(nodes: list[dict], edges: list[dict]) -> tuple[dict, list[dict], dict]:
    by_id = {n["id"]: dict(n) for n in nodes}
    remap = ghost_remap(by_id)
    for ghost, target in remap.items():
        # the semantic node may carry facts the AST cannot see (a rationale); keep them
        for key in ("rationale", "author"):
            if by_id[ghost].get(key):
                by_id[target].setdefault(key, by_id[ghost][key])
        del by_id[ghost]

    norm_to_id = {}
    for nid in by_id:
        key = normalize_id(nid)
        norm_to_id[key] = None if key in norm_to_id and norm_to_id[key] != nid else nid

    def resolve(x: str):
        if x in by_id:
            return x
        if x in remap:
            return remap[x]
        return norm_to_id.get(normalize_id(x))

    kept: dict[tuple, dict] = {}
    dropped = 0
    # sorted: arrival order must never influence the result
    for e in sorted(edges, key=lambda e: (e["source"], e["target"], e.get("relation", ""))):
        src, tgt = resolve(e["source"]), resolve(e["target"])
        if src is None:
            dropped += 1
            continue
        if tgt is None:
            if e.get("relation") not in IMPORT_RELATIONS:
                dropped += 1
                continue
            tgt = normalize_id(e["target"]) or "external"      # a library import is real information
            by_id.setdefault(tgt, {"id": tgt, "label": e["target"], "file_type": "code",
                                   "source_file": "", "node_kind": "external_module", "_origin": "ast"})
        if src == tgt and e.get("relation") != "calls":
            continue                                            # only recursion is structure
        attrs = {k: v for k, v in e.items() if k not in ("source", "target")}
        attrs["_src"], attrs["_tgt"] = src, tgt
        pair = (min(src, tgt), max(src, tgt))
        if pair in kept and not incoming_wins(kept[pair], attrs):
            continue
        kept[pair] = attrs
    stats = {"dropped": dropped, "ghosts": len(remap)}
    return by_id, [{"source": a["_src"], "target": a["_tgt"], **a} for a in kept.values()], stats


# ---------------- 3. dedup: entropy gate + blocking + Jaro-ish + union-find ----------------
def entropy(s: str) -> float:
    if not s:
        return 0.0
    counts = Counter(s)
    return -sum(c / len(s) * math.log2(c / len(s)) for c in counts.values())


def jaro(a: str, b: str) -> float:
    if a == b:
        return 1.0
    la, lb = len(a), len(b)
    if not la or not lb:
        return 0.0
    window = max(la, lb) // 2 - 1
    ma, mb = [False] * la, [False] * lb
    matches = 0
    for i, ch in enumerate(a):
        for j in range(max(0, i - window), min(lb, i + window + 1)):
            if not mb[j] and b[j] == ch:
                ma[i] = mb[j] = True
                matches += 1
                break
    if not matches:
        return 0.0
    t = 0
    k = 0
    for i in range(la):
        if ma[i]:
            while not mb[k]:
                k += 1
            if a[i] != b[k]:
                t += 1
            k += 1
    t /= 2
    return (matches / la + matches / lb + (matches - t) / matches) / 3


def blocked(a: str, b: str) -> bool:
    """Different numbers, or one label being a word-prefix extension of the other."""
    if re.findall(r"\d+", a) != re.findall(r"\d+", b):
        return True
    wa, wb = a.split(), b.split()
    short, long_ = (wa, wb) if len(wa) <= len(wb) else (wb, wa)
    return len(short) < len(long_) and long_[: len(short)] == short


class UnionFind:
    def __init__(self):
        self.parent: dict[str, str] = {}

    def find(self, x):
        self.parent.setdefault(x, x)
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a, b):
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[max(ra, rb)] = min(ra, rb)


def dedup(nodes: list[dict], edges: list[dict]) -> tuple[list[dict], list[dict], int]:
    """Semantic nodes only; code is left alone because its ids are already exact."""
    by_id = {n["id"]: n for n in nodes}
    eligible = [n for n in by_id.values()
                if n.get("_origin") != "ast" and n.get("file_type") != "code" and n.get("source_file")]
    uf = UnionFind()
    norm = {n["id"]: norm_label(n.get("label", "")) for n in eligible}

    groups: dict[tuple, list[str]] = defaultdict(list)
    for n in eligible:                                          # pass 1: exact normalized label
        if norm[n["id"]]:
            scope = n["source_file"] if n.get("file_type") == "rationale" else ""
            groups[(n.get("file_type") == "rationale", scope, norm[n["id"]])].append(n["id"])
    for ids in groups.values():
        for other in ids[1:]:
            uf.union(ids[0], other)

    fuzzy = [n for n in eligible if n.get("file_type") != "rationale"
             and len(norm[n["id"]]) >= 6 and entropy(norm[n["id"]]) >= ENTROPY_MIN]
    checked = set()
    for i, a in enumerate(fuzzy):                               # pass 2: pairwise (LSH would bucket here)
        for b in fuzzy[i + 1:]:
            na, nb = norm[a["id"]], norm[b["id"]]
            if blocked(na, nb) or uf.find(a["id"]) == uf.find(b["id"]):
                continue
            checked.add((a["id"], b["id"]))
            same_file = a["source_file"] == b["source_file"]
            if same_file and jaro(na, nb) >= SIM_THRESHOLD:
                uf.union(a["id"], b["id"])
            elif not same_file and min(len(na), len(nb)) >= CROSS_FILE_MIN_LEN and jaro(na, nb) >= SIM_THRESHOLD:
                uf.union(a["id"], b["id"])

    members: dict[str, list[str]] = defaultdict(list)
    for n in eligible:
        members[uf.find(n["id"])].append(n["id"])
    degree = Counter(x for e in edges for x in (e["source"], e["target"]))
    remap = {}
    for ids in members.values():
        if len(ids) < 2:
            continue
        winner = min(ids, key=lambda i: (-degree[i], len(i), i))
        aliases = sorted({by_id[i]["label"] for i in ids if i != winner})
        if aliases:
            by_id[winner]["aliases"] = sorted(set(by_id[winner].get("aliases", [])) | set(aliases))
        for i in ids:
            if i != winner:
                remap[i] = winner
    out_nodes = [n for nid, n in by_id.items() if nid not in remap]
    seen, out_edges = set(), []
    for e in edges:
        s, t = remap.get(e["source"], e["source"]), remap.get(e["target"], e["target"])
        if s == t and e.get("relation") != "calls":
            continue
        key = (s, t, e.get("relation"))
        if key in seen:
            continue
        seen.add(key)
        out_edges.append({**e, "source": s, "target": t})
    return out_nodes, out_edges, len(remap)


# ---------------- 4. deterministic communities (Leiden stand-in) ----------------
def cluster(nodes: list[dict], edges: list[dict]) -> dict[str, int]:
    """Label propagation with a fixed visit order: deterministic, and good enough to explain."""
    adj: dict[str, set[str]] = defaultdict(set)
    for e in edges:
        adj[e["source"]].add(e["target"])
        adj[e["target"]].add(e["source"])
    labels = {n["id"]: n["id"] for n in sorted(nodes, key=lambda n: n["id"])}
    for _ in range(20):
        changed = False
        for nid in sorted(labels):
            if not adj[nid]:
                continue
            votes = Counter(labels[nb] for nb in sorted(adj[nid]))
            best = min(votes.items(), key=lambda kv: (-kv[1], kv[0]))[0]
            if best != labels[nid]:
                labels[nid] = best
                changed = True
        if not changed:
            break
    # number communities by (size desc, members lexical) so files and reports stay stable
    groups: dict[str, list[str]] = defaultdict(list)
    for nid, label in labels.items():
        groups[label].append(nid)
    ordered = sorted(groups.values(), key=lambda ids: (-len(ids), sorted(ids)))
    return {nid: index for index, ids in enumerate(ordered) for nid in ids}


def god_nodes(nodes: list[dict], edges: list[dict], k: int = 3) -> list[tuple[str, int]]:
    """Degree, excluding file nodes and built-ins: otherwise a filename wins every time."""
    degree = Counter(x for e in edges for x in (e["source"], e["target"]))
    noise = {"len", "str", "print", "String", "Date"}
    ranked = [(n["label"], degree[n["id"]]) for n in nodes
              if n.get("node_kind") not in ("file", "page", "external_module")
              and n["label"] not in noise and degree[n["id"]]]
    return sorted(ranked, key=lambda x: (-x[1], x[0]))[:k]


def main() -> None:
    ast_nodes = [
        {"id": "shop_services_orderservice", "label": "OrderService", "file_type": "code",
         "source_file": "shop/services.py", "_origin": "ast", "node_kind": "class"},
        {"id": "shop_services_orderservice_create", "label": ".create()", "file_type": "code",
         "source_file": "shop/services.py", "_origin": "ast", "node_kind": "method"},
        {"id": "shop_utils_validate_order", "label": "validate_order()", "file_type": "code",
         "source_file": "shop/utils.py", "_origin": "ast", "node_kind": "function"},
        {"id": "shop_services", "label": "services.py", "file_type": "code",
         "source_file": "shop/services.py", "_origin": "ast", "node_kind": "file"},
    ]
    sem_nodes = [
        # a ghost: same file + same label as the AST class
        {"id": "llm_orderservice", "label": "OrderService", "file_type": "concept",
         "source_file": "shop/services.py", "_origin": "semantic", "rationale": "all writes go through _save"},
        # the same idea in two documents
        {"id": "docs_a_leiden", "label": "Leiden algorithm", "file_type": "document", "source_file": "docs/a.md"},
        {"id": "docs_b_leiden", "label": "leiden-algorithm.", "file_type": "document", "source_file": "docs/b.md"},
        # similar strings that must NOT merge
        {"id": "docs_a_phase1", "label": "Phase 1 rollout", "file_type": "document", "source_file": "docs/a.md"},
        {"id": "docs_a_phase2", "label": "Phase 2 rollout", "file_type": "document", "source_file": "docs/a.md"},
        {"id": "docs_a_parse", "label": "parse config", "file_type": "document", "source_file": "docs/a.md"},
        {"id": "docs_a_parse_file", "label": "parse config file", "file_type": "document", "source_file": "docs/a.md"},
    ]
    edges = [
        {"source": "shop_services_orderservice", "target": "shop_services_orderservice_create",
         "relation": "method", "confidence": "EXTRACTED", "confidence_score": 1.0, "source_file": "shop/services.py"},
        {"source": "shop_services_orderservice", "target": "shop_services_orderservice_create",
         "relation": "calls", "confidence": "INFERRED", "confidence_score": 0.85, "source_file": "shop/services.py"},
        {"source": "shop_services_orderservice_create", "target": "shop_utils_validate_order",
         "relation": "calls", "confidence": "EXTRACTED", "confidence_score": 1.0,
         "source_file": "shop/services.py", "source_location": "L15"},
        {"source": "shop_services_orderservice_create", "target": "shop_utils_validate_order",
         "relation": "uses", "confidence": "INFERRED", "confidence_score": 0.95, "source_file": "shop/services.py"},
        # a dangling edge to a library: becomes an external stub
        {"source": "shop_services", "target": "requests", "relation": "imports",
         "confidence": "EXTRACTED", "confidence_score": 1.0, "source_file": "shop/services.py"},
        # a dangling call: dropped and counted
        {"source": "shop_services_orderservice", "target": "nowhere", "relation": "calls",
         "confidence": "INFERRED", "confidence_score": 0.85, "source_file": "shop/services.py"},
        # edges from the ghost must land on the AST node
        {"source": "llm_orderservice", "target": "docs_a_leiden", "relation": "references",
         "confidence": "INFERRED", "confidence_score": 0.75, "source_file": "docs/a.md"},
        {"source": "docs_b_leiden", "target": "docs_a_phase1", "relation": "references",
         "confidence": "INFERRED", "confidence_score": 0.75, "source_file": "docs/b.md"},
    ]

    # 1. ghosts merge; the AST node keeps its identity and gains the rationale
    nodes, built_edges, stats = build(ast_nodes + sem_nodes, edges)
    assert "llm_orderservice" not in nodes
    assert nodes["shop_services_orderservice"]["rationale"] == "all writes go through _save"
    assert stats == {"dropped": 1, "ghosts": 1}
    print("1. Ghost merge:", stats, "- semantic rationale kept, one dangling call dropped")

    # 2. one edge per pair, by precedence
    pair = next(e for e in built_edges
                if {e["source"], e["target"]} == {"shop_services_orderservice", "shop_services_orderservice_create"})
    assert pair["relation"] == "method", pair
    call = next(e for e in built_edges
                if {e["source"], e["target"]} == {"shop_services_orderservice_create", "shop_utils_validate_order"})
    assert call["relation"] == "calls" and call["confidence"] == "EXTRACTED"
    print("2. Precedence: structural beats call; specific beats generic; EXTRACTED beats INFERRED")

    # 3. the imported library became a stub; recursion would survive, self-import would not
    assert nodes["requests"]["node_kind"] == "external_module"
    _, loop_edges, _ = build([{"id": "a", "label": "a()", "file_type": "code", "source_file": "a.py", "_origin": "ast"}],
                             [{"source": "a", "target": "a", "relation": "calls", "confidence": "EXTRACTED",
                               "confidence_score": 1.0, "source_file": "a.py"},
                              {"source": "a", "target": "a", "relation": "imports", "confidence": "EXTRACTED",
                               "confidence_score": 1.0, "source_file": "a.py"}])
    assert [e["relation"] for e in loop_edges] == ["calls"]
    print("3. Imports of unknown targets become stubs; only recursive self-edges survive")

    # 4. determinism: shuffling the input must not change a single byte
    shuffled_nodes = list(reversed(ast_nodes + sem_nodes))
    shuffled_edges = list(reversed(edges))
    n2, e2, s2 = build(shuffled_nodes, shuffled_edges)
    assert json.dumps(sorted(n2.items()), sort_keys=True) == json.dumps(sorted(nodes.items()), sort_keys=True)
    assert sorted((e["source"], e["target"], e["relation"]) for e in e2) == \
           sorted((e["source"], e["target"], e["relation"]) for e in built_edges)
    print("4. Determinism: reversed input yields an identical graph (edges sorted before building)")

    # 5. dedup merges cross-document synonyms, respects blocking rules, leaves code alone
    sem = [n for n in nodes.values() if n.get("_origin") != "ast"]
    out_nodes, out_edges, collapsed = dedup(sem, built_edges)
    ids = {n["id"] for n in out_nodes}
    assert collapsed == 1, collapsed                              # only the two Leiden labels
    assert len(ids & {"docs_a_leiden", "docs_b_leiden"}) == 1
    assert {"docs_a_phase1", "docs_a_phase2", "docs_a_parse", "docs_a_parse_file"} <= ids
    survivor = next(n for n in out_nodes if n["id"] in {"docs_a_leiden", "docs_b_leiden"})
    assert survivor.get("aliases"), "the merged spelling must be recorded for search"
    assert "shop_services_orderservice" not in ids                # code nodes never enter dedup
    print("5. Dedup: synonyms merged with aliases; Phase 1/2 and parse-config/file kept apart")

    # 6. communities are stable and independent of input order
    clusters = cluster(list(nodes.values()), built_edges)
    assert clusters == cluster(list(reversed(list(nodes.values()))), list(reversed(built_edges)))
    assert len(set(clusters.values())) >= 2
    print("6. Communities:", len(set(clusters.values())), "groups, identical under reversed input")

    # 7. god nodes ignore file nodes and built-ins
    top = god_nodes(list(nodes.values()), built_edges, k=3)
    assert all(label not in {"services.py", "requests"} for label, _ in top)
    print("7. God Nodes exclude file/stub nodes:", [f"{l}({d})" for l, d in top])


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why is fuzzy dedup applied only to semantic nodes and never to code?"**  
   **“为什么模糊去重只作用于语义节点，从不作用于代码？”**  
   *Hint: code IDs come from a deterministic parser and are already unique; fuzzy matching adds only the risk of collapsing different symbols—a real project merged `get_user` and `get_users` this way before removing code from dedup entirely.*  
   *提示：代码 ID 由确定性解析器产生、本已唯一；模糊匹配只带来“把不同符号合成一个”的风险——确有项目因此把 `get_user` 与 `get_users` 合并，后来干脆把代码排除在去重之外。*
2. **"What breaks if you do not sort the edges before building?"**  
   **“建图前不排序会坏在哪？”**  
   *Hint: the tie-break is "keep the first arrival", so arrival order becomes part of the algorithm. Under a process pool that is the workers' completion order, so `graph.json`—a file teams commit—churns on every rebuild.*  
   *提示：平局规则是“保留先到者”，于是到达顺序成了算法的一部分。在进程池下它就是工作进程的完成顺序，而 `graph.json` 是要提交进仓库的文件，于是每次重建都抖动。*
3. **"Why exclude file nodes from God Nodes?"**  
   **“God Nodes 为什么要排除文件节点？”**  
   *Hint: every symbol connects to its file, so a filename acquires the highest degree in any repository and the metric answers "which file has the most symbols" instead of "what does everything flow through".*  
   *提示：每个符号都连向所属文件，于是文件名在任何仓库里都拿到最高度数，指标变成回答“哪个文件符号最多”，而不是“一切从哪里流过”。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can state the four edge-precedence rules and give an example of each.  
      我能说出四条边优先级规则并各举一例。
- [ ] I can explain why ghost merge requires the same `(source_file, label)` and why AST wins.  
      我能解释幽灵合并为何要求相同 `(source_file, label)`，以及为何 AST 胜出。
- [ ] I know which three blocking rules dedup needs, and what each prevents.  
      我知道去重需要的三条阻断规则，以及各自防止什么。
- [ ] I ran the script and saw identical output under reversed input.  
      我运行了脚本，看到倒序输入下输出完全一致。

## 📚 References | 参考资料

1. Graphify Labs — *graphify: `build.py`, `dedup.py`, `_minhash.py`, `cluster.py`, `analyze.py` (Apache-2.0 / MIT)*. <https://github.com/Graphify-Labs/graphify>  
   graphify 的图构建、去重与社区分析实现。
2. Traag, Waltman & van Eck — *From Louvain to Leiden: guaranteeing well-connected communities* (2019). <https://arxiv.org/abs/1810.08473>  
   Leiden 算法原始论文，说明其相对 Louvain 的连通性保证。
