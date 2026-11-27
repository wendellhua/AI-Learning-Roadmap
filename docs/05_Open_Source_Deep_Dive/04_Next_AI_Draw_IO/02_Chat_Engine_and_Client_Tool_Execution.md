# Next AI Draw.io (2): The Turn Engine & Browser-Side Tool Execution | next-ai-draw-io 拆解（二）：回合引擎与浏览器侧工具执行

> **First-Principles Insight | 第一性原理洞察**  
> The model writes XML, but it cannot *apply* it: the canvas lives in the browser, the validator lives in the browser, and the user's hand edits live in the browser. So `display_diagram` / `edit_diagram` / `append_diagram` are declared **without `execute`**—they are, in effect, RPC calls from the model to the page. Everything else in this chapter follows from that one decision: the turn ends when a tool *succeeds* (a "please summarise" round trip would only burn tokens), a failed tool is resent to the model with the failure attached, and a truncated tool call is finished by the model at the exact cut point rather than discarded.  
> 模型能写 XML，但它**无法把 XML 画上去**：画布在浏览器里，校验器在浏览器里，用户的手工修改也在浏览器里。因此 `display_diagram` / `edit_diagram` / `append_diagram` 都**不声明 `execute`**——它们本质上是模型对页面发起的 RPC。本章其余设计都从这一个决定推出：工具**成功**即结束回合（再请求一轮“请总结”只是白烧 Token）、工具失败要把失败原因回传给模型重来、工具输入被截断则让模型**从断点续写**而不是丢弃重画。

---

## 1. One Turn, Eight States | 一个回合的八个状态

```mermaid
stateDiagram-v2
    [*] --> Snapshot: send(text)
    Snapshot --> Streaming: fetchDiagramXml → diagramForMessage → metadata.diagram
    Streaming --> Streaming: every 150 ms, complete cells → preview
    Streaming --> ToolCall: tool input complete
    ToolCall --> Streaming: error → addToolOutput(output-error)
    ToolCall --> Done: success → commit (one undo step)
    Streaming --> Done: reply ended, no pending call
    Done --> Streaming: sendAutomaticallyWhen (error, retry < 3)
    Streaming --> Reverted: user pressed Stop
    Reverted --> [*]
```

Three rules make this loop safe:

三条规则让这个回路安全：

| Rule 规则 | Why 原因 |
| :--- | :--- |
| **A successful tool ends the turn.**<br>**工具成功即结束回合。** | The next model request would exist only to say "I drew it", and would re-send the whole diagram it just wrote back as context.<br>再请求一轮只会说“我画好了”，还要把刚写完的整张图当上下文再传一遍。 |
| **Only an error triggers an automatic resend, at most 3 times.**<br>**只有出错才自动重发，最多 3 次。** | Without a budget, a model that keeps emitting broken XML burns tokens forever; a new user message resets the counter.<br>没有预算时，持续输出坏 XML 的模型会无限烧 Token；用户发新消息则清零。 |
| **Headers and body are rebuilt on every request, including resends.**<br>**每次请求都重建请求头与请求体，包括自动重发。** | `sendMessage` options are not carried into an automatic resend—the key and model would silently vanish and the retry would hit the server's default model.<br>`sendMessage` 的 options 不会带进自动重发——Key 与模型会悄悄丢失，重试打到服务端默认模型上。 |

```ts
// The only place a request is shaped; resends pass through here too
prepareSendMessagesRequest: ({ id, messages, body, headers, trigger, messageId }) => ({
    headers: { ...headers, ...buildChatHeaders() },   // read localStorage now, not at sendMessage time
    body: { ...body, id, messages, trigger, messageId, sessionId, customSystemMessage: prefs.customSystemMessage },
})
```

---

## 2. Preview While Streaming, Commit Once | 边流边预览，只提交一次

The model's tool input arrives as a **string fragment by fragment** (`tool-input-delta`). The preview hook re-reads the same string on every throttled render, keeps only the **complete** `mxCell` elements at its tail, and pushes them through *the same pipeline as the final commit*—style classes, expansion, default styles—so what the user sees mid-stream is what will be committed.

模型的工具输入是**一段一段到达的字符串**（`tool-input-delta`）。预览钩子在每次节流渲染时重读这个字符串，只保留尾部**完整的** `mxCell`，并走*与最终提交完全相同*的流水线——命名样式、展开、默认样式——因此用户流式期间看到的，就是最终会提交的样子。

