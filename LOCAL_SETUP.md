# 本机 Android 构建环境记录

- 记录日期：2026-11-24
- 项目：StudyLens
- 当前项目路径：`/Users/malloy/Projects/waterProj`
- 分支：`feat/studylens-mvp`
- 用途：比赛期间构建和真机验证 Android APK
- 赛后要求：由 Malloy 确认后清除本次安装的环境和缓存

## 安装命令

```bash
brew install openjdk@21
brew install --cask android-studio
```

## 预期安装位置

| 组件 | 路径 |
|---|---|
| OpenJDK 21 | `/opt/homebrew/opt/openjdk@21` |
| Java 可执行文件 | `/opt/homebrew/opt/openjdk@21/bin/java` |
| Android Studio | `/Applications/Android Studio.app` |
| Android SDK | `$HOME/Library/Android/sdk` |
| adb | `$HOME/Library/Android/sdk/platform-tools/adb` |
| Gradle 用户缓存 | `$HOME/.gradle` |
| Android Studio 用户配置 | `$HOME/Library/Application Support/Google/` |
| AVD 与 adb 配置 | `$HOME/.android/` |

## 实际安装状态

| 组件 | 状态 | 版本 | 实际路径 |
|---|---|---|---|
| OpenJDK 21 | 已安装 | 21.0.13.1 | `/opt/homebrew/opt/openjdk@21` |
| Android Studio | 已安装 | 2026.2.2.10 | `/Applications/Android Studio.app` |
| Android SDK | 必需组件已安装 | build-tools 35.0.0 / 36.0.0，platform 36 / 37.0 | `$HOME/Library/Android/sdk` |
| adb | 已安装 | 37.0.3 | `$HOME/Library/Android/sdk/platform-tools/adb` |
| Android 模拟器镜像 | 未安装 | Google Play ARM 64 v8a API 37 下载超时 | 不影响真机调试 |

## 屏幕采集权限验证

2026-11-24 使用独立 Electron 进程调用 `desktopCapturer.getSources` 实测：

- 屏幕源数量：1
- 缩略图：277×180，非空
- 非黑像素：49,852 / 49,860
- 平均亮度：45.25

结论：StudyLens 的 Electron 屏幕采集当前可用，无需为了该项目重启 Qoder。macOS 若仍显示重启提示，只在 Qoder 自身功能被拦截时再处理。

## Android 构建命令

Homebrew JDK 未链接到系统 Java 虚拟机目录，因此命令行构建需要显式设置 `JAVA_HOME`：

```bash
JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home \
  ./android/gradlew -p android :app:assembleDebug --no-daemon
```

2026-11-24 构建成功：

- APK：`android/app/build/outputs/apk/debug/app-debug.apk`
- 大小：约 7.9MB
- 包名：`com.studylens.app`
- versionName：`1.0`
- minSdk：24
- targetSdk / compileSdk：36
- 当前 `adb devices` 没有连接真机，因此尚未安装测试。
- 最新 APK 已包含 Android 图片裁剪、复习列表、Windows 结果定位和最终模型修复。

## Windows 打包产物

- 目录：`release/StudyLens-0.1.0-win-x64/`
- ZIP：`release/StudyLens-0.1.0-win-x64.zip`（约 156MB）
- 可执行文件：`StudyLens.exe`
- 架构：PE32+ x86-64
- 构建方式：官方 Electron 45.4.1 win32-x64 ZIP + 已验证的 `app.asar`
- 代理：`http://127.0.0.1:7897`
- 原因：electron-builder 的 Node 下载器持续 TLS 断流，`curl` 走代理稳定
- 状态：已在 Mac 上核验文件架构和 ZIP 内容，尚未在 Windows 真机运行

## LM Studio 实测

- 服务地址：`http://127.0.0.1:1234/v1`
- 模型：`qwen/qwen3-vl-8b`
- 输入：800×360 日文截图，两句正文
- 最终耗时：约 26.6 秒
- 输出：合法 JSON Schema，最多 6 个词、2 个语法点
- 原文：保留换行，逐字转录通过
- surface：约束为原文连续片段
- 形容词 lemma：模型输出截断时由 provider 确定性补全
- 已知风险：单图单次验证；长截图仍可能超过 45 秒；读音偶有错误

## Android 端侧模型 spike

- 设备：Huawei MRO-W00，Android 12，12GB RAM，arm64-v8a，8 CPU 线程
- 运行时：llama.cpp `b12676` 官方 Android arm64 包
- 平板目录：`/data/local/tmp/llama`
- 主模型：`Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf`，约 1.93GB
- 视觉投影器：`mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf`，约 845MB
- 模型来源：`ggml-org/Qwen2.5-VL-3B-Instruct-GGUF`
- 推理后端：CPU；`--list-devices` 返回 `(none)`
- 推荐参数：`-t 8 -tb 8 -c 4096 --image-max-tokens 768 -n 512 --temp 0.1 -ngl 0 --no-mmproj-offload`
- 结构化输出：`--json-schema-file` + 强系统提示词

实测：

| 输入 | 视觉编码 | 总耗时 | 结果 |
|---|---:|---:|---|
| 日文 800×360 | 约 30.5 秒 | 约 84 秒 | 原文准确；摘要中文；翻译默认英文，需回退摘要；词条基本来自原文 |
| 英文 800×360 | 约 30.7 秒 | 约 74 秒 | 原文、摘要、翻译、概念均正常 |

结论：端侧多模态路线可运行，但 3B Q4 的日文翻译和语法解释仍需后处理；512 token 不提升速度且质量下降，768 token 是当前最佳平衡。

App 集成待办：

- 把 llama.cpp 二进制和动态库放入 App 私有目录，不能依赖 `/data/local/tmp`。
- 模型首次运行下载到 App 私有存储，不把 2.8GB 模型直接塞进 APK。
- 用 Capacitor Kotlin Plugin 执行本地推理、传递 JSON Schema、取消和释放内存。
- provider 增加“翻译无中文时回退中文摘要”的确定性规则。

## DeepSeek 云端兜底

- 官方视觉模型：`deepseek-flash`
- OpenAI 兼容地址：`https://api.deepseek.com`
- 图片输入：`user.content` 中的 `image_url` base64 data URL
- JSON Output：`response_format: { type: "json_object" }`，本地再用 Zod Schema 校验
- CORS：官方预检允许 `https://localhost`，Capacitor WebView 可直接调用
- API Key：只存 `sessionStorage`，不写 `.env`、localStorage、源码或安装包
- Provider 选择会保存；LM Studio 继续使用 `json_schema`

真机 API 测试尚未执行，等待队友提供 Key 后直接在 App 推理设置填写。

## 赛后清理步骤

以下命令仅供赛后手动执行，当前不执行。执行前先备份项目、APK、签名文件和必要测试证据。

```bash
brew uninstall --cask android-studio
brew uninstall openjdk@21
rm -rf "$HOME/Library/Android/sdk"
rm -rf "$HOME/.gradle"
rm -rf "$HOME/.android"
rm -rf "$HOME/Library/Application Support/Google/AndroidStudio"*
```

注意：

- 不使用 `brew autoremove`，避免误删其他项目共用的 Homebrew 依赖。
- 如果 SDK 或 AVD 中有其他项目仍在使用的数据，先确认再删除。
- 清理后重新运行 `java -version`、`adb devices` 和 Android Studio 检查是否移除干净。
- 平板端侧 spike 文件位于 `/data/local/tmp/llama`，集成完成后可用 `adb shell rm -rf /data/local/tmp/llama` 清理。
