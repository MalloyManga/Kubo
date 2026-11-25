# StudyLens 工作日志

更新时间：2026-11-25

## 1. 当前目标

- 长期产品： proactive Personal Learning Agent，不再只是截图翻译工具。
- 核心闭环：镜头/链接输入 → 理解与对话 → 长期记忆 → 任务/来源巡检 → 主动通知。
- 比赛目标：Windows + Android 双端提交，优先区域赛奖项。
- 当前比赛 demo 使用 DeepSeek 云端兜底；真端侧推理仍是后续路线。
- LM Studio / LM Link 只作为开发调试通路。

## 2. 当前仓库状态

- 项目根目录：`/Users/malloy/Projects/waterProj`
- 当前分支：`main`
- 当前 HEAD：`2bb564c feat: persist authentication across app restarts`
- 远端：`git@github.com:MalloyManga/StudyLens.git`
- `origin/main` 当前已同步到 `fcf9ee7`
- 本地 `main` 仅领先远端 1 个文档提交：`d7ece22`
- `.StudyLens.qoder.site` 仍有 Qoder 工具生成的未提交改动，不要手改或混入提交
- 所有功能分支已合并到 `main`，保留的 worktree 仅用于历史排查

## 3. 产品形态

### 已实现

- 截图、相册图片和当前分析结果的 Agent 上下文。
- Agent 对话面板：桌面右侧抽屉、移动端全屏。
- 长期记忆、学习目标、任务、关注来源、主动动态。
- 邮箱验证码登录、跨设备状态同步、持久刷新会话。
- 来源手动检查和 Cron 扫描接口。
- Web Notification、Web Push、Android FCM Token 与本地通知桥接。
- 记忆可在设置区域查看、编辑、删除；对话区域不展示技术记忆信息。

### 明确不做

- 自动报名、付款、对外发消息。
- 多 Agent。
- 本地大模型。
- 完整部署 OpenClaw / Hermes / NanoClaw。
- V1 自动全网搜索；V2/V3 再做目标驱动公开网络搜索。

## 4. 前端与客户端

- Vue 3 + TypeScript + Vite。
- `src/App.vue`：镜头、Agent 入口、账号面板、状态同步、通知接线。
- `src/components/AgentPanel.vue`：纯展示 Agent 面板。
- `src/core/agent-types.ts`：共享类型。
- `src/core/agent-store.ts`：本地状态、记忆/任务/来源操作。
- `src/core/agent-client.ts`：Agent、扫描、认证、通知和状态 API。
- `src/core/auth-client.ts`：访问 Token 的 sessionStorage 管理。
- `src/core/notifications.ts`：Web Notification / Web Push。
- `src/core/native-notifications.ts`：Capacitor Android 通知桥接。

### 持久登录

- 访问 Token：24 小时。
- 刷新 Token：30 天，只存 SHA-256 哈希。
- 刷新 Cookie：`studylens_refresh`，`HttpOnly; Path=/; SameSite=Lax`，HTTPS 下 `Secure`。
- `/auth/refresh`：原子轮换；检测到旧刷新令牌重放时撤销该用户全部刷新令牌。
- `/auth/logout`：撤销刷新令牌和当前访问会话，清除 Cookie。
- App 启动时若无访问 Token，会静默尝试刷新恢复。

## 5. 后端 Function

入口：`functions/index.ts`

主要模块：

- `functions/handler.mjs`：路由、限流、认证、CORS、Cookie、错误映射。
- `functions/agent-handler.mjs`：对话模型调用和 AgentReply 校验。
- `functions/scan-handler.mjs`：SSRF 防护、正文抓取、哈希、手动/Cron 扫描。
- `functions/auth-handler.mjs`：验证码、访问/刷新会话、注销。
- `functions/state-handler.mjs`：`/state` 文档校验和 owner 隔离。
- `functions/notification-handler.mjs`：Web Push / FCM 订阅与 provider 接口。
- `functions/schema.sql`：Postgres schema。

### API

- `POST /analyze`：公开图片分析。
- `POST /agent`：登录用户对话。
- `POST /scan/now`：登录用户手动检查自己的来源。
- `POST /scan`：Cron 专用，使用 `SCAN_CRON_SECRET`。
- `POST /auth/request-code`
- `POST /auth/verify`
- `POST /auth/refresh`
- `POST /auth/logout`
- `GET /state`：返回 `{ state: AgentState | null }`。
- `PUT /state`：保存 `{ state: AgentState }`，上限 512 KiB。
- `POST|DELETE /notifications/web-push`
- `POST|DELETE /notifications/android`

### 安全边界

- 数据库仅 Function 内访问，使用平台注入的 `_qoder` SDK v2 和 `QODER_DATABASE`。
- 所有私人数据按登录会话的 `owner_id` 过滤，不接受客户端指定 owner_id。
- Cron 不接受客户端 URL 或 userId。
- Scan 拒绝本地、私网、云元数据和危险重定向；每个来源正文最多 12,000 字符。
- 邮件、推送、VAPID、FCM 和模型密钥只存服务端 Secret。

## 6. Qoder Sites

### 旧 StudyLens Site

