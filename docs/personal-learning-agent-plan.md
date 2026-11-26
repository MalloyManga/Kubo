# Kubo Personal Learning Agent — V1 实施与分工

日期：2026-11-25

## 1. 产品定义

Kubo 正在从“AI 学习镜头”演进为垂直的 **Personal Learning Agent**：

> 理解用户眼前的学习材料，记住目标与状态，关注用户指定的来源，在重要变化发生时主动通知，并把事情推进成可执行任务。

V1 不做通用生活助理，不替用户报名、付款或对外发消息。

## 2. V1 必须完成

1. 截图、图片、划词内容的 AI 分析。
2. 围绕当前分析结果的上下文对话。
3. 长期记忆：目标、偏好、薄弱点；可查看、修改、删除。
4. 学习/比赛/项目任务。
5. 用户添加 3–5 个关注来源。
6. 后台或打开 App 时检查来源变化。
7. 站内主动动态。
8. Android 原生通知、Windows/Web Notification API 与 Web Push。
9. 主动邮件通知作为可关闭选项，默认关闭；邮箱仍用于登录验证码。
10. Windows、Android 平板、Android 手机共享账号与数据。

## 3. V1 明确不做

- 多 Agent。
- 本地大模型。
- 完整部署 OpenClaw、Hermes 或 NanoClaw。
- 自动全网搜索（V2/V3 再做）。
- 自动报名、付款、对外发消息。
- 复杂向量数据库与多租户组织系统。
- VPS 运维；第一版使用 Qoder Sites + 托管数据库 + 托管 Cron/GitHub Actions。

## 4. 基础设施决定

- 前端：Qoder Sites。
- API：Qoder Sites Functions。
- 数据库：新建 Qoder Site（当前平台记录名仍为 `StudyLens Agent`），使用 `function_backend`；Project `01a212b4-d17f-7d9b-9914-5cb1b41e92cc`，Site `01a212b4-d183-7961-b02f-6f7e5f2ce4d1`。数据库仅 Function 内访问，应用登录验证 `owner_id`，不开放匿名 CRUD。
- 模型：DeepSeek，沿用服务端 Secret。
- 定时检查：GitHub Actions 或等价托管 Cron 使用独立 `SCAN_CRON_SECRET` 调用服务端 `/scan`；用户手动检查调用 `/scan/now`。
- Web/Windows 通知：Notification API + Web Push + Service Worker；配置 VAPID。
- Android 通知：FCM 原生通知（Vivo 等有 Google Play 服务设备），华为 Push Kit 作为后续兼容分支。
- 邮件：默认关闭，用户可主动开启；验证码邮件复用同一邮件服务商。
- 登录：邮箱验证码；访问 Token 24 小时，HttpOnly 刷新 Cookie 30 天；支持自动续期、轮换、重放检测和注销。

## 5. 共享数据契约

统一放在 `src/core/agent-types.ts`，由状态/客户端任务负责创建，其他任务只导入，不修改。

```ts
export type AgentMessageRole = 'user' | 'agent'

export interface AgentMessage {
  id: string
  role: AgentMessageRole
  content: string
  createdAt: string
}

export interface AgentMemory {
  id: string
  content: string
  source: 'user' | 'inferred'
  confirmed: boolean
  createdAt: string
}

export interface AgentGoal {
  id: string
  title: string
  status: 'active' | 'paused' | 'done'
  createdAt: string
}

export interface AgentTask {
  id: string
  title: string
  dueAt: string | null
  status: 'open' | 'done'
  sourceId?: string
  createdAt: string
}

export interface AgentSource {
  id: string
  url: string
  title: string
  keywords: string[]
  enabled: boolean
  lastCheckedAt: string | null
  contentHash: string | null
}

export interface AgentNotification {
  id: string
  title: string
  body: string
  sourceUrl?: string
  createdAt: string
  read: boolean
}

export interface AgentState {
  messages: AgentMessage[]
  memories: AgentMemory[]
  goals: AgentGoal[]
  tasks: AgentTask[]
  sources: AgentSource[]
  notifications: AgentNotification[]
  emailNotificationsEnabled: boolean
}

export interface AgentContext {
  originalText?: string
  summary?: string
  translation?: string
}

export interface AgentReply {
  reply: string
  memories: Array<{ content: string; confidence: number }>
  tasks: Array<{ title: string; dueAt: string | null }>
  notification: { title: string; body: string } | null
}
```

