# Next AI Draw.io (3): Visual Validation, Security, MCP & Desktop Delivery | next-ai-draw-io 拆解（三）：视觉校验、安全防护、MCP 与桌面交付

> **First-Principles Insight | 第一性原理洞察**  
> Valid XML is not a good diagram. Overlaps, connectors crossing through unrelated shapes and text spilling out of its box are all *rendering* facts: they depend on measured font sizes and geometry that the XML does not state. The only reliable judge is a pair of eyes—so the project screenshots the canvas and asks a vision model. And because that check is a second, fallible, paid service, it must be **advisory**: it never blocks the user, never loops forever, and never fails the turn on its own error.  
> XML 合法 ≠ 图好看。图形重叠、连线穿过无关图形、文字溢出边框，这些都是**渲染**层面的事实：它们取决于实测字号与几何，XML 本身并不陈述。唯一可靠的裁判是“眼睛”——所以项目把画布截图，交给视觉模型判断。又因为这是一项额外的、可能失败的、要花钱的服务，它必须是**建议性**的：绝不阻塞用户、绝不无限循环、自身出错时绝不让回合失败。

---

## 1. Commit First, Judge Second | 先提交，再评判

```mermaid
graph LR
    A["display_diagram committed 已提交"] --> B["wait 100 ms 等待渲染"]
    B --> C["capturePng 截图"]
    C --> D["POST /api/validate-diagram"]
    D -->|valid 通过| E["output: success"]
    D -->|invalid 不合格| F["output-error: issues + suggestions + current XML"]
    F --> G["automatic resend 自动重发"]
    G --> H["model fixes with edit_diagram 模型局部修正"]
    D -->|service error 服务异常| E
```

The ordering is deliberate. Validating **before** committing would mean the user watches an unusable diagram, waits, and then watches it disappear if the check fails. Committing first has three consequences the design depends on:

这个顺序是刻意的。若**先校验后提交**，用户会先看到一张不可用的图，等待，然后在校验失败时看着它消失。先提交带来三个设计所依赖的后果：

1. The diagram is on the canvas when the check runs—so pressing Stop, switching chats or editing by hand leaves a **valid, versioned** diagram, not a lost one.  
   校验运行时图已经在画布上——此时按停止、切会话或手改，留下的都是一张**有效的、有版本的**图，而不是白干。
2. A failed check returns `output-error`, which routes into the **same retry machinery** as an invalid XML (the resend rule of the previous chapter). No second control flow.  
   校验不通过返回 `output-error`，直接复用与“XML 非法”**相同的重试机制**（上一章的自动重发规则）。不需要第二套控制流。
3. The fix (`edit_diagram`) becomes its own version, so the user can step back to the checked-but-flawed drawing at any time.  
   修正（`edit_diagram`）本身成为一个新版本，用户随时可以退回那张“检查过但有瑕疵”的图。

| Rule 规则 | Reason 理由 |
| :--- | :--- |
| **At most 3 checks per user turn**<br>**每个用户回合最多 3 次检查** | Each check is a paid vision call; a model that cannot fix the layout would otherwise loop until the budget dies.<br>每次检查都是一次付费视觉调用；修不好布局的模型会一直循环到预算耗尽。 |
| **After the 3rd failure: accept and record**<br>**第 3 次仍失败：接受并记录** | The user keeps a usable diagram plus a note that issues were seen—better than no diagram.<br>用户得到一张可用的图，并附带“已发现问题”的说明——好过没有图。 |
| **Errors are fail-open (`PASS`)**<br>**自身错误一律放行（`PASS`）** | The checker is a quality gate, not a dependency; its outage must not stop drawing.<br>校验器是质量门禁，不是依赖项；它挂掉不能阻断画图。 |
| **Only `critical` issues fail**<br>**只有 `critical` 才算不合格** | Warnings (crowding, uneven spacing) are style opinions; failing on them produces endless churn.<br>警告（拥挤、间距不均）是风格偏好；据此判失败会陷入无休止的返工。 |

```ts
export const VALIDATION_SYSTEM_PROMPT = `You review rendered draw.io diagrams for visual quality...
Set valid=false ONLY when there is at least one critical issue.
Describe each issue so it can be fixed: name the shapes by their visible labels and say where they are.
Suggestions are short, actionable layout fixes ("move 'Cache' 80 px down", ...).
Do not report colors or style preferences.`
```

