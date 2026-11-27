# Kubo 工作日志

更新时间：2026-11-27

仓库快照：2026-11-27 03:47 +0800

> 状态口径：**已提交**指进入当前分支历史；**规格已确认**不等于 UI 已实现；**Session 报告通过**不等于本次日志更新重新运行了测试；**进行中**不得标记完成。

## 当前检查点（2026-11-27）

- Gemini UI 已按权威基线精确恢复并提交：`67998ba fix: restore Gemini UI baseline`。
- 回退前新增的 Widget 网格、Activity Group、EN/ZH、Rolling Cubes、数字时间、毛玻璃和 Kubor 状态机已从 UI 移除；下文相关章节仅作历史记录。
- 后端、Workspace API、auth/CAS、Electron/Android 集成保留。
- 当前待办：在 Gemini 基线上重新实现 Kubor 状态机；Pricing/Roster 仍仅有规格。

## 1. 今夜总览

- 产品正式更名为 **Kubo**，吉祥物为 **Kubor**。
- Gemini 画布 UI 已迁移并保留原有 Kubo 视觉与交互契约。
- Widget 网格、云端 Workspace、Activity Group、EN/ZH、离线编辑和 Kubor 七状态表情已提交。
- 当前竞赛构建和当前产品只有 **一个活跃 Agent：Kubor**。Pricing/Roster 是静态产品进阶展示，不是多 Agent 系统。
- Rolling Cubes、Countdown 数字时间 Widget 和 CSS Plan A 毛玻璃均已完成并提交。
- 所有受监督 Session 已 ready/idle，没有 dev server 运行；今夜没有 push 或部署。
- 今夜没有线上数据库迁移、真实邮件/支付或 multi-Agent runtime。

## 2. 当前分支与提交

- 工作目录：`/Users/malloy/Projects/waterProj`
- 当前分支：`refactor/rename-kubo`，无 upstream。
- HEAD：`692b5182aa6ee2d03b39c8a4ab618a76983d790e`
- 本地 `main` 基线：`fc13e5ca761050a19dada79bf00faafb41eeab86`，也是今夜创建的 `chore: ignore Qoder Site descriptor`。
- 当前分支相对 `main` 的 15 个原子提交，按时间顺序：

| Hash | 提交 | 内容 |
| --- | --- | --- |
| `6ce053f` | `feat: add cloud workspace API` | Workspace API、revision/CAS、迁移文件与测试 |
| `890494b` | `refactor: rename product to Kubo` | 产品、壳层、通知类与公开文案统一更名 |
| `e99cfec` | `feat: add Kubor expression state machine` | 表情状态机和 Lottie 准备逻辑 |
| `6eea6c1` | `feat: migrate Gemini canvas UI with localization` | Gemini 画布、聊天、Profile/Settings、EN/ZH |
| `fef8fab` | `docs: update Kubo migration architecture and status` | 同步架构、README、QA 和使用说明 |
| `ea751f2` | `feat: add three-level chat activity group` | 聊天活动分组、状态、证据和重试 |
| `aad7f95` | `fix: snap widget resizing and correct card borders` | 实时吸附缩放、幽灵网格和边框修正 |
| `6d78d81` | `fix: stabilize mobile search expansion` | 移动搜索三槽布局，消除重排跳动 |
| `00410d7` | `fix: simplify Help and Support content` | Help 匿名化，移除团队/仓库/外部身份信息 |
| `f08bceb` | `feat: persist resizable desktop chat sidebar` | 桌面聊天侧栏拖宽并持久化 |
| `6d13a2f` | `feat: anchor mobile attachments above composer` | 手机附件向上展开，Photos/Camera/File |
| `39797d7` | `fix: make Widget content self-contained at every size` | 所有尺寸完整呈现，不依赖裁剪或内部滚动 |
| `1c60de3` | `feat: interpolate Kubor expression transitions` | 真实形状桥接帧，替代状态跳变/交叉淡化 |
| `f8fc35a` | `feat: add Rolling Cubes and digital time assets` | Rolling Cubes Lottie、十位 SVG 数字与时间 Widget |
| `692b518` | `feat: add restrained frosted glass surfaces` | CSS-only Plan A 克制毛玻璃与降级策略 |

## 3. 已提交的产品与架构

### 3.1 Gemini UI 与 Widget 系统

