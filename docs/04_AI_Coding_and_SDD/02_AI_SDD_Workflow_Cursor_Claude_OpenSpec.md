# AI SDD (Spec-Driven Development): Cursor + Claude + OpenSpec | AI SDD 规范驱动开发指南：Cursor + Claude + OpenSpec 标准研发流

> **First-Principles Insight | 第一性原理洞察**  
> **Vibe Coding** ("chat until it kind of works") treats the prompt history as the specification—and prompt history vanishes the moment you start a new session. **Spec-Driven Development (AI SDD)** inverts the dependency: **the specification (`specs/` + `openapi.yaml`) is the single source of truth, and code is a replaceable build artifact generated from and verified against that spec**.  
> **凭感觉编程（Vibe Coding）**把临时的聊天记录当成需求说明——而一旦新开会话，这份上下文就烟消云散了。**规范驱动开发（AI SDD）**将依赖关系彻底倒置：**驻留在代码库中的规范（`specs/` 与 `openapi.yaml`）才是唯一真实信源，代码只是根据规范生成、并接受规范校验的可替换产物**。

---

## 1. Two Complementary Layers of AI SDD | AI SDD 的双层协同架构

In production teams, "spec" means two artifacts working together: **Change Proposals (`OpenSpec`)** for feature intent and task slicing, and **Machine-Readable Contracts (`OpenAPI` / `Pydantic` / `JSON Schema`)** for interface enforcement.

在生产级工程团队中，“规范（Spec）”由两层互补产物共同构成：负责需求意图与任务切片的**变更提案层（`OpenSpec`）**，以及负责接口强约束的**机器可读契约层（`OpenAPI` / `Pydantic` / `JSON Schema`）**。

```mermaid
graph LR
    P["1. Propose<br/>/openspec:proposal<br/>proposal + design + tasks"] --> V["2. Validate & Feasibility<br/>openspec validate<br/>+ 物理可行性核验"]
    V --> C["3. Contract First<br/>Update specs/openapi.yaml<br/>先改接口契约"]
    C --> A["4. Apply by Slice<br/>/openspec:apply<br/>按阶段切片实现与单测"]
    A --> M["5. Archive & Merge<br/>/openspec:archive<br/>合入主规范库 specs/"]
```

| Layer | Repository Path | Role in the Workflow | How It Prevents AI Hallucination |
| :--- | :--- | :--- | :--- |
| **Project Baseline**<br>项目基线规范 | `openspec/project.md` + `.cursorrules` (60–100 lines) | Declares tech stack, directory boundaries, and non-negotiable verification commands.<br>声明技术栈、目录边界与不可绕过的验证命令。 | Stops the agent from inventing new frameworks or directory layouts.<br>防止 AI 擅自引入新框架或破坏目录分层。 |
| **Living System Specs**<br>系统主规范库 | `openspec/specs/` + `specs/openapi.yaml` | Describes what the system **currently** does and its exact API schemas.<br>描述系统**当前**的真实行为与精确接口 Schema。 | Gives every new chat session a clean, accurate starting point.<br>为每一次新会话提供干净、准确的真实起点。 |
| **Active Change Proposal**<br>进行中的变更提案 | `openspec/changes/<change-id>/` (`proposal.md`, `design.md`, `tasks.md`) | Scopes **one** feature or refactor into checkable tasks before any code is written.<br>在写任何代码前，将**单个**需求拆解为可勾选的任务清单。 | Forces the agent to clarify edge cases *before* touching source files.<br>强制 AI 在修改源码前先对齐边界条件。 |
| **Archive Trail**<br>演进归档记录 | `openspec/changes/archive/` | Immutable history of completed proposals after merging into `specs/`.<br>合并回主规范库后留存的不可变演进历史。 | Prevents spec rot by keeping active `changes/` clean.<br>保持活跃变更目录干净，防止规范腐化。 |

---

## 2. Step-by-Step Standard SOP | 四步标准作业程序（SOP）

### 2.1 Step 0: Initialize Workspace & Lean Rules | 步骤 0：初始化工作区与精简规则

