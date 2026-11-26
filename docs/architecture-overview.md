# StudyLens 架构概览

> 基线：`refactor/vue-component-architecture`，提交 `8058898`。
>
> 本文描述当前仓库中的实现，不把设计契约或部署计划写成已上线能力。文中的“已实现”指存在可运行代码及相应测试；“已部署”另以 Qoder Sites 状态为准。当前最重要的部署边界是：**旧公开 Site 仍是在线分析 demo，新 Agent Site 已有后端数据库，但产品前端和 Function 尚未发布。**

## 1. 总体拓扑

StudyLens 使用一套 Vue 3 + TypeScript SPA，分别运行在普通浏览器、Electron Windows 和 Capacitor Android WebView 中。三个壳层共享组件、composables、core 类型与客户端逻辑；屏幕捕获、相册选择和原生通知等能力由壳层补齐。

生产环境中的页面与 API 使用同一 Site Origin，客户端调用同源 `/functions/v1/app/*`。开发环境有两个显式例外：Vite 默认运行在 `127.0.0.1:5173`，本地 Function 默认运行在 `127.0.0.1:8000`。

```mermaid
flowchart TB
    SPA["共享 Vue 3 + TypeScript SPA<br/>Vite 构建 · components / composables / core"]

    BROWSER["浏览器 Shell<br/>Web Notification / Service Worker"]
    ELECTRON["Electron Windows Shell<br/>透明截图窗 · 独立 Agent 窗 · 托盘"]
    ANDROID["Capacitor Android Shell<br/>远程 server.url · Camera · 原生通知桥接"]

    SPA -->|"同一套前端代码"| BROWSER
    SPA -->|"同一套前端代码"| ELECTRON
    SPA -->|"同一套前端代码"| ANDROID

    FUNCTION["Qoder Sites Function<br/>Deno.serve → createHandler 统一路由<br/>新 Agent Site 尚未发布"]
    DATABASE[("托管 Postgres<br/>function_backend · app.* 七张表已迁移")]
    DEEPSEEK["DeepSeek<br/>deepseek-flash"]
    EMAIL["Resend<br/>验证码投递已接线"]
    WEBPUSH["Web Push / VAPID<br/>订阅、Service Worker 已实现"]
    FCM["FCM<br/>Token、原生桥接已实现"]

    BROWSER -->|"HTTPS · /functions/v1/app"| FUNCTION
    ELECTRON -->|"HTTPS · /functions/v1/app"| FUNCTION
    ANDROID -->|"HTTPS · /functions/v1/app"| FUNCTION

    FUNCTION --> DATABASE
    FUNCTION --> DEEPSEEK
    FUNCTION -->|"RESEND_API_KEY + EMAIL_FROM"| EMAIL
    FUNCTION -.->|"外发链路尚未接线"| WEBPUSH
    FUNCTION -.->|"外发链路尚未接线"| FCM

    LEGACY["当前旧公开 StudyLens Site<br/>legacy · 在线分析 demo"]
    BROWSER -.->|"当前公开 demo"| LEGACY
    ELECTRON -.->|"当前打包后固定 URL"| LEGACY
    ANDROID -.->|"当前远程 server.url"| LEGACY
```

图中实线表示代码中的调用或平台访问路径，虚线表示尚未接通的依赖，或当前壳层实际指向的旧部署。前端、Electron 和 Android 的地址配置分别见 `src/composables/use-agent.ts:23-57`、`electron/main.cjs:4`、`capacitor.config.ts:10-12`。

## 2. 共享 Web 前端栈与代码分层

技术栈为 Vue 3、TypeScript、Vite 和 Tailwind CSS 4；依赖与脚本见 `package.json:9-42`，构建插件见 `vite.config.ts:1-15`。应用没有引入前端路由库，Electron 的独立 Agent 窗口通过 `#agent` 哈希切换为独立视图。