```ts
const complete = extractCompleteMxCells(cellsXml)
if (!complete) continue
const model = addDefaultStyles(applyStyleClasses(expandCompactCells(autoFixXml(wrapCellsInModel(complete)).fixed), classes))
// Skip frames that do not parse yet, or point at cells still to come
if (getXmlSyntaxError(model) || hasDanglingRefs(model)) continue
loadDiagram(replacePageModel(chartXMLRef.current, turnPageIdRef.current, model), { mode: "preview", skipValidation: true })
```

Two guards matter more than they look:

两个守卫比看上去更重要：

- **`getXmlSyntaxError`**: a half-escaped attribute can produce a document that `DOMParser` rejects; loading it would blank the canvas for a frame.  
  **`getXmlSyntaxError`**：半转义的属性会产出 `DOMParser` 拒绝的文档，加载它会让画布闪一帧空白。
- **`hasDanglingRefs`**: an edge written before its target cell would be dropped by draw.io and never come back. Skipping the frame is free; a lost edge is not.  
  **`hasDanglingRefs`**：先写出的连线指向尚未出现的图形，draw.io 会直接丢弃它且不会恢复。跳过一帧没有代价，丢一条边有。

`mode: "preview"` deliberately keeps the canvas **out of the undo stack**: only `commit` produces one undo step for the whole turn. `experimental_throttle: 150` on `useChat` caps re-renders—and therefore preview redraws—at ~7 per second.

`mode: "preview"` 刻意让画布**不进撤销栈**：整轮只有 `commit` 产生一个撤销步。`useChat` 的 `experimental_throttle: 150` 把重渲染（也就是预览重绘）限制在约每秒 7 次。

### 2.1 `takeOriginal()` takes the *first* original, not the latest | `takeOriginal()` 取的是**第一个** original

```ts
const takeOriginal = (): string | undefined => {
    const [first] = refs.originalXmlRef.current.values()   // Map keeps insertion order
    for (const id of refs.originalXmlRef.current.keys()) refs.processedRef.current.add(id)
    refs.originalXmlRef.current.clear()
    return first
}
```

A single assistant message can contain several tool calls, each having recorded "the canvas before my preview". The canvas *before the whole group* is the **earliest** of them. Using the latest would mean applying `edit_diagram` to a canvas that already contains its own preview—the edit would land twice.

一条助手消息可能包含多个工具调用，每个都记录过“我的预览之前的画布”。**整组之前**的画布是其中**最早**的那个。若用最新的那个，就等于把一个 `edit_diagram` 应用在已经包含它自己预览的画布上——改动会生效两次。

---

## 3. Truncation Is a Protocol, Not an Error | 截断是一种协议，不是错误

When output hits `maxOutputTokens`, the tool-call JSON is cut mid-value. The server repairs the JSON with `jsonrepair`; the client then asks a different question: *are the `mxCell`s complete?*

当输出触到 `maxOutputTokens`，工具调用的 JSON 会在值中间被切断。服务端用 `jsonrepair` 修好 JSON；客户端接着问另一个问题：*`mxCell` 写完整了吗？*

```mermaid
graph LR
    A["display_diagram truncated 被截断"] --> B["keep partialXml 保留半成品"]
    B --> C["output-error + last 500 chars 回传末尾"]
    C --> D["model calls append_diagram 模型续写"]
    D --> E{"complete? 完整了吗"}
    E -->|no 否| C
    E -->|yes 是| F["commit exact=false 提交并标记非精确"]
```

```ts
if (!isMxCellXmlComplete(xml)) {
    refs.partialXmlRef.current = xml
    if (original !== undefined && refs.continuationOriginalRef.current === null) {
        refs.continuationOriginalRef.current = original   // the half-drawn preview stays for now
    }
    return fail(`Output was truncated due to length limits. Use the append_diagram tool to continue.

