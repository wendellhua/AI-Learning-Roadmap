# Next AI Draw.io (1): Architecture & the Compact XML Kernel | next-ai-draw-io 拆解（一）：整体架构与 draw.io 紧凑记法内核

> **First-Principles Insight | 第一性原理洞察**  
> Asking an LLM to emit a 20 KB draw.io file is asking it to be perfect for 20,000 characters—and it will not be. `DayuanJiang/next-ai-draw-io` turns that impossible demand into an engineering problem with three moves: **shrink the language** (a compact notation that halves the tokens and removes the ceremony `vertex="1" parent="1"` and `<mxGeometry>`), **be liberal on input** (20+ ordered auto-repairs, then a *specific* error sent back to the model), and **make "did it change?" a content question, not a byte question** (a normalized fingerprint, because draw.io itself rewrites attribute order, indentation and viewport on every save).  
> 让大模型一次性输出 20 KB 的 draw.io 文件，等于要求它连续两万字符不出错——这不可能。`DayuanJiang/next-ai-draw-io` 用三步把这个不可能的要求变成可解的工程问题：**压缩语言**（一套紧凑记法，Token 几乎减半，并免除 `vertex="1" parent="1"` 与 `<mxGeometry>` 这类“仪式性”写法）、**宽进严出**（20 多条有序自动修复，修不好时把*具体*错误回传给模型）、以及**把“图变了吗”从字节比较变成内容比较**（规范化指纹——因为 draw.io 每次保存都会重排属性、改缩进、更新视口）。

!!! info "Analysis baseline | 分析基线"
    All source paths, file sizes and behaviours in this three-part series refer to one fixed point, so every claim stays checkable as the project moves on.<br>
    本系列三篇引用的源码路径、文件体积与行为，均以同一个固定基线为准，以便项目演进后结论依然可核查。

    | Item 项目 | Value 取值 |
    | :--- | :--- |
    | Repository 仓库 | `DayuanJiang/next-ai-draw-io`, Apache-2.0 |
    | Commit 基线提交 | `main` @ `2788253` (2026-10-22) |
    | Versions 版本 | Web app v0.5.0 · MCP server v0.4.6 · bundled draw.io v32.0.2 |
    | Popularity 热度 | ≈36.4k stars / 3.8k forks / 829 commits, **as of the baseline date 截至基线日期** |
    | Security note 安全提示 | Pin **≥ 0.4.17**: several CVEs affect ≤ 0.4.16 (see part 3, §2.3).<br>请固定 **≥ 0.4.17** 版本：≤ 0.4.16 存在多个已披露 CVE（见第 3 篇 §2.3）。 |

---

## 1. One Kernel, Three Products | 一套内核，三种形态

```mermaid
graph TD
    K["Drawing kernel 绘图内核<br/>pure functions 纯函数<br/>compact notation · validate + fix · ID edits · pages · fingerprint"] --> W["Web app Web 应用<br/>Next.js 16 · AI SDK v6 · self-hosted draw.io"]
    K --> M["MCP Server<br/>stdio JSON-RPC · local preview 本地浏览器预览"]
    K --> D["Desktop 桌面端<br/>Electron · Next standalone"]
    W --> B["Browser runs the drawing tools<br/>浏览器执行绘图工具"]
    M --> P["Preview page polls a mailbox<br/>预览页轮询信箱"]
```

The kernel depends on **nothing but standard DOM APIs** (`DOMParser` / `XMLSerializer`), so the exact same code runs in the browser, in `jsdom` under tests, and in Node via `linkedom` for the MCP server.

内核**只依赖标准 DOM API**（`DOMParser` / `XMLSerializer`），因此同一份代码可以跑在浏览器、测试环境的 `jsdom`，以及 MCP Server 里由 `linkedom` 提供 DOM 的 Node 环境。

