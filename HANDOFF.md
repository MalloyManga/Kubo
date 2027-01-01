# Kubo 交接文档

- 更新：2027-01-01
- 读者：Kubo 队员、接手本仓库的 Agent
- 地位：当前项目规划的最高参考

> 优先级：Malloy 当前指令 > 本文件 > `docs/handoff/decision-log.md` 中未被本文件替代的 Locked 决策 > 其他历史材料。
> 读不懂、发现冲突或遇到问题：停下来问 Malloy，不要猜；已经写在本文件里的内容不要重复确认。

## 1. 初赛与总目标

- 比赛：第二十届全国大学生软件创新大赛，赛道“AI 赋能学习生产力”。
- 报名与作品提交截止：**2027-01-15 18:00**（已核对官网）。
- **初赛是线上评审，没有现场演示；必须有云端可用入口。**
- 初赛交付物：**Android APK、视频、PPT、计划书文档**。
- 目标：拿下初赛、继续晋级。初赛不过，项目直接停止。
- 最高原则：**用最小投入拿初赛奖**。不直接服务初赛评审的投入全部靠后。
- 进入全国决赛（4 月，现场）后：租用**中国香港 VPS 至 4 月**；现场演示使用 DeepSeek API。

## 2. 已确认的技术方向

### 客户端

- 技术栈迁移到 Kotlin 原生 Android，采用 **KMP + Compose Multiplatform**；Android 是主战场。
- **现有 Vue + Capacitor + Electron 版本保留为 fallback**，Kotlin 版未达到可用前不得删除或破坏。
- Windows 不是初赛必需交付物；现有 Windows 实现先不动，后续重新设计（CMP 或其它方案）。

### 后端与模型

- 后端也迁移到 **Kotlin**。
- 初赛采用 **Serverless（免费/低价优先）**；具体平台、额度和部署方案由队友评估决定，队友有更好方案可以调整，确认后写入 decision-log。
- 当前没有预算，**不租 VPS**。只有进入全国决赛才租中国香港 VPS 到 4 月。
- Qoder Site 后端已因额度停止，**不能依赖**。
- DeepSeek Key 当前不可用。本地开发测试使用本地小模型：Malloy 跑在 32GB MacBook 上；队友使用什么本地环境由队友决定。
- 开发测试阶段避免接云 AI，控制成本。**初赛线上评审运行时的模型服务与 Key 来源尚未确定，需要队友尽快给出方案**；全国决赛现场演示时使用 DeepSeek API。

## 3. 已确认的产品方向

- 移动端：**每个 Kubor 都有自己独立的画布**。
- **用户自己的画布/工作区继续保留，不删除、不合并。**
- 管理权：用户拥有最终管理权；Kubor 在授权范围内通过工具创建、修改、整理自己画布的内容。
- Windows 现有“自己划定 Kubor 工作区”的模式与移动端独立画布冲突；初赛不动 Windows，后续必须重新设计。
- 多 Agent 是最终必须完成的方向：多个 Kubor 的联动、群聊、私聊、彼此讨论/辩驳。初赛是否做、何时做由队友决定。
- 云电脑：**进入全国决赛后才考虑**；每个 Kubor 一台独立云电脑，参考开源项目，不自己从零造轮子。
- 真实付费：先不做。
- 美术、动效、图像还不够好；每个 Kubor 解锁时的 AI 生图动画等留到以后，初赛不做。
- 毛玻璃：目标是接近 macOS 26 Tahoe 的 Liquid Glass；当前尚未实现。Kotlin/Compose 可以做近似效果，但 Android 版本兼容、性能和低端设备退化必须处理，不承诺与 Tahoe 逐像素一致。

## 4. 初赛优先级与保底

- P0：Kotlin Android 核心功能可用；Kotlin 后端部署到 Serverless，初赛线上可访问；APK、视频、PPT、计划书按时交付。
- 保底：保留当前 Vue/Capacitor 版本。如果 Kotlin 版在提交前无法稳定安装和演示核心流程，初赛提交当前版本。建议的内部检查点：**2027-01-10**，可按实际进度调整，但至少留出提交缓冲。
- 画面效果（Tahoe 风格毛玻璃）在不阻塞核心可用的前提下实现；必要时退回到现有半透明/玻璃方案。
- 不阻塞初赛：Windows 重设计、群聊/多 Agent、云电脑、真实付费、美术与解锁动画。

## 5. 仓库现状（2027-01-01）

- 分支：`main`，与 `origin/main` 同步；远端只保留 `main`。本地仍有 3 个旧分支被 `.qoder/worktrees/` 占用，属于受保护目录，未处理。
- 文档：旧文档已全部删除（Git 历史可查，但内容已过期，不能直接提交）；当前只保留 `AGENTS.md`、`JOURNAL.md`、`docs/handoff/decision-log.md` 和本文件。
- 旧分支：StudyLens 分支已直接删除、不归档；其余旧分支已打 `archive/*` tag 后删除，tag 已推送。
- 现有代码：Vue 3 + TypeScript + Vite + Capacitor Android + Electron，是 fallback。本轮只做仓库和文档清理，**未改业务代码，未重跑测试/构建**。
- 正式卡片类型保持 8 种：`schedule / clock-course / todo / note / link / image / github / handwriting`（`handwriting` 仅 Tablet）。类型、UI 信息内容、决策变更按 `AGENTS.md` 与 decision-log 的规则处理。

## 6. 接手后的第一步

1. 先读本文件、`AGENTS.md`、`docs/handoff/decision-log.md`；不要重开已锁定问题。
2. 保留 fallback，建立 Kotlin/KMP + Compose Multiplatform Android 项目并迁移核心功能；后端迁 Kotlin，初赛部署到 Serverless。
3. 尽快确定并记录：Serverless 平台/免费额度、初赛线上运行时模型与 Key 来源、回退检查点。
4. 围绕 1/15 交付：APK、视频、PPT、计划书。计划书和 PPT 需重新撰写，不能直接使用已删除的旧稿。
5. 新确认的产品/技术决策写入 `docs/handoff/decision-log.md`，不要改本文件的权威地位。