Your output ended with:
\`\`\`
${xml.slice(-500)}
\`\`\`

NEXT STEP: Call append_diagram with the continuation XML.
- Do NOT include wrapper tags or root cells (id="0", id="1")
- Start from EXACTLY where you stopped
- Complete all remaining mxCell elements`)
}
```

Three details carry the whole mechanism:

三个细节撑起了整个机制：

1. **The last 500 characters are quoted back.** "Continue from where you stopped" is ambiguous; showing the actual tail removes the guess.  
   **把末尾 500 字符原样回传。** “从你停下的地方继续”是有歧义的；给出真实末尾才不需要猜。
2. **The half-drawn preview stays on screen** while the continuation is requested—the user sees progress instead of a canvas that flips back and forth.  
   **续写期间半成品预览留在画布上**——用户看到的是进展，而不是来回翻转的画布。
3. **The commit starts from the canvas before the truncated call** (`continuationOriginalRef` is reverted right before `commit`), so the joined drawing is still **one** undo step. It is marked `exact: false` because the canvas is no longer a single verbatim model output.  
   **提交从截断那次调用之前的画布开始**（`commit` 前先 revert `continuationOriginalRef`），所以拼接后的图仍是**一个**撤销步。它被标为 `exact: false`，因为画布已不是模型一次原样输出的结果。

!!! warning "The detector must be tolerant at the tail | 截断检测在尾部必须宽容"
    `isMxCellXmlComplete` accepts output that ends with the wrapper's closing tags—`…/></root></mxGraphModel>`—because many providers echo them even though the prompt forbids wrappers. A stricter "must end exactly on a cell" check reads as *truncated*, so the model is told to `append_diagram`, appends nothing meaningful, is told again… an endless loop on a drawing that was already finished. Two more tail rules matter: `<mxStyle>` definitions are stripped first (styles alone are not cells), and a `/>` that belongs to a child such as `<mxGeometry/>` must **not** be mistaken for the cell closing itself.<br>
    `isMxCellXmlComplete` 接受以 wrapper 闭合标签结尾的输出——`…/></root></mxGraphModel>`——因为尽管提示词禁止写外层标签，许多供应商仍会回显它们。更严格的“必须正好停在单元边界”会把这种输出判为*截断*，于是模型被要求 `append_diagram`，续写不出有效内容，又被要求一次……对一张**本已画完**的图陷入死循环。尾部还有两条规则同样重要：先剥离 `<mxStyle>` 定义（样式本身不是单元），以及属于 `<mxGeometry/>` 等子元素的 `/>` **不能**被误认为单元自身闭合。

---

## 4. Errors Are Written for a Model to Act On | 错误信息是写给模型执行用的

Every failure carries three things: **what broke**, **the context needed to fix it**, and **the next action**. Compare the two versions of the same mistake:

每个失败都带三样东西：**哪里坏了**、**修复所需的上下文**、**下一步动作**。同一个错误的两种写法对比：

```text
✗ "Invalid XML"

✓ 'Edge "e3" has target="node9", which does not exist.

   Current diagram (the page the edit targets):
   ```xml
   <mxCell id="2" value="Start" x="40" y="40" w="120" h="60"/>
   ```

   Fix the operations and call edit_diagram again, or redraw with display_diagram.'
```

The second one lets the model succeed on the retry **without an extra `get_diagram` round trip**, because the current page is already in the error.

第二种让模型在重试时**无需再调一次 `get_diagram`** 就能成功，因为当前页已经在错误里了。

---

## 5. The Canvas Note: Sending the Diagram Only When It Is Worth It | 画布笔记：只在值得时发送整张图

Every user message could carry the full canvas—simple, but in a long chat the context explodes and the prompt cache misses on every turn. It could never carry it—cheap, but the model cannot know the user dragged a shape by hand.

每条用户消息都可以附带完整画布——简单，但长对话里上下文爆炸，且每轮提示词缓存都失效。也可以从不附带——便宜，但模型不知道用户手动拖过图形。

The project's rule: **the model's own tool calls already describe the diagram it drew.** Send the canvas only when that description is no longer trustworthy.

项目的规则是：**模型自己的工具调用已经描述了它画的图。** 只有当这份描述不再可信时，才发送画布。

| Situation 情形 | Note 画布笔记 |
| :--- | :--- |
| Canvas fingerprint == what the model wrote.<br>画布指纹 == 模型写出的内容。 | `unchanged`<br>`unchanged` |
| The user dragged, restyled, undid, restored a version or switched pages.<br>用户拖动、改样式、撤销、恢复版本或换页。 | Full canvas.<br>完整画布。 |
| The program altered the model's output (auto-fix, `append_diagram` join) → `exact: false`.<br>程序改过模型输出（自动修复、`append_diagram` 拼接）→ `exact: false`。 | Full canvas.<br>完整画布。 |
| A page reload lost the tool-call ↔ canvas state map.<br>页面刷新丢失了工具调用与画布的对应关系。 | Full canvas.<br>完整画布。 |
| More than 4 `edit_diagram` calls stacked on the last full picture.<br>在上一张“完整图”之上叠加超过 4 次 `edit_diagram`。 | Full canvas (drift guard).<br>完整画布（防漂移）。 |
| The canvas moved under a running edit (`base` fingerprint differs).<br>编辑进行中画布被改动（`base` 指纹不符）。 | Full canvas.<br>完整画布。 |

The decision is computed **once, at send time**, and stored in the message's `metadata`. That is what keeps history byte-identical across requests—and therefore cacheable.

这个决定**在发送时计算一次**并写入消息的 `metadata`。这正是历史记录在多次请求间保持字节一致、从而可被缓存的原因。

---

## 6. Runnable Example: A Turn Engine in ~170 Lines | 可运行示例：约 170 行的回合引擎

The script simulates the four mechanisms this chapter depends on: truncation → continuation (with the "revert before commit" ordering), the retry budget, the canvas-note decision table, and `takeOriginal`'s first-wins rule.

脚本模拟本章依赖的四个机制：截断 → 续写（含“提交前先回退”的顺序）、重试预算、画布笔记决策表，以及 `takeOriginal` 的“取最早”规则。

```bash
python3 turn_engine.py
```

```python
# turn_engine.py
import re
import xml.dom.minidom as minidom