The prompt's last two lines matter as much as the schema: **"name the shapes by their visible labels"** turns the vision model's output into something `edit_diagram` can act on, and **"do not report colors"** keeps a style-preferring model from rejecting perfectly good diagrams.

提示词最后两句和 schema 同样重要：**“用可见标签指认图形”**让视觉模型的输出能被 `edit_diagram` 直接执行；**“不要评价颜色”**避免偏好某种风格的模型把好图判坏。

---

## 2. The Trust Boundary Is the Browser | 信任边界在浏览器

Everything the client sends is attacker-controlled in a public deployment: headers that choose the model and the endpoint, message history, file attachments, an image to validate. Five guards stand between that input and your cloud bill—or your internal network.

在公开部署中，客户端发来的一切都受攻击者控制：选择模型与端点的请求头、消息历史、附件、待校验的图片。五道守卫隔在这份输入与你的云账单——或你的内网——之间。

| Threat 威胁 | Guard 防护 |
| :--- | :--- |
| Your key is "phished" to an attacker's endpoint.<br>你的 Key 被“钓”到攻击者端点。 | A user-supplied `baseUrl` is refused unless the user brings **their own key**.<br>客户端指定 `baseUrl` 时必须自带 Key，否则拒绝。 |
| Your key runs the most expensive model.<br>你的 Key 被用来跑最贵的模型。 | On server resources, only whitelisted model ids are allowed.<br>使用服务端资源时，只允许白名单内的模型 ID。 |
| Fake history rewrites the system prompt.<br>伪造历史篡改系统提示词。 | Client-sent `system` messages are dropped.<br>客户端发来的 `system` 消息被丢弃。 |
| The server fetches an arbitrary URL for the user.<br>服务端替用户下载任意 URL。 | Attachments must be `data:` URLs with size and count limits; URL parsing refuses private addresses.<br>附件必须是 `data:` URL 并限制大小与数量；URL 解析拒绝私网地址。 |
| Someone else's page posts to your API with the user's cookies.<br>别人的页面借用户 Cookie 调你的 API。 | JSON-only body (forces a CORS preflight) + `Sec-Fetch-Site` check.<br>只收 JSON 请求体（强制 CORS 预检）+ `Sec-Fetch-Site` 检查。 |
| Traffic farming on your key.<br>用你的 Key 刷量。 | Access code, per-IP daily quota, and an origin secret that only your CDN knows.<br>访问码、按 IP 的每日配额，以及只有你的 CDN 知道的回源密钥。 |

```ts
// A URL chosen by the client must never receive the server's key
if (clientUrl && !clientKey && def.credential === "apiKey") {
    throw new ModelConfigError("A custom base URL requires your own API key.")
}
const serverKey = clientUrl ? undefined : process.env[`${def.envPrefix}_API_KEY`]
```

### 2.1 SSRF is about resolution, not spelling | SSRF 的关键在解析，不在字符串

`http://127.0.0.1:11434` is easy to block. The hard cases are `http://2130706433`, `http://[::1]`, `http://metadata.google.internal`, and a public hostname whose **DNS answer** is `169.254.169.254`. The rule is therefore: parse, then check the **resolved** addresses, then check again after **every redirect**—and strip credentials when a redirect changes origin.

`http://127.0.0.1:11434` 很好拦。难的是 `http://2130706433`、`http://[::1]`、`http://metadata.google.internal`，以及一个**DNS 解析结果**是 `169.254.169.254` 的公网域名。因此规则是：先解析，再检查**解析出的每个地址**，并且在**每一次重定向**后再检查一遍——跨源重定向时还要剥掉凭证头。

> Both deployment profiles need the same code with opposite defaults: a desktop app **must** reach `127.0.0.1` (local Ollama, vLLM), a public site **must not**. `ALLOW_PRIVATE_URLS` is the switch; the desktop build sets `MINIDRAW_DESKTOP=1` and turns it on.  
> 两种部署需要同一份代码、相反的默认值：桌面端**必须**能连 `127.0.0.1`（本地 Ollama、vLLM），公网站点**必须不能**。开关是 `ALLOW_PRIVATE_URLS`，桌面版设 `MINIDRAW_DESKTOP=1` 并将其打开。

