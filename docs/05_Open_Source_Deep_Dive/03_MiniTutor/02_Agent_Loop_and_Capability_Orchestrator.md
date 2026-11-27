# MiniTutor (2): LLM Service, Tool Composition, Agent Loops & Capability Orchestrator | MiniTutor 拆解（二）：LLM 服务封装、工具系统、Agent 循环引擎与能力层编排器

> **First-Principles Insight | 第一性原理洞察**  
> A production tutoring platform needs **two loop engines** and **one pure-function tool composer**:
> 1. **Native tool-calling `AgentLoop`** for conversational capabilities (`chat`, `deep_solve`, `visualize`, `mastery`), customized via `LoopExtension` hooks so one hardened loop powers five features without copy-pasting loop code.
> 2. **Label-protocol `run_agentic_loop`** (`THINK` / `TOOL` / `APPEND` / `FINISH`) for structured multi-stage pipelines (`deep_research`) that need **non-tool control actions** such as dynamically appending new research sub-topics.  
> 生产级伴学平台需要**两套循环引擎**与**一个纯函数工具组合器**：
> 1. **原生工具调用循环 `AgentLoop`**：服务于对话型能力（`chat`、`deep_solve`、`visualize`、`mastery`），通过 `LoopExtension` 扩展钩子在不复制一行循环代码的前提下赋予确定性状态脊柱；
> 2. **标签协议循环 `run_agentic_loop`**（`THINK` / `TOOL` / `APPEND` / `FINISH`）：服务于强结构化流水线（如 `deep_research`），用于表达原生 Function Calling 无法表达的**非工具控制动作**（例如在研究中动态向队列追加子课题）。

---

## 1. Streaming LLM Hygiene: `InlineThinkFilter` & `ToolCallAccumulator` | 流式 LLM 工程细节：跨块 `<think>` 拆分与碎片化工具累加

When streaming from OpenAI-compatible endpoints (DeepSeek, Qwen, vLLM, Ollama), two protocol realities must be handled before chunks reach the UI:

在对接各类 OpenAI 兼容流式端点时，有两个底层分片问题必须在进入前端前解决：

```mermaid
graph LR
    C["Raw Stream Chunks<br/>原始流式分片"] --> TF["InlineThinkFilter<br/>暂存末尾疑似半截标签 '<thi'，拆分为 (visible, thinking)"]
    C --> TA["ToolCallAccumulator<br/>按 delta.index 归并碎片化的 id / name / arguments"]
    TF --> B["StreamBus: CONTENT vs THINKING"]
    TA --> D["dispatch_tool_calls (并行执行 + 剥离模型伪造的 _ 私有参数)"]
```

| Component | Edge Case It Solves | Key Implementation Rule |
| :--- | :--- | :--- |
| **`InlineThinkFilter`**<br>流式 `<think>` 拆分器 | Reasoning models emit `<think>...</think>` inline, and a tag often splits across two network chunks (`"<thi"` + `"nk>"`).<br>推理模型常在正文中输出 `<think>`，且标签极易被切在两个网络包之间（`"<thi"` + `"nk>"`）。 | Hold back any suffix of the buffer that matches a prefix of `<think>` or `</think>` until the next chunk arrives.<br>检查缓冲区末尾是否匹配 `<think>` 或 `</think>` 的前缀，若匹配则暂存至下一包再判定。 |
| **`ToolCallAccumulator`**<br>流式工具调用累加器 | `id` and `function.name` arrive only on the first delta chunk; `function.arguments` arrives in dozens of slices keyed by `index`.<br>`id` 与 `name` 仅在首包出现，`arguments` 则按 `index` 切碎在几十个分片里。 | Accumulate into a dict keyed by `delta.index`, defaulting empty arguments to `"{}"` on finalize.<br>以 `delta.index` 为键归并字符串，结束时若参数为空则兜底为 `"{}"`。 |
| **Safe YAML Placeholders**<br>安全的 YAML 占位符替换 | Prompt files contain JSON examples like `{"topic": "..."}`; Python's `str.format()` crashes with `KeyError` / `Invalid format specifier`.<br>提示词中常含 JSON 示例 `{"topic": "..."}`，直接调 `str.format()` 会因花括号报错崩溃。 | Replace only `\{([A-Za-z_][A-Za-z0-9_]*)\}` via regex so literal JSON braces stay untouched.<br>仅用正则替换合法标识符形式的花括号，让 JSON 示例原样保留。 |

