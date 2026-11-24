# 队友零基础命令行手册

目标：让不懂 Git 的队友，用终端和 DeepSeekHarness 完成一个独立组件任务。

> **开始之前先确认：Malloy 已经发了 READY。**
> 没收到 READY 就停在任务 A，不要创建 `ReviewList.vue`。

## 0. Malloy 先做

1. 确认 `main` 已推送到 `MalloyManga/StudyLens`。
2. 在 GitHub `Settings` → `Collaborators` → `Add people` 邀请队友。
3. 把 `TEAMMATE_PROMPT.md` 全文发给队友，并且明确说一句"任务 B 现在开始"。

## 1. 安装 Git 和 Node.js

安装 Git：https://git-scm.com/downloads

安装 Node.js：https://nodejs.org/ ，选择 **LTS** 版本。

安装后打开终端：

- macOS：`Terminal.app`
- Windows：`PowerShell`

先逐条验证，三条都要打印出版本号：

```bash
git --version
node -v
npm -v
```

任何一条报"不是可识别命令"，重新安装，然后**关掉终端重开**。还不行就把报错截图发给 Malloy。

## 2. 克隆仓库

在终端逐行执行：

```bash
git clone https://github.com/MalloyManga/StudyLens.git
cd StudyLens
```

用 HTTPS 而不是 SSH，因为 HTTPS 只需要登录一次，SSH 要先配密钥。

第一次访问 GitHub 可能弹出登录：

- 如果弹出 `CredentialHelperSelector` 窗口，保持选中 `manager`，勾上 `Always use this from now on`，点 `Select`。
- 随后浏览器会打开 GitHub 授权页，登录自己的 GitHub 账号，点 `Authorize`。
- 授权成功后终端会继续，不需要再输密码。

## 3. 创建任务分支

```bash
git switch -c feat/review-list origin/main
```

确认分支：

```bash
git branch --show-current
```

输出必须是：

```text
feat/review-list
```

## 4. 安装项目依赖

```bash
npm ci
```

`npm ci` 只按 `package-lock.json` 安装，**不会修改 lock 文件**。

这一步可能遇到三种情况，按对应的方法处理：

### 情况 A：报"无法加载文件 npm.ps1，因为在此系统上禁止运行脚本"

这是 Windows PowerShell 的默认限制。把命令里的 `npm` 换成 `npm.cmd`：

```bash
npm.cmd ci
```

### 情况 B：下载卡住、超时或报网络错误

切换国内镜像后重试：

```bash
npm config set registry https://registry.npmmirror.com
npm ci
```

### 情况 C：卡在 electron 下载超过两分钟

本次任务只需要类型检查和测试，可以跳过安装脚本：

```bash
npm ci --ignore-scripts
```

如果 `npm ci` 报"lock 与 package.json 不一致"，**停下来问 Malloy**，不要自己改跑 `npm install`。

## 5. 启动 DeepSeekHarness

先确保终端当前目录就是 `StudyLens`。Windows 上更简单的做法：在文件资源管理器里打开 `StudyLens` 文件夹，点地址栏，输入 `powershell` 后回车，终端会直接在该目录打开。

在这个目录里启动 DeepSeekHarness，按平时方式新建会话。

然后打开 `TEAMMATE_PROMPT.md`，把**全文**粘贴给 Agent：

```bash
notepad TEAMMATE_PROMPT.md
```

macOS 用 `open -e TEAMMATE_PROMPT.md`。

Agent 需要运行命令时，只允许：

```bash
npm ci
npm run typecheck
npm test
```

Agent **不能**执行任何 `git` 命令。提交和推送由你本人做，见下一节。

## 6. 提交并推送

Agent 完成后，先检查改动范围：

```bash
git status --short
```

只允许看到这一行：

```text
?? src/components/ReviewList.vue
```

说明：`??` 表示"新建的、还没提交的文件"，这是**正常结果**。

出现下面任一情况，停止并问 Malloy，不要自己处理：

- 看到 ` M src/components/ReviewList.vue` 或其他带字母的行
- 看到除 `ReviewList.vue` 之外的任何文件
- 什么都不显示（说明文件没建出来）

确认无误后执行：

```bash
git add src/components/ReviewList.vue
git commit -m "feat: add review list component"
git push -u origin feat/review-list
```

这三条由**你自己**在终端执行，不要让 Agent 代做。

如果 commit 提示不知道作者身份，先执行下面两行（换成自己的 GitHub 用户名和邮箱），再重新提交：

```bash
git config --global user.name "你的GitHub用户名"
git config --global user.email "你的GitHub邮箱"
```

push 时如果要求登录，和克隆时一样在浏览器授权即可。

## 7. 交回 Malloy

发送这条分支链接：

```text
https://github.com/MalloyManga/StudyLens/tree/feat/review-list
```

不要合并到 `main`，不要删除分支，不修改其他文件。

## 常见问题

- `git` 不是可识别命令：重新安装 Git，重开终端。
- `npm` 不是可识别命令：重新安装 Node.js LTS，重开终端。
- `npm` 报"禁止运行脚本"：改用 `npm.cmd`，见第 4 节情况 A。
- `npm ci` 卡住：换镜像，见第 4 节情况 B。
- 卡在 electron 下载：加 `--ignore-scripts`，见第 4 节情况 C。
- GitHub 要求登录：使用自己的 GitHub 账号登录，浏览器里点 `Authorize`。
- `git status` 出现 `??`：正常，这是新文件。
- `npm run typecheck` 失败：把完整报错发给 Malloy，不自己改其他文件。
- `npm test` 通过但你不确定组件对不对：正常，`npm test` 不测这个组件，以 `typecheck` 结果为准。
- 不确定命令：停下来问 Malloy，不猜。