| Problem users hit 用户痛点 | Typical AI-diagram answer 常见做法 | What this project does 本项目的做法 |
| :--- | :--- | :--- |
| The AI's output is a bitmap or Mermaid and cannot be touched up.<br>AI 产出的是图片或 Mermaid，无法精修。 | Accept it.<br>只能接受。 | Emit **native draw.io XML**: drag, restyle, multi-page, export `.drawio` / `.png` / `.svg`.<br>输出**原生 draw.io XML**：可拖拽、可改样式、多页面、可导出。 |
| The AI overwrites the edits you made by hand.<br>AI 改图时覆盖了你的手工修改。 | Re-send the AI's own last output.<br>以 AI 自己上次的输出为基准。 | **The canvas is the only truth**: each message carries a canvas note.<br>**画布是唯一真相**：每条消息附带画布笔记。 |
| Long XML gets truncated mid-cell.<br>长 XML 在单元中间被截断。 | Error out.<br>直接报错。 | Detect truncation and ask for `append_diagram` **from the exact cut point**.<br>检测截断并要求用 `append_diagram` **从断点续写**。 |
| The AI changed something and you cannot undo it.<br>AI 改坏了没法回退。 | No versioning.<br>没有版本概念。 | One commit = **one undo step** + one version card with a thumbnail.<br>一次提交 = **一个撤销步** + 一张带缩略图的版本卡片。 |

---

## 2. The Compact Notation: Shrinking the Model's Language | 紧凑记法：为模型重新设计 draw.io XML

A plain shape costs ~150 characters in native draw.io XML and ~80 in the compact form. On a hundred-cell diagram that is close to **half the tokens**—and far fewer ways to go wrong.

一个普通形状在原生 draw.io XML 中约 150 字符，紧凑记法约 80 字符。对上百单元的大图而言接近**节省一半 Token**，而且出错的可能性大幅减少。

```xml
<!-- What the model writes | 模型写的 -->
<mxStyle name="step" value="fillColor=#dae8fc;strokeColor=#6c8ebf;"/>
<mxCell id="2" value="Start" style="rounded=1;step;" x="40" y="40" w="120" h="60"/>
<mxCell id="5" style="edgeStyle=orthogonalEdgeStyle;" source="2" target="3"/>

<!-- What the program expands it to | 程序展开后 -->
<mxCell id="2" value="Start" style="rounded=1;fillColor=#dae8fc;strokeColor=#6c8ebf;whiteSpace=wrap;html=1;" vertex="1" parent="1">
  <mxGeometry x="40" y="40" width="120" height="60" as="geometry"/>
</mxCell>
```

| Rule 规则 | Why it matters 为什么重要 |
| :--- | :--- |
| **Has `x/y/w/h` → shape; has `source`/`target` → edge.**<br>带 `x/y/w/h` 即形状，带 `source`/`target` 即连线。 | The model never writes `vertex="1"`, `edge="1"`, `parent="1"` or `as="geometry"`—four places it used to get wrong.<br>模型不必写 `vertex`、`edge`、`parent` 与 `as="geometry"`，少了四个出错点。 |
| **Named styles (`<mxStyle>`) work like CSS classes**, expanded before saving.<br>**命名样式像 CSS class**，保存前展开为具体样式。 | Shared styles are written once; the saved file is still 100% standard draw.io (style sheets are not persisted by draw.io).<br>共享样式只写一次；存盘文件仍是 100% 标准 draw.io（draw.io 并不保存样式表）。 |
| **Folding is the exact inverse**: the canvas shown to the model is folded back to compact form.<br>**折叠是展开的逆运算**：发给模型看的画布会折回紧凑记法。 | The model reads and writes *the same language*.<br>模型读写的是**同一种语言**。 |
| **Folding must keep a non-`"1"` `parent`.**<br>折叠必须保留非 `"1"` 的 `parent`。 | Expansion defaults `parent` to the layer, so dropping `parent="lane1"` would move a shape out of its swimlane—folding would not be reversible.<br>展开时缺省 `parent` 会被填为图层，丢掉 `parent="lane1"` 会把形状移出泳道，折叠就不可逆了。 |

---

## 3. Liberal Input, Strict Output | 宽进严出的校验修复流水线