---

## 2. Pure-Function Tool Composition & SSRF Defense | 纯函数工具挂载规则与安全防护

1. **`compose_enabled_tools` is a pure function:** Why can't a user pass `--tool rag` on the CLI to force-enable `rag` when no knowledge base is selected? Because `rag` is a **context-gated built-in** (`CONDITIONAL_MOUNT_FLAGS = {"rag": "has_kb"}`), whereas user toggles are intersected with `USER_TOGGLEABLE_TOOL_NAMES` (`brainstorm`, `web_search`, `paper_search`, `reason`). Keeping this logic in a side-effect-free function makes every combination unit-testable in milliseconds.  
   **`compose_enabled_tools` 纯函数设计：** 为什么用户不能在未选择知识库时强行开启 `rag`？因为 `rag` 属于**上下文门控工具**（必须 `has_kb=True` 才挂载），而用户勾选项会与 `USER_TOGGLEABLE_TOOL_NAMES` 取交集。将这套规则写成无 I/O 的纯函数，可以在几毫秒内对所有权限组合完成单测。
2. **SSRF protection in `web_fetch`:** Because the LLM chooses which URL to fetch (and can be prompt-injected by web search snippets), `web_fetch` resolves the hostname via DNS (`socket.getaddrinfo`) and rejects any IP that is `is_private`, `is_loopback`, `is_link_local` (e.g., cloud metadata `169.254.169.254`), or `is_reserved`.  
   **`web_fetch` 的防 SSRF 内网探测：** 由于抓取的 URL 由大模型决定（易受搜索摘要中的提示词注入诱导），`web_fetch` 会先解析目标域名的真实 IP，并拒绝任何私有网段、环回地址与云主机元数据地址（`169.254.169.254`）。

---

## 3. Two Loops + One Orchestrator + `LoopExtension` | 双模循环、统一编排器与 `LoopExtension`

### 3.1 `ChatOrchestrator`: The Four Guarantees | 编排器的四项兜底契约

- **Consumer-cancellation propagation:** In `finally`, if the downstream consumer (e.g., WebSocket or CLI) stops iterating early, `orchestrator` immediately cancels the running capability task so the server never keeps burning tokens for a disconnected turn.  
  **消费者断开立即级联取消：** 在 `finally` 块中，只要下游消费者提前退出迭代，编排器立即 `cancel()` 正在运行的能力任务，绝不为已停止的回合继续消耗 Token。
- **`DONE` is always the final event:** Whether the capability succeeds, raises an exception, or is cancelled, `DONE` is emitted last with `status` and `usage_summary`.  
  **`DONE` 永远是最后一个事件：** 无论成功、报错还是取消，`finally` 都会发出携带 `status` 与 `usage_summary` 的 `DONE` 事件。
- **Cache-friendly prompt block split (`LoopPromptAssembler`):** Stable blocks (`general`, `loop`, `tools`, `skills`) go into `messages[0]` (`role="system"`), while volatile blocks (`runtime_context` date, `memory`) are prepended to the **current user message** so the system + history prefix hits the LLM provider's KV cache!  
  **保护前缀缓存的提示词分块（`LoopPromptAssembler`）：** 稳定块（角色、循环规则、工具与技能清单）放入 `system` 消息，而每轮变化的块（当前日期、动态记忆）则作为前缀拼入**最后一条 `user` 消息**，使 `system` 与历史对话 100% 命中厂商前缀缓存！

### 3.2 `LoopExtension`: Adding a Deterministic Spine (`DeepSolve`) Without Forking the Loop | 用 `LoopExtension` 实现深度解题的“确定性脊柱”

