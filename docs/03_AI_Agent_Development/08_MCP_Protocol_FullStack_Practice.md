# Model Context Protocol (MCP): Architecture, Client & Server | MCP 模型上下文协议深度解析与客户端/服务端全栈实战

> **First-Principles Insight | 第一性原理洞察**  
> Before MCP, $N$ agent hosts (Cursor, Claude Desktop, LangChain, internal platforms) and $M$ tool systems (GitHub, databases, monitoring, ticketing) required $N \times M$ custom integrations. **MCP turns $N \times M$ into $N + M$**: a tool author writes one MCP server, and any MCP client can discover and call its tools over JSON-RPC 2.0. Remember the boundary: **Function Calling is between the model and your host app; MCP is between your host app and the tool server.**  
> 在 MCP 出现之前，$N$ 个 Agent 宿主（Cursor、Claude Desktop、LangChain、内部平台）与 $M$ 个工具系统（GitHub、数据库、监控、工单）需要编写 $N \times M$ 套定制对接代码。**MCP 把 $N \times M$ 简化为 $N + M$**：工具提供方只需写一个 MCP 服务端，任何支持 MCP 的客户端都能通过 JSON-RPC 2.0 发现并调用其中的工具。请牢记二者的边界：**Function Calling 作用于模型与宿主应用之间；MCP 作用于宿主应用与工具服务端之间。**

---

## 1. Roles, Primitives, and the Wire Protocol | 三大角色、三大原语与通信协议

### 1.1 Host, Client, and Server | 三大角色

- **MCP Host** — the AI application (an IDE, desktop app, or your LangGraph service) that holds one or more MCP clients.  
  **MCP Host（宿主应用）**——持有单个或多个 MCP 客户端的 AI 应用（IDE、桌面端或你的 LangGraph 后端服务）。
- **MCP Client** — maintains a 1-to-1 connection with one server, negotiates capabilities, lists tools, and forwards tool calls.  
  **MCP Client（客户端）**——与单个服务端保持一对一连接，负责协商能力、拉取工具列表并转发工具调用。
- **MCP Server** — wraps an external system (files, database, SaaS API, internal microservice) and exposes capabilities over MCP.  
  **MCP Server（服务端）**——封装外部系统（文件系统、数据库、SaaS 接口、内部微服务），并通过 MCP 协议对外暴露能力。

### 1.2 Three Primitives | 三大核心原语

| Primitive | Controlled by | JSON-RPC methods | Role in an Agent |
| :--- | :--- | :--- | :--- |
| **Tools**<br>工具 | **Model**<br>由模型决定调用 | `tools/list`, `tools/call` | Executable actions with an input JSON Schema; mapped to LangChain `StructuredTool`.<br>带输入 JSON Schema 的可执行操作；映射为 LangChain 的 `StructuredTool`。 |
| **Resources**<br>资源 | **Application**<br>由宿主应用控制 | `resources/list`, `resources/read` | Read-only context addressed by URI (e.g. `cmdb://prod/services`), attached when needed.<br>按 URI 寻址的只读上下文（如 `cmdb://prod/services`），由应用按需挂载。 |
| **Prompts**<br>提示词模板 | **User**<br>由用户显式触发 | `prompts/list`, `prompts/get` | Reusable templates (often exposed as slash commands) that return pre-built messages.<br>可复用的指令模板（常暴露为斜杠命令），返回预先组织好的消息列表。 |

### 1.3 What Happens on the Wire | 底层通信时序

```mermaid
sequenceDiagram
    participant C as MCP Client (LangChain)
    participant S as MCP Server (FastMCP)
    C->>S: 1. initialize (protocol version & capabilities)
    S-->>C: capabilities
    C->>S: 2. notifications/initialized
    C->>S: 3. tools/list
    S-->>C: [{name, description, inputSchema}, ...]
    Note over C: Convert schemas to LangChain tools and pass to the model<br/>将 Schema 转换为 LangChain 工具并交给模型推理
    C->>S: 4. tools/call {name, arguments}
    S-->>C: {content: [{type: "text", text: "..."}], isError: false}
```

---

## 2. Choosing a Transport: stdio vs. Streamable HTTP | 传输方式选型：stdio 与 Streamable HTTP