### 2.2 Quota only where money is spent | 配额只加在花钱的地方

`countsQuota = isQuotaEnabled() && resolved.onServerResources && userId !== "anonymous"` — a user burning their own key costs you nothing, and an unidentified caller cannot be metered at all. Tokens are recorded in `onStepFinish`, not at the end of the stream, because a stopped or failed later step has already spent them.

`countsQuota = isQuotaEnabled() && resolved.onServerResources && userId !== "anonymous"` —— 用户烧自己的 Key 不花你的钱，而无法识别的调用者根本无法计量。Token 在 `onStepFinish` 记录而不是流结束时记录，因为后续步骤即使被停止或失败，这些 Token 也已经花掉了。

---

### 2.3 This is not theoretical: the project's own CVEs | 这不是纸上推演：该项目自身的 CVE

The guards above are not a checklist invented for a tutorial—**this project has been hit on exactly these surfaces.** Five advisories were published against versions ≤ 0.4.16 in 2026, and two of them map one-to-one onto mechanisms described in this very chapter:

上面这些守卫不是为教学编出来的清单——**该项目本身正是在这些面上被攻破的。** 2026 年针对 ≤ 0.4.16 版本公开了五条通告，其中两条与本章所讲的机制一一对应：

| CVE | Surface 攻击面 | Maps to 对应本文机制 |
| :--- | :--- | :--- |
| **CVE-2026-72777** | SSRF via `POST /api/parse-url` (≤ 0.4.16)<br>经 `POST /api/parse-url` 的 SSRF | §2.1 — the "turn a web page into a diagram" endpoint is a server-side fetcher; private-address checks after resolution and on every redirect are mandatory, not optional.<br>§2.1——“把网页画成图”的端点本质是服务端抓取器；解析后与每次重定向后的私网校验是必需项，不是可选项。 |
| **CVE-2026-50755** | Information disclosure via the `X-Forwarded-For` header<br>经 `X-Forwarded-For` 头的信息泄露 | §2.2 — a client-settable header must never be trusted as identity; use the header **your** CDN writes (`CLIENT_IP_HEADER`) plus an origin secret.<br>§2.2——客户端可设置的请求头绝不能当身份依据；要用**你自己**的 CDN 写入的头（`CLIENT_IP_HEADER`）并配合回源密钥。 |
| **CVE-2026-50756** | Sensitive information disclosure<br>敏感信息泄露 | §2 — provider errors and config echoes are a leak channel; on server resources, never return the provider's raw text.<br>§2——供应商错误与配置回显都是泄露通道；使用服务端资源时绝不回传供应商原文。 |
| **CVE-2026-50758** | Stored/reflected XSS leading to RCE (0.4.13)<br>跨站脚本致远程代码执行 | Model output is untrusted input. Diagram labels are HTML (`html=1`); rendering them anywhere outside the sandboxed draw.io iframe needs escaping.<br>模型输出是不可信输入。图形标签本身就是 HTML（`html=1`），在 draw.io 沙箱 iframe 之外渲染它们必须转义。 |
| **CVE-2026-73037** | Reflected XSS via the `mcp` query parameter<br>经 `mcp` 查询参数的反射型 XSS | Query parameters that drive the MCP preview page must be validated, not interpolated into HTML.<br>驱动 MCP 预览页的查询参数必须校验，不能直接插进 HTML。 |

**Practical takeaway | 实操结论**: pin **≥ 0.4.17** (or the latest release) rather than tracking `main`, and if you self-host publicly, treat `/api/parse-url`, the quota identity header and any page that reflects a query parameter as the three places to audit first. When you adopt this architecture in your own product, the SSRF guard and the "never trust a client header as identity" rule are the two cheapest defences with the highest payoff.

**实操结论**：固定到 **≥ 0.4.17**（或最新发布版）而不是跟随 `main`；若对公网自托管，优先审计三处——`/api/parse-url`、配额身份头，以及任何会回显查询参数的页面。把这套架构搬进自己产品时，SSRF 防护与“绝不把客户端请求头当身份”是性价比最高的两道防线。

