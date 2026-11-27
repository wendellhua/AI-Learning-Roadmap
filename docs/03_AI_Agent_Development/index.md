# 🤖 Module 03: AI Agent Full-Stack Development | AI Agent 全栈开发体系

> **"A basic LLM demo only needs a prompt; an industrial Agent requires deterministic state machines, context trimming, isolated execution sandboxes, short/long-term memory stores, onion middleware guardrails, and full-link observability."**  
> **“玩具级 Demo 只需要写好一句提示词；而工业级 Agent 则需要确定性状态图、上下文动态裁剪、安全执行沙箱、长短期分层记忆、洋葱模型中间件护栏与全链路可观测性。”**

---

## 🗺️ Module Architecture | 本模块知识图谱

```mermaid
graph TD
    A1[01. 2026 Agent Tech Stack & Frameworks<br/>前沿工具全景与框架选型] --> A2[02. Async Base & Structured Output<br/>异步底座与强类型结构化输出]
    A2 --> A3[03. Context Engineering & Trimming<br/>动态提示词与消息裁剪策略]
    A3 --> A4[04. Tool System & Secure Sandboxes<br/>自定义工具与 E2B/Daytona 安全沙箱]
    A4 --> A5[05. Agent Memory & PostgreSQL Store<br/>长短期记忆与 PostgreSQL/Mem0 持久化]
    A5 --> A6[06. LangGraph Runtime & Middleware<br/>Runtime 三剑客与洋葱模型中间件]
    A6 --> A7[07. Dynamic StateGraph & HITL<br/>动态图控制流与人机协同中断恢复]
    A7 --> A8[08. MCP Protocol Full-Stack Practice<br/>MCP 模型上下文协议客户端与服务端实战]
    A8 --> A9[09. Agent Skills Engineering<br/>通用构建模式与专业领域技能打磨]
    A9 --> A10[10. Multi-Agent & Dify Workflows<br/>多智能体协作模式与 Dify 快速落地]
    A10 --> A11[11. Observability, Tracing & Serving<br/>LangSmith/Langfuse 追踪与生产部署]
```

---

## 🧪 Run Guide (Read Before Any Example) | 运行指南（运行任何示例前请先阅读）

### Tested Versions | 已验证版本

Every example in this module was run against the versions below on Python 3.11–3.12. The `uv add` commands in each chapter pin compatible ranges (`>=tested,<next major`) so a future breaking release cannot silently break the code.

本模块所有示例均在 Python 3.11–3.12 及以下版本上实际运行验证。各章 `uv add` 命令均锁定兼容区间（“不低于已验证版本，且低于下一个大版本”），避免未来的破坏性大版本悄悄让示例失效。

| Package | Verified | Pinned range |
| :--- | :--- | :--- |
| `langchain` | 1.5.2 | `>=1.5,<2` |
| `langgraph` | 1.2.24 | `>=1.2,<2` |
| `langchain-core` | 1.8.5 | installed with `langchain` |
| `langchain-openai` | 1.8.5 | `>=1.8,<2` |
| `langchain-mcp-adapters` | 0.3.2 | `>=0.3,<0.4` |
| `mcp` | 1.30.0 | `>=1.30,<2` |
| `pydantic` | 2.14.4 | installed with `langchain` |

### One `.env` for Every Chapter | 全模块共用一份 `.env`

All chapters read the same three variables, so any OpenAI-compatible endpoint works without code changes. Keep the file ASCII-only (Windows tools may decode it as GBK).

所有章节读取相同的三个变量，任何 OpenAI 兼容接口都可以免改代码切换。文件内请只使用 ASCII 字符（Windows 上部分工具会以 GBK 解码）。

```ini
# .env
LLM_API_KEY=sk-your-key
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
```

### Self-Check Before Running | 运行前自检

Chapters 01–06 read these variables with `os.environ[...]`, so a missing key fails with a bare `KeyError`. Run this script first; it names exactly what is missing and makes one tiny test call.

第 01–06 章通过 `os.environ[...]` 读取变量，缺少配置时只会抛出一个不带说明的 `KeyError`。请先运行下面的脚本：它会明确指出缺少哪一项，并发起一次极小的测试调用。

```python
# check_env.py
import os
import sys

from dotenv import load_dotenv

load_dotenv()
missing = [k for k in ("LLM_API_KEY", "LLM_BASE_URL", "LLM_MODEL") if not os.getenv(k)]
if missing:
    print(f"Missing in .env: {', '.join(missing)}")
    print("No key? See 'What Runs Without an API Key' in the Module 03 Run Guide for offline examples.")
    sys.exit(1)

from langchain_openai import ChatOpenAI

model = ChatOpenAI(model=os.environ["LLM_MODEL"], api_key=os.environ["LLM_API_KEY"],
                   base_url=os.environ["LLM_BASE_URL"], max_tokens=5, timeout=20)
try:
    print("OK:", model.invoke("Reply with the single word: pong").content)
except Exception as exc:
    print(f"Endpoint reachable? Check LLM_BASE_URL / LLM_MODEL. Error: {type(exc).__name__}: {exc}")
    sys.exit(2)
```