| 层级               | 位置                         | 职责                                                                                                                                                                                                                |
| ------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 入口与页面装配     | `src/main.ts`、`src/App.vue` | 创建 Vue 应用；装配截图、结果、账号、Agent、偏好和复习界面；连接 composables 与组件事件。                                                                                                                           |
| 展示组件           | `src/components/`            | `AgentPanel`、`AccountPanel`、`CaptureOverlay`、`ImageCropOverlay`、`ResultPanel` 等负责渲染和交互；Agent 面板通过 props/emits 暴露状态与操作，不直接持有 API 客户端。                                              |
| 组合式逻辑         | `src/composables/`           | `use-capture-analysis.ts` 处理捕获链路，`use-analysis-preferences.ts` 选择模型提供方，`use-agent.ts` 组织 Agent 状态与生命周期，`use-agent-account.ts` 处理登录和同步，`use-push-notifications.ts` 处理通知。       |
| 核心领域与基础设施 | `src/core/`                  | `types.ts`/`agent-types.ts` 定义契约，`schema.ts` 与 `agent-store.ts` 做校验和本地状态操作，`agent-client.ts`/`auth-client.ts` 封装 HTTP 与令牌，provider/cache/notifications/image-crop 等模块处理可复用基础能力。 |

`App.vue` 创建并串联各个 composables，见 `src/App.vue:16-28`；核心模块不依赖 Vue 组件，组件也不直接访问数据库。共享 SPA 在 Electron 独立窗口中只改变入口模式，不复制业务实现，见 `src/composables/use-agent.ts:41-45`。

## 3. 浏览器能力与限制

**已实现的能力：**

- 运行同一套分析结果、Agent、账号、偏好和本地复习界面。
- 使用 `localStorage` 持久化 Agent 学习状态，使用 `sessionStorage` 保存当前标签页的访问令牌。
- 通过 hosted `/analyze` 使用服务端模型；开发调试时可选择 LM Studio，显式配置客户端 Key 时也可直连 DeepSeek。
- 使用 Notification API 显示前台主动动态，并在支持时注册 Service Worker、订阅 Web Push。
- 监听窗口 focus、页面挂载和 storage/custom event，执行状态刷新或同 Origin 多标签页同步。

**浏览器不具备的能力：**

- 不能通过浏览器截取屏幕或桌面窗口。框选完成后若不存在 `window.studyLens`，代码会明确提示“浏览器预览不支持真实截屏，请使用 Electron 桌面端”，见 `src/composables/use-capture-analysis.ts:65-81`。
- 没有 Electron 托盘、全局快捷键、透明全屏覆盖窗和 `desktopCapturer`。
- 没有 Capacitor Camera 或 Android 原生通知插件。
- Web Push 依赖 HTTPS、浏览器支持、用户授权、正确部署的 `/sw.js` 和 VAPID 公钥；不是所有浏览器环境都可用。

因此，浏览器适合分析 demo 和账号/Agent 的 Web 使用，不能替代 Electron 的真实屏幕截图链路或 Android 的相册/原生通知链路。

## 4. Electron：主进程、preload、IPC 与桌面窗口

### 4.1 主进程与 preload

Electron 主进程位于 `electron/main.cjs`，通过 preload 向渲染进程暴露受限的 `window.studyLens` 桥接，见 `electron/preload.cjs:3-23`。两个窗口均启用 `contextIsolation: true`、`nodeIntegration: false` 和 `sandbox: true`，渲染代码不能直接使用 Node API。

主进程限制新窗口打开，并在 `will-navigate` 中校验目标 Origin：开发环境只允许 `http://127.0.0.1:5173`，打包环境只允许 `SITE_URL`，见 `electron/main.cjs:30-36`、`electron/main.cjs:75-86`、`electron/main.cjs:125-145`。

### 4.2 透明截图窗口

截图窗覆盖主显示器，默认隐藏，配置为透明、无边框、置顶、跳过任务栏且不可调整大小；关闭按钮默认只隐藏窗口，不退出应用，见 `electron/main.cjs:46-93`。

截图流程为：

1. 渲染层框选区域，通过 `capture:screen` IPC 发送矩形。
2. 主进程将矩形限制在主显示器范围内。
3. 调用 `desktopCapturer.getSources({ types: ['screen'] })` 获取主显示器缩略图。
4. 使用 Electron 原生图片裁剪得到 PNG data URL，再交给共享分析服务，见 `electron/main.cjs:158-192`。

系统屏幕录制权限缺失或截图为空时，错误会传回渲染层，而不会静默生成图片。

### 4.3 独立 Agent 窗口与上下文

Agent 使用独立的 `480 × 760` `BrowserWindow`，加载同一 Site 的 `#agent` 视图，拥有自己的窗口生命周期，见 `electron/main.cjs:108-152`。截图窗通过 `agent:set-context` 保存当前分析结果；主进程将其广播给 Agent 窗口，Agent 窗口也可通过 `agent:get-context` 读取，见 `electron/main.cjs:229-237`。