- 地址：`https://studylens-i68p2x8jx2u.qoder.zone`
- 状态：已发布、公开、`legacy`
- Project ID：`01a21097-ff07-7a04-a19e-d31304d0fa3b`
- Site ID：`01a21097-ff08-7e1f-b9af-e7cccaaf5d60`
- 当前发布 action：`0591990c-1aad-4dda-a8fc-e841816e971e`
- 仅承载旧版公开分析 demo，不承载私人 Agent 数据
- `DEEPSEEK_API_KEY` 已配置并同步

### 新 StudyLens Agent Site

- 地址：`https://studylens-agent-i68p2x8jx2u.qoder.zone`
- 状态：私有、未发布、无产品 Function
- Project ID：`01a212b4-d17f-7d9b-9914-5cb1b41e92cc`
- Site ID：`01a212b4-d183-7961-b02f-6f7e5f2ce4d1`
- Backend：`function_backend`
- 能力：database + functions + storage，均 ready
- Bootstrap action：`0bbf1b4f-2eb3-4b90-9d66-6bbf90cd07ee`
- 本地目录：`agent-site/`
- 部署记录：`agent-site/deployment-state.json`

### 数据库迁移

- Migration ID：`01a21325-d4ea-792c-abbe-351fa4995bda`
- Apply operation：`01a21326-4343-785c-8de9-f2288dab9b59`
- 状态：succeeded，已复查 7 张表
- 最新 schemaRef 保存在 `agent-site/deployment-state.json`
- 表：
  - `users`
  - `auth_codes`
  - `auth_sessions`
  - `auth_refresh_tokens`
  - `agent_state`
  - `notification_subscriptions`
  - `scan_runs`

### 新 Site 待配置 Secret

- `DEEPSEEK_API_KEY`
- `APP_AUTH_SECRET`
- `SCAN_CRON_SECRET`
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`
- `EMAIL_FROM`
- `RESEND_API_KEY`（或改用 SMTP 对应项）
- `FCM_SERVICE_ACCOUNT_JSON`

非 Secret 配置：

- `APP_ORIGIN`
- `FCM_PROJECT_ID`

真实 FCM 还需要 `google-services.json`，不得提交到 Git。

## 7. 测试与验收

### 已通过

- 前端 Vitest：90/90
- Agent 后端 Node：86/86
- 既有 Function 测试：11/11
- `npm run typecheck`
- `npm run build`
- Deno 全模块检查
- Android `assembleDebug`
- 浏览器 UI 闭环：
  - Agent 打开/关闭
  - 来源添加
  - 模拟对话
  - 记忆/任务生成
  - 任务完成
  - 记忆编辑
  - 登录面板
- 持久登录浏览器模拟验收：
  - 无访问 Token 时通过刷新 Cookie 自动恢复
  - 退出登录撤销会话并清除本地 Token
  - 模拟浏览器重开后再次自动恢复

### 尚未完成

- 新 Site 产品 Function 部署。
- 真实邮箱验证码、刷新 Cookie、跨浏览器重开登录验收。
- 真实 DeepSeek Agent 对话。
- 真实 Web Push / FCM 推送。
- Windows 最新包重建与真机验收。
- Android 最新包真机安装与通知权限验收。

## 8. 构建产物

### Android

- APK：`android/app/build/outputs/apk/debug/app-debug.apk`
- Kotlin 2.2.20、JVM Target 21、Firebase BoM 33.7.0 已接入
- Android 13+ 通知权限已声明
- `StudyLensMessagingService` 已注册
- 当前 APK 仍指向旧 StudyLens Site，部署新 Site 后需更新

### Windows

- 旧 ZIP：`release/StudyLens-0.1.0-win-x64.zip`
- 旧 EXE：`release/win-unpacked/StudyLens.exe`
- 最新 Agent 代码尚未重新打包 Windows
- Electron 已增加独立 Agent 窗口和上下文 IPC

## 9. 下一步

1. 在新 Site Settings 配置 Secret 值并确认同步。
2. 生成 VAPID、`APP_AUTH_SECRET`、`SCAN_CRON_SECRET`；配置邮件服务商。
3. 提供 FCM 项目配置和 `google-services.json`。
4. 使用最新 `schemaRef`、`databaseAccess: read_write`、完整 `functionDirectory` 和 `secretNames` 准备新 Site。
5. 先发布到私有/测试范围，验证：
   - `/health`
   - 邮箱验证码
   - 刷新登录
   - `/state` 两账号隔离
   - `/agent`
   - `/scan/now`
   - Cron `/scan`
   - Web Push / FCM
6. 更新 `capacitor.config.ts` 和 `electron/main.cjs` 的新 Site 地址。
7. 重建 APK/EXE，做真机验收。
8. 用户再次批准后公开新 Site、推送 Git 远端。

## 10. 重要提醒

- 不要把 Secret、`google-services.json`、服务账号 JSON 写进源码、聊天、Git、APK 或 EXE。
- 不要手改 `.StudyLens.qoder.site` 或 `agent-site/.StudyLens Agent.qoder.site`。
- 发布 Function 时必须同时携带 `functionDirectory`、`databaseAccess`、最新 `schemaRef` 和完整 `secretNames`。
- 旧 Site 的 legacy 分配不能转换成 function_backend；新 Site 是独立后端。
- Qoder 网关可能拒绝外部 Origin 写请求；APK/EXE 应加载同源站点。
- 所有真实用户数据、演示数据和模型输出必须区分。