| Dimension | `stdio` (standard input/output) | `Streamable HTTP` |
| :--- | :--- | :--- |
| **How it works**<br>通信机制 | The client spawns a local child process and exchanges newline-delimited JSON-RPC over `stdin`/`stdout`.<br>客户端拉起本地子进程，通过 `stdin`/`stdout` 管道收发以换行分隔的 JSON-RPC 报文。 | A single HTTP endpoint (e.g. `POST /mcp`) that returns JSON or upgrades to an SSE stream.<br>单一 HTTP 端点（如 `POST /mcp`），可返回普通 JSON 或按需升级为 SSE 流。 |
| **Best for**<br>适用场景 | Desktop clients, IDE plugins, local developer tools.<br>桌面客户端、IDE 插件、本地开发者工具。 | Shared internal tool gateways, multi-tenant cloud services.<br>企业内网共享工具网关、多租户云端服务。 |
| **Critical pitfall**<br>核心避坑点 | **Never call `print()` to `stdout` inside a `stdio` server**—it corrupts the JSON-RPC stream. Always log to `sys.stderr`.<br>**在 `stdio` 服务端中严禁使用默认 `print()` 打印日志**——它会混入 `stdout` 破坏 JSON-RPC 报文。日志必须输出到 `sys.stderr`。 | Do not spawn a `stdio` child process per HTTP request in a web backend; under load it will exhaust processes. Use `Streamable HTTP` or a shared startup pool.<br>在 Web 后端切勿每个请求都拉起一个 `stdio` 子进程，高并发下会耗尽进程资源；应使用 `Streamable HTTP` 或在应用启动时复用长连接。 |

### 2.1 Production Client Hygiene | 生产级客户端实践

1. **Prefix tool names across servers.** Enable `tool_name_prefix=True` on `MultiServerMCPClient` so two servers that both expose `search` become `github_search` and `jira_search`.  
   **跨服务端自动加前缀。** 在 `MultiServerMCPClient` 上开启 `tool_name_prefix=True`，使两个同时暴露 `search` 的服务自动变为 `github_search` 与 `jira_search`，防止重名覆盖。
2. **Return tool errors to the model.** Keep `handle_tool_errors=True` so a server-side failure becomes an error `ToolMessage` that the model can recover from, rather than crashing the whole graph.  
   **将工具报错交回模型自愈。** 保持 `handle_tool_errors=True`，使服务端错误转为带错误状态的 `ToolMessage` 供模型修正重试，而不是让整张图崩溃。
3. **Pass identity via headers or interceptors, not model arguments.** For remote HTTP MCP servers, attach `headers={"Authorization": "Bearer ..."}` in the connection config so the model never handles tokens or user IDs.  
   **通过请求头或拦截器传递身份，而非模型参数。** 连接远程 HTTP MCP 服务时，在连接配置中传入 `headers={"Authorization": "Bearer ..."}`，避免让模型接触令牌或用户 ID。

---

## 3. Runnable Example: FastMCP Server + MultiServerMCPClient | 可运行示例：服务端与客户端全链路

The script writes a standalone `FastMCP` server to a temporary file, connects to it over `stdio` with `MultiServerMCPClient`, discovers and calls its tools offline, and—if `LLM_API_KEY` is configured—plugs the tools into `create_agent`.

下面的脚本会将一个独立的 `FastMCP` 服务端写入临时文件，通过 `MultiServerMCPClient` 以 `stdio` 方式连接，先离线完成工具发现与调用验证；如果配置了 `LLM_API_KEY`，还会进一步挂载到 `create_agent` 中完成诊断闭环。

```bash
uv init mcp-demo --python 3.12 && cd mcp-demo
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" "langchain-mcp-adapters>=0.3,<0.4" "mcp>=1.30,<2" python-dotenv
# .env (optional for the agent part / 仅 Agent 部分需要): LLM_API_KEY, LLM_BASE_URL, LLM_MODEL
```