### 4.4 托盘、全局快捷键和可信发送方

应用启动时创建托盘菜单，提供截图、打开 Agent 和退出入口，并注册 `CommandOrControl+Shift+L` 作为截图快捷键，见 `electron/main.cjs:13-28`、`electron/main.cjs:194-203`。

所有敏感 IPC 都检查 `event.senderFrame` 是否等于对应窗口的 `webContents.mainFrame`，并且窗口必须存在，见 `electron/main.cjs:38-44`、`electron/main.cjs:205-237`。这可以拒绝子框架、其他窗口或已销毁窗口发起的 capture/Agent 请求；它不是应用层用户认证，API 仍由 Function 的 Bearer 会话保护。

## 5. Android：Capacitor WebView、相机裁剪与通知

### 5.1 远程 WebView

`capacitor.config.ts` 将 `webDir` 设为 `dist`，同时设置：

```ts
server: {
  url: 'https://studylens-i68p2x8jx2u.qoder.zone'
}
```

当 `server.url` 存在时，Capacitor WebView 从该远程地址加载页面，而不是把 `dist` 作为运行时页面源。因此，`npm run android:sync` 会复制构建产物并同步原生工程，但**不会把新前端发布到该 URL**；当前 APK 仍指向旧 Site。远程页面与 `/functions/v1/app/*` 同源，有利于刷新 Cookie 和 CORS。

### 5.2 Capacitor Camera 与 Vue/Canvas 裁剪

Android 捕获入口调用 `Camera.getPhoto({ source: CameraSource.Photos, resultType: CameraResultType.DataUrl, quality: 85 })`，即从系统相册选图，见 `src/composables/use-capture-analysis.ts:46-63`。这不是 Android 屏幕截图。

选图后由 `ImageCropOverlay.vue` 显示图片并框选区域，将显示坐标换算为原图坐标，再通过 `cropImageDataUrl` 创建 Canvas、绘制选区并输出 PNG data URL，见 `src/components/ImageCropOverlay.vue:137-158`、`src/core/image-crop.ts:42-80`。裁剪结果随后走共享分析 provider。

### 5.3 AgentNotifications 插件

TypeScript 侧通过 `registerPlugin('AgentNotifications')` 调用 Kotlin 插件，见 `src/core/native-notifications.ts:26-71`。Kotlin 插件实现：

- Android 13+ `POST_NOTIFICATIONS` 运行时权限申请与状态查询；
- 通知渠道 `studylens.updates`；
- 本地原生通知展示，点击后回到 `MainActivity`；
- Google Play Services 存在性检查、Firebase 初始化和 FCM Token 获取。

对应实现见 `android/app/src/main/java/com/studylens/app/AgentNotificationsPlugin.kt:25-167`。`POST_NOTIFICATIONS` 已在 Manifest 中声明，见 `android/app/src/main/AndroidManifest.xml:46-50`。

### 5.4 Firebase Messaging 与 GMS 依赖

`StudyLensMessagingService` 继承 `FirebaseMessagingService`，在 Manifest 中注册；当前 `onNewToken` 只把 Token 持久化到私有 SharedPreferences，没有实现自定义 `onMessageReceived` 展示逻辑，见 `android/app/src/main/java/com/studylens/app/StudyLensMessagingService.kt:6-30`。

FCM Token 获取依赖设备安装 `com.google.android.gms`；无 GMS 时插件返回 `supported: false`。Firebase Messaging 依赖已接入 Gradle，但 `google-services` 插件只有在 `android/app/google-services.json` 存在时才应用，见 `android/app/build.gradle:40-63`。因此，真实 FCM 需要匹配应用包名的 Firebase 项目配置、带 GMS 的设备和可用的服务端发送凭据；当前仓库不包含该配置文件，也没有完成真实外发验收。

## 6. Qoder Sites Function 入口与统一路由

Function 入口非常薄：`functions/index.ts:1-3` 调用 `createHandler(Deno.env.toObject())`，再由 `Deno.serve` 提供 HTTP 服务。统一路由和安全控制位于 `functions/handler.mjs`。