- `src/core/kubo-canvas.ts`：`BaseWidget` 保存共同字段，`Widget` 是以 `type` 为 discriminant 的 mapped union，内容按类型收窄。
- 宽布局 6 列、紧凑布局 4 列；每个 Widget 同时保存 `wide` / `compact` 位置，共享 `cols`（2/4）和 `rows`（1/2/4）。
- 尺寸只改变信息密度，不改变 Widget 类型、ID、关系或底层内容。
- `39797d7` 后，小/中/大尺寸都必须是完整信息单元；不得用省略号、隐藏溢出、内部滚动或裁剪列表代替完整摘要。
- 当前支持课表、学习目标、Todo、考试、笔记、时间、装饰、链接/图片/文档材料。

### 3.2 云端 Workspace

- `GET /workspace` 返回 `{ workspace, revision }`；`PUT|POST /workspace` 携带 base revision 保存。
- 服务端使用 `owner_id + revision` 条件更新；陈旧写入返回 `409 workspace_conflict`，不静默覆盖。
- 首次 revision-zero 写入使用 `insertIfAbsent`；客户端 800ms 防抖、串行队列、本地持久化。
- 迁移文件：`functions/migrations/20261127_workspace_revision.sql`，创建 `app.workspaces`。
- **该迁移尚未应用到线上数据库，真实云端 Workspace 同步也未验收。**

### 3.3 Activity Group、i18n 与离线

- Activity Group 为三级结构：分组摘要 → tool item/evidence → developer details；支持运行、成功、失败、取消、审批状态和失败重试。
- 聊天桌面侧栏可拖宽，宽度保存在 Workspace settings；移动附件组锚定左下按钮向上展开。
- EN/ZH 文案覆盖画布、聊天、设置、活动状态、离线与错误提示。
- Agent 模型调用留在后端 Function；前端不运行独立 Agent runtime，也没有端侧 Agent 模型。
- 离线时本地画布继续编辑并持久化；Agent 对话、扫描、登录验证码、推送和云端刷新被网络守卫阻止。恢复联网后刷新 Workspace，冲突时保留本地内容并提示处理。

### 3.4 Kubor 最终七状态与真实插帧

最终 UI 状态映射：

| State | Mood |
| --- | --- |
| `idle` | `unimpressed` |
| `hover` | `suspicious` |
| `thinking` | `skeptical` |
| `toolCalling` | `scheming` |
| `answered` | `confused` |
| `alert` | `surprised` |
| `offline` | `sad` |

优先级：`offline > toolCalling > thinking > answered > alert > hover > idle`。

- 实现位于 `src/core/kubo-lottie.ts` 与 `src/components/kubo/KuboOrb.vue`。
- 运行时在内存中复制 Lottie，给共享 Eye/Face/Mask/Transform 属性追加真实中间形状关键帧，不修改源 JSON。
- 底层 8 个 mood block 生成 **56 个有向非自身组合**；每个桥接段 **14 帧**。7 个 UI 状态的全部有向转换均被覆盖。
- 这是 keyframe/shape interpolation，不是 opacity crossfade；reduced motion 直接进入目标 settled frame。
- Session 报告中“八个状态”为口误，代码和测试确认最终 UI 状态数是 **7**。

### 3.5 Rolling Cubes 与数字时间 Widget

- `f8fc35a`：Rolling Cubes 作为装饰 Lottie，懒加载；reduced motion 停在静态帧。
- Countdown 安全拆分为 10 个 SVG 数字（0–9）+ CSS 冒号，不把完整倒计时动画当黑盒使用。
- 时间 Widget 支持 clock/countdown；静态可读时间不依赖 blink/roll。

### 3.6 CSS Plan A 毛玻璃

- `692b518`：CSS-only、克制毛玻璃，应用于聊天、设置、Profile、Inbox、Add、Editor 和菜单浮层。
- 使用 18px blur + 1.35 saturation，包含 fallback、light/dark 与 reduced-motion 处理。
- 不整页玻璃化，不做 Liquid Glass 或 WebGL。

## 4. Pricing / Kubor Roster 规格

规格文件：`docs/pricing-and-kubor-roster.md`（已纳入版本控制，尚未实现为产品代码）。

已确认：

- 四档静态预览：Seed / Block / Chunk / World；评委默认显示 Chunk，无需付款。
- Pricing entitlements 只是展示元数据，不激活真实订阅或额外 Agent。
- Kubor Roster Showcase 是未来产品扩展的静态展示：不同名称、emoji、形态、角色、SOUL.md/MEMORY.md preview 均为 presentation content。
- 运行时始终只有 Kubor；其他成员默认 Locked，以 oval Kubor 占位、灰度蒙版和 lock icon 展示。
- 点击 Locked 成员只打开 Pricing 预览，不改变 runtime、memory、tools、session 或真实权益。
- 不做真实支付、Talk to us 外链、真实解锁、独立记忆/工具/会话、团队身份或 GitHub 信息。