```mermaid
graph LR
    I["Model XML 模型输出"] --> S["readStyleClasses: lift <mxStyle> out 先取出命名样式"]
    S --> W["wrapCellsInModel: add root cells 补根单元与外层标签"]
    W --> V{"validate 校验"}
    V -->|ok| E["expandCompactCells 展开紧凑记法"]
    V -->|fail 失败| F["autoFixXml: string-level then DOM-level 字符串级再 DOM 级修复"]
    F --> V2{"re-validate 再校验"}
    V2 -->|ok| E
    V2 -->|fail 失败| R["Return a SPECIFIC error to the model 回传具体错误给模型自动重试"]
    E --> C["applyStyleClasses → addDefaultStyles → normalizeToMxfile"]
```

**Order is not cosmetic—it is correctness:**

**顺序不是风格问题，而是正确性问题：**

1. **Named styles must be lifted first.** `<mxStyle>` is not a cell; leaving it in would wrap it inside `<root>`.  
   **命名样式必须先取出。** `<mxStyle>` 不是单元，留在原处会被包进 `<root>` 里。
2. **Repair the missing closing quote BEFORE escaping `<` and `>` inside attribute values.** With `h="40/>` unclosed, the attribute-value regex swallows the rest of the document as one "value"—escaping first destroys the structure. (Verified in §5, test 2.)  
   **先补 `/>` 前漏掉的闭合引号，再转义属性值里的 `<`/`>`。** 当 `h="40/>` 缺引号时，属性值正则会把后面整段文档当成一个“值”——先转义就会破坏结构（§5 的测试 2 实测验证）。
3. **Validate and fix BEFORE expanding.** The repair rules are written for the compact form the model actually produces.  
   **先校验修复，再展开。** 修复规则是针对模型实际写出的紧凑记法设计的。
4. **Add default styles AFTER expanding.** `whiteSpace=wrap` only applies to shapes, which requires the `vertex`/`edge` flags that expansion adds.  
   **默认样式必须在展开之后补。** `whiteSpace=wrap` 只加给形状，而区分形状与连线需要展开后才有的 `vertex`/`edge` 标志。

> **Errors are written for a reader who is a model | 错误信息是写给模型看的**  
> `Edge "e3" has target="node9", which does not exist.` beats `XML invalid`, and `saxes` gives line:column (`1:57: unclosed tag: mxCell`) that the model can act on. Every error message carries **what broke + the relevant context + the next step**—that is what makes the automatic retry actually fix things.  
> `Edge "e3" has target="node9", which does not exist.` 远胜于 `XML invalid`；`saxes` 还会给出行列号（`1:57: unclosed tag: mxCell`），模型能直接定位。每条错误都包含**哪里错了 + 相关上下文 + 下一步怎么做**，这才是自动重试能真正修好问题的前提。

---

## 4. Cascade Delete & the Normalized Fingerprint | 级联删除与规范化指纹

- **`edit_diagram` is all-or-nothing.** If one of five operations fails, nothing is applied and the model gets the current page back. A partially applied edit would leave the model's mental model of the canvas wrong—far more expensive than a retry.  
  **`edit_diagram` 全有或全无。** 五个操作中任何一个失败则整批不生效，并把当前页回传给模型。部分生效会让模型对画布的认知错乱，代价远高于一次重试。
- **Deleting a container cascades**: its descendants, every edge touching any deleted cell, and those edges' label cells (a label is a child whose `parent` is the edge). Deleting the same id twice in one batch is a no-op, not an error.  
  **删除容器会级联**：其所有子孙、连到任何被删单元的边，以及这些边的标签单元（标签是 `parent` 指向边的子形状）。同一批里重复删除同一个 ID 视为无操作而非错误。
- **The fingerprint ignores everything draw.io rewrites on its own**: attribute order, indentation, viewport `dx/dy`, omitted zero values, `40.0` vs `40`, and long embedded image data (replaced by a stable hash reference). Without it, every autosave would look like "the user edited the diagram".  
  **指纹会忽略 draw.io 自己改动的一切**：属性顺序、缩进、视口 `dx/dy`、省略的 0 值、`40.0` 与 `40` 的差异，以及内嵌图片的长 base64（替换为稳定哈希引用）。没有它，每次自动保存都会被误判成“用户改了图”。