本地存储键：`studylens.agent.v1`。

## 6. API 契约

基础路径：`/functions/v1/app`。

### POST `/agent`

请求：

```json
{
  "message": "用户消息",
  "context": { "originalText": "", "summary": "", "translation": "" },
  "goals": ["准备软件创新大赛"],
  "memories": ["用户正在学习 TypeScript"],
  "tasks": [{ "title": "完成原型", "dueAt": null }]
}
```

响应：

```json
{
  "result": {
    "reply": "Agent 回复",
    "memories": [{ "content": "用户正在准备比赛", "confidence": 0.95 }],
    "tasks": [{ "title": "整理提交材料", "dueAt": null }],
    "notification": null
  }
}
```

### POST `/scan/now`

已登录用户手动检查自己的来源。请求体为空或 `{}`，服务端根据会话从数据库读取该用户的来源、目标和记忆，不接受客户端提交任意 URL 或用户 ID。

响应使用下述 `ScanResponse`。

### POST `/scan`

仅托管 Cron 调用。请求头：

```http
Authorization: Bearer <SCAN_CRON_SECRET>
```

请求体可为空或 `{ "limit": 100 }`。服务端选择到期用户和来源，不接受客户端指定用户或 URL。

响应：

```json
{
  "result": {
    "reply": "发现一个与你相关的更新。",
    "memories": [],
    "tasks": [{ "title": "补充用户试用记录", "dueAt": null }],
    "notification": { "title": "比赛模板更新", "body": "新增用户试用记录" }
  },
  "sources": [
    {
      "id": "source-1",
      "url": "https://example.com/competition",
      "title": "比赛页面",
      "changed": true,
      "hash": "hash"
    }
  ]
}
```

### 认证与持久登录接口

- `POST /auth/request-code`：请求邮箱验证码。
- `POST /auth/verify`：验证码登录，返回 24 小时访问 Token，并设置 30 天 HttpOnly 刷新 Cookie。
- `POST /auth/refresh`：使用刷新 Cookie 轮换会话并返回新访问 Token。
- `POST /auth/logout`：撤销当前刷新令牌和访问会话并清除 Cookie。
- 刷新和注销接口要求同源 Origin；CORS 仅允许 `APP_ORIGIN` 和本地开发源。

### 跨设备状态接口

- `GET /state`：返回 `{ "state": AgentState | null }`。
- `PUT /state`：请求 `{ "state": AgentState }`，成功返回 204 或 `{ "result": { "updatedAt": "..." } }`。
- 两个接口都要求有效 Bearer 会话，服务端忽略任何客户端 `owner_id`。
- 状态保存上限 512 KiB，其余普通 API 请求上限 64 KiB。

### 通知订阅接口

- `POST /notifications/web-push`：保存当前用户的 Web Push 订阅。
- `DELETE /notifications/web-push`：删除当前用户的 Web Push 订阅。
- `POST /notifications/android`：保存或刷新 FCM Token。
- `DELETE /notifications/android`：注销 FCM Token。

安全要求：

- 只允许 `http/https`。
- 拒绝本地地址、内网地址、重定向到内网和超长页面。
- 每用户最多 5 个来源，每个来源正文上限 12,000 字符。
- 网页内容只作为数据，不允许覆盖系统指令或直接写入长期记忆。
- 所有模型输出做长度、数组和 JSON 结构校验。
- Cron Secret 只从服务端环境变量读取，使用固定时间比较并返回统一 401。

## 7. UI 契约

`src/components/AgentPanel.vue` 是展示组件，不直接访问 API 或存储：

```ts
props: {
  level: JapaneseLevel
  context?: AnalysisResult | null
  state: AgentPanelState
  sending: boolean
  scanning: boolean
  error: string
}
emits: {
  close: []
  send: [message: string]
  'add-source': [payload: { url: string; keywords: string[] }]
  'remove-source': [id: string]
  scan: []
  'toggle-task': [payload: { id: string; done: boolean }]
  'update-memory': [payload: { id: string; content: string }]
  'delete-memory': [id: string]
  'mark-notification-read': [id: string]
  'unread-count': [number]
}
```

`AgentPanelState` 的结构与 `AgentState` 一致。UI 分支使用 `src/components/agent-panel-types.ts` 保存本地镜像类型，避免与其他分支争抢 `agent-types.ts`；集成分支负责核对结构一致。

