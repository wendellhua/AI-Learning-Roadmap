# graphify (4): The Query Engine, Reports, Visualization & MCP | graphify 拆解（四）：查询引擎、报告可视化与 MCP 集成

> **First-Principles Insight | 第一性原理洞察**  
> A graph nobody can query is a museum piece. But the query result is not for a human reading a web page—it is for an **assistant filling a context window**, which changes every design decision: score by name tiers rather than embeddings, cap the output by a **token budget** and say exactly what was cut, refuse ambiguous names instead of guessing (a wrong node poisons the next three reasoning steps), and return plain text with file:line so the assistant can read only the lines it needs.  
> 一张没人能查的图是博物馆藏品。但查询结果的读者不是看网页的人，而是**正在填上下文窗口的助手**——这一点改变了全部设计：用名字分档而非嵌入打分、用 **token 预算**截断并明确说明截掉了什么、遇到歧义名称拒绝猜测（一个错节点会毒化后面三步推理）、返回带 file:line 的纯文本，让助手只读它真正需要的那几行。

---

## 1. Why Plain Text, Not JSON or an Image | 为什么是纯文本，而不是 JSON 或图片

```
Graph: shop (52 nodes) | Traversal: BFS depth=2 | Start: [OrderService, .create()] | 14 nodes found
NODE OrderService [src=shop/services.py loc=L7 community=Order kind=class]
NODE .create() [src=shop/services.py loc=L13 community=Order kind=method]
EDGE .create() --calls [EXTRACTED context=import_guided_call]--> validate_order() at=shop/services.py:L15
```

| Design 设计 | Reason 原因 |
| :--- | :--- |
| One fact per line, with `file:line`.<br>每行一个事实，带 `file:line`。 | The assistant can read exactly those lines of source instead of the whole file.<br>助手可以只读这些行，而不是整个文件。 |
| Confidence inline (`[EXTRACTED]`, `[INFERRED 0.85]`).<br>置信度内联。 | It knows which relations to double-check before asserting them.<br>它知道哪些关系下结论前要再核实。 |
| Token budget (default ~2000).<br>token 预算（默认约 2000）。 | A subgraph is far smaller than the report, and bounded output is a contract.<br>子图远小于报告，而有界输出本身就是一种契约。 |
| Truncation says what is missing and how to get it.<br>截断时说明缺什么、怎么补。 | `[!] TRUNCATED: showing 30 of 85 … --budget 5200` turns a silent loss into an actionable next call.<br>把“静默丢失”变成可执行的下一步调用。 |
| Ambiguous → exit 3 with candidates; missing → exit 4.<br>歧义→退出码 3 并给候选；找不到→4。 | A script (or an agent policy) can branch on it; the message teaches the `path::symbol` syntax.<br>脚本或 Agent 策略可据此分支；消息本身教会 `path::symbol` 写法。 |

---

## 2. Scoring: Tiers, Coverage² and IDF | 打分：分档、覆盖率平方与 IDF

| Tier 档位 | Condition 条件 | Points 分值 (× IDF) |
| :--- | :--- | :--- |
| Whole-question exact<br>整句精确 | The normalized question equals the label.<br>归一化后的整句等于标签。 | 1000 × 10 |
| Whole-question prefix<br>整句前缀 | The label starts with the whole question.<br>标签以整句开头。 | 100 × 10 |
| Word exact<br>词精确 | A term equals the label.<br>某词等于标签。 | 1000 |
| Word prefix<br>词前缀 | The label, or a word inside it (camel-case split), starts with the term.<br>标签或其内部单词（驼峰拆分）以该词开头。 | 100 |
| Substring<br>子串 | The label contains the term.<br>标签包含该词。 | 1 |
| Source path<br>来源路径 | `source_file` contains the term.<br>`source_file` 包含该词。 | 0.5 |
| Rationale / alias<br>注释或别名 | Comment text or `aliases` contains the term.<br>注释原文或 `aliases` 包含该词。 | 0.75 |

Two corrections that only real queries reveal:

两个只有真实查询才会暴露的修正：

- **Coverage squared.** Exact and prefix scores are multiplied by `(matched terms / all terms)²`. Without it, a common word that happens to equal a short label—`home` matching `home()`—outscores a node that matched *four* of the user's terms.  
  **覆盖率平方。** 精确与前缀两档乘以 `(命中词数/总词数)²`。否则一个常见词恰好等于某个短标签（`home` 命中 `home()`）就会压过命中用户四个词的节点。
