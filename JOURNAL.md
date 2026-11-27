# Kubo 工作日志

更新时间：2026-11-27

> 状态口径：**已提交**指进入当前分支历史；**已实现**指仓库存在可运行代码；**已部署/真机验收**必须另有证据。本地演示、mock 测试和静态预览不等于真实链路已完成。

## 1. 当前检查点

- 产品名称：**Kubo**；吉祥物：**Kubor**。
- 当前分支：`refactor/rename-kubo`。
- Gemini UI 已精确恢复，并在此基线上完成已批准的聊天与设置层改动。
- 当前竞赛构建和产品仍然只有 **一个活跃 Agent：Kubor**。
- 当前对话为**本地演示模式**，不会请求 `/agent` API；按 Malloy 要求，真实 API 留到真机测试阶段再接。
- 静态 Pricing 已实现；Kubor Roster、Activity Group、真实支付和多 Agent 未实现。

## 2. 当前分支关键提交

| Hash | 提交 | 内容 |
| --- | --- | --- |
| `67998ba` | `fix: restore Gemini UI baseline` | 精确恢复 Gemini UI 基线 |
| `540caeb` | `fix: remove edit-mode wave border` | 移除编辑态灰色波浪边框 |
| `df9aad8` | `feat: implement Kubor seven-state machine` | 七状态、优先级和 Orb 接入 |
| `13b00e1` | `feat: add personality-driven local chat preview` | 本地多消息聊天、Energy 性格、随机文案、停止按钮 |
| `2828b81` | `fix: stabilize mobile capsules and add glass surfaces` | 移动胶囊布局与毛玻璃 |
| `80e48f2` | `feat: add static four-tier pricing preview` | 四档静态 Pricing 页面 |
| `2598f62` | `fix: refine personality slider and capsule orb positioning` | 四档拖拽吸附滑块、Kubor 无边框定位 |
| `5739546` | `feat: add product icon and default Kubor avatar` | Web/Electron/Android 产品图标与默认 Kubor 头像 |

## 3. 已实现

### 3.1 Gemini UI 与聊天

- Gemini 基线的 App、组件、CSS、核心画布和资产已恢复。
- 聊天页改为 QQ 式消息行：左右头像、气泡、时间。
- 用户头像复用首页左上角配置；Kubor 默认使用新头像，并可恢复动态 Orb。
- 支持本地多消息回复：主回复、随机表情/补充、独立收束消息。
- 停止按钮为纯方形图标；停止后保留用户消息，取消未发送队列。
- 活动文案每次随机起点，之后继续随机，不固定从“挖掘黑曜石”开始。

### 3.2 Kubor 状态与性格

- 七个 UI 状态：`idle / hover / thinking / toolCalling / answered / alert / offline`。
- 状态优先级：`offline > toolCalling > thinking > answered > alert > hover > idle`。
- 使用瞬间切换，避免 Lottie 桥接段切换产生白色间断。
- Energy 为四档连续拖拽滑块：内向 / 温和 / 活泼 / 外向，松手磁吸到最近档位。
- 性格只控制回复长度、表情概率和语气，不创建额外 Agent。

### 3.3 首页与设置

- 顶部头像、Home/Inbox 和底部搜索/Kubor/添加胶囊使用加强版毛玻璃。
- 右侧搜索展开时，Kubor 在挤压过程中保持原位置，收成圆形后延迟移到中间。
- 底部 Kubor 使用无边框 Orb，避免圆形外框造成视觉跳动。
- 设置页「身份与人格」包含 Energy 滑块。

### 3.4 Pricing 与品牌资源

- 左上角 Profile 轻浮层入口顺序：Settings → Pricing → Help & Support。
- Pricing 为产品内静态预览，不发起支付、订阅或权限变更。
- 四档价格：Seed `$0/month`、Block `$5/month`、Chunk `$12/month`、World `$25/month`。
- 使用 Malloy 提供的四张插画。
- 产品图标已接入 Web favicon/PWA、Electron 和 Android 启动图标。
- Kubor 默认头像已接入身份、聊天和设置页。

## 4. 尚未实现

### 4.1 产品功能

- Agent Activity Group 三级活动信息：分组摘要、工具/证据、开发者详情。
- 真实 Agent API 对话；当前为本地演示。
- Kubor Roster Showcase 成员展示页。
- 真实支付、订阅、账单或套餐权限变更。
- 多 Agent runtime、独立 tools/memory/session。

### 4.2 后端与部署

- 云端 Workspace migration 尚未应用线上，真实同步和 `409` 冲突未验收。
- 新 Agent Site 产品 Function、共享前端、Secrets 尚未发布。
- 真实 Resend 发信和跨浏览器持久登录未验收。
- 真实 DeepSeek Agent 未接通验收。
- Web Push/FCM 外发 provider 未实现，扫描结果尚未接入 dispatcher。
- Cron 端点已有，但托管定时器未配置，Function 未部署。
- Windows/Android 最新包真机 E2E 未完成；Electron/Android 仍指向旧 Site。

## 5. 验证结果

本次打包前实际执行：

- `npm run typecheck`：通过。
- `npm test`：17 个测试文件、116 项测试通过。
- `node --test dev/*.test.mjs`：107 项后端测试通过。
- `deno check functions/index.ts`：通过。
- `npm run build`：通过；仅有既有 `lottie-web` eval 和 bundle-size 警告。
- 浏览器验证：四档滑块、消息队列、停止行为、Pricing 四档、毛玻璃、Kubor 定位、默认头像均通过。
- 浏览器仍有既有 `ChevronDown` 组件解析警告，与本次功能无关。

## 6. 真机打包状态

- Android debug APK 已成功构建：`release/Kubo-0.1.0-debug.apk`，约 11 MB。
- 构建命令：`npm run android:sync` 后使用 JDK 21 执行 `./gradlew assembleDebug`。
- 当前 `adb devices` 未检测到已连接设备；手机/平板连接并开启 USB 调试后即可安装。
- 真机测试阶段再接真实 Agent API；本次打包仍使用本地演示对话。

## 7. 工作区与安全边界

- `.qoder/` 是 Qoder 生成的 worktree/工具状态，禁止提交。
- `.StudyLens.qoder.site`、`agent-site/.StudyLens Agent.qoder.site`、密钥、`google-services.json`、service-account JSON 和用户数据不得泄露或误提交。
- 不 push、不部署、不执行线上迁移，除非 Malloy 单独批准。
- 不用 mock 或静态预览替代真实邮件、推送、云端同步、支付或真机验收。