```bash
# Require Node.js >= 20.19 for OpenSpec CLI / 需 Node.js >= 20.19
npm install -g @fission-ai/openspec@latest
cd your-project && openspec init
```

Keep `.cursorrules` (or `CLAUDE.md`) under **80 lines** so every rule stays in high-attention zones:

将 `.cursorrules`（或 `CLAUDE.md`）控制在 **80 行以内**，确保每条铁律都处于高注意力区间：

```markdown
# .cursorrules (Lean SDD Baseline — <= 80 lines)
## P0 Iron Rules
1. Single Source of Truth: Update `specs/openapi.yaml` and `openspec/changes/<id>/` BEFORE editing application code.
2. Slice Execution: Implement at most ONE phase from `tasks.md` per turn, then run `pytest` and `python sdd_contract_gate.py`.
3. Evidence Gate: Paste the terminal pass output of the contract gate before marking any `[x]` in `tasks.md`.

## Stack & Boundaries
- Backend: Python 3.12 + FastAPI + Pydantic v2 (`backend/`)
- Frontend: Next.js + TypeScript strict mode (`frontend/`); generate types from `specs/openapi.yaml`
- Out of Scope without explicit approval: database migrations, auth middleware, CI secrets
```

### 2.2 Step 1: Draft Proposal & Run a Physical Feasibility Check | 步骤 1：起草提案并执行“物理可行性检查”

Trigger `/openspec:proposal add-task-priority` in Cursor. Before approving `design.md`, enforce three anti-rot checks learned from real SDD failures:

在 Cursor 中触发 `/openspec:proposal add-task-priority`。在批准 `design.md` 之前，必须完成三项防腐化核验：

1. **Physical Feasibility Check:** Require a section answering *"Does the target OS, library version, and runtime actually support this API/binary?"* (prevents writing 20 tasks around an unsupported OS feature).  
   **物理可行性核验：** 要求 `design.md` 必须回答“目标操作系统、库版本与运行时是否真实支持该接口/二进制？”（防止围绕不可用的环境特性空转 20 个子任务）。
2. **Explicit Non-Goals:** State what will *not* be changed in this proposal.  
   **显式非目标声明：** 写明本次变更明确**不触碰**的模块。
3. **CLI Validation:** Run `openspec validate add-task-priority` in the terminal to verify structure.  
   **命令行格式校验：** 在终端执行 `openspec validate add-task-priority` 校验提案结构完整性。

### 2.3 Step 2: Update the Machine Contract First (`openapi.yaml`) | 步骤 2：先更新机器可读契约

Reference `@specs/openapi.yaml` in Cursor Composer (`Cmd/Ctrl + I`) and update the request/response schemas **before** touching `backend/` or `frontend/`.

在 Cursor Composer（`Cmd/Ctrl + I`）中通过 `@specs/openapi.yaml` 引用契约文件，在修改任何前后端代码**之前**先完成 Schema 更新。

### 2.4 Step 3: Phase-by-Phase Implementation (`/openspec:apply`) | 步骤 3：分阶段切片实施

Never run *"implement the whole proposal at once"*. Execute one phase at a time:

切勿下达“一次性实现全部提案”的指令，必须按阶段切片推进：

```text
/openspec:apply add-task-priority — implement ONLY Phase 1 (Pydantic schema + unit tests) and run the contract gate.
```

### 2.5 Step 4: Archive & Merge Back into Living Specs (`/openspec:archive`) | 步骤 4：归档并合入主规范库

Once all tasks and contract checks pass, run `/openspec:archive add-task-priority` so the delta is merged into `openspec/specs/` and moved out of `changes/`.

当全部任务与契约门禁通过后，执行 `/openspec:archive add-task-priority`，将增量合并回 `openspec/specs/` 并移入归档目录，确保主规范永远反映最新系统状态。

---

## 3. Runnable Example: Automated SDD Contract & Proposal Gate | 可运行示例：自动化 SDD 契约与提案门禁