MAX_RETRY = 3
MAX_EDITS_WITHOUT_DIAGRAM = 4
AI_CHANGE_TOOLS = {"tool-display_diagram", "tool-edit_diagram", "tool-append_diagram"}
BLANK = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>'


def page(label: str) -> str:
    return (f'<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
            f'<mxCell id="2" value="{label}" vertex="1" parent="1">'
            f'<mxGeometry width="80" height="40" as="geometry"/></mxCell></root></mxGraphModel>')


# ---------------- 1. is the model's cell stream complete? ----------------
STYLE_DEFINITION = re.compile(r"<mxStyle\b[^>]*?/?>(?:\s*</mxStyle>)?\s*", re.I)
TRAILING_CLOSERS = re.compile(r"^(\s*</[^>]+>)*\s*$")
SELF_CLOSING_CELL = re.compile(r'^<mxCell\b(?:[^<>"\']|"[^"]*"|\'[^\']*\')*/>')


def repair_quote_before_slash(xml: str) -> str:
    """h="60/>  ->  h="60"/>   (the same repair the kernel applies; see part 1)"""
    return re.sub(
        r'<mxCell\b((?:\s+[\w:.\-]+="[^"]*")*)(\s+(?:x|y|w|h|width|height)="-?\d+(?:\.\d+)?)\s*/>',
        r'<mxCell\1\2"/>', xml)


def is_mx_cell_complete(xml: str) -> bool:
    """Whether the model's cell XML ended on a cell boundary rather than mid-element.

    Deliberately TOLERANT at the tail: some providers append the wrapper's closing tags
    (</root></mxGraphModel>), and that output is complete - treating it as truncated would
    send the model into an endless append_diagram loop. Style definitions alone are NOT cells.
    """
    trimmed = repair_quote_before_slash(STYLE_DEFINITION.sub("", xml)).strip()
    if not trimmed:
        return False
    last_self_close = trimmed.rfind("/>")
    last_cell_close = trimmed.rfind("</mxCell>")
    last_valid_end = max(last_self_close, last_cell_close)
    if last_valid_end == -1:
        return False
    # A "<mxCell" opened after the last </mxCell> must close itself; otherwise the trailing
    # "/>" belongs to a child such as <mxGeometry/> and the cell was never closed.
    last_cell_start = trimmed.rfind("<mxCell")
    if last_cell_start > last_cell_close and not SELF_CLOSING_CELL.match(trimmed[last_cell_start:]):
        return False
    end = last_valid_end + (len("</mxCell>") if last_cell_close > last_self_close else 2)
    return bool(TRAILING_CLOSERS.match(trimmed[end:]))


# ---------------- 2. canonical fingerprint ----------------
def fingerprint(model_xml: str) -> str:
    doc = minidom.parseString(model_xml)
    root = doc.getElementsByTagName("root")[0]
    rows = []
    for el in root.childNodes:
        if el.nodeType != 1:
            continue
        attrs = sorted((el.attributes.item(k).name, el.attributes.item(k).value)
                       for k in range(el.attributes.length))
        geoms = el.getElementsByTagName("mxGeometry")
        geo = sorted((geoms[0].attributes.item(k).name, geoms[0].attributes.item(k).value)
                     for k in range(geoms[0].attributes.length)) if geoms else []
        rows.append(f'{el.getAttribute("id")}|{attrs}|{geo}')
    return "\n".join(sorted(rows))