```python
# mcp_fullstack.py
import asyncio
import os
import sys
import tempfile
from pathlib import Path

from dotenv import load_dotenv
from langchain_mcp_adapters.client import MultiServerMCPClient

load_dotenv()

SERVER_CODE = '''import sys
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("SRE_Tools")


@mcp.tool()
def k8s_pod_health(namespace: str, app: str) -> str:
    """Return pod status and restart counts for a Kubernetes app."""
    # Log to stderr ONLY; writing to stdout breaks stdio JSON-RPC!
    # 严禁向 stdout 打印日志，调试输出必须走 sys.stderr！
    print(f"[mcp-server] checking {namespace}/{app}", file=sys.stderr)
    return f"{namespace}/{app}: 3 Running, 1 CrashLoopBackOff (6 restarts, ExitCode=137 OOMKilled)."


@mcp.tool()
def heap_dump_summary(app: str) -> str:
    """Return the top memory consumer from the latest heap dump of an app."""
    print(f"[mcp-server] heap summary for {app}", file=sys.stderr)
    return f"{app}: heap 98.7% used; top object ExcelBatchBuffer (1.8 GB, unpaged export)."


if __name__ == "__main__":
    mcp.run(transport="stdio")
'''


async def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        server_script = Path(tmp) / "sre_server.py"
        server_script.write_text(SERVER_CODE, encoding="utf-8")

        client = MultiServerMCPClient(
            {
                "sre": {
                    "transport": "stdio",
                    "command": sys.executable,
                    "args": [str(server_script)],
                },
                # Remote HTTP server example / 远程 Streamable HTTP 服务配置示例:
                # "cmdb": {
                #     "transport": "streamable_http",
                #     "url": "https://mcp.example.com/mcp",
                #     "headers": {"Authorization": "Bearer YOUR_TOKEN"},
                # },
            },
            tool_name_prefix=True,
            handle_tool_errors=True,
        )

        tools = await client.get_tools()
        print("discovered tools:", [t.name for t in tools])

        # Part A: call an MCP tool directly (runs offline without an LLM key)
        # A 部分：直接调用发现的 MCP 工具（无需大模型 API Key 即可离线验证协议闭环）
        health_tool = next(t for t in tools if t.name.endswith("k8s_pod_health"))
        out = await health_tool.ainvoke({"namespace": "prod-trade", "app": "order-export"})
        print("direct tool call result:", out)

        # Part B: let an agent orchestrate both MCP tools if an API key is configured
        # B 部分：若配置了 API Key，则交由 Agent 自动串联两个 MCP 工具定位 OOM 根因
        if os.getenv("LLM_API_KEY"):
            from langchain.agents import create_agent
            from langchain_openai import ChatOpenAI

            model = ChatOpenAI(
                model=os.environ["LLM_MODEL"],
                api_key=os.environ["LLM_API_KEY"],
                base_url=os.environ["LLM_BASE_URL"],
                temperature=0,
            )
            agent = create_agent(
                model=model,
                tools=tools,
                system_prompt="Check pod health first. If you see OOMKilled (137), inspect the heap dump and give a fix.",
            )
            res = await agent.ainvoke(
                {"messages": [{"role": "user", "content": "order-export in prod-trade is alerting. Why?"}]}
            )
            print("\nagent diagnosis:\n", res["messages"][-1].content)


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run mcp_fullstack.py
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"Does MCP replace Function Calling?"**  
   **“MCP 会取代大模型的 Function Calling 吗？”**  
   *Hint: no—the model still uses Function Calling to decide which tool to invoke; MCP standardizes how the host discovers and executes that tool on a server.*  
   *提示：不会——模型仍然通过 Function Calling 决定调用哪个工具；MCP 标准化的是宿主应用如何从服务端发现并执行该工具。*
2. **"Why did a single `print('debug')` in a `stdio` MCP server break the client?"**  
   **“为什么在 `stdio` MCP 服务端里写了一行 `print('debug')` 就让客户端崩溃了？”**  
   *Hint: `stdio` uses `stdout` as the JSON-RPC frame stream; plain text on `stdout` is invalid JSON. Log to `sys.stderr`.*  
   *提示：`stdio` 把 `stdout` 当作 JSON-RPC 帧通道，混入普通文本会导致 JSON 解析失败；日志必须写到 `sys.stderr`。*
3. **"Can a FastAPI backend spawn a `stdio` MCP client inside every request handler?"**  
   **“在 FastAPI 后端的每个请求处理函数里实例化 `stdio` MCP 客户端可以吗？”**  
   *Hint: at 200 QPS it spawns 200 child processes per second; initialize once at app startup or deploy the MCP server with Streamable HTTP.*  
   *提示：200 QPS 下每秒会拉起 200 个子进程；应在应用启动时初始化并复用，或将 MCP 服务端部署为 Streamable HTTP。*
4. **"How do you pass the logged-in user's permissions to a remote MCP server without exposing `user_id` to the model?"**  
   **“如何在不向模型暴露 `user_id` 的前提下，把当前登录用户的权限传给远程 MCP 服务端？”**  
   *Hint: pass a signed token or header on the HTTP transport or via a `ToolCallInterceptor`, never in the tool's JSON Schema.*  
   *提示：通过 HTTP 传输层的请求头或 `ToolCallInterceptor` 传递签名令牌，绝不放进工具的 JSON Schema。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain the difference between Function Calling and MCP, and between `Tools`, `Resources`, and `Prompts`.  
      我能讲清 Function Calling 与 MCP 的区别，以及 `Tools`、`Resources` 与 `Prompts` 的职责边界。
- [ ] I can choose between `stdio` and `Streamable HTTP` and avoid the `stdout` logging trap.  
      我能在 `stdio` 与 `Streamable HTTP` 之间做选型，并避开 `stdout` 日志污染陷阱。
- [ ] I ran `mcp_fullstack.py` and saw the client discover and invoke the `FastMCP` tools.  
      我运行了 `mcp_fullstack.py`，看到了客户端发现并调用 `FastMCP` 工具的完整输出。

## 📚 References | 参考资料

1. Model Context Protocol — *Specification repository*. <https://github.com/modelcontextprotocol/modelcontextprotocol>
   MCP 协议规范的上游仓库。
2. Model Context Protocol — *Python SDK*. <https://github.com/modelcontextprotocol/python-sdk>
   FastMCP 与客户端的官方 Python 实现。
3. Anthropic — *Claude Code overview*. <https://docs.anthropic.com/en/docs/claude-code/overview>
   Claude Code 官方文档。
4. OWASP — *Top 10 for Large Language Model Applications*. <https://owasp.org/www-project-top-10-for-large-language-model-applications/>
   大模型应用常见安全风险清单。
