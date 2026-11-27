# 2026 Agent Tech Stack & Framework Selection | AI Agent 前沿技术栈与主流框架选型

> **First-Principles Insight | 第一性原理洞察**  
> An agent is a loop: **the model decides the next step, code executes it, and the result goes back to the model** until a stop condition is met. Every framework is a different way of packaging that loop with state, tools, memory, and guardrails. Choose a framework by how much control flow you need to make explicit, not by popularity.  
> Agent 本质上是一个循环：**模型决定下一步，代码执行这一步，结果再交回模型**，直到满足结束条件。各种框架只是用不同方式把这个循环与状态、工具、记忆和护栏打包在一起。选框架要看你需要把多少控制流显式写出来，而不是看谁更火。

---

## 1. LLM, Workflow, or Agent? | 纯模型、工作流还是智能体？

| Pattern | Who Decides the Next Step | Strengths | Risks |
| :--- | :--- | :--- | :--- |
| **Single LLM call**<br>单次模型调用 | Nobody; one request, one response.<br>没有“下一步”，一问一答。 | Cheapest and most predictable.<br>成本最低、最可控。 | Cannot use tools or recover from errors.<br>无法调用工具，也无法从错误中恢复。 |
| **Workflow**<br>工作流 | Your code, along a fixed graph.<br>由代码按固定流程决定。 | Auditable, easy to test, stable latency.<br>可审计、易测试、延迟稳定。 | Brittle when inputs vary widely.<br>输入差异大时显得僵硬。 |
| **Agent**<br>智能体 | The model, inside a bounded loop.<br>由模型在受限循环中决定。 | Handles open-ended tasks and unexpected results.<br>能处理开放任务与意外结果。 | Cost and latency vary; needs guardrails and evaluation.<br>成本与延迟不稳定，需要护栏与评测。 |

**Rule of thumb:** start with the simplest pattern that works, and give the model decision power only where the path genuinely cannot be written in advance.

**经验法则：**先用能解决问题的最简单模式，只在路径确实无法预先写死的地方，才把决策权交给模型。

---

## 2. The Full-Lifecycle Toolchain | 全生命周期工具链

```mermaid
graph LR
    A["Runtime & sandboxes<br/>运行环境与沙箱<br/>E2B, Daytona, Browserbase"] --> B["Orchestration<br/>编排框架<br/>LangGraph, PydanticAI, CrewAI"]
    B --> C["Protocols & tools<br/>协议与工具<br/>MCP, Composio, Instructor"]
    C --> D["Memory & knowledge<br/>记忆与知识<br/>Mem0, GraphRAG, Qdrant"]
    D --> E["Observability & evals<br/>可观测与评测<br/>LangSmith, Langfuse, Phoenix, DeepEval, Ragas"]
    E --> F["Serving<br/>部署运行<br/>LangGraph Platform, vLLM, Ollama"]
```

| Layer | Representative Tools | What They Solve |
| :--- | :--- | :--- |
| **Sandboxes**<br>执行沙箱 | E2B (micro-VM code sandbox), Daytona (dev environments for coding agents), Browserbase / Steel (cloud headless browsers) | Run model-generated code or browse the web without touching your own machines.<br>让模型生成的代码或网页操作在隔离环境中运行，不影响自有机器。 |
| **Orchestration**<br>编排框架 | LangGraph, PydanticAI, CrewAI, LlamaIndex Workflows | Define the loop, state, branching, persistence, and human approval.<br>定义循环、状态、分支、持久化与人工审批。 |
| **Protocols & tools**<br>协议与工具 | MCP, Composio (hosted SaaS connectors with OAuth), Instructor (validated structured output) | Connect external systems and make tool arguments reliable.<br>连接外部系统，并让工具参数可靠。 |
| **Memory & knowledge**<br>记忆与知识 | Mem0 (long-term user memory), Microsoft GraphRAG, Qdrant | Remember users across sessions and retrieve knowledge.<br>跨会话记住用户，并检索知识。 |
| **Observability & evals**<br>可观测与评测 | LangSmith, Langfuse (self-hostable), Arize Phoenix (OpenTelemetry), DeepEval, Ragas | Trace every step, measure quality, and block regressions in CI.<br>追踪每一步、衡量质量，并在 CI 中拦截效果退化。 |
| **Serving**<br>部署运行 | LangGraph Platform, vLLM, Ollama | Run long tasks with queues and checkpoints; serve models at scale or locally.<br>用队列与检查点运行长任务；规模化或本地化地提供模型服务。 |

---

## 3. Choosing an Orchestration Framework | 编排框架选型

