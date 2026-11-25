# StudyLens 工作日志

更新时间：2026-11-25

## 1. 当前目标

- 长期产品：通用外语屏幕镜头，不限定日语。
- 比赛目标：Windows + Android 双端提交，优先区域赛奖项。
- 最终推理方向：真端侧；当前比赛 demo 使用 DeepSeek 云端兜底。
- LM Studio / LM Link 只作为开发调试通路，不能作为评委最终使用方式。

## 2. 当前仓库状态

- 项目根目录：`/Users/malloy/Projects/waterProj`
- 当前分支：`chore/backend-hardening`
- 远端：`git@github.com:MalloyManga/StudyLens.git`
- `origin/main` 当前停在：`17c620c`
- 本地提交尚未推送
- `.StudyLens.qoder.site` 由 Qoder 发布工具更新，不要手改。
- 未推送提交包括：
  - `2b5eaf4` 通用多语言分析核心
  - `f550d30` 通用紧凑 UI
  - `0ea1ce7` Android 端侧模型 spike 记录
  - `9300300` DeepSeek 云端 Provider
  - `a074774` DeepSeek 配置记录
  - `ea18d1f` 无 Key 托管分析流程
  - `89d3b58` Qoder Sites DeepSeek 代理
  - `91f0d4a` Qoder Sites 注册与设计变量
  - `b4dad85` APK/EXE 加载已发布站点
  - `7a00dfd` 发布描述更新
- 本轮新增：packaged 默认托管分析、Electron 截屏安全、Function 输入/输出加固、学习记录校验、Android 备份关闭。

## 3. 已发布的 Qoder Sites

- 站点：`https://studylens-i68p2x8jx2u.qoder.zone`
- 状态：`published: true`，公开访问
- Project ID：`01a21097-ff07-7a04-a19e-d31304d0fa3b`
- Site ID：`01a21097-ff08-7e1f-b9af-e7cccaaf5d60`
- 当前发布 action：`0591990c-1aad-4dda-a8fc-e841816e971e`
- Function 入口：`functions/index.ts`
- 分析接口：`/functions/v1/app/analyze`
- 健康检查：`/functions/v1/app/health`
- 服务端 Secret：`DEEPSEEK_API_KEY`，已配置且 `sync_state: synced`
- Secret 值从未写入源码、聊天、命令行、`.env`、APK 或 EXE。

### 已验证

- 同源网页调用 `/analyze` 返回 HTTP 200，日文原文、摘要、翻译、词汇、语法均正常。
- 外部 Origin 直接 POST 会返回 403 `sites_gateway_origin_forbidden`。
- 因此 APK/EXE 外壳加载已发布站点，页面与接口同源。

## 4. 当前 App 架构

### 用户界面

- 默认页面只有：StudyLens、自动识别语言、偏好、截取/选择内容、分析结果、收藏与复习。
- 不显示模型 ID、服务地址、API Key、端口、Provider。
- “偏好”只包含分析深度：基础/标准/进阶。
- 隐藏开发者调试：1.2 秒内连续点击顶部 StudyLens 品牌 7 次。
- 技术配置只在开发者调试面板中，正式提交不需要展示。

### Provider 选择

- `provider=lm-studio`：使用 LM Studio，`json_schema`。
- `provider=deepseek` 且有直接 Key：调试用 DeepSeek 直连，`json_object`。
- `provider=deepseek` 且无 Key：使用 `HostedAnalysisProvider`，请求当前站点 `/functions/v1/app/analyze`。
- 正式 APK/EXE 使用托管接口，评委无需 Key。

### 双端外壳

- Android：Capacitor `server.url` 指向已发布站点。
- Windows：Electron 打包后 `loadURL(SITE_URL)`。
- 开发模式仍加载本地 Vite。
- 这意味着当前比赛包需要网络；真端侧集成是后续路线。

## 5. Qoder Sites Function

- 固定转发目标：`https://api.deepseek.com/chat/completions`
- 固定模型：`deepseek-flash`
- 输入：`{ image: base64 data URL, level: N5|N4|N3 }`
- 输出：`{ result: AnalysisResult }`
- 本地校验：必填字符串、数组、布尔、confidence 数值
- 安全措施：
  - 服务端 Secret
  - 8MB 请求体限制
  - 7MB 图片限制
  - 45 秒超时
  - 基础内存限流：每 IP 每分钟 20 次
  - base64 语法与实际解码字节校验
  - 上游 429 映射与 Retry-After
  - 非 JSON 上游响应安全拒绝
  - 模型输出最多 6 个概念、2 条规则
  - CORS
  - 不返回原始上游异常
- Function 测试：`npm run test:function`
- Deno 检查：`deno check functions/index.ts`

## 6. 构建产物

### Android