| 控制点           | 当前实现                                                                                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Origin/CORS      | `APP_ORIGIN` 规范化为根 Origin；另外允许 `localhost:5173` 和 `127.0.0.1:5173`。带 Origin 但不在 allowlist 的请求直接返回 403；允许的 Origin 才返回对应 CORS 头和 credentials 支持。 |
| 限流             | 按 `X-Forwarded-For` 首项、`X-Real-IP` 或 anonymous 分组，在 Function 实例内存中记录窗口；每客户端每 60 秒最多 20 次，超限返回 429 和 `Retry-After`。`/health` 在限流前返回。       |
| 请求体           | 同时检查 `Content-Length` 和实际读取后的字节数，通用上限 8 MiB；`/analyze` 解码后的图片上限 7 MiB；`/state` 保存上限 512 KiB。                                                      |
| 普通认证         | `/agent`、`/scan/now`、`/state` 和通知订阅路由先要求 Bearer 头，再由 repository 验证会话哈希、过期和撤销状态。                                                                      |
| Cron 认证        | `/scan` 要求 `Authorization: Bearer <SCAN_CRON_SECRET>`，使用固定时间比较；缺失配置返回 503，错误令牌统一返回 401。                                                                 |
| 刷新/注销 Origin | `/auth/refresh` 和 `/auth/logout` 额外要求 Origin 存在，且等于请求 Origin 或配置的 `APP_ORIGIN`。                                                                                   |
| 错误映射         | JSON 路由错误、参数错误、上游超时/限流、数据库未配置和内部错误分别映射为约定的状态码，不直接暴露 provider 详情。                                                                    |

关键代码见 `functions/handler.mjs:26-37`、`functions/handler.mjs:88-122`、`functions/handler.mjs:198-202`、`functions/handler.mjs:228-293`。限流桶是实例内状态，不是跨实例共享的分布式限流。

## 7. API 表面

客户端基础路径为 `/functions/v1/app`，见 `src/core/agent-client.ts:11`。统一路由按路径后缀分派，见 `functions/handler.mjs:204-217`。