> The lesson for a reader is the uncomfortable one: a 36k-star project with a thoughtful security checklist **still shipped an SSRF in the one endpoint whose job is to fetch a URL**. Defences have to live in the code path, not in the README.  
> 对读者而言，这个教训并不好受：一个 3.6 万 Star、且写有周全安全清单的项目，**仍然在“唯一一个职责就是抓取 URL”的端点上发布了 SSRF 漏洞**。防护必须落在代码路径里，而不是写在 README 上。

---

## 3. MCP: The Same Kernel Behind stdio | MCP：同一套内核挂在 stdio 之上

The MCP server exposes the drawing kernel to Claude Code, Cursor, Codex or VS Code, keeping a **local browser preview** in sync. The interesting choices are not the tool list but the two transports it stitches together.

MCP Server 把绘图内核暴露给 Claude Code、Cursor、Codex、VS Code，同时维持一个**本地浏览器预览**同步。有意思的不是工具清单，而是它缝合起来的两种传输。

```mermaid
graph LR
    A["Agent (stdio JSON-RPC)"] --> B["MCP server (Node)"]
    B --> C["kernel: lib/drawio/* (linkedom DOM)"]
    B --> D["HTTP 127.0.0.1:6010"]
    D -->|GET /api/state every 1 s| E["preview.html + embedded draw.io"]
    E -->|POST sync / export / edit| D
```

**Why a mailbox over polling instead of WebSockets | 为什么用“信箱 + 轮询”而不是 WebSocket**: everything the server needs from the page—the current canvas, a PNG export, the user's selection—is written into a field of the `/api/state` response; the page answers on its next poll (1 s) and the tool waits in memory for the reply. It is a few dozen lines, it self-heals when the tab reloads, and a **throttled background tab is easy to detect** (no poll for > 5 s → tell the user to bring the tab forward). A socket would be lower latency and considerably more state to keep correct.
服务端需要页面做的事——当前画布、PNG 导出、用户选区——都写进 `/api/state` 响应的某个字段；页面在下一次轮询（1 秒）时完成并 POST 回来，工具侧在内存里等结果。几十行代码，标签页刷新即自愈，而且**后台标签页被浏览器节流很容易检测**（超过 5 秒无轮询 → 提示用户把标签页切到前台）。Socket 延迟更低，但要维护的状态多得多。

**The stdio rule | stdio 的铁律**: stdout carries JSON-RPC and nothing else; every log goes to `console.error`. A single `console.log` corrupts the protocol—and the failure looks like "the client won't connect", not like a logging bug.
stdout 只承载 JSON-RPC，其他一概不行；所有日志走 `console.error`。一个 `console.log` 就会破坏协议——而且症状看起来是“客户端连不上”，不像日志的锅。

**The edit gate compares content | 编辑闸门比较内容**: the user may drag shapes in the preview at any time, so an edit built on the model's memory of the canvas can hit stale ids. Before applying, the server compares the canvas the model last saw with the canvas now, using the **fingerprint from chapter 1**; on mismatch it refuses and **returns the current page inside the error**, so the retry needs no extra `get_diagram`. (An earlier version used "must have read within 30 s", which punished slow clients—issue #885.)

用户随时可能在预览页里拖动图形，因此基于模型“记忆中的画布”发起的编辑会打到过期的 ID。应用之前，服务端用**第 1 章的指纹**比较“模型最后看到的画布”与“此刻的画布”；不一致就拒绝，并**在错误里直接附上当前页**，重试无需再调 `get_diagram`。（早期版本用“30 秒内必须读过”的时间规则，误伤了慢客户端——issue #885。）

| Tool 工具 | Runs where 执行位置 | Purpose 用途 |
| :--- | :--- | :--- |
| `start_session` | server | open the preview, return the drawing guide |
| `create_new_diagram` | server | replace the canvas (compact cells only) |
| `edit_diagram` | server | update / add / delete by id, all-or-nothing |
| `append_diagram` | server | finish a drawing cut off by an output limit |
| `get_diagram` / `get_selection` | server + page | read the canvas / the user's selected shapes |
| `screenshot_diagram` | page → server | PNG as MCP image content, so the agent can *look* |
| `export_diagram` | page → server | `.drawio` / `.png` / `.svg` / editable `.drawio.svg` |
| `get_shape_library` | server | icon library docs, whitelisted by name |
| `restore_version` | server | undo one version (ring buffer of 20) |