```bash
uv run check_env.py
```

### What Runs Without an API Key | 无 API Key 时能运行什么

| Chapter | Offline (no key) | Needs a key |
| :--- | :--- | :--- |
| 01, 02, 05, 06 | — | Whole example.<br>整个示例。 |
| 03 | Part A: unsafe slice vs. `trim_messages`.<br>A 部分：切片与安全裁剪对比。 | Part B: dynamic prompt agent.<br>B 部分：动态提示词 Agent。 |
| 04 | Hidden `runtime` schema check and path-traversal test.<br>`runtime` 隐藏校验与路径穿越测试。 | Refund agent run.<br>退款 Agent 运行。 |
| 07 | Part A: `Command` + `Send` + `interrupt()` graph.<br>A 部分：路由、扇出与中断恢复图。 | Part B: approval middleware.<br>B 部分：审批中间件。 |
| 08 | MCP server spawn, tool discovery, direct tool call.<br>MCP 服务启动、工具发现与直接调用。 | Diagnosis agent.<br>诊断 Agent。 |
| 09 | Skill audit and progressive loading.<br>Skill 审计与渐进加载。 | Agent applying the skill.<br>应用 Skill 的 Agent。 |
| 10, 11 | Whole example, using a scripted stand-in model.<br>整个示例（使用预设回复的替身模型）。 | Optional: switches to the real model automatically.<br>可选：配置后自动切换真实模型。 |
| Module 04 (01–03) | Whole example (standard library / Pydantic only).<br>整个示例（仅依赖标准库或 Pydantic）。 | — |

---

## 📂 Chapters | 章节列表

1. [**01. 2026 Agent Tech Landscape & Framework Selection** (`LangGraph` / `CrewAI` / `PydanticAI` / `AutoGen`) | 2026 AI Agent 前沿技术工具清单与主流框架对比](01_2026_Agent_Tech_Stack_and_Frameworks.md)
2. [**02. Async Engineering, Model Invocation & Structured Output** (`Pydantic` / `ToolStrategy`) | 异步工程底座、核心组件与强类型结构化输出](02_Model_Invocation_and_Structured_Output.md)
3. [**03. Context Engineering: Dynamic Prompts & Message Trimming** | 上下文工程：动态提示词组装、消息管理与上下文裁剪策略](03_Context_Engineering_and_Trimming.md)
4. [**04. Tool Calling, Custom Tooling & Secure Execution Sandboxes** (`ToolRuntime` / `E2B` / `Daytona`) | 工具调用体系、自定义 Tool 开发与安全代码沙箱](04_Tool_System_and_Secure_Sandboxes.md)
5. [**05. Agent Memory Architecture: Short/Long-Term & PostgreSQL Store** (`Checkpointer` / `BaseStore` / `Mem0`) | Agent 记忆系统：短期会话状态、跨会话语义检索与 PostgreSQL 生产级存储](05_Agent_Memory_Architecture_and_Postgres.md)
6. [**06. LangGraph Runtime (`Context`/`State`/`Store`) & Onion Middleware** | LangGraph 运行时三剑客与中间件洋葱模型](06_LangGraph_Runtime_and_Middleware.md)
7. [**07. Dynamic `StateGraph` Control Flow & Human-in-the-Loop (`HITL`)** | LangGraph 动态图控制流、条件跳转与人机协同中断恢复](07_Dynamic_Graph_Control_and_HITL.md)
8. [**08. Model Context Protocol (`MCP`): Architecture, Client & Server** (`FastMCP` / `MultiServerMCPClient`) | MCP 模型上下文协议深度解析与客户端/服务端全栈实战](08_MCP_Protocol_FullStack_Practice.md)
9. [**09. Agent Skills Architecture & Domain-Specific Skill Engineering** (`Progressive Disclosure` / `M1–M12 Patterns`) | Agent Skills 通用构建模式与专业领域高价值技能打磨指南](09_Agent_Skills_Design_and_Engineering.md)
10. [**10. Multi-Agent Collaboration Patterns & Low-Code Workflows (`Dify`)** | Multi-Agent 多智能体协作模式与 Dify 工作流快速落地实战](10_Multi_Agent_Orchestration_and_Dify.md)
11. [**11. Agent Observability, Tracing (`LangSmith` / `Langfuse` / `Phoenix`) & Production Serving** | Agent 可观测性、全链路追踪与生产托管部署](11_Observability_Tracing_and_Deployment.md)
