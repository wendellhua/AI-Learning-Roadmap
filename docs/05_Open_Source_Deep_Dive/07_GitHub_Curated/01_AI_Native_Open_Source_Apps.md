# GitHub Curated (1): AI-Native Open-Source Applications | GitHub 精选巡礼（一）：高价值 AI 原生开源应用精读

> **First-Principles Insight | 第一性原理洞察**  
> A chat box is not a product. The seven projects in this chapter earn their stars because each one replaces an open-ended prompt with a **domain-shaped architecture**: `Scira` turns search into a tool-routed citation pipeline, `NoteGen` separates messy capture from structured writing with a local-first Tauri kernel, `MetaGPT` encodes `Code = SOP(Team)` over a typed publish-subscribe pool, `ByteBot` pairs fast deterministic selectors with self-healing semantic intent, `Folo` + `RSSHub` replace algorithmic feeds with programmable information pipelines, `aella-data-explorer` maps 100M papers into a queryable 3D embedding space, and `OpenNana` structures multimodal prompt engineering into reusable visual grammar.  
> 聊天框不是产品。本章精读的 7 个开源项目之所以能沉淀真实用户，是因为它们都用**领域化的工程架构**替代了漫无目的的自由对话：`Scira` 把搜索变成工具路由与引用对齐流水线，`NoteGen` 用 Tauri 本地优先内核把“碎片记录”与“结构化写作”解耦，`MetaGPT` 在类型化发布-订阅消息池上编码 `Code = SOP(Team)`，`ByteBot` 将确定性选择器与语义自愈结合，`Folo` + `RSSHub` 用可编程信息流取代算法投喂，`aella-data-explorer` 将上亿篇论文映射为可检索的 3D 向量语义地图，`OpenNana` 则把多模态提示词拆解为可复用的视觉语法。

---

## 1. Seven AI-Native Archetypes at a Glance | 七大 AI 原生应用架构母型总览

| Project 项目 | Archetype 架构母型 | Core Stack 核心技术栈 | Key Architectural Takeaway 最值得借鉴的工程设计 |
| :--- | :--- | :--- | :--- |
| **`zaidmukaddam/scira`** | AI Search Engine<br>AI 搜索引擎 | Next.js + Vercel AI SDK + Exa/Tavily + Drizzle + Redis | **Intent-routed search tools + grounded inline citations**: the model never answers freshness questions from weights alone.<br>**意图路由搜索工具 + 内联引用对齐**：时效性问题绝不靠模型权重硬答。 |
| **`codexu/note-gen`** | Local-First AI Note App<br>本地优先双流笔记 | Tauri (Rust) + Next.js + Local Markdown + Git Sync + Ollama/OpenAI | **Dual-stream UX (Record vs. Write)**: decouple low-friction fragment capture from AI-organized long-form Markdown.<br>**“记录流 / 写作流”双流解耦**：把零摩擦碎片收集与 AI 结构化长文整理彻底分开。 |
| **`geekan/MetaGPT`** | SOP Multi-Agent Team<br>SOP 多智能体软件公司 | Python + Typed `Message` Pub/Sub + Role/Action SOP + `DataInterpreter` | **`Code = SOP(Team)`**: roles communicate through structured artifacts (`PRD` → `Design` → `Tasks` → `Code`), not free-form chat.<br>**`Code = SOP(Team)`**：角色间通过结构化产物订阅传递，而非自由闲聊。 |
| **`bytebot-ai/bytebot`** | Self-Healing Browser Agent<br>自愈式浏览器自动化 | Node.js / Playwright + LLM DOM/Vision Planner + Schema Extractor | **Hybrid selector strategy**: keep deterministic CSS/ID selectors on hot paths; fall back to LLM semantic intent only when selectors break.<br>**混合选择器策略**：高频稳定路径用原生选择器，仅在改版失效时回退到 LLM 语义定位并缓存新选择器。 |
| **`RSSNext/Folo`** | Programmable Info Hub<br>下一代可编程信息中枢 | React + Electron/Web + OPML + `RSSHub` + AI Summary | **Anti-algorithmic pipeline**: unify heterogeneous sources via `RSSHub`, triage by priority views, and run AI summarization on demand.<br>**反算法信息流**：用 `RSSHub` 统一异构信源，按优先级分流并按需执行 AI 摘要。 |
| **`context-labs/aella-data-explorer`** | Embedding Atlas Explorer<br>大规模论文向量语义地图 | React + Three.js/WebGL (LOD) + Cloudflare Workers + SQLite + LAION Embeddings | **Structured abstract extraction + 3D spatial clustering**: surface cross-disciplinary neighbors that share math/methods but use different keywords.<br>**结构化摘要抽取 + 3D 空间聚类**：发现“用词不同但方法同构”的跨学科邻近文献。 |
| **`opennana` Prompt Gallery** | Multimodal Prompt Grammar<br>多模态提示词结构化图谱 | Structured Prompt Templates (`Subject + Medium + Lighting + Camera + Style`) | **Parameterized visual grammar**: decompose magic prompts into orthogonal slots so styles transfer cleanly across subjects.<br>**参数化视觉语法**：把提示词拆成正交槽位，使风格与主体可独立替换。 |

