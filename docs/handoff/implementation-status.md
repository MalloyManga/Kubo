# Kubo 实现状态与剩余工作

更新时间：2026-11-28

## 1. 已提交并验收的功能

在 `feat/operate-widgets-mode` 分支已形成以下成果：

- Gemini UI 基线恢复与后端/Workspace 保留。
- 代码拆分、英文 why 注释、SVG 组件抽取。
- `auto / en / zh` 双语言。
- Kubo 展示改名、文档改名、Qoder Site 显示名改为 Kubo。
- Operate Widgets B 方案。
- 大有限画布、边界钳制和蓝色边缘光晕。
- 搜索静态边框与 Agent 波浪波高动画。
- 多 Kubor 锁定罗盘、角色主题和身份/人格预设。
- Windows 搜索胶囊。
- 本地预设登录组件与会话模块。
- 24 卡预览矩阵框架。
- Windows Workspace 上下文范围。
- 桌面贪吃蛇。

最近一次完整验收：

- `npm run typecheck`：通过。
- `npm test`：26 个测试文件、183 项测试通过。
- `npm run build`：通过；仍有既有 Lottie `eval` 和大 chunk 警告。
- `git diff --check`：通过。

## 2. 当前未提交的学生 Session 重构

工作区当前正在把历史卡片类型从：

```ts
'schedule' | 'clock-course' | 'goal' | 'material' | 'agent-update'
```

迁移到六类型基线：

```ts
'schedule' | 'clock-course' | 'goal' | 'note' | 'link' | 'image'
```

已观察到的改动方向：

- 删除 `MaterialPayload`，改为 `noteText / linkUrl / imageDataUrl / summary` 等字段。
- 删除 `agent-update` 渲染分支。
- 新增统一内容 Widget 组件，替代旧 Material Widget。
- 为旧 `material` 数据按 `kind` 迁移到 `note / link / image`。
- 旧 `agent-update` 迁移为 `note`。
- App、Canvas、Card 正在同步适配新类型。

这些改动尚未由主 Session 验收，不得把“正在收敛”写成“已完成”。

## 3. 预览矩阵当前问题

- 原预览矩阵曾使用四类型联合，错误合并链接、图片和文档。
- 原预览矩阵曾包含 `agent-update` 和未经确认的装饰方向，已被 Malloy 否定。
- 新预览矩阵必须复用正式六类型和 production components，不得再写简化替代类型。
- 课表需按真实时间动态显示今天/明天；19:00 后优先明天。
- Todo 每条任务需有独立截止时间。
- 材料案例必须像真实用户材料，不能写“已提取第四章关键概念”等 AI 口吻。
- 已读取状态用蓝色图标，不显示“已读取”胶囊。
- 信息要克制，但不能出现大片无意义留白。

## 4. 已验证的平台行为

- 本地浏览器验证过 Freeform 四边钳制、光晕、淡出和 Grid 无回归。
- 本地浏览器验证过搜索静态边框和波浪波高动画。
- 本地浏览器模拟 Windows 验证过贪吃蛇基本流程。
- 多 Kubor 预设、锁定预览、角色配色、聊天静态头像和头像菜单在本地浏览器验证过。

以下尚未验收：

- Windows Electron 真机。
- Android 真机。
- 真实 Agent API。
- 真实邮件验证码。
- Web Push/FCM 外发。
- 云端 Workspace migration/CAS/409。
- Qoder Site Function/前端/Secrets 部署。

## 5. 后续优先事项

1. 完成并验收六类型重构与旧数据迁移。
2. 用生产组件重建预览矩阵。
3. Windows 实测搜索、贪吃蛇、有限画布和 Workspace。
4. 最后打包时处理 Qoder Site `Maloy` 与 Electron/APK `Xiaoming` 的用户名分流。
5. 再讨论真实 Agent API、Skill runtime、独立 Memory 和 Workspace 归属管理。