---

## 5. Runnable Example: The Compact Kernel in ~200 Lines | 可运行示例：约 200 行实现紧凑记法内核

The script below (`minidraw_xml_kernel.py`) is a standard-library Python port of the kernel's five core mechanisms and verifies: compact ↔ standard round-tripping (including a shape inside a swimlane), why quote repair must precede angle-bracket escaping, cascade delete of children + edges + edge labels, a fingerprint that survives draw.io's own reformatting, and reproducible image references.

下面的脚本（`minidraw_xml_kernel.py`）用 Python 标准库移植了内核的五个核心机制，并验证：紧凑记法与标准写法的双向往返（含泳道内的子形状）、为什么引号修复必须早于尖括号转义、容器删除时对子孙/连线/边标签的级联、指纹对 draw.io 自身重排版的免疫，以及图片引用的可复现性。

!!! warning "What this example does NOT cover | 本示例未覆盖的部分"
    The upstream `xml-validation.ts` is **38 KB** and repairs 20+ error classes; the script implements the **three ordering-sensitive ones** (`/>` 前缺引号、未转义 `&`、属性值内 `<`/`>`). It also omits: duplicate-id renaming and nested-cell flattening (DOM level), `</mxCell/>`-style malformed closers, tag-case fixes, missing spaces between attributes, orphaned `<mxPoint>`, and `.drawio` compressed pages. Treat the script as the *shape* of the pipeline, not a drop-in replacement.<br>
    上游 `xml-validation.ts` 有 **38 KB**，修复 20+ 类错误；脚本只实现了其中**三个对顺序敏感**的（`/>` 前缺引号、未转义 `&`、属性值内 `<`/`>`），也没有覆盖：重复 ID 改名与嵌套单元拍平（DOM 级）、`</mxCell/>` 这类畸形闭合、标签大小写修正、属性间缺空格、孤立的 `<mxPoint>`，以及 `.drawio` 压缩页面。请把这个脚本看作流水线的**骨架**，而不是可直接替换上游的实现。

下面的脚本（`minidraw_xml_kernel.py`）用 Python 标准库移植了内核的四个核心机制，并验证：紧凑记法与标准写法的双向往返（含泳道内的子形状）、为什么引号修复必须早于尖括号转义、容器删除时对子孙/连线/边标签的级联、以及指纹对 draw.io 自身重排版的免疫。

```bash
python3 minidraw_xml_kernel.py
```