# ---------------- 3. the turn engine ----------------
class Turn:
    def __init__(self):
        self.canvas = BLANK
        self.log = []                          # every load, with its mode
        self.states = {}                       # toolCallId -> AiCanvasState
        self.processed = set()
        self.original = {}                     # toolCallId -> canvas before that call's preview
        self.partial = ""
        self.continuation_original = None
        self.retries = 0
        self.stopped = False
        self.notice = None
        self.last_output = None

    # -- the browser: previews never enter the undo stack, commits do --
    def load(self, xml: str, mode: str):
        self.canvas = xml
        self.log.append(mode)

    def preview(self, call_id: str, cells: str):
        self.original.setdefault(call_id, self.canvas)
        self.load(f"<mxGraphModel><root><mxCell id=\"0\"/><mxCell id=\"1\" parent=\"0\"/>{cells}</root></mxGraphModel>", "preview")

    def take_original(self):
        first = next(iter(self.original.values()), None)   # insertion order: the earliest wins
        self.processed.update(self.original.keys())
        self.original.clear()
        return first

    def commit(self, cells: str, call_id: str, exact: bool, base=None):
        if self.continuation_original is not None:
            self.load(self.continuation_original, "revert")   # one undo step for a joined drawing
        self.continuation_original = None
        xml = f'<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>{cells}</root></mxGraphModel>'
        self.load(xml, "commit")
        self.states[call_id] = {"fingerprint": fingerprint(xml), "exact": exact,
                                "base": fingerprint(base) if base else None}

    # -- client-side tool handlers --
    def display(self, call_id: str, cells: str):
        original = self.take_original()
        if not is_mx_cell_complete(cells):
            self.partial = cells
            if original is not None and self.continuation_original is None:
                self.continuation_original = original
            self.last_output = ("output-error", f"truncated; your output ended with: …{cells[-40:]}")
            return self.last_output
        self.partial = ""
        self.commit(cells, call_id, exact=True)
        self.last_output = ("output-available", "Successfully displayed the diagram.")
        return self.last_output

    def append(self, call_id: str, cells: str):
        if not self.partial:
            self.last_output = ("output-error", "There is no truncated diagram to continue.")
            return self.last_output
        combined = self.partial + cells
        if not is_mx_cell_complete(combined):
            self.partial = combined
            self.last_output = ("output-error", f"still truncated; now ends with: …{combined[-40:]}")
            return self.last_output
        self.partial = ""
        # exact=false: the canvas joins several model outputs, so the next message sends it whole
        self.commit(combined, call_id, exact=False)
        self.last_output = ("output-available", "Diagram completed and displayed.")
        return self.last_output

    # -- should the client send the turn again? --
    def should_send_again(self) -> bool:
        if self.stopped or self.last_output is None:
            return False
        state, _ = self.last_output
        if state != "output-error":
            self.retries = 0
            return False
        if self.retries >= MAX_RETRY:
            self.notice = "The model could not draw a valid diagram; automatic retries stopped."
            self.retries = 0
            return False
        self.retries += 1
        return True


# ---------------- 4. the canvas note ----------------
def diagram_for_message(history, page_xml, states):
    """history: newest last; a part is {type, toolCallId, state}."""
    send = {"xml": page_xml}
    reference = None
    edits = 0
    full_picture = False
    started_from = None

    def follows_on(fp):
        return started_from is None or started_from == fp

    for message in reversed(history):
        if full_picture:
            break
        if message["role"] == "user":
            sent = message.get("diagram")
            if sent and "xml" in sent:
                if not follows_on(fingerprint(sent["xml"])):
                    return send
                reference = reference or {"kind": "sent", "xml": sent["xml"]}
                full_picture = True
            continue
        if message["role"] != "assistant":
            continue
        for part in reversed(message.get("parts", [])):
            if part["type"] not in AI_CHANGE_TOOLS:
                continue
            state = states.get(part["toolCallId"])
            if state is None:
                if part["state"] == "output-available":
                    return send                  # changed before a reload: result unknown
                continue                         # a failed call changed nothing
            if part["state"] != "output-available":
                return send                      # on the canvas, but the model got an error
            if not state["exact"] or not follows_on(state["fingerprint"]):
                return send
            if reference is None:
                reference = {"kind": "ai", "state": state}
            if part["type"] == "tool-edit_diagram":
                edits += 1
                started_from = state["base"]
            else:
                full_picture = True
                break

    if reference is None or not full_picture or edits > MAX_EDITS_WITHOUT_DIAGRAM:
        return send
    now = fingerprint(page_xml)
    want = reference["state"]["fingerprint"] if reference["kind"] == "ai" else fingerprint(reference["xml"])
    return {"unchanged": True} if want == now else send