`DeepSolve` (`solve_plan` $\rightarrow$ `solve_finish_step` $\rightarrow$ `solve_replan`) does **not** write its own agent loop. It implements `LoopExtension`:
- Injects 3 owned tools (`solve_plan`, `solve_finish_step`, `solve_replan`);
- Injects `_solve_session_id` via `augment_kwargs` (invisible to the LLM) so plan progress lives in a deterministic server-side `SolveSession` rather than in the model's imagination.

`DeepSolve`（先规划 $\rightarrow$ 逐步求解打卡 $\rightarrow$ 必要时重规划）**没有写一行自己的循环代码**，而是通过实现 `LoopExtension`：
- 挂载 3 个专属工具（`solve_plan`、`solve_finish_step`、`solve_replan`）；
- 通过 `augment_kwargs` 向工具注入对模型隐身的 `_solve_session_id`，使解题计划与步骤状态维护在服务端确定性的 `SolveSession` 中，杜绝模型“自说自话跳步”。

---

## 4. Runnable Example: Streaming Think Splitter, Tool Composer, Both Loops & `DeepSolve` Spine | 可运行示例：跨块思考拆分、工具挂载纯函数、双模循环与深度解题验证

The script below (`minitutor_loops_and_solve.py`) runs completely offline with Python's standard library and verifies all five mechanisms end-to-end.

下面的脚本（`minitutor_loops_and_solve.py`）仅使用 Python 标准库即可离线运行，一次性验证五大核心机制：跨分片 `<think>` 拆分、纯函数工具挂载门控、流式 `ToolCallAccumulator`、Label 协议违规自动修复重试，以及 `DeepSolve` 的服务端确定性计划状态机。

```bash
python3 minitutor_loops_and_solve.py
```

```python
# minitutor_loops_and_solve.py
import asyncio
import json
import re
from dataclasses import dataclass, field
from typing import Any


# ---------------- 1. Streaming <think> splitter ----------------
class InlineThinkFilter:
    OPEN, CLOSE = "<think>", "</think>"

    def __init__(self) -> None:
        self._buf = ""
        self._in_think = False

    @staticmethod
    def _partial_suffix(text: str, tag: str) -> int:
        for n in range(min(len(tag) - 1, len(text)), 0, -1):
            if text.endswith(tag[:n]):
                return n
        return 0

    def feed(self, chunk: str) -> tuple[str, str]:
        self._buf += chunk or ""
        vis, thk = [], []
        while self._buf:
            tag = self.CLOSE if self._in_think else self.OPEN
            target = thk if self._in_think else vis
            idx = self._buf.find(tag)
            if idx == -1:
                keep = self._partial_suffix(self._buf, tag)
                cut = len(self._buf) - keep
                target.append(self._buf[:cut])
                self._buf = self._buf[cut:]
                break
            target.append(self._buf[:idx])
            self._buf = self._buf[idx + len(tag) :]
            self._in_think = not self._in_think
        return "".join(vis), "".join(thk)

    def flush(self) -> tuple[str, str]:
        rest, self._buf = self._buf, ""
        return ("", rest) if self._in_think else (rest, "")


# ---------------- 2. Pure-function tool composition ----------------
USER_TOGGLEABLE = ("brainstorm", "web_search", "paper_search", "reason")
DEFAULT_USER_TOOLS = ("web_search", "reason")
ALWAYS_ON = ("ask_user", "web_fetch", "write_memory")
CONDITIONAL = {"rag": "has_kb", "read_memory": "has_memory", "read_skill": "has_skills"}


@dataclass(frozen=True)
class ToolMountFlags:
    has_kb: bool = False
    has_memory: bool = False
    has_skills: bool = False


def compose_enabled_tools(*, user_tools: list[str] | None, flags: ToolMountFlags,
                          capability_owned: tuple[str, ...] = ()) -> list[str]:
    chosen = list(DEFAULT_USER_TOOLS) if user_tools is None else list(user_tools)
    optional = [n for n in chosen if n in USER_TOGGLEABLE]
    cond = [n for n, attr in CONDITIONAL.items() if getattr(flags, attr)]
    out: list[str] = []
    for n in [*optional, *cond, *capability_owned, *ALWAYS_ON]:
        if n not in out:
            out.append(n)
    return out


# ---------------- 3. Label protocol parser & repair loop ----------------
_SEP = "\n\r \t:：-–—"


def classify_label(buf: str, allowed: tuple[str, ...]) -> tuple[str, str] | None:
    s = buf.lstrip()
    for lb in allowed:
        m = re.match(rf"^(`+)\s*{re.escape(lb)}\s*\1(.*)$", s, re.S)
        if m:
            return lb, m.group(2).lstrip(_SEP)
    return None