---

## 2. Deep Dive 1 — `Scira`: Tool-Routed Search & Citation Grounding | 深度拆解一：`Scira` 搜索路由与引用对齐

```mermaid
graph LR
    Q["User Query 用户提问"] --> R["Intent Router 意图路由"]
    R -->|"web / academic / reddit / youtube"| T["Search Tools (Exa / Tavily)"]
    R -->|"math / data"| C["Code Interpreter 沙箱"]
    T --> D["Dedup & Rank Passages<br/>去重与片段编号 [1]..[k]"]
    C --> D
    D --> L["Streamed Answer + Verified [i] Citations<br/>流式回答 + 引用校验"]
```

Why do naive "search + LLM" wrappers hallucinate links or cite the wrong source? `Scira` solves three concrete problems:

为什么朴素的“搜索 + 大模型”套壳应用经常编造链接或张冠李戴？`Scira` 解决了三个具体工程问题：

1. **Vertical search tools instead of one generic query.** Academic questions hit semantic paper search (`Exa`), community opinions hit Reddit, and numerical tasks hit a code sandbox—each tool returns structured `{url, title, snippet, published_at}` records.  
   **垂直搜索工具而非单一通用搜索。** 学术问题走语义论文检索（`Exa`），社区观点走 Reddit，数值计算走代码沙箱——每个工具都返回结构化的 `{url, title, snippet, published_at}` 记录。
2. **URL canonicalization & passage numbering before the LLM sees anything.** Duplicate URLs across sub-queries are merged, and every surviving passage gets a stable `[1]…[k]` index.  
   **在送入大模型前完成 URL 归一化与片段编号。** 跨子查询的重复 URL 先合并，每个保留片段分配稳定的 `[1]…[k]` 编号。
3. **Citation verification on the output.** Any `[i]` emitted by the model that is out of range `1..k` is stripped or flagged, and uncited passages are separated from grounded sources.  
   **输出端引用校验。** 模型输出的 `[i]` 若越界 `1..k` 会被剥离或告警，已引用来源与未引用候选严格区分。

---

## 3. Deep Dive 2 — `NoteGen` & `Folo`: Local-First Dual-Stream Knowledge Loop | 深度拆解二：`NoteGen` 与 `Folo` 本地优先双流知识闭环

Most note tools fail because **capturing** and **writing** want opposite interfaces: capturing needs a zero-friction chat stream (screenshots, links, fleeting thoughts), while writing needs a clean document tree.

绝大多数笔记软件之所以沦为“收藏夹吃灰”，是因为**收集**与**写作**需要截然相反的界面：收集需要像发消息一样零摩擦（随手丢截图、链接、闪念），而写作需要干净的结构化文档树。