def draw(call_id, state="output-available"):
    return {"role": "assistant", "parts": [{"type": "tool-display_diagram", "toolCallId": call_id, "state": state}]}


def main() -> None:
    # 0. Truncation detection: the tail decides, and wrapper closers are NOT truncation
    shape = '<mxCell id="2" value="A" x="40" y="40" w="120" h="60"/>'
    edge = '<mxCell id="5" style="edgeStyle=orthogonalEdgeStyle;" source="2" target="3"/>'
    assert is_mx_cell_complete(shape + edge)
    assert is_mx_cell_complete(shape + "</root></mxGraphModel>")        # provider echo: complete
    assert is_mx_cell_complete('<mxStyle name="s" value="fillColor=#fff;"/>' + shape)
    assert is_mx_cell_complete('<mxCell id="2" x="1" y="2" w="3" h="4/>')   # repaired, then complete
    assert not is_mx_cell_complete(shape + '<mxCell id="3" value="x"')  # cut mid-attribute
    assert not is_mx_cell_complete('<mxCell id="2" vertex="1" parent="1"><mxGeometry as="geometry"/>')
    assert not is_mx_cell_complete('<mxStyle name="a" value="b"/>')     # styles alone are not cells
    assert not is_mx_cell_complete("   ")
    print("0. Truncation detection: 8 boundary cases behave as upstream specifies")

    # 1. Truncation and continuation: one undo step, exact=false
    t = Turn()
    head = '<mxCell id="2" value="A" x="0" y="0" w="80" h="40"/>'
    tail = '<mxCell id="3" value="B" x="0" y="100" w="80" h="40"/>'
    t.preview("c1", head)
    cut = head + '<mxCell id="4" value="C" x="0" y="200" w="8'
    assert t.display("c1", cut)[0] == "output-error"
    assert t.partial and t.continuation_original == BLANK
    assert t.append("c2", '0" h="40"/>' + tail)[0] == "output-available"
    assert t.log == ["preview", "revert", "commit"], t.log
    assert t.states["c2"]["exact"] is False and 'value="C"' in t.canvas
    print("1. Truncation -> append -> single commit. Load modes:", t.log)

    # 2. Retry budget: 3 automatic resends, then a notice; a success resets it
    t = Turn()
    for attempt in range(1, 5):
        t.display(f"bad{attempt}", '<mxCell id="9" value="x"')   # unbalanced quote: never complete
        allowed = t.should_send_again()
        assert allowed == (attempt <= MAX_RETRY), (attempt, allowed)
    assert t.notice and t.retries == 0
    t.display("good", head)
    assert t.should_send_again() is False and t.retries == 0
    t.stopped = True
    t.display("bad", '<mxCell id="9" value="x"')
    assert t.should_send_again() is False
    print("2. Retry budget: 3 resends, then stop; success and Stop both reset")

    # 3. takeOriginal: the canvas before the WHOLE group, not before the latest call
    t = Turn()
    t.preview("c1", head)                     # base = BLANK
    t.preview("c2", head + tail)              # base must still be BLANK
    assert t.take_original() == BLANK and not t.original and t.processed == {"c1", "c2"}
    print("3. takeOriginal returned the earliest base, and marked every preview processed")

    # 4. Canvas note decision table
    p0, p1, p2 = page("A"), page("B"), page("C")
    states = {"t1": {"fingerprint": fingerprint(p0), "exact": True, "base": None}}
    history = [{"role": "user", "parts": []}, draw("t1")]
    assert diagram_for_message(history, p0, states) == {"unchanged": True}
    assert "xml" in diagram_for_message(history, p1, states)                      # hand edit
    assert "xml" in diagram_for_message(history, p0, {})                          # reload, state lost
    assert "xml" in diagram_for_message(history, p0, {"t1": {**states["t1"], "exact": False}})
    assert "xml" in diagram_for_message(history, p0, {"t1": {**states["t1"], "fingerprint": "other"}})

    # a drawing, then five chained edits: the fifth exceeds the drift guard
    pages = [p0, p1, p2, page("D"), page("E"), page("F")]
    edits, prev = [], p0
    for i in range(1, 6):
        edits.append({"role": "assistant", "parts": [
            {"type": "tool-edit_diagram", "toolCallId": f"e{i}", "state": "output-available"}]})
        states[f"e{i}"] = {"fingerprint": fingerprint(pages[i]), "exact": True, "base": fingerprint(prev)}
        prev = pages[i]
    four = history + edits[:4]
    assert diagram_for_message(four, pages[4], states) == {"unchanged": True}
    assert "xml" in diagram_for_message(history + edits, pages[5], states)
    print("4. Note: unchanged / hand edit / reload / auto-fix / drift -> full canvas, as designed")

    # 5. A canvas sent with a message is a reference too, while it still matches
    sent = {"role": "user", "parts": [], "diagram": {"xml": p1}}
    assert diagram_for_message([sent], p1, {}) == {"unchanged": True}
    assert "xml" in diagram_for_message([sent], p2, {})
    print("5. A canvas sent earlier stays a valid reference until the canvas diverges")