| 方法与路径                            | 认证                                   | 作用                                                                                                                                                     |
| ------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /analyze`                       | 公开                                   | 接收 base64 data URL 图片和 N5/N4/N3 深度，调用 DeepSeek 并校验分析 JSON。                                                                               |
| `POST /agent`                         | Bearer                                 | 根据消息、当前分析上下文、目标、记忆和任务生成 AgentReply；返回结果由前端合并到本地状态。                                                                |
| `POST /scan/now`                      | Bearer                                 | 手动检查。只接受空对象或空请求体，来源由服务端按会话 owner 读取。                                                                                        |
| `POST /scan`                          | Cron Secret                            | 服务端选择到期来源；请求体只接受可选 `limit`（1–100），不接受客户端 URL 或用户 ID。                                                                      |
| `POST /auth/request-code`             | 公开                                   | 请求邮箱验证码，受发送冷却和投递适配器约束。                                                                                                             |
| `POST /auth/verify`                   | 公开                                   | 校验六位验证码，返回访问令牌并设置刷新 Cookie。                                                                                                          |
| `POST /auth/refresh`                  | 刷新 Cookie + 同源 Origin              | 轮换刷新令牌并返回新的访问令牌。                                                                                                                         |
| `POST /auth/logout`                   | 刷新 Cookie，可选 Bearer + 同源 Origin | 撤销当前刷新令牌和访问会话，清除 Cookie。                                                                                                                |
| `GET /state`                          | Bearer                                 | 读取当前 owner 的完整 AgentState 和单调递增 revision；没有文档时返回 `{ state: null, revision: 0 }`。                                                    |
| `PUT /state`                          | Bearer + base revision                 | 携带最近观察到的 `revision` 保存完整 AgentState；成功返回新的 revision，过期 revision 返回 409 `state_conflict`。路由也接受 `POST /state` 作为兼容别名。 |
| `POST/DELETE /notifications/web-push` | Bearer                                 | 保存或删除当前 owner 的 Web Push 订阅。                                                                                                                  |
| `POST/DELETE /notifications/android`  | Bearer                                 | 保存或删除当前 owner 的 FCM Token。                                                                                                                      |
| `GET /health`                         | 公开                                   | 返回 `{ "ok": true }`，不访问数据库或模型。                                                                                                              |

不允许的方法返回 405，未知路径返回 404。`/analyze` 的公开展示分析 demo；私人 Agent、状态、扫描和通知数据均需要登录会话。

## 8. 认证与持久登录

认证实现位于 `functions/auth-handler.mjs`，客户端令牌管理位于 `src/core/auth-client.ts` 和 `src/composables/use-agent-account.ts`。

- **邮箱验证码**：六位数字，有效期 10 分钟；数据库只保存使用 `APP_AUTH_SECRET` 计算的 `HMAC-SHA-256(email + "\n" + code)`，不保存明文验证码；最多尝试 5 次，发送冷却 60 秒，消费使用条件更新避免重复使用，见 `functions/auth-handler.mjs:3-9`、`functions/auth-handler.mjs:114-151`、`functions/auth-handler.mjs:436-490`。缺少或空白 `APP_AUTH_SECRET` 时，请求和验证验证码均返回 503 `service_not_configured`。
- **访问令牌**：随机 32 字节字节序列编码为 base64url，有效期 24 小时；服务端只保存 SHA-256 哈希，见 `functions/auth-handler.mjs:334-339`、`functions/auth-handler.mjs:396-405`。客户端保存在 `sessionStorage`，不放进 localStorage。
- **刷新令牌**：同样使用随机 32 字节令牌，有效期 30 天；数据库只保存哈希，见 `functions/auth-handler.mjs:407-415`。
- **刷新 Cookie**：名称为 `studylens_refresh`，属性为 `Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`；请求 URL 或配置 Origin 为 HTTPS 时附加 `Secure`，见 `functions/auth-handler.mjs:366-393`。
- **轮换与重放检测**：刷新时先将旧刷新记录标记为 revoked 并立即过期，再签发新令牌对。已撤销令牌再次使用会撤销该用户全部刷新令牌，见 `functions/auth-handler.mjs:238-271`、`functions/auth-handler.mjs:478-490`。
- **恢复与注销**：应用挂载时若无访问令牌，会尝试用刷新 Cookie 静默恢复；注销会撤销当前刷新令牌和 Bearer 对应的访问会话，见 `src/composables/use-agent-account.ts:162-180`、`functions/auth-handler.mjs:493-513`。

生产入口 `functions/index.ts` 使用 `RESEND_API_KEY` 和 `EMAIL_FROM` 创建 `createEmailProvider`，通过 Resend API 发送同时包含纯文本和 HTML 的验证码邮件；`EMAIL_FROM` 必须是 Resend 已验证的发件身份，代码不会回退到其他身份。 provider 校验六位验证码、设置 10 秒超时，并把配置缺失、非 2xx、超时和网络错误映射为不含上游详情的稳定错误。两个邮件环境变量任一缺失时不创建 provider，验证码请求返回 503。**接线代码已实现，但生产 Secret 尚未配置，新 Function 也尚未发布，因此不能视为已完成真实邮件端到端验收。**

## 9. Postgres 模型与 owner 隔离

新 Agent Site 使用 `function_backend`，已迁移 `functions/schema.sql` 中的七张 `app.*` 表：

| 表                               | 用途                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------ |
| `app.users`                      | 邮箱唯一身份。                                                                 |
| `app.auth_codes`                 | 验证码哈希、过期、尝试次数、版本和发送时间。                                   |
| `app.auth_sessions`              | 访问令牌哈希、用户、过期和撤销时间。                                           |
| `app.auth_refresh_tokens`        | 刷新令牌哈希、用户、过期和撤销时间。                                           |
| `app.agent_state`                | 以 `owner_id` 为主键的完整 JSONB 状态文档，以及用于乐观并发控制的 `revision`。 |
| `app.notification_subscriptions` | Web Push/FCM 订阅，按 `(owner_id, channel, device_key)` 唯一。                 |
| `app.scan_runs`                  | 每个来源扫描的触发方式、状态、哈希、时间和错误码。                             |

Schema 定义见 `functions/schema.sql:1-74`。对已经执行过旧 schema 的数据库，部署 revision 版 `/state` 前必须额外执行 `functions/migrations/20261126_agent_state_revision.sql`；该迁移使用 `ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0`，不要重跑 `schema.sql`。私人数据隔离由 Function 实现：用户 ID 来自已验证的 Bearer 会话，查询和写入使用该 `user.id`/`owner_id`；`/state` 和 `/scan/now` 不接受客户端指定 owner，见 `functions/state-handler.mjs:202-212`、`functions/scan-handler.mjs:631-649`。这不是依赖浏览器传入用户 ID，也不是 schema 中已声明的 Postgres RLS 策略；核心边界是数据库不向客户端开放，所有访问经由 Function。

数据库访问只发生在 Function。运行时代码动态导入平台提供的 `./_qoder/backend.mjs` 并调用 `createDatabaseClient()`，见 `functions/handler.mjs:154-188`。部署约定使用平台注入的 **`_qoder` SDK v2** 和 **`QODER_DATABASE`**；该 SDK 文件不在源码仓库中，`QODER_DATABASE` 由 `function_backend` 平台注入，不应作为应用 Secret 添加。测试通过 `options.db` 注入内存 repository，不改变前端不能访问数据库的边界。

## 10. 状态同步

StudyLens 采用**本地优先、整文档覆盖、乐观并发控制**的同步方式，不是实时协同编辑。

1. **localStorage 优先**：启动时从 `studylens.agent.v1` 读取并校验状态；本地操作先更新内存和 localStorage，界面不等待网络，见 `src/core/agent-store.ts:13`、`src/core/agent-store.ts:94-120`。
2. **800 ms 防抖**：深度监听 AgentState，登录后延迟 800 ms 上传，连续修改会取消旧定时器，见 `src/composables/use-agent-account.ts:7-8`、`src/composables/use-agent-account.ts:83-91`。
3. **串行上传队列**：同一页面的读取和保存进入一个 Promise 队列；每次保存读取最近观察到的 revision，避免多个同步请求并发乱序执行，见 `src/composables/use-agent-account.ts:72-76`、`src/composables/use-agent-account.ts:93-120`。
4. **整文档 CAS**：`PUT /state` 上传完整 JSON 文档和 base revision。服务端执行带 `owner_id + revision` 条件的原子更新并递增 revision；首次写入使用 `insertIfAbsent`，并发首次写入只允许一个 revision-zero 写入者成功，见 `functions/state-handler.mjs:168-198`。
5. **冲突保护**：过期 revision 返回 409 `state_conflict`，不重试、不覆盖远端。客户端保留本地内容和已观察 revision，标记 `hasRemoteConflict`，停止自动保存和 focus 自动刷新，避免冲突后静默覆盖；用户主动刷新并处理后再恢复同步，见 `src/composables/use-agent-account.ts:83-155`、`src/composables/use-agent-account.ts:243-245`。
6. **刷新时机**：窗口 focus、应用挂载/重新打开、验证码登录成功时读取远端；远端为空时以 revision 0 上传本地状态，并采用服务端返回的新 revision，见 `src/composables/use-agent-account.ts:122-155`、`src/composables/use-agent-account.ts:172-210`。
7. **同 Origin 本地窗口协作**：storage/custom event 让同 Origin 的标签页或 Electron 窗口更新本地视图，见 `src/composables/use-agent.ts:208-214`、`src/composables/use-agent.ts:255-258`。

客户端和 Function 的最大状态体积均为 512 KiB，见 `src/core/agent-client.ts:358-382`、`functions/state-handler.mjs:115-118`。**该实现不是实时协同编辑。** 没有 WebSocket、OT/CRDT、字段级合并或自动冲突解决；revision CAS 阻止陈旧整文档覆盖，但冲突仍需用户主动处理。串行队列只约束单页面的请求顺序，不提供跨设备锁。

## 11. 来源扫描

扫描分为用户手动 `/scan/now` 和 Cron `/scan`。两者都从数据库读取当前 owner 的来源、目标和记忆，前端不能借扫描接口提交任意用户数据。

### 11.1 公网 URL 与 SSRF 防护

`functions/scan-handler.mjs` 实现以下检查：

- 只允许 `http`/`https`，拒绝 URL 内嵌凭据、localhost、单标签主机、`.local`/`.internal`/`.home`/`.lan` 等地址。
- DNS 预检要求全部解析结果为公网 IPv4 或公网 IPv6；默认 HTTP 客户端在 socket lookup 中再次验证并固定解析结果，降低 DNS rebinding 风险，见 `functions/scan-handler.mjs:96-188`。
- 手动跟随重定向，最多 5 次；每一跳都重新验证协议、主机名和 DNS，见 `functions/scan-handler.mjs:262-308`。
- 单页原始响应最多 512 KiB，超时 12 秒；只接受文本类内容，提取后的正文最多 12,000 字符。
- 网页正文在模型提示中被明确视为不可信数据，扫描结果中的长期记忆被强制清空，见 `functions/scan-handler.mjs:21-33`、`functions/scan-handler.mjs:530-552`。

### 11.2 哈希、模型调用与审计

每次扫描对提取后的正文计算 SHA-256，并与来源已有的 `contentHash` 比较。只有发生变化的来源正文才送入 DeepSeek；全部未变化时不调用模型，见 `functions/scan-handler.mjs:555-562`、`functions/scan-handler.mjs:572-607`。

每个来源在抓取前创建一条 `scan_runs`，记录 `manual` 或 `cron`；完成后更新状态、内容哈希和结束时间，失败时记录统一错误码。成功扫描还会更新来源标题、哈希和检查时间，并把模型产生的任务/站内主动动态合并到 owner 的 AgentState。扫描写回也使用读取时的 revision 执行 CAS；若客户端在扫描读取和写回之间提交新状态，扫描返回 409 `state_conflict`，不会用旧快照覆盖客户端修改，见 `functions/scan-handler.mjs:420-486`。

前端在应用挂载和页面重新可见时，按 15 分钟阈值尝试自动手动扫描，见 `src/composables/use-agent.ts:25`、`src/composables/use-agent.ts:146-175`、`src/composables/use-agent.ts:216-220`。服务端 Cron 的到期阈值为 1 小时。**Cron 调用端点已实现，但托管定时器和新 Function 尚未部署，因此当前不能声称页面关闭后的自动巡检已在线。**

## 12. 通知

### 12.1 浏览器与 Electron 浏览器上下文

- `src/core/notifications.ts` 封装 Notification API、权限请求、Service Worker 注册和 Web Push 订阅。
- `public/sw.js` 处理 `push` 和 `notificationclick`，显示通知并限制点击跳转目标。
- Agent 状态中出现新的未读主动动态时，前端调用浏览器 Notification API，见 `src/composables/use-push-notifications.ts:173-185`。
- Web Push 需要构建时提供 `VITE_VAPID_PUBLIC_KEY`、部署 `/sw.js`，并在服务端配置匹配的 VAPID 凭据。

### 12.2 Android

- TypeScript 通过 `AgentNotifications` Kotlin 插件申请权限、查询开关、展示原生通知和获取 FCM Token。
- Firebase Messaging 服务在 Token 更新时写入原生 SharedPreferences；登录后前端把 Token 注册到 Function，Token 变化时删除旧订阅并保存新订阅，见 `src/composables/use-push-notifications.ts:152-170`。
- 前台主动动态通过 Kotlin 插件显示；当前没有自定义 FCM `onMessageReceived` 通知渲染逻辑，也没有完成真实后台推送验收。

### 12.3 订阅存储与未接通部分

Function 把 Web Push 订阅或 FCM Token 保存到 `app.notification_subscriptions`，按 owner、channel 和 device key 隔离，见 `functions/notification-handler.mjs:67-170`。`createNotificationDispatcher` 已定义 Web Push/FCM 发送适配接口，但当前没有 provider 实现，也没有把扫描结果接入该 dispatcher，见 `functions/notification-handler.mjs:173-189`。

因此，当前已实现的是**权限、订阅、Token、Service Worker、本地通知展示和存储契约**；真实 Web Push/FCM 外发仍依赖 VAPID、FCM 服务账号、Firebase 项目配置和生产 Function 接线。登录验证码邮件已通过 Resend provider 接线，依赖 `APP_AUTH_SECRET`、`RESEND_API_KEY` 和 `EMAIL_FROM`；`emailNotificationsEnabled` 字段默认关闭，当前没有主动邮件通知发送链路或对应设置界面。

## 13. 模型提供方

| 提供方                   | 当前角色                                                                                                    | 实现位置                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| LM Studio                | 开发调试通路，默认地址 `http://127.0.0.1:1234/v1`；不是安装包内的产品模型。                                 | `src/core/lm-studio-provider.ts`、`src/composables/use-analysis-preferences.ts:14-18` |
| DeepSeek 客户端 provider | 生产默认选择；当前标签页显式配置 Key 时直连，否则使用 hosted `/analyze`。                                   | `src/core/deepseek-provider.ts`、`src/core/openai-compatible-provider.ts`             |
| Hosted `/analyze`        | 无客户端 Key 时的分析兜底，把图片发送到同源 Function，由服务端调用 DeepSeek。                               | `src/core/hosted-analysis-provider.ts:17-65`                                          |
| Function DeepSeek        | `/analyze`、`/agent` 和变化来源扫描统一调用 `deepseek-flash`；Agent/扫描没有 LM Studio 或 hosted 二级回退。 | `functions/handler.mjs:302-356`、`functions/agent-handler.mjs:132-183`                |