Prose specs get ignored unless backed by a mechanical check. The script below (`sdd_contract_gate.py`) validates both the **OpenSpec proposal markdown** (ensuring `[Feasibility Check]`, `[Out-of-Scope]`, and task checkboxes exist) and **Spec-to-Code alignment** (comparing the declared contract schema against the actual Pydantic model fields and enum values).

没有机械门禁支撑的文字规范极易被 AI 悄悄忽略。下面的脚本（`sdd_contract_gate.py`）同时对 **OpenSpec 提案文档**（检查是否包含物理可行性核验、非目标边界与任务勾选框）以及 **契约与代码一致性**（比对契约 Schema 与 Pydantic 模型的真实字段及枚举值）执行自动化门禁校验。

```bash
uv init sdd-demo --python 3.12 && cd sdd-demo
uv add pydantic
python3 sdd_contract_gate.py
```

```python
# sdd_contract_gate.py
from typing import Literal, get_args, get_origin
from pydantic import BaseModel, Field

SPEC_CONTRACT = {
    "endpoint": "POST /tasks",
    "model": "TaskItem",
    "required_fields": {"id": "str", "title": "str", "is_completed": "bool", "priority": "enum"},
    "enums": {"priority": ("low", "medium", "high")},
}

PROPOSAL_MD = """# Proposal: add-task-priority
## 1. Goal & [Out-of-Scope]
- Add `priority` field (`low` | `medium` | `high`, default `medium`) to `TaskItem`.
- Out-of-Scope: notifications, database sharding.

## 2. [Feasibility Check]
- Verified on Python 3.12 + Pydantic v2 `Literal['low', 'medium', 'high']`; no external C extensions required.

## 3. Tasks (`tasks.md`)
- [x] Phase 1: Update `specs/openapi.yaml` and `TaskItem` model
- [x] Phase 2: Add contract gate verification
"""


class DriftedTaskItem(BaseModel):
    """Simulates a typical AI draft with three silent drifts from the approved spec."""
    id: str
    title: str
    is_completed: str = "false"                                          # drift 1: wrong type
    priority: Literal["low", "medium", "high", "urgent"] = "medium"      # drift 2: unapproved enum value
    tags: list[str] = []                                                 # drift 3: field not in the spec


class CompliantTaskItem(BaseModel):
    """Matches SPEC_CONTRACT 100%."""
    id: str
    title: str
    is_completed: bool = False
    priority: Literal["low", "medium", "high"] = Field(default="medium")


SPEC_TYPES = {"str": str, "bool": bool, "int": int}


def verify_proposal_markdown(md: str) -> list[str]:
    errors: list[str] = []
    for required_section in ("[Out-of-Scope]", "[Feasibility Check]", "- ["):
        if required_section not in md:
            errors.append(f"[SPEC-INCOMPLETE] Proposal missing `{required_section}`.")
    return errors


def verify_model_against_spec(spec: dict, model_cls: type[BaseModel]) -> list[str]:
    errors: list[str] = []
    fields = model_cls.model_fields
    required: dict[str, str] = spec["required_fields"]

    missing = set(required) - set(fields)
    extra = set(fields) - set(required)
    if missing:
        errors.append(f"[CONTRACT-DRIFT] {model_cls.__name__} missing spec fields: {sorted(missing)}")
    if extra:
        errors.append(f"[CONTRACT-DRIFT] {model_cls.__name__} added unapproved fields: {sorted(extra)}")

    for name, spec_type in required.items():
        if name not in fields:
            continue
        annotation = fields[name].annotation
        if spec_type == "enum":
            if get_origin(annotation) is not Literal:
                errors.append(f"[TYPE-MISMATCH] `{name}` must be a Literal enum, got {annotation}")
                continue
            actual_values = get_args(annotation)
            allowed_values = tuple(spec["enums"][name])
            if actual_values != allowed_values:
                errors.append(f"[ENUM-MISMATCH] `{name}` expected {allowed_values}, got {actual_values}")
        elif annotation is not SPEC_TYPES[spec_type]:
            errors.append(f"[TYPE-MISMATCH] `{name}` expected {spec_type}, got {getattr(annotation, '__name__', annotation)}")
    return errors


if __name__ == "__main__":
    print("== 1. Verify Proposal Structure ==")
    print("Proposal errors:", verify_proposal_markdown(PROPOSAL_MD))

    print("\n== 2. Verify Drifted AI Implementation (Should Fail Gate) ==")
    drift_errors = verify_model_against_spec(SPEC_CONTRACT, DriftedTaskItem)
    print("PASSED:", not drift_errors, "| errors:", drift_errors)

    print("\n== 3. Verify Compliant SDD Implementation (Should Pass Gate) ==")
    ok_errors = verify_model_against_spec(SPEC_CONTRACT, CompliantTaskItem)
    print("PASSED:", not ok_errors, "| errors:", ok_errors)
```