if __name__ == "__main__":
    main()
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why does a successful `display_diagram` end the turn instead of letting the model reply?"**  
   **“为什么 `display_diagram` 成功后要结束回合，而不是让模型再说一句？”**  
   *Hint: the extra round trip re-uploads the diagram the model just wrote, for a sentence the user does not need—the canvas is the answer. Errors are the only case where the model has something to do.*  
   *提示：多出来的那一轮会把模型刚写完的图再传回去，只为一句用户不需要的话——画布本身就是回答。只有出错时模型才有事可做。*
2. **"A streamed preview is applied to the canvas; then the tool fails. What must happen?"**  
   **“流式预览已经画上去了，随后工具失败，必须做什么？”**  
   *Hint: revert to `originalXmlRef` for that tool call (and drop the pending continuation), otherwise the failed diagram stays on the canvas while the model believes it drew nothing.*  
   *提示：回退到该次工具调用的 `originalXmlRef`（并丢弃待续写的半成品），否则失败的图会留在画布上，而模型以为自己什么都没画。*
3. **"Why is `append_diagram`'s commit marked `exact: false`?"**  
   **“为什么 `append_diagram` 的提交要标 `exact: false`？”**  
   *Hint: the canvas is no longer one verbatim model output, so "did the user change it?" cannot be answered by comparing with what the model wrote. The next message must send the full canvas.*  
   *提示：画布已不是模型一次原样输出的结果，无法再用“与模型写出的内容比较”判断用户是否改过。下一条消息必须附完整画布。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can draw the turn state machine and say which transitions trigger a model request.  
      我能画出回合状态机，并说明哪些转移会触发模型请求。
- [ ] I can explain why the preview uses `mode: "preview"` and the commit uses `mode: "commit"`.  
      我能解释预览用 `mode: "preview"`、提交用 `mode: "commit"` 的原因。
- [ ] I can state the six rows of the canvas-note decision table and the reason each one sends the full canvas.  
      我能说出画布笔记决策表的六种情形，以及每种为何要发完整画布。
- [ ] I can explain why the truncation detector must accept trailing wrapper closing tags, and why styles alone are not complete output.  
      我能解释截断检测为何必须容忍尾部 wrapper 闭合标签，以及为何只有样式定义不算完整输出。
- [ ] I ran `turn_engine.py` and saw the truncation flow, the retry budget, the first-wins rule and the note decisions.  
      我运行了 `turn_engine.py`，验证了截断续写、重试预算、取最早规则与笔记决策。

## 📚 References | 参考资料

1. DayuanJiang — *next-ai-draw-io: `components/chat/chat-engine.tsx`, `hooks/use-diagram-streaming.ts`, `hooks/use-diagram-tools.ts` (Apache-2.0)*. <https://github.com/DayuanJiang/next-ai-draw-io>  
   next-ai-draw-io 的聊天引擎与客户端工具执行实现。
2. Vercel — *AI SDK UI: `useChat`, tool calling without `execute`, `sendAutomaticallyWhen`*. <https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage>  
   AI SDK 的 `useChat`、无 `execute` 的工具调用与自动重发文档。