开发模式默认选择 LM Studio，生产构建默认选择 DeepSeek；Electron 默认固定 DeepSeek 模型和 API 地址，见 `src/composables/use-analysis-preferences.ts:29-77`。分析结果先经 Zod schema 校验，再由共享过滤逻辑按用户水平处理，见 `src/core/analysis-service.ts:16-28`。

**当前产品没有端侧模型。** LM Studio 运行在开发者机器上，仅用于调试；Android 包内没有 llama.cpp 或其他本地推理运行时。

## 14. 当前部署现实

以下状态来自旧 Site 记录和 `agent-site/deployment-state.json`，不能由本地构建或测试结果推断。

| 项目          | 旧 StudyLens Site                                 | 新 StudyLens Agent Site                          |
| ------------- | ------------------------------------------------- | ------------------------------------------------ |
| 地址          | `https://studylens-i68p2x8jx2u.qoder.zone`        | `https://studylens-agent-i68p2x8jx2u.qoder.zone` |
| 访问/发布     | 已发布、公开                                      | 私有、未发布                                     |
| 后端模型      | `legacy`                                          | `function_backend`，backend ready                |
| 数据库        | 保留旧 demo 数据模型                              | 七张 `app.*` 表已成功迁移                        |
| 产品 Function | 旧公开分析链路                                    | `functions: []`，尚未准备或发布产品 Function     |
| 产品前端      | 旧版公开分析 demo                                 | 只有静态 bootstrap，尚未发布共享 SPA             |
| Secrets       | 旧分析链路已有模型配置                            | `configuredSecrets: []`                          |
| 壳层指向      | 浏览器 demo、Electron 和 Android 当前都指向此地址 | 尚未切换                                         |