---

## 🎯 Interview Deep-Dive | 高频面试官追问

1. **"What is the difference between writing a PRD and practicing AI SDD?"**  
   **“写传统 PRD 文档与实践 AI SDD（规范驱动开发）有什么本质区别？”**  
   *Hint: a traditional PRD is static prose read once and quickly outdated; an SDD spec is versioned in the repo, paired with a machine-verifiable contract (`openapi.yaml` / schema tests), executed slice by slice, and archived back into living `specs/`.*  
   *提示：传统 PRD 是读完即过时的静态文字；SDD 规范与代码同库版本化管理，配套机器可校验的接口契约，按阶段切片执行，并在完成后归档合并回活体主规范库 `specs/`。*
2. **"Why do agents sometimes ignore technology constraints written inside a spec markdown file?"**  
   **“为什么 Agent 有时会无视写在规范 Markdown 文档里的技术栈约束？”**  
   *Hint: prose constraints compete for attention in long contexts; pair the prose spec with a deterministic contract test or linter (`sdd_contract_gate.py`, OpenAPI schema diff, Ruff/ESLint) that fails the build if violated.*  
   *提示：纯文字约束在长上下文中容易因注意力稀释被忽略；必须将文字规范与确定性的契约测试或 Linter 门禁绑定，一旦违背即阻断构建。*
3. **"When adding a new field in SDD, what is the exact order of edits across spec, backend, and frontend?"**  
   **“在 SDD 模式下新增一个业务字段，规范、后端与前端的严格修改顺序是什么？”**  
   *Hint: (1) update proposal & `specs/openapi.yaml` and validate; (2) update backend models/routes and pass contract tests; (3) regenerate frontend TypeScript types/client and update UI.*  
   *提示：（1）先更新变更提案与 `specs/openapi.yaml` 并校验；（2）更新后端模型与路由并通过契约测试；（3）基于契约生成前端 TypeScript 类型与客户端，最后更新 UI。*

## ✅ Self-Check Checklist | 核心能力自检清单

- [ ] I can explain the roles of `openspec/project.md`, `openspec/specs/`, `openspec/changes/`, and `specs/openapi.yaml`.  
      我能讲清 `openspec/project.md`、`openspec/specs/`、`openspec/changes/` 与 `specs/openapi.yaml` 各自的职责。
- [ ] I enforce a physical feasibility check and phase-by-phase slicing before running `/openspec:apply`.  
      我在执行 `/openspec:apply` 前，会强制进行物理可行性检查与分阶段切片。
- [ ] I ran `sdd_contract_gate.py` and verified that it catches missing spec fields before code can be merged.  
      我运行了 `sdd_contract_gate.py`，验证了它能在合入前拦截缺失字段等契约漂移问题。

## 📚 References | 参考资料

1. Fission-AI — *OpenSpec*. <https://github.com/Fission-AI/OpenSpec>
   规范驱动开发工具 OpenSpec 的上游仓库。
2. GitHub — *spec-kit*. <https://github.com/github/spec-kit>
   GitHub 的规范驱动开发工具包，可作对照。
3. Anthropic — *Claude Code overview*. <https://docs.anthropic.com/en/docs/claude-code/overview>
   Claude Code 官方文档。
4. Cursor — *Documentation*. <https://docs.cursor.com/>
   Cursor 官方文档。