| Framework | Design Idea | Best Fit | Watch Out For |
| :--- | :--- | :--- | :--- |
| **LangGraph** (+ LangChain `create_agent`) | Explicit state graph with checkpoints, interrupts, and streaming; `create_agent` is a prebuilt graph on top.<br>显式状态图，内置检查点、中断与流式；`create_agent` 是在其上预置的一张图。 | Production agents needing persistence, human approval, branching, and resumption.<br>需要持久化、人工审批、分支与断点续跑的生产级 Agent。 | More concepts to learn; easy to over-engineer small tasks.<br>概念较多，小任务容易过度设计。 |
| **PydanticAI** | Type-safe Python agents with dependency injection and validated outputs.<br>类型安全的 Python Agent，支持依赖注入与输出校验。 | Backend teams that value plain Python and strong typing.<br>重视纯 Python 风格与强类型的后端团队。 | Fewer built-in orchestration patterns than LangGraph.<br>内置的编排模式少于 LangGraph。 |
| **CrewAI** | Role-based crews (role, goal, backstory) with sequential or hierarchical processes.<br>基于角色（角色、目标、背景）的团队协作，支持顺序或层级流程。 | Quick multi-role prototypes such as research → writing → review.<br>快速搭建“调研 → 撰写 → 审校”这类多角色原型。 | Less fine-grained control over state and failure handling.<br>对状态与失败处理的控制粒度较粗。 |
| **AutoGen / Microsoft Agent Framework** | Event-driven multi-agent conversations.<br>事件驱动的多智能体对话。 | Research and conversational multi-agent experiments.<br>研究型与对话式多智能体实验。 | Microsoft has been consolidating AutoGen into its newer Agent Framework; check the current status before adopting.<br>微软正在把 AutoGen 整合进新的 Agent Framework，采用前请确认最新状态。 |
| **Vendor SDKs** (OpenAI Agents SDK, Google ADK, Claude Agent SDK) | Lightweight loops tied to one provider's features.<br>与某一厂商能力深度绑定的轻量循环。 | Teams standardized on one model vendor.<br>已统一使用某一模型厂商的团队。 | Switching providers later can be costly.<br>日后更换供应商成本较高。 |

This module uses **LangChain 1.x + LangGraph 1.x** because they expose every production concern—state, checkpoints, middleware, interrupts, and MCP—with stable, documented APIs. Module 05 dissects the OpenAI Agents SDK and Claude Code for comparison.

本模块选用 **LangChain 1.x + LangGraph 1.x**，因为它们以稳定且有文档的接口覆盖了全部生产关注点：状态、检查点、中间件、中断与 MCP。模块 05 会拆解 OpenAI Agents SDK 与 Claude Code 作为对照。

---

## 4. What Changed in LangChain/LangGraph 1.x | LangChain/LangGraph 1.x 的范式变化

| Concern | Old Style (avoid) | Current Style (used in this module) |
| :--- | :--- | :--- |
| **Building an agent**<br>构建 Agent | `initialize_agent`, `AgentExecutor`, `langgraph.prebuilt.create_react_agent` | `from langchain.agents import create_agent` (compiles to a LangGraph graph)<br>（底层编译为 LangGraph 状态图） |
| **Customizing behavior**<br>定制行为 | Callbacks that can only observe<br>只能旁路观察的回调 | Middleware: `@before_model`, `@wrap_model_call`, `@wrap_tool_call`, `@dynamic_prompt`<br>可修改请求与状态的中间件 |
| **Passing user identity**<br>传递用户身份 | Globals or `config["configurable"]`<br>全局变量或配置字典 | Typed `context_schema` read via `runtime.context`<br>强类型上下文，通过 `runtime.context` 读取 |
| **Short-term memory**<br>短期记忆 | `ConversationBufferMemory` | Checkpointer + `thread_id`, plus `SummarizationMiddleware`<br>检查点 + 会话 ID，配合摘要中间件 |
| **Long-term memory**<br>长期记忆 | Hand-written vector CRUD<br>手写向量库增删改查 | `BaseStore` with namespaces and optional semantic search<br>带命名空间与可选语义检索的存储 |
| **Routing**<br>路由 | Separate conditional edges<br>单独写条件边 | Nodes or tools return `Command(update=..., goto=...)`<br>节点或工具直接返回 `Command` |
| **Human approval**<br>人工审批 | Static `interrupt_before`<br>静态断点 | `interrupt()` + `Command(resume=...)`, or `HumanInTheLoopMiddleware`<br>动态中断与恢复，或人工审批中间件 |

---

## 5. Runnable Example: Your First Production-Style Agent | 可运行示例：第一个生产风格的 Agent

All examples in this module share the same three environment variables, so you can switch between DeepSeek, Alibaba Cloud Bailian, local vLLM, or Ollama without editing code.

本模块所有示例共用同样三个环境变量，无需改代码即可在 DeepSeek、阿里云百炼、本地 vLLM 或 Ollama 之间切换。

