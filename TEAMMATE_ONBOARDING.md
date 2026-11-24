# 队友零基础操作手册

目标：让完全不懂 Git 和 Node 的队友，也能完成一个独立组件任务并把分支交回 Malloy。

## 第一部分：Malloy 先做

1. 等当前开发检查点完成后，把首次提交推送到 `MalloyManga/StudyLens` 的 `main`。
2. 在 GitHub 仓库页面进入 `Settings` → `Collaborators` → `Add people`，邀请队友。
3. 队友接受邀请后，把 `TEAMMATE_PROMPT.md` 全文发给他。

在 Malloy 完成首次推送前，队友不要开始。

## 第二部分：队友安装两个软件

### 1. GitHub Desktop

下载地址：https://desktop.github.com/

安装后用浏览器登录 GitHub，接受 Malloy 的仓库邀请。

### 2. Node.js

下载地址：https://nodejs.org/

选择 **LTS** 版本安装，全部使用默认选项。安装完成后关闭再重新打开终端。

## 第三部分：克隆项目

1. 打开 GitHub Desktop。
2. 顶部菜单选择 `File` → `Clone repository…`。
3. 选择 `URL` 标签页。
4. 在 `URL` 输入框粘贴：

   `https://github.com/MalloyManga/StudyLens`

5. 选择本地保存位置，保持默认即可。
6. 点击 `Clone`。
7. 等待下载完成。

## 第四部分：创建任务分支

1. 在 GitHub Desktop 顶部找到 `Current branch`。
2. 点击 `Current branch` → `New branch…`。
3. Base branch 选择 `main`。
4. 新分支名严格填写：

   `feat/review-list`

5. 点击 `Create branch`。
6. 确认顶部当前分支显示 `feat/review-list`。

不要在 `main` 上改代码。

## 第五部分：用 Qoder 打开项目

1. 打开 Qoder。
2. 选择 `Open Folder…`。
3. 选择刚才用 GitHub Desktop 下载的 `StudyLens` 文件夹。
4. 确认 Qoder 左侧项目根目录能看到 `package.json`、`src`、`android`。
5. 打开 Agent，把 `TEAMMATE_PROMPT.md` 全文粘贴进去。
6. Qoder 请求命令权限时，只允许提示中的三类命令：
   - `npm install`
   - `npm run typecheck`
   - `npm test`

## 第六部分：提交并交回

1. Agent 完成后，打开 GitHub Desktop。
2. 左侧应该只看到 `src/components/ReviewList.vue`。
3. 如果还有其他文件变化，停止并截图问 Malloy。
4. 在左下角 Summary 输入框严格填写：

   `feat: add review list component`

5. 点击 `Commit to feat/review-list`。
6. 点击 `Push origin`。
7. 把 GitHub 上的分支链接发给 Malloy。

不要合并到 `main`，不要删除分支，不要修改别人文件。

## 遇到问题怎么办

- `npm` 不是可识别命令：重新安装 Node.js LTS，重开终端。
- GitHub 打不开仓库：确认已接受 Malloy 的邀请并登录同一账号。
- Qoder 看不到项目：重新选择 `StudyLens` 根目录，不要选 `src`。
- 测试失败：把完整报错发给 Malloy，不要自己改其他文件。
- 不确定点哪个：停下来截图问 Malloy，不猜。