- APK：`android/app/build/outputs/apk/debug/app-debug.apk`
- 大小：约 7.9MB
- 已禁用 Android 系统备份，避免学习记录进入系统云备份
- 已成功构建
- 当前 `adb devices` 为空，最新 APK 尚未安装到平板

### Windows

- ZIP：`release/StudyLens-0.1.0-win-x64.zip`
- 大小：约 156MB
- 已确认 `build/icon.png` 进入 `app.asar`，托盘创建失败也不会阻断快捷键和 IPC 初始化
- 可执行文件：`release/win-unpacked/StudyLens.exe`
- 架构：PE32+ x86-64
- 已成功构建
- portable 单文件封装失败：macOS `makensis` 报 `Unknown system error -86`，不影响 ZIP 内 EXE 运行
- 尚未在 Windows 真机验证

## 7. 测试与验收

- 前端：33 项 Vitest 通过
- Function：11 项 Node 测试通过
- `npm run typecheck` 通过
- `npm run build` 通过
- `deno check functions/index.ts` 通过
- Qoder Sites：`published: true`
- 真实 DeepSeek 同源分析：HTTP 200，结果质量良好
- 本轮线上验收：健康接口 HTTP 200；非法图片 HTTP 400；未再次消耗模型额度
- 默认 UI 无技术配置：浏览器验证通过
- 隐藏调试面板：浏览器验证通过
- 生产全新安装默认 DeepSeek 托管 Provider；Electron 固定使用托管 Provider
- 损坏的本地学习记录会安全回退，正常记录可跨刷新保留

## 8. Android 端侧 spike

- 设备：Huawei MRO-W00，Android 12，12GB RAM，arm64-v8a，8 CPU 线程
- 运行时：llama.cpp `b12676` Android arm64
- 模型：`ggml-org/Qwen2.5-VL-3B-Instruct-GGUF`
  - Q4_K_M 主模型约 1.93GB
  - Q8_0 mmproj 约 845MB
- 平板路径：`/data/local/tmp/llama`
- CPU 推理可用，`--list-devices` 返回 `(none)`
- 推荐参数：768 vision tokens、8 线程、4096 context、关闭 GPU offload
- 实测：英文约 74 秒，日文约 84 秒
- 日文翻译常输出英文，需回退中文摘要
- JSON Schema 和强系统提示必要
- App 集成尚未完成，后续需要：
  - 把 llama.cpp 二进制和动态库放入 App 私有目录
  - 模型首次运行下载到 App 私有存储
  - Capacitor Kotlin Plugin
  - 取消、内存释放、模型下载管理

## 9. 本机环境

- 项目路径已从意外出现的 `/Users/malloy/Projects/untitled folder` 恢复至 `/Users/malloy/Projects/waterProj`
- 旧 `.vite` 备份：`/Users/malloy/Projects/waterProj-vite-backup-20261124`
- OpenJDK：`/opt/homebrew/opt/openjdk@21`，21.0.13.1
- Android Studio：`/Applications/Android Studio.app`，2026.2.2.10
- Android SDK：`$HOME/Library/Android/sdk`
- adb：37.0.3
- Deno：2.9.8
- aria2：1.37.0
- LM Studio 当前无模型加载；server 正在 1234 端口运行
- 当前无 Vite、Electron、Gradle、aria2 后台进程

## 10. 下一步

1. 连接华为平板，切 MTP，允许 USB 调试。
2. 安装最新 APK：
   ```bash
   "$HOME/Library/Android/sdk/platform-tools/adb" install -r android/app/build/outputs/apk/debug/app-debug.apk
   ```
3. 真机验证：
   - App 加载已发布站点
   - 相册选择
   - 触摸裁剪
   - 无 Key 调用托管分析
   - 标记掌握、收藏、复习
4. Windows 真机解压 ZIP，运行 `StudyLens.exe`，验证：
   - 加载站点
   - 托盘/快捷键
   - 全局框选
   - 结果定位
   - 托管分析
5. 用户明确同意后，把本地提交推送到 `origin/main`。
6. 比赛提交包排除 `LOCAL_SETUP.md`、`.git`、开发调试说明、Secret 和内部测试文件。
7. 后续再决定是否继续真端侧 App 集成。

## 11. 重要提醒

- 不要把 API Key 放进 `.env`、前端代码、APK、EXE 或聊天。
- 不要把模型 ID、服务地址、端口、Provider 放进默认用户 UI。
- Qoder Sites 的 `.StudyLens.qoder.site` 是工具生成的，不要手改。
- 更新 Function 时必须同时包含 `functionDirectory` 和 `secretNames`，否则发布会丢掉后端。
- Qoder Sites 跨域写入会被网关拒绝；当前通过“APK/EXE 加载同源站点”解决。
- `LOCAL_SETUP.md` 是内部环境记录，不是比赛用户文档。
