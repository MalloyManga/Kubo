# Kubo 交接文档

更新时间：2026-11-28

本目录用于在压缩上下文、更换主 Session 或移交给学生 Session 时快速恢复项目状态。这里记录的是项目事实、已确认决策和待办，不替代 `AGENTS.md` 的强制规则。

## 当前检查点

- 产品：Kubo；默认 Agent/吉祥物：Kubor。
- 仓库：`MalloyManga/Kubo`。
- 当前分支：`feat/operate-widgets-mode`。
- 本目录建立前的 HEAD：`1b99a33 docs: record migration drift and product type guardrail`。
- 工作区存在学生 Session 正在进行的六类型重构改动，尚未验收；不得覆盖、重置或混入无关提交。
- 当前对话逐步转为只读参考；学生 Session 是主要执行 Session。
- Web / Qoder Site 专职 Session：`321f3447-4eb9-52a6-a28c-c06114d3c39c`，负责网页端、贪吃蛇、搜索、预览矩阵、本地登录和 Site 相关任务。
- 不推送、不部署、不改 Secrets、不执行线上迁移，除非 Malloy 单独明确批准。

## 文档索引

- [产品方向与类型契约](product-and-type-contract.md)：原始愿景、当前范围、六类型基线、绝对禁止的简化。
- [实现状态与剩余工作](implementation-status.md)：已提交功能、当前未提交重构、验证证据、待验收项。
- [协作、Git 与发布边界](session-and-release-workflow.md)：主 Session/学生 Session 分工、提交规则、发布架构、平台差异和安全边界。

## 最重要的三条规则

1. 未经 Malloy 逐项明确批准，禁止修改 Gemini UI 基线、产品类型、控件、文案、布局、动画和交互。
2. AI 不得自行新增、合并、删除或重命名卡片/Widget 类型，也不得为预览编写简化替代联合类型；预览必须复用生产类型与组件。
3. 讨论、调研和整体方向认可不等于实现授权；必须等 Malloy 明确说“开始”。
