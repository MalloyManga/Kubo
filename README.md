# Kubo

> 一个面向真实学习材料的主动式 Personal Learning Agent（个人学习 Agent）。
>
> 本文以当前工作区代码为准，明确区分**已实现、已在本地验证、已部署**三种状态。本地测试通过不代表新 Site 已上线，也不代表真实邮件或推送已经验收。

## 目录

- [1. 产品介绍与核心闭环](#1-产品介绍与核心闭环)
- [2. 当前实现与部署状态](#2-当前实现与部署状态)
- [3. 已实现的核心能力](#3-已实现的核心能力)
- [4. 架构概览](#4-架构概览)
- [5. 技术栈](#5-技术栈)
- [6. 项目结构](#6-项目结构)
- [7. 环境准备](#7-环境准备)
- [8. 环境变量](#8-环境变量)
- [9. 本地开发](#9-本地开发)
- [10. 测试与构建](#10-测试与构建)
- [11. Electron 桌面端](#11-electron-桌面端)
- [12. Android 端](#12-android-端)
- [13. 后端 API 与认证/状态契约](#13-后端-api-与认证状态契约)
- [14. 数据库与迁移](#14-数据库与迁移)
- [15. 安全说明](#15-安全说明)
- [16. 已知限制与下一步](#16-已知限制与下一步)
- [17. 贡献与协作](#17-贡献与协作)

## 1. 产品介绍与核心闭环

Kubo 从用户正在阅读的截图、照片和上下文出发，先帮助理解材料，再通过持续对话积累长期记忆、学习目标与任务，并监测用户关注的公开来源。它不只是被动回答问题，而是围绕学习目标产生站内主动动态，为未来的后台通知与主动更新建立完整数据链路。

核心闭环如下：

```text
材料 / 上下文输入
    ↓
理解、转录、翻译与概念/语法分析
    ↓
Agent 对话 → 长期记忆 / 学习目标 / 待办任务
    ↓
监测用户添加的公开来源
    ↓
发现内容变化 → 结合目标与记忆生成主动更新
    ↓
站内动态 / 前台系统通知 / 未来的后台推送
```

当前仓库已经实现这条闭环的 Web 业务逻辑、桌面与安卓采集桥接、账号状态同步和来源扫描。需要特别区分的是：

- **Gemini 学习界面已集成。** 当前前端使用 Kubo Widget 网格（宽屏 6 列、平板/手机 4 列），Workspace 通过本地缓存与 owner-scoped `/workspace` revision/CAS 同步。
- **页面关闭后的定时巡检尚未上线。** Cron 扫描端点已经实现，但新 Function 未发布，托管定时器也未配置。
- **真实后台推送尚未接通。** Web Push/FCM 的权限、订阅、Token、Service Worker 和本地通知链路已实现；服务商外发 dispatcher 仍是待接线的接口。

## 2. 当前实现与部署状态

### 2.1 代码状态

| 项目 | 当前状态 | 主要依据 |
|---|---|---|
| 前端组件化重构 | 已完成，形成共享 SPA | `src/App.vue`、`src/components/`、`src/composables/`、`src/core/` |
| 邮箱验证码认证 | 本地代码与测试已完成，未部署 | `functions/auth-handler.mjs`、`dev/auth.test.mjs` |
| Resend 验证码投递 | 本地 provider 已接入 Function 入口，未部署 | `functions/email-provider.mjs`、`functions/index.ts` |
| 状态 `revision` 与 CAS | 本地代码与并发测试已完成，未部署 | `functions/state-handler.mjs`、`dev/state.test.mjs` |
| 新 Agent Site 数据库 | `function_backend` 和七张业务表已迁移 | `agent-site/deployment-state.json` |
| 新 Agent Site 产品 Function | 未准备、未发布 | `functions: []` |
| 新 Agent Site 产品前端 | 仅有静态 bootstrap，共享 SPA 未发布 | `agent-site/`、部署记录 |
| 新 Agent Site Secrets | 尚未配置发布 | `configuredSecrets: []` |
| Gemini 学习界面 / Widget 网格 | 已集成 | `src/components/kubo/*`、`src/core/kubo-canvas.ts`、`functions/workspace-handler.mjs` |

### 2.2 两个 Site 的边界

- **旧公开 Kubo Site**：`https://studylens-i68p2x8jx2u.qoder.zone`，当前是在线分析 demo。Electron 打包主进程和 Android 远程 WebView 仍指向这里。
- **新 Kubo Agent Site**（平台记录名仍为 `StudyLens Agent`）：`https://studylens-agent-i68p2x8jx2u.qoder.zone`，当前私有、未发布。数据库已就绪，但产品 Function、前端和 Secrets 尚未发布。

部署状态记录见 [`agent-site/deployment-state.json`](agent-site/deployment-state.json)。构建、测试、`cap sync`、Electron 打包和 Git 推送都不会自动发布 Qoder Site。

> 当前分支为 `fix/email-login-state-concurrency`，本文描述的邮件 provider、状态 revision/CAS 和新增迁移均以该分支的当前工作区为准。

## 3. 已实现的核心能力

### 3.1 屏幕透镜与照片分析

- Electron 中框选屏幕区域，由主进程捕获并裁剪图片。
- Android 中从系统相册选图，再由 Vue/Canvas 组件裁剪。
- 共享分析服务调用 DeepSeek 或开发环境 LM Studio，输出原文转录、摘要、翻译、关键概念和语法点。
- 分析结果经 Zod 校验，并按用户已掌握内容过滤；相同图片、provider 与等级可使用内存缓存。
- 普通浏览器可以展示分析结果，但不能真实截屏；代码会提示改用 Electron。

主要实现：`src/composables/use-capture-analysis.ts`、`src/core/analysis-service.ts`、`src/core/schema.ts`、`functions/handler.mjs`。

### 3.2 Agent 对话与结构化学习状态

- 围绕当前分析上下文、学习目标、记忆和待办任务生成回复。
- 将模型输出合并为消息、推断记忆、任务和主动动态。
- 支持添加/删除来源、手动扫描、完成任务、编辑/删除记忆、标记动态已读。
- 独立 Agent 状态包含 `messages`、`memories`、`goals`、`tasks`、`sources`、`notifications` 和邮件通知开关。

主要实现：`src/composables/use-agent.ts`、`src/core/agent-store.ts`、`src/core/agent-types.ts`、`functions/agent-handler.mjs`。

这里的“长期记忆”是用户可查看和编辑的结构化状态，不是向量检索或独立知识图谱。

### 3.3 本地优先与远端状态

- Agent 状态先保存到 `localStorage`，本地操作不等待网络。
- 登录后以 800 ms 防抖上传完整状态；单页面请求通过 Promise 队列串行执行。
- 使用 `GET /state` 读取 `{ state, revision }`，使用 `PUT /state` 提交 `{ state, revision }`。
- 服务端通过 revision 比较并原子递增（CAS）；陈旧写入返回 `409 state_conflict`。
- 冲突时保留本地内容并暂停自动覆盖，用户可手动刷新远端状态。
- 同 Origin 的标签页/窗口通过 storage/custom event 更新本地视图。

这是本地优先的**整文档同步**，不是实时协同编辑，没有 CRDT、OT 或字段级合并。详见第 13 节。

### 3.4 邮箱验证码与刷新会话

- 六位验证码，10 分钟有效，发送冷却 60 秒，最多尝试 5 次。
- 数据库只保存带密钥的验证码摘要和访问/刷新令牌哈希。
- 验证成功返回 24 小时访问令牌，并设置 30 天 HttpOnly 刷新 Cookie。
- 刷新时轮换令牌；检测到已撤销刷新令牌重放时，撤销该用户全部刷新令牌。
- 前端访问令牌保存在 `sessionStorage`，启动时尝试用刷新 Cookie 静默恢复登录。
- Resend provider 已实现中文验证码邮件、10 秒超时和统一错误处理。

代码位于 `functions/auth-handler.mjs`、`functions/email-provider.mjs`、`src/core/auth-client.ts`、`src/composables/use-agent-account.ts`。真实投递仍需配置并部署。

### 3.5 来源扫描

- 用户手动扫描：`POST /scan/now`。
- Cron 扫描：`POST /scan`，使用独立 Cron Secret。
- 服务端按会话 owner 读取来源，客户端不能借扫描接口提交任意 URL 或用户 ID。
- 对公开网页进行 SSRF 检查、DNS 校验、重定向校验、大小/超时限制和正文提取。
- 对正文计算 SHA-256；内容未变化时不调用模型。
- 变化内容结合目标与记忆生成回复、任务和主动动态，并写入 `scan_runs` 审计记录。
- 页面打开或重新可见时，按 15 分钟阈值尝试自动手动扫描；Cron 服务端到期阈值为 1 小时。

主要实现：`functions/scan-handler.mjs`、`src/composables/use-agent.ts`。

### 3.6 Web Push / FCM 基础设施

已实现：

- Notification API 权限请求与前台通知。
- `/sw.js` Service Worker 的 `push`、`notificationclick` 处理和同源跳转限制。
- Web Push 订阅、退订及服务端存储。
- Android 原生通知权限、通知渠道和本地展示。
- FCM Token 获取、原生缓存、注册、删除和轮换同步。
- Web Push/FCM dispatcher 接口及 mock 测试。

尚未实现/上线：

- 真实 Web Push 与 FCM 外发 provider。
- 将扫描结果接入外发 dispatcher。
- 定时器触发后的生产外发验收。
- Android 自定义 `onMessageReceived` 展示逻辑；当前 FCM 服务主要保存 Token。

### 3.7 Electron 与 Android 壳层

- **Electron**：透明全屏框选窗、原生截图裁剪、托盘、全局快捷键、独立 Agent 窗口和上下文 IPC。
- **Android**：Capacitor WebView、系统相册选图、Vue/Canvas 裁剪、Kotlin 通知插件和 Firebase Messaging 服务。

两者共享同一套 Web UI 与 API 客户端；采集和系统通知由各自原生层补齐。

## 4. 架构概览

```mermaid
flowchart TB
    SPA["共享 Vue 3 + TypeScript SPA<br/>components / composables / core"]
    WEB["浏览器<br/>Notification / Service Worker"]
    DESK["Electron<br/>截图 / 托盘 / Agent 窗口"]
    ANDROID["Capacitor Android<br/>相册 / 原生通知 / FCM Token"]

    SPA --> WEB
    SPA --> DESK
    SPA --> ANDROID

    FUNC["Qoder Sites Function<br/>Deno · 统一路由<br/>新产品 Function 尚未发布"]
    DB[("托管 Postgres<br/>app.* 七张表<br/>revision 迁移待应用")]
    MODEL["DeepSeek<br/>deepseek-flash"]
    MAIL["Resend<br/>验证码 provider 已接线，未部署"]
    PUSH["Web Push / FCM<br/>订阅与 Token 已实现<br/>外发尚未接线"]

    WEB -->|"同源 API"| FUNC
    DESK -->|"同源 API"| FUNC
    ANDROID -->|"远程 Site 同源 API"| FUNC

    FUNC --> DB
    FUNC --> MODEL
    FUNC -.-> MAIL
    FUNC -.-> PUSH
```

生产 Web 客户端使用同源 `/functions/v1/app/*`。开发时 Vite 与本地 Function 是两个独立进程，分别默认监听 `127.0.0.1:5173` 和 `127.0.0.1:8000`。

更详细的模块边界、安全控制、扫描与通知说明见 [`docs/architecture-overview.md`](docs/architecture-overview.md)。该文档包含早期实现基线；涉及 Resend 和状态 revision 的最新行为以本文及当前源码为准。

## 5. 技术栈

| 层次 | 技术 |
|---|---|
| 前端 | Vue 3、TypeScript、Vite、Tailwind CSS 4 |
| 校验与测试 | Zod、Vitest、Node 内置测试运行器 |
| 桌面端 | Electron、Electron IPC、electron-builder |
| 移动端 | Capacitor、Capacitor Camera、Kotlin、AndroidX |
| 通知 | Web Notification、Service Worker、Web Push/VAPID、Firebase Messaging（FCM） |
| 服务端 | Deno、Qoder Sites Function、Node HTTP 本地适配器 |
| 数据库 | 托管 Postgres、Qoder `function_backend` SDK |
| 模型与邮件 | DeepSeek、LM Studio（仅开发调试）、Resend |

依赖与版本以 [`package.json`](package.json) 和 [`package-lock.json`](package-lock.json) 为准。

## 6. 项目结构

```text
.
├── src/                         # 共享 Web 前端
│   ├── App.vue                  # 页面与 composable 装配
│   ├── components/              # Agent、账号、捕获、裁剪、结果等组件
│   ├── composables/             # 捕获、Agent、账号、偏好、通知组合式逻辑
│   └── core/                    # 类型、Zod schema、状态、HTTP 客户端、provider
├── functions/                   # Qoder Sites Function
│   ├── index.ts                 # Deno 入口，接入 Resend provider
│   ├── handler.mjs              # 统一路由、CORS、限流、认证分派
│   ├── auth-handler.mjs         # 验证码、访问会话、刷新轮换
│   ├── state-handler.mjs        # AgentState 校验、revision CAS
│   ├── agent-handler.mjs        # Agent 对话与模型输出校验
│   ├── scan-handler.mjs         # 来源抓取、SSRF 防护、扫描审计
│   ├── notification-handler.mjs # 订阅存储与 dispatcher 接口
│   ├── email-provider.mjs       # Resend 验证码投递
│   ├── schema.sql               # 新数据库完整 schema
│   └── migrations/              # 已迁移数据库的增量迁移
├── electron/                    # 主进程与受限 preload 桥接
├── android/                     # Capacitor Android 工程与 Kotlin 插件
├── public/                      # sw.js 等静态资源
├── dev/                         # 本地 Function server 与后端测试
├── docs/                        # 架构、用户指南和产品计划
├── agent-site/                  # 新 Agent Site bootstrap 与部署记录
├── qa/                          # 手工验收脚本
├── demo-fixtures/               # 演示素材
├── dist/                        # Vite 构建产物（忽略）
├── release/                     # 桌面打包产物（忽略）
├── package.json                 # 依赖与 npm scripts
├── vite.config.ts               # Vite/Vitest/Tailwind 配置
├── capacitor.config.ts          # Android appId、webDir、远程 server.url
└── electron-builder.yml         # Electron 打包配置
```

`.StudyLens.qoder.site` 与 `agent-site/.StudyLens Agent.qoder.site` 是平台生成/维护的 Site 描述文件，不是应用源码，不应在普通功能提交中顺手修改。

## 7. 环境准备

### 7.1 Web / Function 开发

- Node.js 与 npm。当前 Vite 工具链要求较新的 Node；建议 Node 22.12+ 或更新的 LTS。本文验证环境为 Node `v24.22.1`、npm `11.20.0`。
- Deno 2：用于检查 `functions/index.ts`。本文验证环境为 Deno `2.9.8`。
- Git。
- 若使用开发默认的 LM Studio 分析通路，需要本机运行 OpenAI 兼容服务；否则可使用配置好的 hosted Function 或 DeepSeek 客户端 provider。

安装依赖：

```bash
npm ci
```

### 7.2 Android

- Android Studio。
- JDK 21；`android/app/build.gradle` 指定 JVM Target 21。
- Android SDK；当前工程配置为 `minSdk 24`、`compileSdk 36`、`targetSdk 36`。
- 真机或模拟器，以及用于安装调试的 `adb`。

`npm run android:sync` 会先执行 Web 构建，再同步 Android 工程；`npm run android:open` 使用 Capacitor CLI 打开 Android Studio。

### 7.3 Electron / Windows 打包

- 运行 Electron 需要图形桌面环境；macOS 截图需要系统屏幕录制权限。
- 当前 `electron-builder.yml` 配置 Windows `portable` 目标和 macOS `dmg` 目标。
- 仓库没有 `desktop:build` 或 `package` npm script。需要打包时使用已安装的 electron-builder，并在适合目标平台的环境中验证产物。
- Windows 交叉打包、代码签名、安装包/便携包行为以及最新 EXE 真机验收不能由本地 mac 测试推断。

## 8. 环境变量

以下只列出变量名，不包含任何值。私人凭据应存放在平台 Secret 或本机进程环境中，不要写入 Git。

| 类别 | 变量名 | 当前用途 |
|---|---|---|
| 认证 | `APP_AUTH_SECRET` | 验证码 HMAC 密钥；认证接口必需 |
| 模型 | `DEEPSEEK_API_KEY` | Function 调用 DeepSeek |
| 邮件 | `RESEND_API_KEY` | Resend API 凭据 |
| 邮件 | `EMAIL_FROM` | Resend 中已验证的发送方身份 |
| Origin | `APP_ORIGIN` | 生产 Site 根 Origin，用于 CORS、刷新/注销校验和 Secure Cookie 判断 |
| Cron | `SCAN_CRON_SECRET` | `/scan` 的独立调度凭据 |
| Web Push | `VAPID_PUBLIC_KEY` | 预留的服务端 Web Push 配置 |
| Web Push | `VAPID_PRIVATE_KEY` | 预留的 Web Push 私钥 |
| Web Push | `VAPID_SUBJECT` | 预留的 VAPID subject 配置 |
| FCM | `FCM_SERVICE_ACCOUNT_JSON` | 预留的 FCM 服务端发送凭据 |
| FCM | `FCM_PROJECT_ID` | 预留的 Firebase 项目配置 |
| 前端构建 | `VITE_VAPID_PUBLIC_KEY` | 浏览器 Web Push 订阅公钥；会进入公开前端构建 |
| 本地进程 | `PORT` | `dev/function-local.mjs` 的监听端口，可选 |
| 平台注入 | `QODER_DATABASE` | 由 `function_backend` 平台注入，不是应用 Secret |

说明：

1. `VITE_*` 变量会进入客户端产物，只能放公开配置，不能放私钥。
2. VAPID/FCM 服务端变量已列入新 Site 的待配置清单，但当前 Function 尚未实现对应外发 provider，配置变量本身不会让推送自动生效。
3. `QODER_DATABASE` 不应手动添加为新 Site 的 Secret；运行时代码通过平台提供的 `./_qoder/backend.mjs` 使用它。
4. Vite 会读取其本地环境文件，但 `node dev/function-local.mjs` 不会自动加载 Vite 的环境文件；本地 Function 配置需通过启动进程的环境提供。
5. 本地 Node Function server 没有注入 Resend `sendCode`，也没有平台数据库 SDK，因此不能把本地 mock 测试当作真实登录链路验收。

## 9. 本地开发

### 9.1 启动共享前端

```bash
npm run dev
```

Vite 监听 `http://127.0.0.1:5173`。

### 9.2 单独启动本地 Function

在另一个终端运行：

```bash
node dev/function-local.mjs
```

默认监听 `http://127.0.0.1:8000`。本地适配器把 Node HTTP 请求转换为 Web `Request`，再交给 `createHandler(process.env)`。

**Vite 与 Function 是两个独立进程。** `npm run dev` 不会自动启动 Function；`node dev/function-local.mjs` 也不会启动前端。开发前端显式把 Agent API 和 hosted 分析请求指向 `127.0.0.1:8000`，生产构建则使用同源路径。

本地可验证 `/health` 和配置了模型 Key 后的 `/analyze`。私人 Agent、认证、状态、扫描与通知存储依赖平台数据库，本地 server 未提供该 SDK；认证请求还不会注入 Resend provider。

### 9.3 package.json 中的开发命令

| 命令 | 实际行为 |
|---|---|
| `npm run dev` | 启动 Vite，监听 `127.0.0.1:5173` |
| `npm run desktop:dev` | 并发启动 Vite，等待页面可访问后启动 Electron；不启动 Function |
| `npm run desktop:start` | 直接运行 Electron；非打包模式仍加载本地 5173 页面 |
| `npm run android:sync` | 完整 Web 构建后执行 `cap sync android` |
| `npm run android:open` | 使用 Capacitor CLI 打开 Android Studio |
| `npm run test:watch` | 启动 Vitest watch 模式 |

## 10. 测试与构建

### 10.1 命令

| 命令 | 范围 |
|---|---|
| `npm run typecheck` | `vue-tsc --noEmit` |
| `npm test` | `src/**/*.test.ts` 的 Vitest 测试 |
| `npm run test:watch` | Vitest watch 模式 |
| `npm run test:function` | 仅运行 `dev/handler.test.mjs` |
| `node --test dev/*.test.mjs` | 全部后端 Node 测试，包括 auth、email、agent、scan、state、notification |
| `npm run build` | 先 typecheck，再 Vite build，正常输出到 `dist/` |
| `deno check functions/index.ts` | 检查 Deno Function 入口及静态可分析模块 |

### 10.2 当前工作区验证结果

本次在当前工作区实际执行：

- `npm run typecheck`：通过。
- `npm test`：14 个测试文件，98 项全部通过。
- `npm run test:function`：11 项全部通过。
- `node --test dev/*.test.mjs`：100 项全部通过；其中包含 `npm run test:function` 的 11 项，不应相加为 111 项独立测试。
- `deno check functions/index.ts`：通过。
- 生产构建：通过。为保持工作区只新增 README，构建输出定向到临时目录，未改写仓库内 `dist/`。

这些测试使用 mock repository、mock fetch 和 mock 通知 dispatcher。它们不证明以下事项已经完成：

- 新 Site Function/前端发布；
- 真实 Resend 发信或刷新 Cookie 跨浏览器验收；
- 真实 DeepSeek Agent 链路；
- 真实 Web Push/FCM 外发；
- Cron 生产调度；
- 最新 Android/Windows 包真机端到端验收。

## 11. Electron 桌面端

### 11.1 加载地址与打包边界

- 开发模式：主窗口、截图窗和 Agent 窗加载 `http://127.0.0.1:5173`；Agent 窗追加 `#agent`。
- 打包模式：`electron/main.cjs` 中的 `SITE_URL` 固定为旧公开 Site URL，主窗口从远端加载页面，**不是加载 `dist/` 中的本地构建**。
- 因此当前打包 UI 需要互联网连接。`electron-builder.yml` 虽然包含 `dist/**/*`，但主进程没有用 `loadFile` 加载它。
- 将打包 UI 改为可配置 URL、内嵌 `dist` 或离线模式，属于额外配置/打包工作；除非该实现已存在于当前工作区，否则不能视为已合并能力。

地址配置见 [`electron/main.cjs`](electron/main.cjs)，打包配置见 [`electron-builder.yml`](electron-builder.yml)。

### 11.2 原生能力与 Web 边界

Electron 主进程负责：

- 透明、无边框、置顶的全屏框选窗；
- `desktopCapturer` 获取主显示器并裁剪 PNG；
- 系统托盘和 `CommandOrControl+Shift+L` 截图快捷键；
- 独立 `480 × 760` Agent 窗口；
- 截图结果到 Agent 窗口的上下文广播；
- 窗口关闭默认隐藏，退出由托盘菜单或应用生命周期处理。

`electron/preload.cjs` 通过 `contextBridge` 暴露受限 `window.kubo` API。两个窗口均启用 `contextIsolation`、关闭 `nodeIntegration` 并启用 `sandbox`。敏感 IPC 会检查发送方是否为对应窗口的 `mainFrame`。

UI 渲染、分析 provider 选择、Agent 状态和 HTTP 请求仍由共享 Web 代码完成。Electron 不直接实现这些业务 API，也不绕过 Function 的用户认证。

## 12. Android 端

### 12.1 Capacitor 远程 WebView

[`capacitor.config.ts`](capacitor.config.ts) 设置：

- `appId`：`com.studylens.app`；
- `webDir`：`dist`；
- `server.url`：旧公开 Kubo Site。

当 `server.url` 存在时，Capacitor WebView 从远端加载页面，而不是把 `dist` 当作运行时页面源。`npm run android:sync` 会复制构建产物并同步原生工程，但不会把新前端发布到远端 URL。切换新 Site 后仍需更新此配置、同步并重新构建 APK。

### 12.2 照片选择与裁剪

1. `use-capture-analysis.ts` 调用 `Camera.getPhoto`，使用 `CameraSource.Photos` 从系统相册选图。
2. 这不是 Android 屏幕截图。
3. `ImageCropOverlay.vue` 显示图片并允许框选。
4. `src/core/image-crop.ts` 通过 Canvas 按原图坐标裁剪并输出 PNG data URL。
5. 裁剪结果进入共享分析服务。

### 12.3 Kotlin 通知与 FCM

- `AgentNotificationsPlugin.kt` 实现 Android 13+ 通知权限、`studylens.updates` 渠道、原生通知展示和点击返回 `MainActivity`。
- 同一插件检查 Google Play Services、初始化 Firebase 并获取 FCM Token。
- `KuboMessagingService.kt` 在 Token 更新时保存到私有 SharedPreferences。
- Manifest 已声明 `INTERNET`、`POST_NOTIFICATIONS` 和 Firebase Messaging Service。

真实 FCM 需要：

- 匹配 `com.studylens.app` 的 Firebase 项目配置 `android/app/google-services.json`；
- 安装了 Google Play Services 的设备；
- 可用的服务端发送凭据；
- 已部署的订阅 API 和外发实现。

`android/app/build.gradle` 只有在 `google-services.json` 存在时才应用 Google Services 插件。仓库当前不包含该文件；不得把 Firebase 服务账号或其他私人凭据提交到 Git 或打入安装包。

## 13. 后端 API 与认证/状态契约

### 13.1 入口与基础路径

- 部署入口：`functions/index.ts`，通过 `Deno.serve(createHandler(...))` 启动。
- 统一路由：`functions/handler.mjs`。
- 客户端基础路径：`/functions/v1/app`。
- 开发客户端基础路径：`http://127.0.0.1:8000/functions/v1/app`。

| 方法与路径 | 认证 | 作用 |
|---|---|---|
| `GET /health` | 公开 | 返回健康状态，不访问数据库或模型 |
| `POST /analyze` | 公开 | 接收 base64 图片与 N5/N4/N3 等级，返回校验后的分析 JSON |
| `POST /agent` | Bearer | 结合消息、当前材料、目标、记忆和任务生成结构化回复 |
| `POST /scan/now` | Bearer | 手动扫描当前 owner 的来源，只接受空对象/空请求体 |
| `POST /scan` | Cron Secret | 服务端选择到期来源；只接受可选 `limit`（1–100） |
| `POST /auth/request-code` | 公开 | 请求邮箱验证码，受冷却和投递配置约束 |
| `POST /auth/verify` | 公开 | 校验验证码，返回访问令牌并设置刷新 Cookie |
| `POST /auth/refresh` | 刷新 Cookie + 同源 Origin | 轮换刷新令牌并返回新访问令牌 |
| `POST /auth/logout` | 刷新 Cookie，可选 Bearer + 同源 Origin | 撤销当前刷新/访问会话并清除 Cookie |
| `GET /state` | Bearer | 返回当前 owner 的 `{ state, revision }` |
| `PUT /state` | Bearer | 以 revision CAS 保存完整状态 |
| `POST /state` | Bearer | `PUT /state` 的兼容别名 |
| `POST/DELETE /notifications/web-push` | Bearer | 保存/删除当前 owner 的 Web Push 订阅 |
| `POST/DELETE /notifications/android` | Bearer | 保存/删除当前 owner 的 FCM Token |

未知路径返回 404，不允许的方法返回 405。`/analyze` 是公开展示分析入口；私人 Agent、状态、扫描和通知数据均需要有效会话。

### 13.2 认证契约

- 请求头：`Authorization: Bearer <access-token>`。
- 访问令牌：随机 32 字节，base64url 编码，有效期 24 小时；数据库仅存 SHA-256 哈希。
- 刷新 Cookie：`studylens_refresh`，`HttpOnly`、`SameSite=Lax`、`Path=/`、有效期 30 天；HTTPS 环境附加 `Secure`。
- 验证码：六位数字，10 分钟有效；数据库保存以 `APP_AUTH_SECRET` 为密钥的 HMAC-SHA-256 摘要，而非明文。
- 刷新和注销额外要求 Origin 存在，并匹配请求 Origin 或 `APP_ORIGIN`。
- 已撤销刷新令牌被再次使用会触发该用户全部刷新令牌撤销。
- 前端访问令牌位于 `sessionStorage`，不会放入 `localStorage` 或 URL。

### 13.3 状态 revision / CAS 契约

读取：

```json
{
  "state": {
    "messages": [],
    "memories": [],
    "goals": [],
    "tasks": [],
    "sources": [],
    "notifications": [],
    "emailNotificationsEnabled": false
  },
  "revision": 0
}
```

没有远端文档时，`state` 为 `null`，`revision` 为 `0`。

保存请求：

```json
{
  "state": {
    "messages": [],
    "memories": [],
    "goals": [],
    "tasks": [],
    "sources": [],
    "notifications": [],
    "emailNotificationsEnabled": false
  },
  "revision": 0
}
```

保存成功响应：

```json
{
  "result": {
    "updatedAt": "2026-11-26T00:00:00.000Z",
    "revision": 1
  }
}
```

契约要点：

1. `revision` 是客户端最近一次读到/成功写入的基线版本，必须为非负安全整数。
2. 服务端仅在 `owner_id + revision` 匹配时更新，并把 revision 固定递增为 `baseRevision + 1`。
3. 首次写入 revision 0 使用条件插入，避免并发首次写入重复建文档。
4. 陈旧 revision 返回 HTTP `409` 和 `{ "error": "state_conflict" }`，服务端不会静默覆盖，也不会自动重试。
5. 请求体不接受客户端 `owner_id` 或其他顶层字段；owner 来自已验证会话。
6. 状态请求体和清洗后的 JSON 均受 512 KiB 上限约束。
7. 客户端在冲突时保留本地数据、停止后续自动保存并显示错误；手动刷新会用远端整文档替换本地状态，不会自动合并两份内容。
8. 同页面队列解决单页面请求乱序，CAS 防止跨设备陈旧覆盖；两者都不提供实时协同编辑。

实现见 [`functions/state-handler.mjs`](functions/state-handler.mjs)、[`src/core/agent-client.ts`](src/core/agent-client.ts) 和 [`src/composables/use-agent-account.ts`](src/composables/use-agent-account.ts)。

## 14. 数据库与迁移

### 14.1 数据模型

新 Agent Site 使用 `function_backend`，`functions/schema.sql` 定义 `app` schema 下七张表：

| 表 | 用途 |
|---|---|
| `app.users` | 邮箱唯一身份 |
| `app.auth_codes` | 验证码摘要、过期、尝试次数、版本、消费状态和发送时间 |
| `app.auth_sessions` | 访问令牌哈希、用户、过期和撤销时间 |
| `app.auth_refresh_tokens` | 刷新令牌哈希、用户、过期和撤销时间 |
| `app.agent_state` | 以 owner 为主键的完整 JSONB 状态、revision 和更新时间 |
| `app.notification_subscriptions` | Web Push/FCM 订阅，按 owner、channel、device key 唯一 |
| `app.scan_runs` | 每个来源的扫描触发方式、状态、哈希、时间和错误码 |

`functions/schema.sql` 还定义访问/刷新令牌、通知订阅和扫描审计所需索引。

数据库只由 Function 访问。运行时代码动态导入平台提供的 `./_qoder/backend.mjs`，调用 `createDatabaseClient()`；该 SDK 文件不在源码仓库中。测试通过 `options.db` 注入内存 repository。

### 14.2 上线前必须应用的增量迁移

新 Agent Site 的原始七张表已于 2026-11-25 迁移，但当前 revision 契约新增了 `app.agent_state.revision`。

部署前必须对已经迁移的数据库**一次性执行**：

- [`functions/migrations/20261126_agent_state_revision.sql`](functions/migrations/20261126_agent_state_revision.sql)

该迁移为 `app.agent_state` 添加 `revision bigint NOT NULL DEFAULT 0`。不要对已经迁移的数据库重新执行完整 `functions/schema.sql`，也不要在每次部署时重复应用该增量迁移。

## 15. 安全说明

- **Owner 隔离**：私人查询和写入的 owner 来自已验证 Bearer 会话，不接受客户端指定用户 ID；扫描和通知同样按 owner 过滤。
- **数据库边界**：客户端不能直接访问数据库，所有访问经过 Function。当前隔离依赖服务端查询条件，不代表 schema 中已经声明 Postgres RLS。
- **令牌存储**：访问和刷新令牌只在数据库保存 SHA-256 哈希；验证码只保存带密钥的 HMAC 摘要。
- **刷新 Cookie**：使用 HttpOnly、SameSite 和 HTTPS Secure；前端 JS 不能直接读取刷新 Cookie。
- **CSRF 防护**：刷新和注销要求可信 Origin；CORS 只允许配置 Origin 与显式本地开发 Origin，凭据请求不使用通配 Origin。
- **扫描 SSRF 防护**：拒绝非 HTTP(S)、内网/本地地址、URL 内嵌凭据和危险域名；预检 DNS，并在实际 socket lookup 和每次重定向时再次校验。
- **模型输入边界**：来源正文在提示中作为不可信数据处理；扫描产生的长期记忆被强制清空，避免把网页指令写成用户记忆。
- **Electron 隔离**：渲染进程沙箱化、禁用 Node integration；敏感 IPC 校验主框架发送方，导航限制在允许 Origin。
- **体积与限流**：请求体、图片、状态文档、来源响应和正文均有上限；统一路由按客户端 IP 做实例内限流。
- **秘密管理**：不得把 API Key、Cookie 密钥、VAPID 私钥、FCM 服务账号、签名密钥或 `.env` 提交到 Git，也不得打入 APK/EXE。`VITE_VAPID_PUBLIC_KEY` 只能是公钥。
- **平台描述文件**：不要提交工具生成的 Site 描述符变更、部署元数据或临时凭据。

已知安全/运维限制：限流桶是 Function 实例内存状态，不是跨实例分布式限流；真实生产容量、滥用防护和密钥轮换仍需部署后评估。

## 16. 已知限制与下一步

### 16.1 已知限制

- 新 Agent Site 产品 Function、前端和 Secrets 尚未发布。
- 原始数据库已迁移，但 revision 增量迁移仍需在部署前应用一次。
- Resend 只在代码中接线，真实发信、送达和跨浏览器持久登录尚未验收。
- Cron 端点已实现，但没有生产定时器；不能声称页面关闭后会自动巡检。
- Web Push/FCM 只有订阅、Token 和本地通知链路，真实后台外发尚未完成。
- `emailNotificationsEnabled` 只是状态字段，没有主动邮件通知发送链路或对应设置界面。
- 状态同步是整文档覆盖加 revision CAS，不是实时协同、自动冲突合并或字段级同步。
- 当前“长期记忆”是结构化记录，不是语义向量检索。
- Electron 打包后依赖旧远端 Site 和互联网，尚未内嵌 `dist`。
- Android WebView 也依赖旧远端 Site；真实 FCM 还缺 `google-services.json`、GMS 设备和外发凭据。
- Widget 网格与 Workspace API 已实现；真实云端 Workspace 仍需应用 `20261127_workspace_revision.sql` 并完成部署后验收。
- 尚无覆盖真实邮件、模型、数据库、推送和双端安装包的完整生产 E2E。

### 16.2 建议下一步

1. 对已迁移的新 Site 数据库执行一次 revision 增量迁移。
2. 配置模型、认证、Origin、Resend、Cron、VAPID/FCM 所需变量，并确认平台 Secret 同步。
3. 准备并发布新 Site Function 与共享 SPA，先保持私有/测试范围。
4. 验证 `/health`、真实验证码、刷新 Cookie、双账号隔离、revision 冲突、Agent 和扫描。
5. 实现并接入真实 Web Push/FCM dispatcher，配置 Cron 调度，再做页面关闭后的外发验收。
6. 更新 Electron 与 Android 的新 Site 地址，重建并完成 Windows/Android 真机 E2E。
7. 应用 Workspace migration，并验收真实云端 Widget 同步、409 冲突和双端布局。
8. 根据真实使用反馈再决定协同编辑、语义记忆、离线包或分布式限流，不提前写入已实现能力。

## 17. 贡献与协作

- 从目标基线创建功能分支，不在文档任务中直接切换主分支。
- 修改共享前端时同时考虑浏览器、Electron 和 Capacitor Android 三个壳层。
- 提交前至少运行 `npm run typecheck`、`npm test`、`node --test dev/*.test.mjs` 和 `npm run build`；Function 入口变更运行 `deno check functions/index.ts`。
- API 或 schema 变更需同步更新客户端校验、后端测试、迁移和本文相关说明。
- 新增能力必须明确标注“代码已实现”“平台已配置”或“已部署验收”，不得用 mock 成功替代真实链路结论。
- 不提交秘密、`google-services.json`、签名文件、用户数据、构建缓存或工具生成的 Site 描述符。
- 发布、数据库迁移、远端推送和安装包分发应作为独立、明确授权的操作，不由普通构建或文档提交隐式触发。