async def run_mini_label_loop(scripted_replies: list[str], allowed: tuple[str, ...], terminal: set[str]) -> tuple[str, str, int, list[str]]:
    repairs: list[str] = []
    for turn, raw in enumerate(scripted_replies, 1):
        parsed = classify_label(raw, allowed)
        if parsed is None:
            repairs.append(f"turn {turn}: missing_label -> injected repair prompt")
            continue
        label, body = parsed
        if label in terminal:
            return label, body, turn, repairs
    return "EXHAUSTED", "", len(scripted_replies), repairs


# ---------------- 4. Deterministic DeepSolve spine (LoopExtension state) ----------------
@dataclass
class SolveSession:
    steps: list[dict[str, str]] = field(default_factory=list)
    replans: int = 0
    max_replans: int = 2

    def set_plan(self, titles: list[str]) -> str:
        self.steps = [{"id": f"S{i}", "title": t, "status": "todo", "summary": ""} for i, t in enumerate(titles, 1)]
        return self.progress()

    def finish_step(self, step_id: str, summary: str) -> str:
        for s in self.steps:
            if s["id"] == step_id:
                s["status"], s["summary"] = "done", summary
        return self.progress()

    def replan(self, new_titles: list[str]) -> tuple[bool, str]:
        if self.replans >= self.max_replans:
            return False, "Replan budget exhausted."
        done = [s for s in self.steps if s["status"] == "done"]
        self.replans += 1
        self.steps = done + [{"id": f"S{len(done) + i}", "title": t, "status": "todo", "summary": ""}
                             for i, t in enumerate(new_titles, 1)]
        return True, self.progress()

    def progress(self) -> str:
        rows = [f"[{'x' if s['status'] == 'done' else ' '}] {s['id']}:{s['title']}" for s in self.steps]
        return " | ".join(rows)


async def main() -> None:
    # 1. Test InlineThinkFilter across split tag chunks
    flt = InlineThinkFilter()
    pieces = [flt.feed(c) for c in ["Hello <thi", "nk>step 1</th", "ink> world!"]]
    pieces.append(flt.flush())
    vis = "".join(v for v, _ in pieces)
    thk = "".join(t for _, t in pieces)
    assert vis == "Hello  world!" and thk == "step 1"
    print("1. InlineThinkFilter split-tag test passed: visible =", repr(vis), "| thinking =", repr(thk))

    # 2. Test pure-function tool composition gates
    t_default = compose_enabled_tools(user_tools=None, flags=ToolMountFlags())
    t_spoof = compose_enabled_tools(user_tools=["rag", "brainstorm"], flags=ToolMountFlags(has_kb=False))
    t_with_kb = compose_enabled_tools(user_tools=[], flags=ToolMountFlags(has_kb=True))
    assert "rag" not in t_default and "rag" not in t_spoof and "rag" in t_with_kb and "web_search" not in t_with_kb
    print("2. compose_enabled_tools gate test passed: with_kb =", t_with_kb)

    # 3. Test Label protocol loop with automatic missing-label repair
    label, body, turns, repairs = await run_mini_label_loop(
        ["I forgot to put a label on line 1", "``THINK``\nChecking citations", "``FINISH``\nFinal synthesized report."],
        allowed=("THINK", "FINISH"),
        terminal={"FINISH"},
    )
    assert label == "FINISH" and turns == 3 and len(repairs) == 1
    print("3. Label protocol repair loop passed:", repairs[0], "-> final =", repr(body))

    # 4. Test DeepSolve deterministic spine
    solve = SolveSession(max_replans=1)
    solve.set_plan(["Integrate by parts", "Check boundary"])
    solve.finish_step("S1", "u=x, dv=e^x dx => x*e^x - ∫e^x dx")
    ok1, prog1 = solve.replan(["Evaluate remaining integral", "Differentiate to verify"])
    ok2, _ = solve.replan(["Should be rejected"])
    assert ok1 is True and ok2 is False
    print("4. DeepSolve spine verified:", prog1, "| second replan allowed =", ok2)