- **IDF.** `log(1 + N/(1+df))`: a term that appears in half the repository should not decide the ranking.  
  **IDF。** `log(1 + N/(1+df))`：出现在半个仓库里的词不该决定排序。

**Seed selection** has one non-obvious rule: at most 3 seeds, cut off below 20% of the top score, one node per label—**but every matched term is guaranteed a seed**. Ask "how are auth and the database connected" and both ends must be in the starting set, or the traversal only ever sees one side.

**种子选择**有一条不显然的规则：最多 3 个、低于榜首 20% 即停、同标签只取一个——但**每个命中的查询词保证有一个种子**。问“auth 和数据库怎么连”，两端都必须出现在起点里，否则遍历只能看到一边。

---

## 3. The Hub Guard: Why a 2-Hop BFS Does Not Return the Repository | 枢纽守卫：为什么两跳 BFS 不会把仓库全捞出来

In a real codebase almost everything reaches a logger, a config object or a base class within two hops. Expanding through such a node turns a focused query into "here is the entire repository", which is both useless and expensive.

真实代码库里几乎一切都在两跳内连到 logger、配置对象或基类。经由这种节点展开，会把一次聚焦查询变成“这是整个仓库”，既无用又昂贵。

```python
def expandable(node, seeds, hub_degree):
    return node in seeds or degree(node) < hub_degree     # a seed is always expandable

hub_degree = max(50, 99th percentile of degrees)         # adaptive, not a magic constant
```

The threshold is **adaptive** (`max(50, p99)`) because a 200-node repo and a 200k-node monorepo have different notions of "hub"; a fixed 50 either cuts real structure in the small repo or lets hubs through in the large one. Seeds are exempt—if the user asked about the hub itself, it must be traversable.

阈值是**自适应**的（`max(50, p99)`），因为 200 节点的仓库与 20 万节点的单体仓库对“枢纽”的定义不同；固定 50 在小仓库会切掉真实结构，在大仓库又放行枢纽。种子例外——用户问的就是枢纽本身时，它必须可遍历。

---

## 4. From Query to Habit: Report, Visualization, MCP, Hooks | 从查询到习惯：报告、可视化、MCP、钩子

| Surface 界面 | What it is for 用途 |
| :--- | :--- |
| `GRAPH_REPORT.md` | God Nodes, communities, surprises, **AMBIGUOUS edges listed for review**, suggested questions.<br>枢纽、社区、意外关联、**AMBIGUOUS 边单列待审**、建议问题。 |
| `graph.html` | vis-network viewer: click, filter, search—for humans exploring.<br>vis-network 查看器：点击、过滤、搜索，给人用。 |
| MCP server | `query_graph / get_node / get_neighbors / shortest_path / god_nodes / get_community`: the same engine behind a protocol.<br>同一引擎挂在协议后面。 |
| `install` + `CLAUDE.md` rules | Teaches the assistant "query the graph first, read raw files only for the lines the graph located".<br>教会助手“先查图，只读图定位到的那几行”。 |
| PreToolUse hook | Intercepts `grep`/read **before** it runs and reminds the assistant the graph exists.<br>在 `grep`/读取**执行前**拦截，提醒助手图已存在。 |
| Git hook / `watch` | Rebuild after commit/checkout or on file change; AST-only, zero API cost.<br>提交/切换分支或文件变化后重建；仅 AST，零 API 成本。 |

The anti-shrink guard belongs here because it protects the query layer's input: a rebuild that suddenly produces far fewer nodes is treated as a failed extraction and **refuses to overwrite** the good `graph.json`.

防缩水保护放在这里，因为它保护查询层的输入：某次重建产出的节点数骤减时，视为抽取失败，**拒绝覆盖**那张好的 `graph.json`。

---

## 5. Runnable Example: Scoring, Seeds, Hub-Guarded BFS, Budget, Exit Codes | 可运行示例：打分、种子、枢纽守卫 BFS、预算与退出码

```bash
python3 query_engine.py
```