> Only `screenshot_diagram` gives the agent eyes; without it the MCP server would be drawing blind, which is why the Web app's VLM check and the MCP screenshot tool are the same idea in two places.  
> 只有 `screenshot_diagram` 让 Agent 有了眼睛；没有它，MCP Server 就是在盲画——这也说明了为什么 Web 端的 VLM 校验与 MCP 的截图工具本质上是同一个想法在两处的落地。

---

## 4. Same Kernel, Three Deliveries | 一套内核，三种交付

| Form 形态 | What changes 变的部分 | What does not 不变的部分 |
| :--- | :--- | :--- |
| **Web (Next.js)**<br>**Web 版** | Server-side keys, quota, SSRF guard, access code.<br>服务端 Key、配额、SSRF 防护、访问码。 | Kernel, tools, chat engine.<br>内核、工具、聊天引擎。 |
| **Desktop (Electron)**<br>**桌面版** | Loopback-only server, **fixed port**, no `.env` in the bundle, offline draw.io.<br>仅回环地址的服务、**固定端口**、安装包内无 `.env`、离线 draw.io。 | Same.<br>同上。 |
| **MCP server**<br>**MCP Server** | stdio JSON-RPC + a local preview page that polls a mailbox.<br>stdio JSON-RPC + 轮询信箱的本地预览页。 | Same.<br>同上。 |

Three delivery details are worth remembering:

三个交付细节值得记住：