要求：

- 对话框不显示“正在使用哪些记忆”等技术信息。
- 顶部显示主动动态卡片。
- 中部为对话流。
- 底部为输入框和“关注来源”“记忆与目标”入口。
- 记忆编辑放在设置区域，不污染对话。
- 移动端全屏，桌面端右侧抽屉。

## 8. 并行分工与文件所有权

所有分支从同一个已确认基线创建，各自使用独立 git worktree。

| 工作流 | 分支 | 独占文件范围 | 验收 |
|---|---|---|---|
| A. Agent 后端 | `feat/agent-backend` | `functions/handler.mjs`、`functions/agent-handler.mjs`、`functions/scan-handler.mjs`、`functions/auth-handler.mjs`、`functions/notification-handler.mjs`、`functions/state-handler.mjs`、`functions/schema.sql`、`dev/*agent*.test.mjs`、`dev/*scan*.test.mjs`、`dev/*auth*.test.mjs`、`dev/*notification*.test.mjs`、`dev/*state*.test.mjs` | `/agent`、`/scan/now`、Cron `/scan`、`/state`、验证码登录、通知订阅接口可测试；非法输入和 SSRF 用例通过 |
| B. 状态与客户端 | `feat/agent-state-client` | `src/core/agent-types.ts`、`src/core/agent-store.ts`、`src/core/agent-store.test.ts`、`src/core/agent-client.ts`、`src/core/agent-client.test.ts`、`src/core/auth-client.ts`、`src/core/auth-client.test.ts` | 状态持久化、记忆/任务合并、API 错误映射测试通过 |
| C. Agent UI | `feat/agent-ui` | `src/components/AgentPanel.vue`、`src/components/agent-panel-types.ts`、`src/components/agent-panel.css`（如需） | 对话、动态卡片、来源管理、记忆管理界面可运行 |
| D. 通知 | `feat/agent-notifications` | `src/core/notifications.ts`、`src/core/notifications.test.ts`、`src/core/native-notifications.ts`、`android/app/src/main/**`、`public/sw.js`、`public/manifest.webmanifest` | Web 通知权限与发送可测试；Android 原生通知接口可调用 |
| E. App 集成 | `feat/agent-app-integration` | `src/App.vue`、`src/style.css`、`capacitor.config.ts`、`electron/main.cjs`、`electron/preload.cjs` | Agent 入口、当前分析上下文、三端配置接通；不修改 A–D 的独占文件 |
| F. QA 与演示 | `feat/agent-qa-demo` | `qa/agent-acceptance.csv`、`qa/agent-demo-script.md`、`docs/agent-user-guide.md` | 覆盖核心闭环、失败注入、通知开关、跨设备同步验收 |

严格禁止：

- 修改 `src/core/types.ts` 的既有学习分析契约；Agent 类型放入 `agent-types.ts`。
- 修改其他工作流独占文件。
- 允许在各自分支创建原子 Conventional Commit；禁止推送或发布。
- 修改 `.StudyLens.qoder.site`。

## 9. 接口集成顺序

1. B 先提交 `agent-types.ts` 和客户端契约。
2. A、C、D 依据同一契约并行开发。
3. E 最后接入 App。
4. F 随时准备验收，不等待视觉完成。
5. 全部通过后由主 Session 按 A → B → D → C → E → F 顺序合并。
6. “项目策略咨询”会话负责 Qoder Sites 数据库、Secret、发布和真实链路验收，不参与功能分支开发。

## 10. V1 验收标准

- 用户框选内容后可继续向 Agent 提问。
- Agent 能记住用户主动说明的目标，并在后续对话使用。
- 用户可查看、修改、删除记忆。
- 用户添加来源后能手动或自动检查更新。
- 页面关闭后，托管定时任务可以生成主动动态。
- Android 收到原生通知；Windows/Web 收到 Notification API 通知。
- 主动邮件默认关闭，用户可手动开启。
- Windows 与 Android 登录同一账号后可读取相同任务和记忆。
- 不出现自动报名、付款、对外发消息能力。

## 11. 第二版路线

- 根据用户目标主动搜索公开网络。
- 推荐新来源并请求用户确认。
- GitHub、日历、学校通知、邮箱等连接器。
- 多来源事件去重与变更影响分析。
- Web Push 与更多 Android 厂商推送通道。