## 5. 验证结果（仅记录已有报告）

**本次 JOURNAL 更新未运行测试、构建或浏览器验收。**

- 11/25–26 历史基线：前端 Vitest 98 项、Function 11 项、全部后端 Node 100 项通过；其中 Function 11 项包含在后端 100 项内，不相加。`typecheck`、生产构建、Deno 检查通过。
- `aad7f95` Session 报告：前端 116 项、后端 107 项、typecheck、build、Deno 通过。
- `6d78d81` Session 报告：前端 119 项、后端 107 项、typecheck、build、Deno 通过；390px/320px 两种移动排列无跳动。
- 最终 UI 批次 Session 报告：Widget 检查 **108 组尺寸/视口组合**，无溢出、截断或内部滚动；表情中间 SVG 形状变化已经浏览器验证。
- `f8fc35a` Session 报告：前端 135 项、后端 107 项，typecheck/build/Deno 全部通过。
- `692b518` Session 报告：前端 135 项、后端 107 项，typecheck/build/Deno 全部通过。
- 最终聚合结果以 `f8fc35a` / `692b518` 的 135/107 为准；本次日志更新未重新运行测试。
- mock 测试不代表真实邮件、DeepSeek、云端 Workspace、Web Push/FCM、Cron 或 Windows/Android 真机链路已验收。

## 6. 今夜完成与明日接续

### 6.1 Session 收尾状态

- Rolling Cubes、数字时间 Widget 和 frosted glass 均已完成并提交，不再是进行中任务。
- 所有受监督 Session 已 ready/idle，没有 dev server 运行。
- 没有 push、部署或线上数据库迁移。

### 6.2 尚未完成的产品工作

- Pricing / Kubor Roster 目前只有规格，尚未实现为产品代码。
- 云端 Workspace 仍需单独授权后执行 migration、部署和真实同步/409 验收。
- 真实邮件、DeepSeek Agent、Web Push/FCM、Cron 与 Windows/Android 真机 E2E 仍未完成。

### 6.3 明日顺序

1. 先检查 `692b518` 的浅色/深色、fallback 和 reduced-motion 视觉结果。
2. 再决定是否实现 Pricing/Roster 静态 Showcase；严格保持单 Agent 与 inert CTA 边界。
3. 云端 Workspace 在获得明确授权后执行 migration、部署和真实同步验收。

## 7. 工作区保护项与快照

03:47 快照：除本次 `JOURNAL.md` 更新外，没有其他已跟踪文件修改；Rolling Cubes、数字时间和毛玻璃代码均已提交。

未跟踪文件/目录：

- `.qoder/`：Qoder 工具与 worktree 状态，禁止混入提交。

受保护描述文件：

- `.StudyLens.qoder.site`：被 `.gitignore` 忽略，不手改。
- `agent-site/.StudyLens Agent.qoder.site`：已跟踪的平台描述文件，不手改、不混入功能提交。
- 不删除 `.qoder/`、worktree 或其他 Session 的未提交工作。

## 8. 历史部署与安全基线

- 旧公开 Site：`https://studylens-i68p2x8jx2u.qoder.zone`，legacy，仅承载旧分析 demo。
- 新 Agent Site：`https://studylens-agent-i68p2x8jx2u.qoder.zone`，私有、未发布；`function_backend` 后端和七张 `app.*` 表此前已就绪。
- 新 Site 产品 Function、共享 SPA、Secrets 尚未发布；Electron/Android 仍指向旧 Site。
- `functions/schema.sql` 不可对旧库重跑；revision 与 Workspace 迁移必须按各自增量 SQL 单独执行。
- 数据库只允许 Function 通过平台 SDK 访问，私人数据按已验证会话的 `owner_id` 隔离。
- Secret、`google-services.json`、服务账号 JSON、用户数据不得进入源码、Git、日志或安装包。
- 真实 Resend 发信、刷新 Cookie 跨浏览器、真实 DeepSeek Agent、Web Push/FCM 外发、Cron 和双端真机 E2E 仍未完成。

## 9. 明确边界

- 不 push、不部署、不执行线上迁移，除非 Malloy 单独批准。
- 不做真实支付、订阅、账单或外部联系表单。
- 不做多 Agent runtime、独立 tools/memory/session 或自动编排。
- 不用 mock 通过替代真实链路验收，不把进行中的资产标记完成。
- 所有受监督 Session 已 ready/idle；当前没有 dev server 运行。