```mermaid
graph LR
    F["Folo + RSSHub<br/>Must-Read / Tech / Later"] -->|"clip high-signal items<br/>摘录高信噪比条目"| S["NoteGen: Record Stream<br/>右侧碎片记录堆栈"]
    U["Quick Capture 快捷键闪念<br/>text · screenshot · link"] --> S
    S -->|"AI Organize (cluster + outline)<br/>AI 聚类与大纲组装"| W["NoteGen: Writing Stream<br/>左侧本地 Markdown 文档"]
    W -->|"Git Sync + Local Vector Index<br/>Git 同步 + 本地向量索引"| K["Queryable Personal KB<br/>可对话个人知识底座"]
```

- **Why `Tauri` (Rust) matters for `NoteGen`:** A capture tool must open in milliseconds and sit in the tray without eating 800 MB of RAM. Using the OS native WebView keeps the installer around ~20 MB and stores plain `.md` files on disk so Git remains the source of truth.  
  **为什么 `NoteGen` 选 `Tauri`（Rust）：** 随手记工具必须毫秒级唤起、常驻托盘且不占数百 MB 内存。复用系统原生 WebView 让安装包保持在约 20 MB，数据直接落盘为纯 `.md` 文件，由 Git 充当唯一事实源。
- **How `Folo` + `NoteGen` form a complete pipeline:** Use `Folo` (backed by `RSSHub`) as the **inbound filter** (grouped by *Must Read / Tech / Read Later*, navigated via `j`/`k`/`m` shortcuts), send only actionable fragments into `NoteGen`'s **Record stream**, and let the LLM synthesize them into the **Writing stream** once a topic reaches critical mass.  
  **`Folo` + `NoteGen` 如何构成完整闭环：** 用 `Folo`（配合 `RSSHub`）作为**输入过滤器**（按*必读 / 行业 / 稍后读*分组，用 `j`/`k`/`m` 快捷键快速分流），只把高价值碎片送入 `NoteGen` 的**记录流**，待同一主题积累够多时再由 AI 聚合成左侧**写作流**中的结构化文章。

---

## 4. Deep Dive 3 — `MetaGPT` vs. `ByteBot`: SOP Pub/Sub & Self-Healing Execution | 深度拆解三：`MetaGPT` 与 `ByteBot` 的 SOP 消息池及自愈执行

### 4.1 `MetaGPT`: Why `Code = SOP(Team)` Stops Multi-Agent Chatter | 为什么 `Code = SOP(Team)` 能终结多智能体无效空转

Early multi-agent frameworks let agents talk to each other in natural language loops until they drifted or blew the token budget. `MetaGPT` replaces point-to-point chat with two constraints:

早期多智能体框架让角色之间用自然语言来回对话，极易跑偏或烧光 Token。`MetaGPT` 用两条硬约束替代了点对点闲聊：

| Mechanism 机制 | How `MetaGPT` enforces it 实现方式 | Why it prevents drift 为什么能防跑偏 |
| :--- | :--- | :--- |
| **Typed Artifact Hand-off**<br>**结构化产物交接** | `ProductManager` emits a `PRD` schema; `Architect` emits `SystemDesign`; `Engineer` emits code files.<br>产品经理输出结构化 `PRD`，架构师输出 `SystemDesign`，工程师输出代码文件。 | Downstream roles consume a checked schema, not a vague conversation transcript.<br>下游角色消费的是经过校验的结构化契约，而不是冗长模糊的聊天记录。 |
| **Shared Message Pool (`watch` / `publish`)**<br>**共享消息池（订阅/发布）** | Every `Role` declares `_watch([CauseByAction])` and publishes its output to the environment pool.<br>每个 `Role` 声明 `_watch([上游动作])`，并将产出发布到环境消息池。 | Decouples topology: adding a `QAEngineer` only requires watching `WriteCode`, without rewiring the `Engineer`.<br>解耦拓扑：新增“测试工程师”只需订阅 `WriteCode`，无需修改“开发工程师”代码。 |

### 4.2 `ByteBot`: Hybrid Selectors & Cached Self-Healing | 混合选择器与缓存式自愈

Calling a vision/DOM LLM on every click is 50× slower and 100× more expensive than Playwright's native `page.locator()`. Production browser agents use `ByteBot` in a **two-tier cache loop**:

如果每次点击都调大模型看 DOM，延迟会慢 50 倍、成本高 100 倍。生产级浏览器自动化采用**双层缓存自愈回路**：

