# Contributing | 贡献指南

Thanks for helping make this curriculum more correct and more useful.
感谢你帮助让这套课程更准确、更有用。

## What We Welcome | 欢迎的贡献

- **Corrections**: a wrong number, a stale benchmark, a broken link, a flawed explanation.
  **勘误**：数据错误、过期基准、失效链接、讲解缺陷。
- **Better trade-offs**: a safer design, a cheaper approach, a failure mode we missed.
  **更好的权衡**：更安全的设计、更低成本的方案、被遗漏的失败模式。
- **Runnable examples**: new or improved scripts that verify a claim made in a chapter.
  **可运行示例**：新增或改进脚本，用来验证章节中的论断。
- **Translations and wording**: clearer English or Chinese, kept paragraph-aligned.
  **翻译与措辞**：更清晰的中英文表述，并保持段落对齐。

Not accepted: link dumps, copied vendor marketing, unverifiable claims, or private/internal material.
不接受：链接堆砌、复制的厂商宣传稿、无法验证的论断、私有或内部资料。

## House Style | 写作规范

Every chapter follows the same skeleton. Please keep it.
每一章遵循同一骨架，请保持一致。

1. **Bilingual, paragraph-paired.** An English paragraph is followed by its Chinese counterpart. Table cells use `<br>` to pair EN and 中文 in the same cell.
   **中英对照、段落成对。** 英文段落后紧跟对应中文；表格单元格内用 `<br>` 连接中英。
2. **Numbered sections, then three closing sections**, in this order:
   **编号章节，结尾固定三节**，顺序如下：
   - `## 🎯 Interview Deep-Dive | 高频面试官追问`
   - `## ✅ Self-Check Checklist | 核心能力自检清单`
   - `## 📚 References | 参考资料`
3. **Runnable examples.** A Python block that begins with `# <name>.py`, is self-contained, and ends in real `assert` statements wherever the output is deterministic. Prefer the standard library; if a third-party package is required, say so before the block.
   **可运行示例。** 以 `# <名称>.py` 开头的 Python 代码块，自包含，并在输出可确定时以真实的 `assert` 收尾。优先只用标准库；需要第三方包时请在代码块前说明。
4. **Say what the example does not cover.** A short honest note beats an overclaim.
   **写明示例未覆盖什么。** 诚实的一句话说明胜过夸大。
5. **Cite sources.** Prefer primary sources (papers, vendor docs, upstream code). Mark secondary sources as such.
   **标注来源。** 优先一手来源（论文、官方文档、上游代码），二手来源请注明。
6. **Math** uses `$...$` and `$$...$$`. Do not use `\[ ... \]`.
   **公式** 使用 `$...$` 与 `$$...$$`，不要使用 `\[ ... \]`。
7. **A literal `|` inside a table cell** must be written `\|`.
   **表格单元格内的字面竖线** 必须写成 `\|`。

## Before You Open a PR | 提交 PR 前

```bash
pip install mkdocs-material pymdown-extensions
mkdocs build --strict      # must pass with no warnings | 必须零警告通过
python3 your_example.py    # every example you add or change must pass | 你新增或修改的示例必须通过
```

If you add a page, also add it to `nav` in `mkdocs.yml`, link it from its module `index.md`, and check that relative links resolve.
新增页面时，请同时把它加入 `mkdocs.yml` 的 `nav`，并在所属模块的 `index.md` 中链接，确认相对链接有效。

## Reporting Problems | 反馈问题

Use the issue templates. For security problems in the example code, please open a private security advisory instead of a public issue.
请使用 Issue 模板。若是示例代码中的安全问题，请通过私密安全公告而非公开 Issue 反馈。

## License | 许可

By contributing you agree that your work is released under the [MIT License](LICENSE).
提交贡献即表示你同意以 [MIT 许可证](LICENSE) 发布你的作品。
