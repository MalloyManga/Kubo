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
- 桌面端搜索胶囊。
- 本地预设登录组件与会话模块。
- 24 卡预览矩阵框架。
- 桌面端 Workspace 上下文范围。
- 桌面贪吃蛇。

最近一次完整验收：

- `npm run typecheck`：通过。
- `npm test`：26 个测试文件、183 项测试通过。
- `npm run build`：通过；仍有既有 Lottie `eval` 和大 chunk 警告。
- `git diff --check`：通过。

## 2. 六类型统一状态

本地画布与云端 Workspace 代码统一使用以下六个正式类型：

```ts
'schedule' | 'clock-course' | 'todo' | 'note' | 'link' | 'image'
```

当前实现规则：

- 本地画布只接受六类型；
- 云端 Workspace 只接受六类型；
- 不为旧类型提供兼容、迁移或别名；
- `todo` 的每个步骤支持可选 `dueAt`；
- Agent 与用户编辑共用同一份步骤数据。

## 3. 预览矩阵当前问题

预览矩阵仍由学生 Session 的版本负责，本 Session 不修改。后续如需调整，必须保持：

- 复用正式六类型和 production components；
- 不编写简化替代类型；
- 不减少已批准场景；
- 不新增未经批准的控件、文案或素材。

## 4. 已验证的平台行为

- 本地浏览器验证过 Freeform 四边钳制、光晕、淡出和 Grid 无回归。
- 本地浏览器验证过搜索静态边框和波浪波高动画。
- 本地浏览器验证过桌面搜索与贪吃蛇基本流程。
- 多 Kubor 预设、锁定预览、角色配色、聊天静态头像和头像菜单在本地浏览器验证过。

以下尚未验收：

- Electron 桌面端真机。
- Android 真机。
- 真实 Agent API。
- 真实邮件验证码。
- Web Push/FCM 外发。
- 云端 Workspace migration/CAS/409。
- Qoder Site Function/前端/Secrets 部署。

## 5. 后续优先事项

1. 完成并验收六类型重构与旧数据迁移。
2. 用生产组件重建预览矩阵。
3. 桌面端实测搜索、贪吃蛇、有限画布和 Workspace。
4. 最后打包时处理 Qoder Site `Maloy` 与 Electron/APK `Xiaoming` 的用户名分流。
5. 再讨论真实 Agent API、Skill runtime、独立 Memory 和 Workspace 归属管理。