```python
# minidraw_xml_kernel.py
import hashlib
import json
import re
import xml.dom.minidom as minidom

ATTR = re.compile(r'\s*([A-Za-z_:][\w:.\-]*)\s*=\s*(?:"([^"]*)"|\'([^\']*)\')')
CELL = re.compile(r'<mxCell\b((?:[^<>"\']|"[^"]*"|\'[^\']*\')*?)\s*(?:/>|>(.*?)</mxCell>)', re.S)
OWN_GEOMETRY = re.compile(r'<mxGeometry\b[^>]*\bas="geometry"')
SIZE = {"x", "y", "w", "h", "width", "height"}
FIRST = ["id", "value", "style"]
LAST = ["vertex", "edge", "parent", "source", "target"]
ROOT_CELLS = '<mxCell id="0"/><mxCell id="1" parent="0"/>'


def read_attributes(tag: str) -> list[tuple[str, str]]:
    """Attributes as written; a quoted value is read whole, so text inside it is never parsed."""
    return [(m.group(1), m.group(2) if m.group(2) is not None else m.group(3)) for m in ATTR.finditer(tag)]


# ---------------- 1. compact <-> standard ----------------
def expand_compact_cells(xml: str, layer: str = "1") -> str:
    def repl(m: re.Match) -> str:
        attr_text, body = m.group(1), m.group(2) or ""
        attrs = read_attributes(attr_text)
        by = dict(attrs)
        has_geom = OWN_GEOMETRY.search(body) is not None
        size = [a for a in attrs if a[0] in SIZE]
        is_edge = by.get("edge") == "1" or (by.get("vertex") != "1" and ("source" in by or "target" in by))
        is_vertex = not is_edge and (by.get("vertex") == "1" or bool(size) or has_geom)
        if not is_edge and not is_vertex:
            return m.group(0)  # root cells and anything unclassifiable stay as written
        kind = "edge" if is_edge else "vertex"
        if not size and kind in by and "parent" in by and has_geom:
            return m.group(0)  # already complete
        consumed = (not has_geom) and is_vertex
        rest = [
            a for a in attrs
            if a[0] not in FIRST and a[0] not in LAST
            and not (consumed and a[0] in SIZE) and not (is_edge and a[0] in SIZE)
        ]
        ordered = (
            [(n, by[n]) for n in FIRST if n in by]
            + rest
            + [(kind, "1"), ("parent", by.get("parent", layer))]
            + [(n, by[n]) for n in ("source", "target") if n in by]
        )
        written = "".join(f' {n}="{v}"' for n, v in ordered)
        geom = ""
        if not has_geom:
            if is_edge:
                geom = '<mxGeometry relative="1" as="geometry"/>'
            else:
                g = lambda short, long, default: by.get(short, by.get(long, default))
                geom = (f'<mxGeometry x="{g("x", "x", "0")}" y="{g("y", "y", "0")}"'
                        f' width="{g("w", "width", "120")}" height="{g("h", "height", "60")}" as="geometry"/>')
        return f"<mxCell{written}>{geom}{body}</mxCell>"

    return CELL.sub(repl, xml)


def fold_cells(xml: str) -> str:
    """The inverse: plain shapes and edges are written compactly for the model to read."""
    def repl(m: re.Match) -> str:
        attr_text, body = m.group(1), m.group(2)
        if body is None:
            return m.group(0)
        attrs = read_attributes(attr_text)
        by = dict(attrs)
        if any(a[0] in SIZE for a in attrs) or "parent" not in by:
            return m.group(0)
        gm = re.match(r'^\s*<mxGeometry\b((?:[^<>"\']|"[^"]*")*?)\s*/>\s*$', body)
        if not gm:
            return m.group(0)  # waypoints, edge labels, wrapped cells: left as written
        g = dict(read_attributes(gm.group(1)))
        if g.get("as") != "geometry":
            return m.group(0)
        keys = sorted(k for k in g if k != "as")
        # parent="1" is the default on expansion; any other parent MUST be kept
        kept = [a for a in attrs if a[0] not in ("vertex", "edge") and not (a[0] == "parent" and a[1] == "1")]
        text = "".join(f' {n}="{v}"' for n, v in kept)
        if by.get("vertex") == "1" and by.get("edge") != "1":
            if sorted(k for k in keys if k not in ("x", "y")) != ["height", "width"]:
                return m.group(0)
            return (f'<mxCell{text} x="{g.get("x", "0")}" y="{g.get("y", "0")}"'
                    f' w="{g.get("width", "")}" h="{g.get("height", "")}"/>')
        if by.get("edge") == "1" and by.get("vertex") != "1":
            if keys != ["relative"] or g.get("relative") != "1" or "source" not in by or "target" not in by:
                return m.group(0)
            return f"<mxCell{text}/>"
        return m.group(0)

    return CELL.sub(repl, xml)


# ---------------- 2. ordered auto-repair ----------------
def repair_quote_before_slash(xml: str) -> str:
    return re.sub(
        r'<mxCell\b((?:\s+[\w:.\-]+="[^"]*")*)(\s+(?:x|y|w|h|width|height)="-?\d+(?:\.\d+)?)\s*/>',
        r'<mxCell\1\2"/>', xml)


def escape_amp(xml: str) -> str:
    return re.sub(r"&(?!(?:lt|gt|amp|quot|apos|#\d+|#x[0-9a-fA-F]+);)", "&amp;", xml)


def escape_angles_in_attributes(xml: str) -> str:
    return re.sub(r'(\s[\w:.\-]+=")([^"]*)(")',
                  lambda m: m.group(1) + m.group(2).replace("<", "&lt;").replace(">", "&gt;") + m.group(3), xml)


def auto_fix(xml: str) -> tuple[str, list[str]]:
    fixes: list[str] = []
    for label, step in (("closing quote before />", repair_quote_before_slash),
                        ("unescaped &", escape_amp),
                        ("< and > inside attribute values", escape_angles_in_attributes)):
        nxt = step(xml)
        if nxt != xml:
            xml = nxt
            fixes.append(f"Fixed {label}")
    return xml, fixes


def wrap_cells_in_model(cells: str) -> str:
    return f"<mxGraphModel><root>{ROOT_CELLS}{cells}</root></mxGraphModel>"


def parses(xml: str) -> bool:
    try:
        minidom.parseString(xml)
        return True
    except Exception:
        return False


# ---------------- 3. ID operations with cascade delete ----------------
CELL_TAGS = {"mxCell", "object", "UserObject"}


def _inner(el) -> object:
    if el.tagName == "mxCell":
        return el
    kids = el.getElementsByTagName("mxCell")
    return kids[0] if kids else None


def _cell_attr(el, name: str) -> str | None:
    inner = _inner(el)
    return inner.getAttribute(name) or None if inner else None


def delete_cells(model_xml: str, cell_id: str) -> tuple[str, list[str]]:
    """Delete a cell with its descendants, the edges touching any of them, and those edges' labels."""
    doc = minidom.parseString(model_xml)
    root = doc.getElementsByTagName("root")[0]
    cells = {el.getAttribute("id"): el for el in root.childNodes
             if el.nodeType == 1 and el.tagName in CELL_TAGS and el.getAttribute("id")}
    if cell_id in ("0", "1"):
        raise ValueError(f'Cannot delete root cell "{cell_id}"')
    doomed: set[str] = set()

    def collect(target: str) -> None:
        if target in doomed:
            return
        doomed.add(target)
        for cid, el in cells.items():
            if cid not in ("0", "1") and _cell_attr(el, "parent") == target:
                collect(cid)

    collect(cell_id)
    for cid in list(doomed):  # snapshot: collect() keeps pulling in edge labels
        for eid, el in cells.items():
            if eid in ("0", "1"):
                continue
            if _cell_attr(el, "source") == cid or _cell_attr(el, "target") == cid:
                collect(eid)
    for cid in doomed:
        el = cells.get(cid)
        if el is not None:
            root.removeChild(el)
    return doc.documentElement.toxml(), sorted(doomed)


# ---------------- 4. normalized fingerprint ----------------
GEOMETRY_DEFAULTS = {"x": "0", "y": "0", "width": "0", "height": "0"}
IMAGE_DATA = re.compile(r"(data:image/[\w.+\-]+(?:;base64)?,)([A-Za-z0-9+/]{200,}={0,2})")


def hide_image_data(xml: str) -> str:
    """Long image data becomes a short, STABLE reference: the same picture must get the same id
    in every process and every language, or a diagram's fingerprint would change across reloads.
    (Python's built-in hash() is salted per process - PYTHONHASHSEED - so it cannot be used here;
    upstream uses cyrb53 for the same reason: identical results in Node and in the browser.)"""
    def ref(m: re.Match) -> str:
        digest = hashlib.blake2b(m.group(2).encode(), digest_size=6).hexdigest()
        return f"{m.group(1)}embedded-image-{digest}"

    return IMAGE_DATA.sub(ref, xml)


def _canonical(el) -> str:
    attrs = {el.attributes.item(i).name: el.attributes.item(i).value for i in range(el.attributes.length)}
    if el.tagName in ("mxGeometry", "mxPoint"):
        for key, default in GEOMETRY_DEFAULTS.items():
            if el.tagName == "mxPoint" and key in ("width", "height"):
                continue
            attrs.setdefault(key, default)
        for key in ("x", "y", "width", "height"):          # 40.0 and 40 are the same geometry
            if key in attrs:
                try:
                    attrs[key] = repr(float(attrs[key]))
                except ValueError:
                    pass
    if el.tagName == "mxCell":
        attrs = {k: v for k, v in attrs.items() if not (k in ("value", "style") and v == "")}
    body = "".join(_canonical(k) for k in el.childNodes if k.nodeType == 1)
    text = " ".join(f"{k}={json.dumps(v)}" for k, v in sorted(attrs.items()))
    return f"<{el.tagName} {text}>{body}</{el.tagName}>"


def fingerprint(model_xml: str) -> str | None:
    """A page's cells written canonically: immune to draw.io's own reformatting."""
    try:
        doc = minidom.parseString(hide_image_data(model_xml))
    except Exception:
        return None
    roots = doc.getElementsByTagName("root")
    if not roots:
        return None
    return "\n".join(_canonical(el) for el in roots[0].childNodes if el.nodeType == 1)


def main() -> None:
    # 1. Compact round trip, including a shape inside a swimlane
    compact = ('<mxCell id="2" value="Start" style="rounded=1;" x="40" y="40" w="120" h="60"/>'
               '<mxCell id="lane1" value="Backend" style="swimlane;" x="280" y="40" w="200" h="200"/>'
               '<mxCell id="7" value="Step" parent="lane1" x="20" y="60" w="160" h="40"/>'
               '<mxCell id="9" style="edgeStyle=orthogonalEdgeStyle;" source="2" target="7"/>')
    expanded = expand_compact_cells(compact)
    assert 'vertex="1" parent="1">' in expanded and 'edge="1" parent="1" source="2" target="7"' in expanded
    assert '<mxGeometry x="40" y="40" width="120" height="60" as="geometry"/>' in expanded
    assert 'parent="lane1"' in expanded                      # containment survives expansion
    assert expand_compact_cells(fold_cells(expanded)) == expanded   # folding is the exact inverse
    print("1. Compact round trip OK. Characters:", len(compact), "compact vs", len(expanded), "standard")

    # 2. Repair order: quote first, then angle escaping
    bad = ('<mxCell id="2" value="a<b" x="0" y="0" w="80" h="40/>'
           '<mxCell id="3" value="c" x="0" y="0" w="1" h="1"/>')
    right, fixes = auto_fix(bad)
    wrong = repair_quote_before_slash(escape_angles_in_attributes(escape_amp(bad)))
    assert parses(wrap_cells_in_model(right)) and 'value="a&lt;b"' in right and 'h="40"/>' in right
    assert not parses(wrap_cells_in_model(wrong))
    print("2. Repair order verified:", fixes, "| wrong order still parses:", parses(wrap_cells_in_model(wrong)))

    # 3. Cascade delete: container -> children -> connected edges -> edge labels
    page = wrap_cells_in_model(expand_compact_cells(
        '<mxCell id="lane1" style="swimlane;" x="0" y="0" w="200" h="200"/>'
        '<mxCell id="step1" value="Step" parent="lane1" x="20" y="60" w="160" h="40"/>'
        '<mxCell id="keep" value="Other" x="300" y="0" w="80" h="40"/>'
        '<mxCell id="e1" source="step1" target="keep"/>'
    ) + '<mxCell id="lbl" value="yes" style="edgeLabel;" vertex="1" connectable="0" parent="e1">'
        '<mxGeometry x="-0.5" relative="1" as="geometry"/></mxCell>')
    after, removed = delete_cells(page, "lane1")
    assert removed == ["e1", "lane1", "lbl", "step1"] and 'id="keep"' in after
    print("3. Cascade delete removed:", removed)

    # 4. Fingerprint survives draw.io's reformatting but not a real change
    a = wrap_cells_in_model(expand_compact_cells('<mxCell id="2" value="A" x="10" y="0" w="80" h="40"/>'))
    b = ('<mxGraphModel dx="999" dy="5">\n <root>\n  ' + ROOT_CELLS +
         '\n  <mxCell parent="1" vertex="1" value="A" id="2">\n'
         '   <mxGeometry as="geometry" width="80.0" height="40" x="10"/>\n  </mxCell>\n </root>\n</mxGraphModel>')
    assert fingerprint(a) == fingerprint(b)
    assert fingerprint(a) != fingerprint(a.replace('value="A"', 'value="B"'))
    print("4. Fingerprint ignores attribute order, indentation, viewport, 40.0 vs 40, omitted y=0")

    # 5. Image references must be reproducible, or every reload would look like an edit
    data = "A" * 300
    img = f'<mxCell id="2" style="shape=image;image=data:image/png,{data};" vertex="1" parent="1"/>'
    assert hide_image_data(img) == hide_image_data(img)                       # same picture, same id
    assert hide_image_data(img) != hide_image_data(img.replace("A" * 300, "B" * 300))
    assert "embedded-image-0102208c186c" in hide_image_data(img)              # fixed digest, not salted
    assert len(hide_image_data(img)) < len(img)
    print("5. Image reference is a fixed digest, reproducible across processes and languages")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why must `foldCells` keep a `parent` that is not `"1"`, when it drops `parent="1"`?"**  
   **“为什么 `foldCells` 会丢掉 `parent="1"`，却必须保留非 `"1"` 的 `parent`？”**  
   *Hint: expansion defaults a missing `parent` to the page's layer. Dropping `parent="lane1"` would lift the shape out of its swimlane, so fold→expand would no longer be the identity.*  
   *提示：展开时缺省的 `parent` 会被填为页面图层。丢掉 `parent="lane1"` 会把形状移出泳道，折叠再展开就不再等于原图了。*
2. **"Why repair a missing closing quote before escaping `<`/`>` inside attribute values?"**  
   **“为什么要先补 `/>` 前漏掉的闭合引号，再转义属性值里的 `<`/`>`？”**  
   *Hint: with `h="40/>` unclosed, the attribute-value regex matches up to the NEXT quote in the document and escapes real structural brackets inside it, turning a one-character problem into a broken document.*  
   *提示：`h="40/>` 缺引号时，属性值正则会一直匹配到文档中下一个引号，把其间真正的结构性尖括号也转义掉——一个字符的小毛病会变成整篇结构损坏。*