Before running, see the [Run Guide](index.md#run-guide-read-before-any-example) for tested versions, an environment self-check script, and which examples work without an API key.

运行前请先阅读模块导览页的[运行指南](index.md#run-guide-read-before-any-example)：其中列出了已验证的依赖版本、环境自检脚本，以及哪些示例无需 API Key 即可运行。

```bash
uv init agent-lab --python 3.12 && cd agent-lab
uv add "langchain>=1.5,<2" "langgraph>=1.2,<2" "langchain-openai>=1.8,<2" python-dotenv
```

```ini
# .env
LLM_API_KEY=sk-your-key
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
# Bailian: LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1  LLM_MODEL=qwen-plus
# Ollama:  LLM_API_KEY=ollama  LLM_BASE_URL=http://localhost:11434/v1  LLM_MODEL=qwen2.5:14b
```

```python
# first_agent.py
import asyncio
import os

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.tools import tool
from langchain_openai import ChatOpenAI

load_dotenv()


def get_model(temperature: float = 0.1) -> ChatOpenAI:
    return ChatOpenAI(
        model=os.environ["LLM_MODEL"],
        api_key=os.environ["LLM_API_KEY"],
        base_url=os.environ["LLM_BASE_URL"],
        temperature=temperature,
        max_retries=2,
    )


@tool
async def get_service_status(service: str) -> str:
    """Return current health metrics for a microservice. Use when the user asks about a service's status."""
    fake = {"order-service": "QPS=3200, P99=42ms, errors=0.01%", "payment-service": "QPS=900, P99=380ms, errors=2.4%"}
    return fake.get(service, f"No metrics found for {service}")


async def main() -> None:
    agent = create_agent(
        model=get_model(),
        tools=[get_service_status],
        system_prompt="You are an SRE assistant. Always call tools for real data before answering. Be concise.",
    )
    result = await agent.ainvoke(
        {"messages": [{"role": "user", "content": "Is payment-service healthy compared with order-service?"}]}
    )
    for msg in result["messages"]:
        msg.pretty_print()


if __name__ == "__main__":
    asyncio.run(main())
```

```bash
uv run first_agent.py
```

You should see the model issue one or two tool calls, receive the tool results, and then write a final comparison. That sequence—model, tools, model—is the loop every later chapter builds on.

你会看到模型发起一到两次工具调用、收到工具结果，然后给出最终对比结论。“模型 → 工具 → 模型”这个序列，就是后续所有章节层层叠加的基础循环。

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"When would you choose a workflow over an agent?"**  
   **“什么情况下你会选择工作流而不是 Agent？”**  
   *Hint: when the path is known in advance, when auditability or stable latency matters, or when cost must be predictable.*  
   *提示：路径可以预先确定、需要可审计或稳定延迟、或者成本必须可预测时。*
2. **"Why did LangChain rebuild `create_agent` on top of LangGraph?"**  
   **“为什么 LangChain 要把 `create_agent` 重建在 LangGraph 之上？”**  
   *Hint: to get persistence, streaming, interrupts, and middleware from one runtime instead of a black-box executor.*  
   *提示：为了从同一个运行时获得持久化、流式、中断与中间件，而不是依赖黑盒执行器。*
3. **"How do you avoid lock-in when choosing an agent framework?"**  
   **“选择 Agent 框架时如何避免被锁定？”**  
   *Hint: keep tools behind MCP or plain functions, use OpenAI-compatible model endpoints, and keep business rules outside framework-specific code.*  
   *提示：工具通过 MCP 或普通函数暴露，模型使用 OpenAI 兼容接口，业务规则放在框架无关的代码里。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain the difference between a single call, a workflow, and an agent.  
      我能讲清单次调用、工作流与 Agent 的区别。
- [ ] I can name one tool for each layer of the agent toolchain.  
      我能为 Agent 工具链的每一层各说出一个代表工具。
- [ ] I can justify a framework choice for a given team and product.  
      我能针对具体团队与产品说明框架选型理由。
- [ ] I ran `first_agent.py` and saw the model → tool → model sequence.  
      我运行了 `first_agent.py`，并看到了“模型 → 工具 → 模型”的序列。

## 📚 References | 参考资料

1. Anthropic — *Building Effective Agents*. <https://www.anthropic.com/research/building-effective-agents>
   工作流与智能体的边界与组合模式。
2. LangChain — *Documentation*. <https://docs.langchain.com/>
   LangChain 官方文档。
3. LangGraph — *Overview*. <https://docs.langchain.com/oss/python/langgraph/overview>
   LangGraph 官方概述。
4. OpenAI — *Agents SDK for Python*. <https://openai.github.io/openai-agents-python/>
   OpenAI Agents SDK 官方文档。
5. Yao et al. — *ReAct: Synergizing Reasoning and Acting in Language Models*, 2022. <https://arxiv.org/abs/2210.03629>
   推理与行动交替的范式，工具调用提示的基础。
