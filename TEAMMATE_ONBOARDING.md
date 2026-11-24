# 队友零基础命令行手册

目标：让不懂 Git 的队友，用终端和 DeepSeekHarness 完成一个独立组件任务。

## 0. Malloy 先做

1. 确认 `main` 已推送到 `MalloyManga/StudyLens`。
2. 在 GitHub `Settings` → `Collaborators` → `Add people` 邀请队友。
3. 把 `TEAMMATE_PROMPT.md` 全文发给队友。

## 1. 安装 Git 和 Node.js

安装 Git：https://git-scm.com/downloads

安装 Node.js：https://nodejs.org/ ，选择 **LTS** 版本。

安装后打开终端：

- macOS：`Terminal.app`
- Windows：`PowerShell`

## 2. 克隆仓库

在终端逐行执行：

```bash
git clone git@github.com:MalloyManga/StudyLens.git
cd StudyLens
```

如果提示 SSH 权限失败，改用：

```bash
git clone https://github.com/MalloyManga/StudyLens.git
cd StudyLens
```

## 3. 创建任务分支

```bash
git switch -c feat/review-list main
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
npm install
```

## 5. 启动 DeepSeekHarness

在 `StudyLens` 目录启动 DeepSeekHarness，按平时方式新建会话，把 `TEAMMATE_PROMPT.md` 全文粘贴给它。

Agent 需要运行命令时，只允许：

```bash
npm install
npm run typecheck
npm test
```

## 6. 提交并推送

Agent 完成后，在终端执行：

```bash
git status --short
```

只允许看到：

```text
 M src/components/ReviewList.vue
```

如果还有其他文件，停止并问 Malloy。

然后执行：

```bash
git add src/components/ReviewList.vue
git commit -m "feat: add review list component"
git push -u origin feat/review-list
```

首次提交如果提示不知道作者身份，先执行下面两行，把内容换成自己的 GitHub 用户名和邮箱：

```bash
git config --global user.name "你的GitHub用户名"
git config --global user.email "你的GitHub邮箱"
```

然后重新执行提交和推送命令。

## 7. 交回 Malloy

发送这条分支链接：

```text
https://github.com/MalloyManga/StudyLens/tree/feat/review-list
```

不要合并到 `main`，不要删除分支，不修改其他文件。

## 常见问题

- `git` 不是可识别命令：重新安装 Git，重开终端。
- `npm` 不是可识别命令：重新安装 Node.js LTS，重开终端。
- GitHub 要求登录：使用自己的 GitHub 账号登录。
- 测试失败：把完整报错发给 Malloy，不自己改其他文件。
- 不确定命令：停下来问 Malloy，不猜。