3. **"Why can't you compare canvas XML strings to decide whether the user edited the diagram by hand?"**  
   **“为什么不能用字符串比较画布 XML 来判断用户是否手动改过图？”**  
   *Hint: draw.io rewrites attribute order, indentation, viewport `dx/dy`, omits zero values and may write `40.0` for `40` on every autosave—so every save would look like a hand edit. A normalized fingerprint compares content.*  
   *提示：draw.io 每次自动保存都可能重排属性、改缩进、更新视口 `dx/dy`、省略 0 值、把 `40` 写成 `40.0`——字节比较会把每次保存都误判成手改。规范化指纹比较的是内容。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain how a compact cell is classified as a shape or an edge, and what the program fills in.  
      我能说清紧凑单元如何被判定为形状或连线，以及程序自动补齐了什么。
- [ ] I can state the four ordering constraints of the prepare pipeline (lift styles → validate/fix → expand → default styles).  
      我能说出准备流水线的四个顺序约束（取出样式 → 校验修复 → 展开 → 补默认样式）。
- [ ] I ran `minidraw_xml_kernel.py` and saw the round trip, the repair-order proof, the cascade delete and the fingerprint.  
      我运行了 `minidraw_xml_kernel.py`，验证了记法往返、修复顺序、级联删除与指纹。

## 📚 References | 参考资料

1. DayuanJiang — *next-ai-draw-io repository (Apache-2.0)*. <https://github.com/DayuanJiang/next-ai-draw-io>  
   next-ai-draw-io 官方开源仓库。
2. JGraph — *draw.io embed mode & mxFile format documentation*. <https://www.drawio.com/doc/faq/embed-mode>  
   draw.io 嵌入模式与文件格式官方文档。