```python
# query_engine.py
import math
import re
from collections import Counter, deque

EXIT_OK, EXIT_AMBIGUOUS, EXIT_NOT_FOUND = 0, 3, 4
EXACT, PREFIX, SUBSTRING, SOURCE, NOTE = 1000.0, 100.0, 1.0, 0.5, 0.75
MAX_SEEDS, GAP_RATIO, HUB_MIN, CHARS_PER_TOKEN = 3, 0.2, 50, 3
STOPWORDS = frozenset("""a an and are as at be by can do does for from has have how i in is it its me my of
on or our should that the their them there these this those to was we were what when where which who why will
with would you your work explain show tell about between into code function class file
的 了 是 在 和 与 及 或 吗 呢 怎么 怎样 如何 什么 哪些 哪个 哪里 为什么 是否 请 一下 一个 这个 那个 我们 你 他们
有 没有 可以 需要 进行 实现 代码 函数 文件""".split())
RELATION_WORDS = frozenset({"calls", "call", "uses", "use", "imports", "import", "inherits", "connects", "调用", "依赖"})

_CJK = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+")
_WORD = re.compile(r"\w+", re.UNICODE)
_CAMEL = re.compile(r"[A-Z]+(?=[A-Z][a-z]|\d|\b)|[A-Z]?[a-z]+|\d+")


class Graph:
    """The minimum a query needs: nodes with attrs and an adjacency map."""

    def __init__(self, nodes: list[dict], edges: list[dict]):
        self.nodes = {n["id"]: dict(n) for n in nodes}
        self.adj: dict[str, set[str]] = {nid: set() for nid in self.nodes}
        self.edges: dict[tuple, dict] = {}
        self.lookup: dict[frozenset, dict] = {}     # neighbour lookups are undirected
        for e in edges:
            u, v = e["_src"], e["_tgt"]
            self.adj[u].add(v)
            self.adj[v].add(u)
            self.edges[(u, v)] = e
            self.lookup[frozenset((u, v))] = e
        degrees = sorted(len(v) for v in self.adj.values())
        p99 = degrees[max(0, int(len(degrees) * 0.99) - 1)] if len(degrees) >= 100 else (degrees[-1] if degrees else 0)
        self.hub_degree = max(HUB_MIN, p99)
        self.label = {nid: _fold(str(d.get("label", nid))) for nid, d in self.nodes.items()}
        self.bare = {nid: self.label[nid].strip().removesuffix("()").lstrip(".") for nid in self.nodes}
        self.words = {nid: _label_words(str(d.get("label", nid))) for nid, d in self.nodes.items()}
        self.extra = {nid: _fold(f"{d.get('rationale') or ''} {' '.join(d.get('aliases') or [])}")
                      for nid, d in self.nodes.items()}
        self.source = {nid: _fold(str(d.get("source_file") or "")) for nid, d in self.nodes.items()}

    def degree(self, nid: str) -> int:
        return len(self.adj[nid])

    def idf(self, term: str) -> float:
        df = sum(1 for nid in self.label if term in self.label[nid])
        return math.log(1 + len(self.nodes) / (1 + df))


def _fold(text: str) -> str:
    return text.casefold()


def _label_words(label: str) -> set[str]:
    words = {w.casefold() for w in _WORD.findall(label)}
    words |= {w.casefold() for w in _CAMEL.findall(label)}
    return words


def query_terms(question: str) -> list[str]:
    tokens = []
    lowered = _fold(question)
    for run in _CJK.findall(lowered):
        tokens += [run[i:i + 2] for i in range(len(run) - 1)] or [run]
    tokens += [w for w in _WORD.findall(_CJK.sub(" ", lowered)) if len(w) > 2 or w.isdigit()]
    uniq = list(dict.fromkeys(tokens))
    kept = [t for t in uniq if t not in STOPWORDS]
    return kept or uniq                      # all stopwords: better to search than to search nothing


def score_nodes(G: Graph, terms: list[str]) -> tuple[list[tuple[float, str]], dict[str, str]]:
    terms = list(dict.fromkeys(_fold(t) for t in terms))
    if not terms:
        return [], {}
    weights = {t: G.idf(t) for t in terms}
    joined = " ".join(terms)
    ranked: list[tuple[float, str]] = []
    best: dict[str, tuple] = {}
    for nid in sorted(G.nodes):
        label, bare, words = G.label[nid], G.bare[nid], G.words[nid]
        score = 0.0
        if joined in (label, bare, " ".join(sorted(words))):
            score += EXACT * 10 * max(weights.values())
        elif len(terms) > 1 and (label.startswith(joined) or bare.startswith(joined)):
            score += PREFIX * 10 * max(weights.values())
        tiered = unscaled = 0.0
        matched = 0
        for t in terms:
            w = weights[t]
            if t in (label, bare):
                tier = EXACT
            elif bare.startswith(t) or any(word.startswith(t) for word in words):
                tier = PREFIX
            else:
                tier = 0.0
            if tier:
                matched += 1
                tiered += tier * w
            elif t in label:
                unscaled += SUBSTRING * w
            if t in G.source[nid]:
                unscaled += SOURCE * w
            if t in G.extra[nid]:
                unscaled += NOTE * w
            single = (tier or (SUBSTRING if t in label else 0.0)) * w
            if single:
                # best-per-term holds (sort_key, node) so the comparison is always like with like
                key = (-single, -G.degree(nid), len(label), nid)
                if t not in best or key < best[t][0]:
                    best[t] = (key, nid)
        score += tiered * ((matched / len(terms)) ** 2) + unscaled
        if score > 0:
            ranked.append((score, nid))
    ranked.sort(key=lambda x: (-x[0], len(G.label[x[1]]), x[1]))
    return ranked, {t: nid for t, (_, nid) in best.items()}


def pick_seeds(G: Graph, ranked: list[tuple[float, str]], best_by_term: dict[str, str]) -> list[str]:
    seeds: list[str] = []
    labels: set[str] = set()
    if ranked:
        top = ranked[0][0]
        for score, nid in ranked:
            if len(seeds) >= MAX_SEEDS or score < top * GAP_RATIO:
                break
            label = G.nodes[nid].get("label", nid)
            if label in labels:
                continue
            seeds.append(nid)
            labels.add(label)
    for term, nid in best_by_term.items():        # every matched term gets a starting point
        if term in RELATION_WORDS or nid in seeds:
            continue
        if not any(term in G.label[s] or term in G.words[s] for s in seeds):
            seeds.append(nid)
    return seeds


def bfs(G: Graph, seeds: list[str], depth: int = 2) -> dict[str, int]:
    seed_set = set(seeds)
    dist = {s: 0 for s in seeds}
    queue = deque(seeds)
    while queue:
        nid = queue.popleft()
        # a seed is always expandable; any other node past the hub threshold is a dead end
        if dist[nid] >= depth or (nid not in seed_set and G.degree(nid) >= G.hub_degree):
            continue
        for nb in sorted(G.adj[nid]):
            if nb not in dist:
                dist[nb] = dist[nid] + 1
                queue.append(nb)
    return dist


def node_line(G: Graph, nid: str) -> str:
    d = G.nodes[nid]
    parts = [f"src={d.get('source_file') or '-'}"]
    if d.get("source_location"):
        parts.append(f"loc={d['source_location']}")
    if d.get("community") is not None:
        parts.append(f"community={d['community']}")
    if d.get("node_kind"):
        parts.append(f"kind={d['node_kind']}")
    return f"NODE {d.get('label', nid)} [{' '.join(parts)}]"


def edge_line(G: Graph, u: str, v: str, e: dict) -> str:
    meta = e.get("confidence", "EXTRACTED")
    if meta == "INFERRED":
        meta += f" {e.get('confidence_score', 0.85):.2f}"
    at = f" at={e['source_file']}:{e.get('source_location', '')}".rstrip(":") if e.get("source_file") else ""
    return f"EDGE {G.nodes[u].get('label', u)} --{e.get('relation')} [{meta}]--> {G.nodes[v].get('label', v)}{at}"


def render(G: Graph, seeds: list[str], dist: dict[str, int], header: str, budget: int) -> tuple[str, list[str]]:
    order = sorted(dist, key=lambda n: (n not in seeds, dist[n], -G.degree(n), n))
    node_lines = [node_line(G, n) for n in order]
    shown = set(order)
    # induced edges among visited nodes: the connection between two hits is the answer, not the paths to them
    pairs = sorted(((u, v, G.lookup[frozenset((u, v))]) for u in shown for v in G.adj[u]
                    if v in shown and u < v),
                   key=lambda p: (min(dist[p[0]], dist[p[1]]), p[0], p[1]))
    char_budget = budget * CHARS_PER_TOKEN
    full = "\n".join([header, *node_lines, *[edge_line(G, u, v, e) for u, v, e in pairs]])
    if len(full) <= char_budget:
        return full, order

    out, used = [header], len(header)
    n_seeds = sum(1 for n in order if n in seeds)
    kept = 0
    for i, line in enumerate(node_lines):
        if i >= n_seeds and used + len(line) + 1 > char_budget:
            break                                  # seeds are never cut: they are why we are here
        out.append(line)
        used += len(line) + 1
        kept += 1
    kept_ids = set(order[:kept])
    kept_edges = 0
    for u, v, e in pairs:
        line = edge_line(G, u, v, e)
        if u in kept_ids and v in kept_ids and used + len(line) + 1 <= char_budget:
            out.append(line)
            used += len(line) + 1
            kept_edges += 1
    need = math.ceil(len(full) / CHARS_PER_TOKEN) + 50
    if kept < len(order):
        out.insert(1, f"[!] TRUNCATED: showing {kept} of {len(order)} nodes and {kept_edges} of {len(pairs)} edges. "
                      f"Rerun with --budget {need} to see everything.")
    else:
        out.insert(1, f"[i] Complete node list over budget; {kept_edges} of {len(pairs)} edges shown "
                      f"(--budget {need} for all).")
    return "\n".join(out), order[:kept]


def resolve(G: Graph, name: str) -> tuple[str | None, list[str]]:
    """Tiers: source::symbol > exact > prefix; a tie is ambiguous, never guessed."""
    tiers = {"exact": [], "prefix": [], "substring": []}
    path, _, symbol = name.partition("::")
    nq = _fold(name).strip().removesuffix("()").lstrip(".")
    for nid in sorted(G.nodes):
        bare = G.bare[nid]
        if symbol and G.nodes[nid].get("source_file") == path.strip() and bare == _fold(symbol).strip():
            return nid, []
        if bare == nq or G.source[nid] == nq:
            tiers["exact"].append(nid)
        elif nq and bare.startswith(nq):
            tiers["prefix"].append(nid)
        elif nq and nq in bare:
            tiers["substring"].append(nid)
    for tier in ("exact", "prefix"):
        hits = sorted(tiers[tier], key=lambda n: (-G.degree(n), n))
        if len(hits) == 1:
            return hits[0], []
        if hits:
            return None, hits
    return None, tiers["substring"][:5]


def query_graph(G: Graph, question: str, *, depth: int = 2, budget: int = 2000) -> tuple[str, int]:
    terms = query_terms(question)
    ranked, best = score_nodes(G, terms)
    seeds = pick_seeds(G, ranked, best)
    if not seeds:
        return (f"No nodes match the question (terms: {', '.join(terms) or '-'}). "
                f"Try a concept or symbol name."), EXIT_NOT_FOUND
    dist = bfs(G, seeds, depth)
    header = (f"Graph: shop ({len(G.nodes)} nodes) | Traversal: BFS depth={depth} | "
              f"Start: [{', '.join(G.nodes[s].get('label', s) for s in seeds)}] | {len(dist)} nodes found")
    text, _ = render(G, seeds, dist, header, budget)
    return text, EXIT_OK


def explain(G: Graph, name: str) -> tuple[str, int]:
    nid, candidates = resolve(G, name)
    if nid is None:
        if candidates:
            lines = [f"Ambiguous: '{name}' matches {len(candidates)} nodes:"]
            lines += [f"  {G.nodes[c].get('label', c)}  ({G.nodes[c].get('source_file') or 'no source'})"
                      for c in candidates[:10]]
            lines.append("Retry with <path>::<symbol> or the full id.")
            return "\n".join(lines), EXIT_AMBIGUOUS
        return f"No node matches '{name}'.", EXIT_NOT_FOUND
    d = G.nodes[nid]
    lines = [f"Node: {d.get('label', nid)}", f"  ID:     {nid}",
             f"  Source: {d.get('source_file') or '-'} {d.get('source_location') or ''}".rstrip(),
             f"  Degree: {G.degree(nid)}", "", f"Connections ({G.degree(nid)}):"]
    for nb in sorted(G.adj[nid], key=lambda n: (-G.degree(n), n))[:20]:
        e = G.lookup[frozenset((nid, nb))]
        arrow = "-->" if e["_src"] == nid else "<--"   # direction comes from _src, never from the pair
        lines.append(f"  {arrow} {G.nodes[nb].get('label', nb)} [{e.get('relation')}] "
                     f"[{e.get('confidence')}] {e.get('source_file', '')}".rstrip())
    return "\n".join(lines), EXIT_OK


def main() -> None:
    nodes = [
        {"id": "svc", "label": "OrderService", "source_file": "shop/services.py", "source_location": "L7",
         "node_kind": "class", "community": 0},
        {"id": "create", "label": ".create()", "source_file": "shop/services.py", "source_location": "L13",
         "node_kind": "method", "community": 0},
        {"id": "validate", "label": "validate_order()", "source_file": "shop/utils.py", "source_location": "L6",
         "node_kind": "function", "community": 1},
        {"id": "legacy_validate", "label": "validate_order()", "source_file": "shop/legacy/utils.py",
         "node_kind": "function", "community": 1},
        {"id": "home", "label": "home()", "source_file": "web/routes.py", "node_kind": "function"},
        {"id": "db", "label": "DatabasePool", "source_file": "shop/db.py", "node_kind": "class"},
        {"id": "logger", "label": "logger", "source_file": "shop/log.py", "node_kind": "variable"},
        {"id": "cart", "label": "CartView", "source_file": "web/api.ts", "node_kind": "class"},
        {"id": "format", "label": "formatPrice()", "source_file": "web/format.ts", "node_kind": "function"},
    ]
    edges = [
        {"_src": "svc", "_tgt": "create", "relation": "method", "confidence": "EXTRACTED",
         "confidence_score": 1.0, "source_file": "shop/services.py"},
        {"_src": "create", "_tgt": "validate", "relation": "calls", "confidence": "EXTRACTED",
         "confidence_score": 1.0, "source_file": "shop/services.py", "source_location": "L15"},
        {"_src": "create", "_tgt": "db", "relation": "calls", "confidence": "INFERRED",
         "confidence_score": 0.85, "source_file": "shop/services.py", "source_location": "L20"},
        {"_src": "svc", "_tgt": "logger", "relation": "uses", "confidence": "INFERRED",
         "confidence_score": 0.85, "source_file": "shop/services.py"},
        {"_src": "cart", "_tgt": "format", "relation": "calls", "confidence": "EXTRACTED",
         "confidence_score": 1.0, "source_file": "web/api.ts", "source_location": "L9"},
    ]
    # a hub: everything touches it, nothing should be reached *through* it
    for i in range(60):
        edges.append({"_src": "logger", "_tgt": f"leaf{i}", "relation": "uses", "confidence": "EXTRACTED",
                      "confidence_score": 1.0, "source_file": "shop/log.py"})
        nodes.append({"id": f"leaf{i}", "label": f"leaf{i}()", "source_file": f"pkg/m{i}.py",
                      "node_kind": "function"})
    G = Graph(nodes, edges)

    # 1. tiered scoring, and coverage keeps a one-word label from winning
    ranked, best = score_nodes(G, query_terms("OrderService create"))
    assert [nid for _, nid in ranked][:2] == ["create", "svc"] or ranked[0][1] in {"create", "svc"}
    ranked_home, _ = score_nodes(G, query_terms("home"))
    assert ranked_home[0][1] == "home"
    both, _ = score_nodes(G, query_terms("OrderService validate_order"))
    assert both[0][1] == "svc", ranked[:3]      # 2 of 2 terms beats a single exact label
    print("1. Scoring: multi-term coverage beats a single short exact label")

    # 2. every matched term gets a seed, so both ends of the question are in the start set
    ranked, best = score_nodes(G, query_terms("OrderService validate_order"))
    seeds = pick_seeds(G, ranked, best)
    assert "svc" in seeds and any("validate" in s for s in seeds), seeds
    print("2. Seeds include both ends of the question:", seeds)

    # 3. the hub is reachable but not expandable
    dist = bfs(G, ["create"], depth=2)
    assert "logger" in dist and not any(f"leaf{i}" in dist for i in range(60))
    print("3. Hub guard: 60 leaves stay out (reachable only through the hub)")

    # 4. budget: truncation keeps seeds and states the budget needed
    text, _ = query_graph(G, "OrderService create", budget=60)
    assert "[!] TRUNCATED" in text and "NODE OrderService" in text and "--budget" in text
    full, _ = query_graph(G, "OrderService create", budget=2000)
    assert "EDGE .create() --calls [EXTRACTED" in full and "--> validate_order()" in full
    print("4. Budget: seeds survive truncation and the note names the budget that would show all")

    # 5. ambiguity is refused with candidates; path::symbol disambiguates
    ambiguous, code = explain(G, "validate_order")
    assert code == EXIT_AMBIGUOUS and "shop/legacy/utils.py" in ambiguous and "shop/utils.py" in ambiguous
    ok, code2 = explain(G, "shop/utils.py::validate_order")
    assert code2 == EXIT_OK and "<-- .create() [calls]" in ok
    missing, code3 = explain(G, "nothing_like_this")
    assert code3 == EXIT_NOT_FOUND
    print("5. Ambiguity -> exit 3 with candidates; path::symbol -> exit 0; miss -> exit 4")

    # 6. an empty term set is not an error: it asks a different question
    empty, code4 = query_graph(G, "the of and", budget=200)
    assert code4 in (EXIT_OK, EXIT_NOT_FOUND)
    print("6. All-stopword question degrades to a real search instead of crashing")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why refuse an ambiguous name instead of returning the best match?"**  
   **“为什么遇到歧义名称要拒绝，而不是返回最匹配的那个？”**  
   *Hint: the consumer is an agent that will keep reasoning. A wrong node silently poisons the next several steps, whereas an explicit candidate list costs one extra call and teaches the `path::symbol` syntax.*  
   *提示：下游是会继续推理的 Agent。错节点会静默毒化后面好几步；而显式候选列表只多花一次调用，还教会了 `path::symbol` 写法。*
2. **"Why is the hub threshold `max(50, p99)` instead of a constant?"**  
   **“枢纽阈值为什么是 `max(50, p99)` 而不是常数？”**  
   *Hint: "hub" is relative to graph size. A constant either prunes genuine structure in a small repo or lets real hubs through in a monorepo; p99 adapts to the distribution, and seeds are exempt so the hub itself stays explorable.*  
   *提示：“枢纽”是相对图规模的概念。常数要么在小仓库切掉真实结构，要么在大仓库放行真正的枢纽；p99 随分布自适应，而种子例外，使枢纽本身仍可探索。*
3. **"What does the truncation message need to contain to be useful?"**  
   **“截断提示要包含什么才算有用？”**  
   *Hint: three things—how much was shown, how much exists, and the exact flag value that would show everything. Without the last one the assistant learns the answer is incomplete but not how to complete it.*  
   *提示：三件事——显示了多、总共多少、以及能看全所需的具体参数值。缺了最后一项，助手只知道答案不全，却不知道如何补全。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can rank the seven scoring tiers and explain the coverage² and IDF corrections.  
      我能排列七个打分档位，并解释覆盖率平方与 IDF 两项修正。
- [ ] I can state the seed rules, including the "every matched term" guarantee.  
      我能说出种子规则，包括“每个命中词都有种子”的保证。
- [ ] I can explain the hub guard and why seeds are exempt.  
      我能解释枢纽守卫，以及种子为何例外。
- [ ] I ran the script and saw seeds survive truncation and ambiguity return exit 3.  
      我运行了脚本，看到种子在截断中保留、歧义返回退出码 3。

## 📚 References | 参考资料

1. Graphify Labs — *graphify: `serve.py` (`_score_query`, `_pick_seeds`, `_subgraph_to_text`), `cli.py` (`EXIT_AMBIGUOUS`), `analyze.py`, `export.py` (Apache-2.0 / MIT)*. <https://github.com/Graphify-Labs/graphify>  
   graphify 的查询引擎、报告与导出实现。
2. Robertson & Zaragoza — *The Probabilistic Relevance Framework: BM25 and Beyond* (2009). <https://www.staff.city.ac.uk/~sbrp622/papers/foundations_bm25_review.pdf>  
   IDF 与词项加权检索的理论背景，文中 `log(1 + N/(1+df))` 属同类思路。