1. **Fast path (0 tokens):** Try the pinned deterministic selector (`[data-testid="submit"]` or cached CSS path).  
   **快速路径（0 Token）：** 优先执行固定的确定性选择器（`[data-testid="submit"]` 或已缓存的 CSS 路径）。
2. **Self-healing fallback (LLM):** Only when the selector fails (UI redesign), pass the pruned DOM tree + natural-language intent (`"Click the primary Sign Up button"`) to the LLM, verify the post-action assertion, and **write the newly discovered selector back to the cache**.  
   **自愈回退路径（LLM）：** 仅当选择器因改版失效时，才将裁剪后的 DOM 树与自然语言意图交给大模型定位，校验动作后置断言通过后，**把新选择器写回缓存**，使后续 9,999 次回归恢复零 Token 运行。

---

## 5. Deep Dive 4 — `aella-data-explorer` & `OpenNana`: Spatial Embeddings & Prompt Grammar | 深度拆解四：向量语义地图与参数化提示词语法

- **`aella-data-explorer` (Structured Abstracts → 3D Embedding Map):** Raw papers are noisy; embedding full text mixes boilerplate with contribution. The pipeline first uses an LLM to extract a **structured abstract** (`Problem`, `Methodology`, `Results`, `Conclusion`), embeds that canonical summary into a 2D/3D manifold rendered with WebGL **Level-of-Detail (LOD)**, and stores metadata in local **SQLite** for instant filtering.  
  **`aella-data-explorer`（结构化摘要 → 3D 向量地图）：** 论文全文噪声极大，直接做 Embedding 会把套话与核心贡献混在一起。该方案先用 LLM 抽取**结构化摘要**（问题、方法、结果、结论），再将规范化摘要投影到支持 **LOD 分级渲染**的 3D 空间，并用本地 **SQLite** 承载毫秒级条件过滤。
- **`OpenNana` (Orthogonal Prompt Slots):** Instead of treating prompts as magic spells, decompose every generation request into five orthogonal slots: `Subject` + `Medium/Material` + `Lighting` + `Camera/Composition` + `Style/Renderer`. Changing the product (`Subject`) while locking the other four slots guarantees visual consistency across a whole campaign.  
  **`OpenNana`（正交提示词槽位）：** 不把提示词当咒语，而是拆解为五个正交槽位：`主体` + `材质/媒介` + `光影` + `镜头/构图` + `风格/渲染器`。锁死后四个槽位、只替换“主体”，即可保证整套视觉资产风格严格一致。

---

## 6. Runnable Example: Four Core Mechanisms in Pure Python | 可运行示例：纯 Python 实现四大核心机制

The script below (`ai_native_app_patterns.py`) implements and verifies the four most reusable engineering patterns from these seven apps—using only the Python standard library:

下面的脚本（`ai_native_app_patterns.py`）仅用 Python 标准库实现并验证这 7 个项目中最值得复用的四个工程模式：

1. **`Scira` citation-grounded search synthesizer** (URL deduplication + `[i]` citation range & grounding check);  
   **`Scira` 引用对齐合成器**（URL 归一化去重 + `[i]` 引用越界与落地校验）；
2. **`MetaGPT` typed SOP message bus** (`watch` / `publish` driven role execution until quiescence);  
   **`MetaGPT` 类型化 SOP 消息总线**（基于 `watch` / `publish` 驱动角色流水线直至收敛）；
3. **`ByteBot` self-healing selector cache** (0-token fast path → LLM semantic fallback on UI change → cache update);  
   **`ByteBot` 自愈选择器缓存**（零 Token 快路径 → 改版失效时语义回退 → 自动更新缓存）；
4. **`NoteGen` fragment-to-outline organizer** (clustering time-ordered fragments into structured Markdown sections).  
   **`NoteGen` 碎片转大纲整理器**（将时间轴碎片按主题聚类并组装为结构化 Markdown）。

```bash
python3 ai_native_app_patterns.py
```

