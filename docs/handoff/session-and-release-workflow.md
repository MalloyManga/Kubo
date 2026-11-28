# Kubo 协作、Git 与发布边界

更新时间：2026-11-28

## 1. Session 角色

- Malloy 负责产品决策、架构、范围批准和最终验收。
- 主 Session 负责讨论、记录、委派和核验。
- 学生 Session 是当前主要执行 Session，逐步承担完整需求。
- Web / Qoder Site 专职 Session ID：`321f3447-4eb9-52a6-a28c-c06114d3c39c`，负责网页端交互、贪吃蛇、搜索胶囊、预览矩阵、本地登录和 Site 前端/Function 相关任务。
- Malloy 会直接查看学生 Session 的回答并直接回复；主 Session 不再转述学生内容。
- 讨论、调研、方案和整体方向认可不等于实现授权。
- 不得因为状态检查就停止 Session；只有 Malloy 明确要求才停止。

## 2. Git 工作流

- 默认先创建功能分支。
- 只在 Malloy 明确要求时提交。
- 每次提交保持原子性，遵循 Conventional Commits。
- 只暂存明确列出的文件路径，禁止 `git add -A` / `git add .`。
- 提交前检查 `git status`、`git diff`、暂存内容和 `git diff --check`。
- 不强制推送、不修改已发布提交、不跳过 hooks。
- 未经许可不得推送。
- 当前所有提交均未推送，`main` 尚未合并。

## 3. 发布架构

Kubo 使用一个权威源码树：

- 三个构建目标：Web/Qoder Site、Android、Electron。
- 四个发布渠道：手机、平板、Electron、Qoder Site。
- 手机和平板共用 Android 构建与响应式 UI。
- 各渠道可独立发布，但必须来自同一记录 commit/version。
- 不为不同渠道复制 UI 或业务逻辑。

## 4. 平台差异

- Windows/Electron：自由画布、Windows 搜索、桌面贪吃蛇、键盘操作。
- Android 手机/平板：Grid、Operate Widgets、相机/附件、Haptics。
- Qoder Site：Web 与本地登录体验。
- 最后打包时：Qoder Site 使用 `Maloy`，Electron/APK 使用 `Xiaoming`；当前尚未实施。

## 5. 受保护路径与安全

不得随意修改、暂存或泄露：

- `.qoder/`
- `.StudyLens.qoder.site`
- `agent-site/.StudyLens Agent.qoder.site`
- 密钥、`.env`、`google-services.json`
- service-account JSON
- 用户数据

其他边界：

- 数据库访问只能发生在 Functions 内。
- 保持 owner 隔离。
- 客户端不得直接访问数据库。
- 密钥不能进入聊天、源码、前端 `.env`、APK 或 EXE。
- 不执行线上迁移、部署、密钥变更或共享平台修改，除非单独明确批准。

## 6. Qoder Site 与仓库

- GitHub：`MalloyManga/Kubo`。
- 本地 origin：`git@github.com:MalloyManga/Kubo.git`。
- `gh repo view` 可访问；SSH `22` 端口曾超时，推送前需重新验证连通性。
- Qoder Site 平台显示名已改为 `Kubo`。
- Site/Project ID、host、subdomain、slug、数据库和 Secrets 未因改名而改变。

## 7. 测试与验收

- 新逻辑必须补单元测试。
- 前端至少运行 `npm run typecheck`、`npm test`、`npm run build`、`git diff --check`。
- UI 工作必须使用浏览器验证，并对照 Gemini 基线。
- 手机/平板最终需要安装包真机验证。
- Windows/Electron 最终需要真实 EXE 验证。
- Mock 测试不等于真实 E2E，也不等于部署完成。