- **The desktop app must keep its port stable.** `localStorage` (the user's keys and model config) and `IndexedDB` (sessions) are scoped by **origin**—`http://127.0.0.1:13370` and `:13371` are different origins, so a random port makes every session vanish on restart.  
  **桌面端必须保持端口稳定。** `localStorage`（用户的 Key 与模型配置）和 `IndexedDB`（会话）按 **origin** 隔离——`http://127.0.0.1:13370` 与 `:13371` 是两个 origin，随机端口会让用户重启后所有会话“消失”。
- **The build strips `.env*` from the packaged standalone output.** Otherwise the build machine's API keys ship inside every installer.  
  **构建时从打包产物中删除 `.env*`。** 否则构建机的 API Key 会被打进每个安装包。
- **The MCP server's edit gate compares content, not time.** A separate agent may edit the same canvas; the gate refuses an edit to a canvas the model has not seen and returns the current page in the error, so the retry needs no extra read.  
  **MCP Server 的编辑闸门比较内容而非时间。** 另一个 Agent 可能也在改同一张画布；闸门拒绝对“模型没见过的画布”动手，并在错误里附上当前页，重试无需额外读取。

---

## 5. Runnable Example: The Checker Loop, the SSRF Classifier, the Quota and the Limit Fallback | 可运行示例：校验回路、SSRF 分类器、配额与上限回退

```bash
python3 quality_and_guards.py
```

```python
# quality_and_guards.py
import ipaddress
import re
from urllib.parse import urlparse

BUDGET_PER_TURN = 3
CRITICAL = "critical"


# ---------------- 1. VLM check loop: advisory, bounded, fail-open ----------------
class Validator:
    """Stands in for /api/validate-diagram: a vision model with structured output."""

    def __init__(self, verdicts, raises=None):
        self.verdicts = list(verdicts)
        self.raises = raises or []

    def check(self, png: str):
        if self.raises:
            raise self.raises.pop(0)          # timeout, 500, model refused: the caller sees an error
        return self.verdicts.pop(0)


def issue(kind="overlap", severity=CRITICAL, text="'Cache' covers 'API'"):
    return {"type": kind, "severity": severity, "description": text}


class Turn:
    def __init__(self, validator):
        self.validator = validator
        self.used = 0
        self.stopped = False
        self.outputs = []                      # (state, text)

    def validation_budget(self) -> bool:
        return self.used < BUDGET_PER_TURN

    def after_display(self, png: str, current_xml: str):
        ok = ("output-available", "Successfully displayed the diagram.")
        if not png or self.stopped or not self.validation_budget():
            self.outputs.append(ok)
            return ok
        self.used += 1
        try:
            result = self.validator.check(png)
        except Exception:                      # fail-open: the checker's outage is not the user's problem
            self.outputs.append(ok)
            return ok
        if result["valid"]:
            self.outputs.append(ok)
            return ok
        if self.used >= BUDGET_PER_TURN:       # accept, but tell the model what was seen
            out = ("output-available", f"Diagram displayed (issues noted, max retries reached): {len(result['issues'])}")
            self.outputs.append(out)
            return out
        lines = ["The rendered diagram has visual problems. Fix them:"]
        lines += [f"- [{i['severity']}] {i['type']}: {i['description']}" for i in result["issues"]]
        lines += ["Suggestions:", *[f"- {s}" for s in result["suggestions"]]]
        lines += ["Use edit_diagram for local fixes (move shapes, add waypoints), or display_diagram to redraw.",
                  "Current diagram XML:", current_xml]
        out = ("output-error", "\n".join(lines))
        self.outputs.append(out)
        return out


def result(valid, *issues, suggestions=()):
    return {"valid": valid, "issues": list(issues), "suggestions": list(suggestions)}


# ---------------- 2. SSRF: parse, then check every resolved address ----------------
RESERVED_V4 = [ipaddress.ip_network(n) for n in (
    "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16",
    "172.16.0.0/12", "192.0.0.0/24", "192.168.0.0/16", "198.18.0.0/15", "224.0.0.0/4", "240.0.0.0/4",
)]
RESERVED_V6 = [ipaddress.ip_network(n) for n in ("::1/128", "fc00::/7", "fe80::/10", "ff00::/8")]


def is_private_ip(text: str) -> bool:
    ip = ipaddress.ip_address(text)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return any(ip in net for net in (RESERVED_V4 if ip.version == 4 else RESERVED_V6))


def is_private_url(url: str, resolve=lambda host: []) -> bool:
    """The literal host is checked first; a name is checked by what it resolves to."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        return True                            # file:, gopher:, data: — nothing to talk to
    host = (parsed.hostname or "").strip("[]").lower()
    if not host:
        return True
    if host == "localhost" or host.endswith(".localhost") or host.endswith(".internal"):
        return True
    try:
        return is_private_ip(host)
    except ValueError:
        pass                                   # not an IP literal: resolve it
    addresses = resolve(host)
    return any(is_private_ip(a) for a in addresses)   # one private answer is enough


# ---------------- 3. Quota: only on server resources, per user, per day and per minute ----------------
class Quota:
    def __init__(self, requests=10, tokens=200_000, tpm=20_000):
        self.limits = {"requests": requests, "tokens": tokens, "tpm": tpm}
        self.usage = {}

    def _current(self, user, day, minute):
        u = self.usage.get(user)
        if u is None or u["day"] != day:
            u = {"day": day, "requests": 0, "tokens": 0, "minute": minute, "minuteTokens": 0}
            self.usage[user] = u
        if u["minute"] != minute:
            u["minute"], u["minuteTokens"] = minute, 0
        return u

    def take(self, user, day, minute, on_server_resources=True, counted=True):
        if not (counted and on_server_resources and user != "anonymous"):
            return {"allowed": True, "metered": False}   # the user's own key: not our bill
        u = self._current(user, day, minute)
        for name, key, limit in (("request", "requests", self.limits["requests"]),
                                 ("token", "tokens", self.limits["tokens"]),
                                 ("tpm", "minuteTokens", self.limits["tpm"])):
            if u[key] >= limit:
                return {"allowed": False, "type": name, "used": u[key], "limit": limit}
        u["requests"] += 1
        return {"allowed": True, "metered": True}

    def record_tokens(self, user, day, minute, tokens):
        u = self._current(user, day, minute)
        u["tokens"] += tokens
        u["minuteTokens"] += tokens


# ---------------- 4. Output-limit fallback: read the provider's real ceiling, retry once ----------------
LIMIT_HINT = re.compile(r"max(?:imum)?[_\s-]*(?:output[_\s-]*|completion[_\s-]*|new[_\s-]*)?tokens?", re.I)


def parse_output_limit(message: str, status: int):
    if status not in (400, 422) or not LIMIT_HINT.search(message):
        return None
    numbers = [int(n) for n in re.findall(r"\b(\d{3,6})\b", message)]
    numbers = [n for n in numbers if n >= 256]
    return min(numbers) if numbers else None


def stream_with_fallback(model_limit, asked):
    """Returns (max_tokens_actually_used, attempts)."""
    if asked <= model_limit:
        return asked, 1
    # the message carries the ceiling, not the status code (that is a separate field)
    error = f"max_tokens must be <= {model_limit}, but {asked} was requested"
    limit = parse_output_limit(error, 400)
    if limit is None or limit >= asked:
        raise RuntimeError(error)
    return limit, 2


def main() -> None:
    # 1. Checker loop
    t = Turn(Validator([result(False, issue()),
                        result(False, issue("edge_routing", CRITICAL, "'login -> db' crosses 'API'")),
                        result(True)]))
    states = [t.after_display("data:image/png;base64,...", "<mxCell id=\"5\" value=\"Cache\"/>")[0] for _ in range(3)]
    assert states == ["output-error", "output-error", "output-available"], states   # fixed on the 3rd
    assert t.used == 3 and t.outputs[-1][0] == "output-available"
    t = Turn(Validator([result(False, issue())] * 5))
    for _ in range(5):
        state, text = t.after_display("png", "xml")
    assert t.used == 3, t.used                     # the budget, not the model's enthusiasm, decides
    assert any("issues noted" in text for _, text in t.outputs)   # 3rd failure: accepted, with a note
    assert t.outputs[-1][0] == "output-available"  # later calls in the turn are not checked at all
    t = Turn(Validator([], raises=[TimeoutError("validator timeout")]))
    assert t.after_display("png", "xml")[0] == "output-available"   # fail-open
    t = Turn(Validator([result(False, issue())]))
    t.stopped = True
    assert t.after_display("png", "xml")[0] == "output-available" and t.used == 0
    print("1. Checker: 3 per turn, critical-only, fail-open, no check after Stop")

    # 2. SSRF classifier
    dns = {"metadata.google.internal": ["169.254.169.254"], "evil.example": ["10.0.0.7"],
           "api.openai.com": ["104.18.6.192"]}
    assert is_private_url("http://127.0.0.1:11434/v1", dns.get)
    assert is_private_url("http://[::1]:8080", dns.get)
    assert is_private_url("http://169.254.169.254/latest/meta-data", dns.get)
    assert is_private_url("http://metadata.google.internal/", dns.get)
    assert is_private_url("http://evil.example/v1", dns.get)      # public name, private answer
    assert is_private_url("file:///etc/passwd", dns.get)
    assert not is_private_url("https://api.openai.com/v1", dns.get)
    print("2. SSRF: loopback, link-local, .internal, private DNS answer and non-HTTP are refused")

    # 3. Quota
    q = Quota(requests=2, tokens=1000, tpm=100)
    assert q.take("1.2.3.4", "2026-11-26", 1)["allowed"]
    assert q.take("1.2.3.4", "2026-11-26", 1)["allowed"]
    blocked = q.take("1.2.3.4", "2026-11-26", 1)
    assert blocked == {"allowed": False, "type": "request", "used": 2, "limit": 2}
    assert q.take("1.2.3.4", "2026-11-26", 2)["allowed"] is False   # new minute, daily cap still hit
    assert q.take("5.6.7.8", "2026-11-26", 1)["allowed"]           # per user
    assert q.take("1.2.3.4", "2026-11-27", 1)["allowed"]           # new day resets
    assert q.take("9.9.9.9", "2026-11-27", 1, on_server_resources=False) == {"allowed": True, "metered": False}
    q2 = Quota(requests=100, tokens=1000, tpm=100)
    q2.record_tokens("u", "2026-11-26", 5, 120)
    assert q2.take("u", "2026-11-26", 5) == {"allowed": False, "type": "tpm", "used": 120, "limit": 100}
    print("3. Quota: per user per day, TPM window, own key not metered")

    # 4. Output-limit fallback
    assert parse_output_limit("max_tokens must be <= 8192", 400) == 8192
    assert parse_output_limit("The maximum output tokens is 4096 for this model", 400) == 4096
    assert parse_output_limit("range of [1, 8192]", 400) is None    # no "max...tokens" phrase: do not guess
    assert parse_output_limit("max_tokens must be <= 8192", 500) is None
    assert stream_with_fallback(8192, 64000) == (8192, 2)
    assert stream_with_fallback(64000, 32000) == (32000, 1)
    print("4. Output limit: parsed from a 400, retried once; a vague error is not guessed at")


if __name__ == "__main__":
    main()
```

Run it and the four sections print in order; every assertion is a rule stated in §1–§2 above.

运行后四节依次打印；每一条断言都对应上面第 1–2 节陈述的规则。

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Why commit before validating instead of validating the XML first?"**  
   **“为什么先提交再校验，而不是先校验 XML？”**  
   *Hint: the validator inspects a PNG, which only exists after rendering; and committing first means a failed check reuses the tool-error retry path instead of adding a second control flow—while the user keeps a versioned diagram either way.*  
   *提示：校验器看的是 PNG，只有渲染后才有；先提交还能让校验失败复用工具错误的重试路径，而不是新增一套控制流——而且无论结果如何，用户都留着一版可回退的图。*
2. **"A public deployment allows user-supplied base URLs for Ollama. What are you now exposed to?"**  
   **“公网部署允许用户自填 base URL 以便连 Ollama，现在暴露了什么？”**  
   *Hint: SSRF—the server would fetch `169.254.169.254` or an internal host. Blocking private addresses, re-checking every redirect and stripping credentials on cross-origin hops is the minimum; the key-phishing rule is separate and just as important.*  
   *提示：SSRF——服务端会去请求 `169.254.169.254` 或内网主机。至少要做到：拦截私网地址、每次重定向复查、跨源跳转剥掉凭证；而“防 Key 被钓”是另一条同样重要的规则。*
3. **"The MCP server asks the page for the canvas and for a PNG. Why polling plus a mailbox instead of a WebSocket?"**  
   **“MCP Server 要向页面要画布和 PNG。为什么用轮询加信箱而不是 WebSocket？”**  
   *Hint: the protocol is one request/one reply at human speed, so a 1 s poll is enough; it survives a tab reload with no reconnection logic, and it makes the "background tab is throttled" failure visible instead of looking like a hung socket.*  
   *提示：这个协议是“一问一答”、人的速度，1 秒轮询足够；标签页刷新即自愈、无需重连逻辑，而且“后台标签页被节流”这种故障会变得可见，而不是表现成卡住的 socket。*
4. **"Why is quota tied to `onServerResources` rather than to every request?"**  
   **“为什么配额只作用于 `onServerResources`，而不是所有请求？”**  
   *Hint: with the user's own key the cost is theirs; metering it adds friction with no protection, and an own-key user hitting a limit cannot be helped by adding a key they already have.*  
   *提示：用用户自己的 Key 时花的是用户的钱；计量它只增加摩擦、没有保护作用，而且自带 Key 的用户被限流后也无从补救。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can state the three properties a validation gate must have (advisory, bounded, fail-open).  
      我能说出视觉校验门禁必须具备的三个属性（建议性、有界、失败放行）。
- [ ] I can name four SSRF bypasses and the check that catches each.  
      我能列举四种 SSRF 绕过方式及对应的检查手段。
- [ ] I can explain why the desktop build pins its port and strips `.env` files.  
      我能解释桌面端为何固定端口、为何要剥离 `.env`。
- [ ] I can explain the MCP edit gate and why stdio forbids `console.log`.  
      我能解释 MCP 的编辑闸门，以及为何 stdio 下不能用 `console.log`。
- [ ] I ran `quality_and_guards.py` and saw the budget, the fail-open path, the quota window and the limit retry.  
      我运行了 `quality_and_guards.py`，验证了预算、放行路径、配额窗口与上限重试。

## 📚 References | 参考资料

1. DayuanJiang — *next-ai-draw-io: `app/api/validate-diagram/route.ts`, `lib/security/{ssrf,quota}.ts`, `electron/`, `Dockerfile` (Apache-2.0)*. <https://github.com/DayuanJiang/next-ai-draw-io>  
   next-ai-draw-io 的视觉校验、安全防护与交付配置。
2. NVD — *Advisories for next-ai-draw-io: CVE-2026-72777 (SSRF), CVE-2026-50755 (`X-Forwarded-For` disclosure), CVE-2026-50756, CVE-2026-50758 (XSS→RCE), CVE-2026-73037 (reflected XSS)*. <https://nvd.nist.gov/vuln/search/results?query=next-ai-draw-io>  
   NVD 中该项目相关的五条安全通告，均影响 ≤ 0.4.16。
3. OWASP — *Server-Side Request Forgery Prevention Cheat Sheet*. <https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html>  
   OWASP 的 SSRF 防护清单（解析后校验、重定向复查、地址段黑名单）。