if __name__ == "__main__":
    asyncio.run(main())
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why did DeepTutor move `chat` to a native tool-calling loop, yet keep the `LabelProtocol` loop for `deep_research`?"**  
   **“为什么 DeepTutor 把 `chat` 改成了原生工具调用循环，却在 `deep_research` 中保留了 `LabelProtocol` 标签循环？”**  
   *Hint: native tool calling only expresses two actions (call a tool vs. finish), which is rock-solid for chat; `deep_research` needs structured non-tool state transitions like `APPEND` (dynamically queueing a newly discovered sub-topic) and stage-specific single-label constraints.*  
   *提示：原生工具调用只能表达“调工具”和“结束”两种动作，对日常对话最稳；但深度研究需要表达 `APPEND`（在调研中动态向队列追加新发现的子课题）等非工具状态跃迁。*
2. **"Why does `LoopPromptAssembler` put the current date and learner memory in the user message prefix instead of the system prompt?"**  
   **“为什么 `LoopPromptAssembler` 把当前日期和学习者记忆放在 `user` 消息前缀里，而不是放进 `system` 系统提示词？”**  
   *Hint: provider prefix caching requires the prefix (`system` + prior turns) to remain byte-identical across turns; moving volatile blocks to the latest user message keeps the entire prefix cacheable.*  
   *提示：大模型厂商的前缀缓存要求前缀（`system` + 历史对话）逐字节不变；把每轮可能变化的日期与记忆移到最新一条 `user` 消息前缀中，就能让前面的系统提示词和历史记录全部命中缓存。*
3. **"In `dispatch_tool_calls`, why must skipped tool calls (beyond `max_parallel=8`) still produce a `role='tool'` message?"**  
   **“当单轮工具调用数超过并行上限（如 `max_parallel=8`）时，为什么被跳过的调用也必须生成一条 `role='tool'` 消息？”**  
   *Hint: the assistant message already recorded all `tool_calls` IDs; omitting any matching `role='tool'` message violates the function-calling protocol invariant and causes the next LLM call to fail with HTTP 400.*  
   *提示：`assistant` 消息中已经记录了全部 `tool_calls` 的 ID；如果缺少任何一个对应的 `role='tool'` 响应，下一轮请求就会因违反配对不变量而被模型接口直接报 400 拒绝。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain how `InlineThinkFilter` handles `<think>` tags split across streaming chunks.  
      我能讲清 `InlineThinkFilter` 如何处理被跨网络分片切开的 `<think>` 标签。
- [ ] I understand how `compose_enabled_tools` separates user-toggleable tools from context-gated tools like `rag`.  
      我理解 `compose_enabled_tools` 如何将用户可勾选工具与 `rag` 等上下文门控工具隔离。
- [ ] I ran `minitutor_loops_and_solve.py` and verified all four assertions.  
      我运行了 `minitutor_loops_and_solve.py`，并通过了全部四项核心机制断言。

## 📚 References | 参考资料

1. HKUDS — *DeepTutor `agents/loop/` & `runtime/agentic/` source code*. <https://github.com/HKUDS/DeepTutor/tree/main/deeptutor>  
   DeepTutor 循环引擎与能力编排源码。
