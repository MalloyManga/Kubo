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