关键证据见 `JOURNAL.md:102-158` 和 `agent-site/deployment-state.json:7-69`。需要特别区分：

- **代码已实现**：统一 Function、认证、状态、扫描、通知订阅、桌面 IPC 和 Android 插件在仓库中并可通过 mock 测试。
- **平台已配置**：新 Site 的 `function_backend` 和七张表已就绪；revision 列仍需对旧数据库执行增量迁移。
- **尚未上线**：新 Site 产品前端、Function、Secrets、真实邮件发送、Web Push/FCM 外发和真实端到端验收。
- **不会自动发布**：`git push` 只更新 Git 仓库，不是 Qoder Sites 发布；`npm run build`、`cap sync` 和 Electron 打包也不会发布远端页面或 Function。

## 15. 构建与测试命令

| 命令                    | 实际行为                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | 启动 Vite，监听 `127.0.0.1:5173`。不会自动启动 Function；开发环境 Agent API 另需运行 `node dev/function-local.mjs`（默认 `127.0.0.1:8000`）。 |
| `npm run build`         | 先执行 `vue-tsc --noEmit`，再执行 `vite build`，输出到 `dist/`。不发布 Site。                                                                 |
| `npm test`              | 执行 Vitest，范围为 `src/**/*.test.ts`，测试环境为 Node。                                                                                     |
| `npm run test:function` | 执行 `node --test dev/handler.test.mjs`，只覆盖统一路由/`/analyze` 这一组测试。                                                               |
| `npm run desktop:dev`   | 并发启动 Vite，等待 `127.0.0.1:5173` 可访问后启动 Electron；不会自动启动本地 Function。                                                       |
| `npm run android:sync`  | 先执行完整 Web 构建，再执行 `cap sync android`；受远程 `server.url` 影响，这不等同于更新 WebView 加载的远端页面。                             |

若要运行全部后端测试（包括 auth、email provider、agent、scan、state、notification），使用 `node --test dev/*.test.mjs`。本文基线已通过 `npm run typecheck`、`npm test`（98 项）、`npm run test:function`（11 项）和全部后端 Node 测试（100 项）；这些结果证明代码路径与 mock 契约可用，不代表新 Site 已完成部署或真实邮件/推送验收。