```python
# ai_native_app_patterns.py
import re
from collections import defaultdict
from dataclasses import dataclass, field


# ---------------- 1. Scira: URL dedup + citation grounding ----------------
@dataclass
class Passage:
    url: str
    title: str
    snippet: str


def canonical_url(url: str) -> str:
    return re.sub(r"[#?].*$", "", url.strip().rstrip("/")).lower()


def build_citation_context(passages: list[Passage]) -> list[tuple[int, Passage]]:
    """Deduplicate by canonical URL and assign 1-based [i] indices."""
    seen: set[str] = set()
    indexed: list[tuple[int, Passage]] = []
    for p in passages:
        key = canonical_url(p.url)
        if key in seen:
            continue
        seen.add(key)
        indexed.append((len(indexed) + 1, p))
    return indexed


def verify_citations(answer: str, max_index: int) -> tuple[str, list[int], list[int]]:
    """Strip out-of-range [i] citations; return (clean_answer, valid_used, invalid_removed)."""
    valid: list[int] = []
    invalid: list[int] = []

    def check(match: re.Match) -> str:
        idx = int(match.group(1))
        if 1 <= idx <= max_index:
            if idx not in valid:
                valid.append(idx)
            return match.group(0)
        invalid.append(idx)
        return ""

    cleaned = re.sub(r"\[(\d+)\]", check, answer)
    return re.sub(r" +", " ", cleaned).strip(), valid, invalid


# ---------------- 2. MetaGPT: SOP Pub/Sub message pool ----------------
@dataclass(frozen=True)
class Artifact:
    cause_by: str
    author: str
    payload: dict


class SopEnvironment:
    """Roles subscribe to upstream action types; no point-to-point chatter."""

    def __init__(self):
        self.pool: list[Artifact] = []
        self.roles: list[ tuple[str, set[str], callable] ] = []

    def register_role(self, name: str, watches: set[str], action_fn: callable) -> None:
        self.roles.append((name, watches, action_fn))

    def publish(self, artifact: Artifact) -> None:
        self.pool.append(artifact)

    def run_to_completion(self, max_rounds: int = 10) -> list[Artifact]:
        processed: set[tuple[str, int]] = set()
        for _ in range(max_rounds):
            progressed = False
            for idx, msg in enumerate(list(self.pool)):
                for role_name, watches, action_fn in self.roles:
                    if msg.cause_by in watches and (role_name, idx) not in processed:
                        processed.add((role_name, idx))
                        out = action_fn(msg)
                        if out is not None:
                            self.publish(out)
                            progressed = True
            if not progressed:
                break
        return self.pool


# ---------------- 3. ByteBot: hybrid selector with cached self-healing ----------------
class SelfHealingBrowser:
    def __init__(self, dom: dict[str, dict]):
        self.dom = dom                         # selector -> {"text": ..., "role": ...}
        self.selector_cache: dict[str, str] = {}
        self.llm_calls = 0

    def act(self, intent_key: str, intent_text: str) -> str:
        cached = self.selector_cache.get(intent_key)
        if cached and cached in self.dom:      # fast path: 0 LLM calls
            return cached
        # fallback: "LLM" inspects DOM semantics and heals the broken selector
        self.llm_calls += 1
        tokens = set(re.findall(r"\w+", intent_text.lower()))
        best_sel = max(
            self.dom.items(),
            key=lambda kv: len(tokens & set(re.findall(r"\w+", f"{kv[1]['text']} {kv[1]['role']}".lower()))),
        )[0]
        self.selector_cache[intent_key] = best_sel
        return best_sel


# ---------------- 4. NoteGen: fragment stream -> structured Markdown ----------------
def organize_fragments(fragments: list[dict]) -> str:
    """Group chat-like capture fragments by tag into a clean Markdown document."""
    by_topic: dict[str, list[str]] = defaultdict(list)
    for f in sorted(fragments, key=lambda x: x["ts"]):
        by_topic[f["topic"]].append(f["text"].strip())
    sections = ["# Synthesized Note"]
    for topic in sorted(by_topic):
        sections.append(f"\n## {topic}")
        sections.extend(f"- {item}" for item in by_topic[topic])
    return "\n".join(sections)


def main() -> None:
    # 1. Scira citation check: duplicate URLs merged, hallucinated [9] stripped
    raw_passages = [
        Passage("https://exa.ai/blog/search?utm=1", "Exa Neural Search", "Neural search indexes meaning."),
        Passage("https://exa.ai/blog/search#top", "Exa Duplicate", "Same page with anchor."),
        Passage("https://tauri.app/v2", "Tauri v2", "OS native webview keeps bundles ~20MB."),
    ]
    indexed = build_citation_context(raw_passages)
    assert len(indexed) == 2
    cleaned, used, removed = verify_citations("Exa indexes meaning [1], Tauri is tiny [2], fake [9].", len(indexed))
    assert used == [1, 2] and removed == [9] and "[9]" not in cleaned
    print("1. Scira grounding: 3 raw URLs -> 2 canonical sources; valid=[1, 2], stripped hallucinated=[9]")

    # 2. MetaGPT SOP bus: UserRequirement -> PRD -> Design -> Code
    env = SopEnvironment()
    env.register_role("PM", {"UserRequirement"}, lambda m: Artifact(
        "WritePRD", "Alice(PM)", {"stories": [f"Story for {m.payload['idea']}"]}))
    env.register_role("Architect", {"WritePRD"}, lambda m: Artifact(
        "WriteDesign", "Bob(Arch)", {"api": "/api/game", "from_stories": len(m.payload["stories"])}))
    env.register_role("Engineer", {"WriteDesign"}, lambda m: Artifact(
        "WriteCode", "Alex(Eng)", {"files": ["main.py"], "endpoint": m.payload["api"]}))
    env.publish(Artifact("UserRequirement", "Human", {"idea": "2048 CLI"}))
    history = env.run_to_completion()
    assert [a.cause_by for a in history] == ["UserRequirement", "WritePRD", "WriteDesign", "WriteCode"]
    print("2. MetaGPT SOP pipeline:", " -> ".join(f"{a.author}:{a.cause_by}" for a in history))

    # 3. ByteBot self-healing: 1 LLM call on first discovery, 0 on warm runs, 1 after UI redesign
    dom_v1 = {"#btn-signup": {"text": "Sign Up Now", "role": "button"}, "#nav": {"text": "Home", "role": "link"}}
    bot = SelfHealingBrowser(dom_v1)
    assert bot.act("signup", "Click the Sign Up button") == "#btn-signup" and bot.llm_calls == 1
    for _ in range(100):
        assert bot.act("signup", "Click the Sign Up button") == "#btn-signup"
    assert bot.llm_calls == 1                              # 100 warm runs cost 0 LLM calls
    bot.dom = {"[data-cta='register-btn']": {"text": "Sign Up Free", "role": "button"}}   # UI redesigned!
    assert bot.act("signup", "Click the Sign Up button") == "[data-cta='register-btn']" and bot.llm_calls == 2
    assert bot.act("signup", "Click the Sign Up button") == "[data-cta='register-btn']" and bot.llm_calls == 2
    print("3. ByteBot self-healing: 102 runs across a UI redesign used only", bot.llm_calls, "LLM calls")

    # 4. NoteGen dual-stream synthesis
    frags = [
        {"ts": 2, "topic": "Architecture", "text": "Use Tauri native webview instead of bundled Chromium."},
        {"ts": 1, "topic": "Workflow", "text": "Capture fragments in Record stream first."},
        {"ts": 3, "topic": "Architecture", "text": "Store plain Markdown files and sync via Git."},
    ]
    md = organize_fragments(frags)
    assert "## Architecture\n- Use Tauri" in md and md.endswith("Capture fragments in Record stream first.")
    print("4. NoteGen synthesis: ordered", len(frags), "fragments into", md.count("## "), "Markdown sections")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"In a `MetaGPT`-style multi-agent system, why use a publish-subscribe message pool with typed artifacts instead of letting agents converse directly?"**  
   **“在 `MetaGPT` 式的多智能体系统里，为什么要用带类型化产物的发布-订阅消息池，而不是让智能体直接自由对话？”**  
   *Hint: natural-language back-and-forth compounds hallucination and scales token cost quadratically with turn count. Encoding `Code = SOP(Team)` forces each role to emit a validated schema (`PRD`, `Design`, `Code`) and lets new roles subscribe by action type (`_watch`) without changing upstream agents.*  
   *提示：自然语言来回对话会逐轮放大幻觉，且 Token 消耗随轮次呈二次方膨胀。把 `Code = SOP(Team)` 编码为结构化产物契约（`PRD`、`Design`、`Code`）并配合按动作类型订阅（`_watch`），既能阻断跑偏，又能零侵入地挂载下游新角色。*
2. **"Why shouldn't a browser agent like `ByteBot` use an LLM for every single click in CI/CD?"**  
   **“为什么像 `ByteBot` 这样的浏览器 Agent 在 CI/CD 中不能每次点击都调用大模型？”**  
   *Hint: latency (seconds vs. milliseconds), cost (10,000 regression runs), and non-determinism. The production pattern is a two-tier cache: run native Playwright selectors on the hot path, invoke the LLM only when a selector breaks after a UI change, verify the post-condition assertion, and persist the healed selector.*  
   *提示：延迟（秒级 vs 毫秒级）、成本（万次回归测试）与非确定性。工业界落地采用双层缓存：热路径跑原生 Playwright 选择器，仅在网页改版导致选择器失效时调用大模型自愈，校验断言通过后把新选择器写回缓存。*
3. **"What architectural problem does `NoteGen`'s Record-vs-Write split solve compared to a traditional folder-based editor?"**  
   **“相比传统‘文件夹+文档’编辑器，`NoteGen` 的‘记录流 / 写作流’双流拆分解决了什么架构问题？”**  
   *Hint: cognitive and structural impedance mismatch—capture is high-frequency, chronological, multimodal, and unstructured, whereas long-form writing is hierarchical and curated. Splitting the two streams lets an LLM + local RAG act as the compiler from chronological fragments to structured Markdown.*  
   *提示：解决了认知与数据结构的阻抗失配——碎片收集是高频、按时间序、多模态且无结构的，而深度写作是层级化、重组织的。把两股流拆开，才能让大模型与本地 RAG 充当从“时间轴碎片”到“结构化 Markdown”的编译器。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain how `Scira` deduplicates search URLs and validates inline `[i]` citations.  
      我能解释 `Scira` 如何做搜索 URL 归一化去重与内联 `[i]` 引用校验。
- [ ] I can contrast `MetaGPT`'s SOP artifact pub/sub with unconstrained agent-to-agent chat.  
      我能对比 `MetaGPT` 的 SOP 结构化产物订阅机制与无约束多智能体自由对话。
- [ ] I can design a 0-token-hot-path self-healing selector cache for `ByteBot` + Playwright.  
      我能设计 `ByteBot` + Playwright 的“热路径零 Token、失效自愈回写”混合定位器。
- [ ] I ran `ai_native_app_patterns.py` and verified all four mechanisms.  
      我已运行 `ai_native_app_patterns.py` 并验证全部四项核心机制。

## 📚 References | 参考资料

1. Zaid Mukaddam — *Scira (formerly MiniPerplx): Open-source AI search engine*. <https://github.com/zaidmukaddam/scira>  
   Scira 开源 AI 搜索引擎仓库。
2. Codexu — *NoteGen: A cross-platform Markdown AI note-taking application built with Tauri*. <https://github.com/codexu/note-gen>  
   NoteGen 本地优先跨平台 AI 笔记仓库。
3. FoundationAgents — *MetaGPT: The Multi-Agent Framework (`Code = SOP(Team)`)*. <https://github.com/geekan/MetaGPT>  
   MetaGPT 多智能体框架官方仓库。
4. RSSNext — *Folo: Next-generation information browser*. <https://github.com/RSSNext/Folo>  
   Folo 下一代信息浏览器官方仓库。
5. Context Labs — *aella-data-explorer: 3D embedding explorer for structured scientific papers*. <https://github.com/context-labs/aella-data-explorer>  
   aella-data-explorer 科学论文语义地图仓库。
