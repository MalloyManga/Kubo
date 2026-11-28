# Kubo 工作日志

更新时间：2026-11-28

> 状态口径：**已提交**指进入 Git 历史；**已实现**指仓库存在可运行代码；**已部署/真机验收**必须另有证据。后台 Session 的“已启动”不等于完成，主 Session 必须核验实际 diff、测试和文件。

## 1. 当前检查点

- 产品名：**Kubo**；默认吉祥物/Agent：**Kubor**。
- 当前分支：`feat/operate-widgets-mode`。
- 当前 HEAD（功能提交）：`cb3fcc6 docs: rename product surfaces and refresh support page`。
- 2026-11-28 已按功能完成 7 个本地原子提交，尚未推送：
  1. `894a247 chore: add i18n and haptics dependencies`
  2. `d557484 refactor: modularize app shell and add bilingual UI`
  3. `b416f98 feat: bound freeform canvas and add edge glow`
  4. `cae2940 feat: separate search borders from agent waves`
  5. `166422d feat: add desktop snake easter egg`
  6. `a9931eb feat: add locked Kubor compass and profile theming`
  7. `cb3fcc6 docs: rename product surfaces and refresh support page`
- 提交前完整验收：类型检查、24 个测试文件/163 项测试、生产构建和 `git diff --check` 均通过。
- Malloy 已明确要求提交但**不要推送**；`main` 仍在 `ea257e6`，上述提交尚未合并。

## 2. 已完成后台 Session

- 标题：**Kubo 代码拆分与双语言**
- Session ID：`01ce24c0-1f1b-5a09-ae74-662f6c5b026d`
- 完成时间：2026-11-28 03:30 UTC；终态为成功完成。
- 工作范围：
  1. 英文注释，只解释非直观的 why、约束、边界和平台兼容逻辑。
  2. 按职责拆分上帝文件，不做无关重写。
  3. 将业务组件内嵌 SVG 抽成独立 Icon 组件。
  4. 实现 `auto / en / zh` 双语言，增加 Language 设置，统一 UI 硬编码字符串。
- 明确约束执行：未提交、未推送、未部署，未改受保护路径；四张 PNG 保留。
- 主 Session 独立复核：
  - `npm run typecheck`：通过。
  - `npm test`：21 个测试文件、130 项测试通过。
  - `npm run build`：通过；仅有原有 Lottie `eval` 与大 chunk 警告。
  - `git diff --check`：通过。
  - 业务组件内嵌 SVG 已清空，仅剩独立 Icon 与特许的 `KuboWaveBorder.vue`。
- 实际拆分包括 App Account/Capture 控制器、Canvas Grid/Freeform/Gestures、Settings 子页、卡片 Widget、聊天附件 composable 和 i18n 基础设施。
- Malloy 当前仍未审查全部未提交改动；在明确批准前不得提交。

## 3. 后续 Session 队列

为避免多个 Session 同时修改同一批文件，Malloy 已同意按文件范围分工：有限画布、搜索边框、桌面贪吃蛇并行；多 Kubor 涉及 App/设置/聊天，排在有限画布完成后执行。

- 已完成：**Kubo 展示名与文档改名**，Session ID `effa6e65-4474-5213-a4d0-00f93bd92d96`。主 Session 独立复核类型检查、130 项测试、构建和 `git diff --check` 均通过；`src` 可见旧展示名与旧 GitHub 链接已清零。Qoder Site 平台显示名已于 2026-11-28 从 `StudyLens Agent` 改为 `Kubo`，Site/Project ID、host、subdomain、数据库、Secrets 和部署状态保持不变。
- 已完成：**多 Kubor 身份与人格预设**，Session ID `c9f0dd9c-2326-537d-ad3b-fe0ba647e7a8`。主 Session 独立复核类型检查、138 项测试、构建和 `git diff --check` 均通过；五预设身份/人格独立，共享工作区、记忆与账号不变。
- 已完成：**大有限画布与边界光晕**，Session ID `dd342c88-3eff-5f52-a42a-6533dca84e06`。主 Session 已审查实际 diff；完整类型检查、23 个测试文件/156 项测试、生产构建和 `git diff --check` 均通过。Session 浏览器验证四边钳制、光晕、淡出和 Grid 无回归；Windows Electron 真机待 Malloy 验证。
- 已完成：**搜索静态边框与波浪波高动画**，Session ID `ca6755fd-0276-5532-a8bb-6fee5b346f55`。主 Session 已审查实际 diff；完整类型检查、23 个测试文件/156 项测试、生产构建和 `git diff --check` 均通过。普通命中灰框、当前命中蓝框、搜索优先无波浪，Agent 波浪通过 0→1 波高渐入渐出。
- 已完成：**Windows 桌面贪吃蛇**，Session ID `5eab4c02-b017-584b-a6af-1402d83c79f2`。主 Session 已审查实际 diff；完整类型检查、23 个测试文件/156 项测试、生产构建和 `git diff --check` 均通过。浏览器模拟 Windows 验证通过；Windows Electron 真机待 Malloy 验证。
- 学生 Session：**Kubo 学生 Session**，Session ID `f34066c1-c384-5bc3-a4f2-328c301d34c2`。本轮只阅读 AGENTS.md、JOURNAL.md、`/Users/malloy/Downloads/Kubo_Kubor_Design.md`、Widget/Pricing 文档和项目记忆，汇报对工作区域 idea 的理解；不修改代码。未来通过决策卡和简单任务逐步培养，退休前需完成毕业考核。
- 部分完成：**多 Kubor 展示与锁定体验补全**，Session ID `33c04623-5875-5ec2-ac66-8f81b03fc22e`。锁定罗盘、角色主题、Haptics、素材迁移、聊天静态头像、云端同步暂不可用和罗盘动态/静态状态均已实现；主 Session 独立复核类型检查、24 个测试文件/163 项测试、生产构建和 `git diff --check` 均通过。顶部大头像单图标方案与 Pricing 中文文案仍待 Malloy 审查后实施。
  - Kubor 是唯一真正激活的 Agent；其他 Kubor 只在设置中展示和只读预览，不能出现在首页面对话框。
  - 未解锁项点击进入 Pricing；状态文案：Kube「在GitHub走丢了」、Kubi「在稿纸上找灵感」、Kubo?「在云端做白日梦」、Kumo「在资料海里睡着了」。
  - 五头像选择器移到 Persona 最下方并改为可拖拽罗盘；Active 高亮，未解锁项弱化。手机端保留整页横滑 + 罗盘，Windows 使用最下方罗盘；Android 在罗盘吸附到新预设时尝试 Capacitor Haptics 震动。
  - 蓝色 Kubor 使用图标按钮切换动态 Orb/静态头像，并保留头像编辑；其他 Kubor 只有静态图片，不显示动态头像、恢复按钮或头像旁边的铅笔/上传入口。
  - 指纹 Icon、Energy 滑块、SOUL/MEMORY 卡片和状态文案按角色配色；未解锁身份页只读。

1. **Kubo 全面改名**
   - 将所有文档和文件中的 `StudyLens / studylens` 展示名改为 `Kubo / kubo`。
   - GitHub 新地址：`MalloyManga/Kubo`。
   - Qoder Site 显示名改为 Kubo。
   - 不直接改 Android `applicationId`、storage key、推送 token、数据库 key 等运行标识；需要兼容迁移时先报告。
   - 受保护的 `.StudyLens.qoder.site`、`agent-site/.StudyLens Agent.qoder.site` 不擅自修改，除非 Malloy 单独批准。
2. **多 Kubor 身份页**
   - 基础预设存储与切换已实现；锁定罗盘、只读预览、角色配色和头像限制正在补全。
   - 只实现身份与人格页的 Agent 切换和独立配置。
   - 记忆与关注、画布与视图、账号与模型三个 tab 保持共用。
   - 不做多 Agent runtime、SubAgent、Agent 通信、任务委派。
3. **桌面贪吃蛇**
   - 只在检测到电脑且有物理键盘时出现。
   - 平板/手机第一版不做。
   - 不修改 Workspace、卡片或 Agent 状态。
4. **搜索边框**
   - 搜索命中从波浪动画改为静态边框。
   - 当前命中为蓝色高亮边框，其余命中为灰色边框。
   - 波浪只保留给 Agent 正在操作/生成的卡片。
5. **Windows 搜索胶囊（待实施）**
   - 当前只有手机/平板底部搜索入口，Windows 桌面没有搜索胶囊。
   - 目标：Windows 搜索位于左上角个人胶囊下方，默认折叠为圆形，展开后与个人胶囊同宽；Settings 可隐藏，平板保持可见。
   - 复用现有 canvasSearchQuery、matchedCardIds 和 stepSearchMatch，不新增后端能力。

## 4. Operate Widgets 模式（当前未提交）

Malloy 已确认 B 方案，并在最后一轮追加了以下细节：

- 点击手机/平板左下角 `+` 直接进入 **Operate Widgets**。
- 类型选择为纵向轻浮层。
- 创建卡片后仍停留在操作模式，可连续创建、移动、缩放、删除。
- 直接选择、移动、编辑或缩放卡片时，类型浮层自动收起。
- 轻点或长按卡片右下角手柄会弹出六尺寸 Dock；直接拖拽手柄仍可连续缩放。
- Dock 出现时，搜索和 Ask Kubor 胶囊下滑离屏，左侧 `× / 保存` 胶囊保留。
- Dock 带从小到大的弹出动画。
- 选完尺寸或点击空白处，Dock 收起，其他胶囊恢复。
- 无任何画布操作时，退出按钮为 `×`，点击直接退出。
- 有任何创建、编辑、移动、缩放、删除后，退出按钮变为保存图标，点击保存并退出。
- 不再显示“完成”按钮。
- 该模式目前只在手机/平板启用；桌面端仍保留原编辑/完成入口。

相关文件：

- `src/App.vue`：操作模式、脏状态、Dock 开关、类型浮层关闭信号。
- `src/components/kubo/KuboMobileBars.vue`：底部胶囊、纵向类型浮层、`× / 保存` 状态、Dock 出现时胶囊位移。
- `src/components/kubo/KuboCanvas.vue`：Dock、卡片操作事件、退出逻辑。
- `src/components/kubo/KuboCard.vue`：缩放手柄轻点/长按/拖拽区分。

## 5. 已确认的画布与交互契约

- 平板横屏 **12 列**，竖屏 **6 列**；手机 **4 列**。
- 旋转屏幕必须重新打包/排版卡片。
- 六种卡片尺寸预设保持不变。
- 手机和平板使用跟手的 Home/Inbox 横向分页，松手后吸附最近页面。
- 桌面画布循环的是**镜头/视口**，不是卡片本身。
- 卡片不拆分、不在 seam 复制；拖卡片越界时限制或扩展内容边界。
- Windows 不做缩略图，不做滚轮缩放。
- macOS 使用三指拖拽画布；Windows 使用鼠标左键长按拖拽。
- 卡片绝不能重叠；新卡片自动寻找空位置。
- 拖拽时被拖动卡片跟手，其他卡片平滑避让；松手平滑吸附，不允许瞬移。
- 蓝色虚线框必须显示最终最近目标槽位；目标占用时自动让位；拖回原槽位时撤销重排和锁定。
- 创建卡片：缩小到正常的弹性出现。
- 删除卡片：先缩小/淡出，再移除，其他卡片平滑补位。
- 非编辑模式不允许删除课表条目或 todo 条目。
- 已删除卡片级“理解 / 让 Kubor 理解”、课表“今日与近期”和“其余…在完整视图”。
- 卡片详情弹窗标题显示当前卡片 Title，不再显示尺寸预设区块。

## 6. 聊天与附件

- Windows/Electron：链接在输入框内显示为**行内原子胶囊**，光标跳过整颗胶囊，Backspace/Delete 一次删除整颗。
- Android 手机/平板：附件使用透明容器中的独立胶囊，纵向排列，不使用实色整条背景。
- 桌面版聊天已有拍照、相册、文档、链接附件入口。
- 手机/平板全屏聊天已有拍照、相册、文档、链接附件入口。
- 当前对话仍是本地演示，不会请求真实 `/agent` API。

## 7. 多 Kubor 产品决策

多 Kubor 目前主要是画饼和配置展示，不是多 Agent runtime。

Agent 与形状/颜色/方向：

| Agent | 形状 | 颜色 | 方向 |
|---|---|---|---|
| Kubor | 椭圆 | 蓝色 | 日常 |
| Kubi | 三角形 | 绿色 | 文案 |
| Kubo? | 圆形 | 黄色 | 创意 |
| Kube | 矩形 | 粉色 | Coding / 代码 |
| Kumo | 云朵 | 紫色 | Research / 研究 |

规则：

- 只有“身份与人格”页各自独立。
- 记忆与关注、画布与视图、账号与模型三个 tab 共用。
- 未解锁 Agent 使用静态图片，不播放动画。
- “本地空间 · N 张卡片”位置对未解锁 Agent 显示“未解锁”类文案，并使用该 Agent 的主题色。
- 每个 Agent 的名字、角色、Vibe、Energy 文案都要重新编写。
- 设置页指纹 SVG 图标颜色跟随 Agent 主题色。
- SOUL.md / MEMORY.md 卡片配色根据 Agent 重新设计。
- 当前蓝色 Kubor 使用蓝色 + 紫色；粉色 Kube 使用粉色系。
- Energy 滑块改为 **Agent 头像作为滑块拇指**，沿四档轨道连续拖动并磁吸，颜色跟随 Agent。
- 文件名中的问号只是显示名的一部分，不需要做特殊转义；资源文件建议使用 `kubo-circle`，显示名仍为 `Kubo?`。

根目录素材当前映射：

- `qingmo-20261127-114036-g0qpNX.png`：Kube，粉色矩形。
- `qingmo-20261127-114237-L6CiY8.png`：Kubi，绿色三角形。
- `qingmo-20261127-114942-_sdlil.png`：Kubo?，黄色圆形。
- `qingmo-20261128-011143-7TIrrX.png`：Kumo，紫色云朵。
- 现有 `src/assets/kubor-avatar.png`：Kubor，蓝色椭圆。

## 8. 双语言要求

- 支持 `auto / en / zh`，默认跟随系统。
- 设置页必须有明确 Language 入口。
- UI 导航、设置、对话、按钮、空状态、系统提示必须全部国际化。
- 用户内容、Agent 名字、Markdown 文档、Prompt 不翻译。
- 动态更新 `<html lang>`。
- 后端已有 locale 请求能力，接入真实 Agent API 时继续传递。
- 产品名 Kubo、Agent 名和 Pricing 定位不因翻译改变。

## 9. 搜索与贪吃蛇

- 搜索命中：静态灰色边框。
- 当前搜索命中：静态蓝色高亮边框。
- 波浪只用于 Agent 操作/生成中的卡片。
- 贪吃蛇先做桌面端，仅在检测到物理键盘的电脑上出现。
- 桌面端方向键控制，`Esc` 或点击游戏外区域退出，页面隐藏时暂停。
- 平板/手机第一版不做，避免触屏输入和退出方式冲突。
- 游戏是无副作用 overlay，不写 Workspace、卡片或 Agent 状态。

## 10. 注释、拆分与 SVG

- 英文注释，但只解释非直观逻辑、约束、边界和平台兼容原因。
- 不给显而易见的代码逐行加注释。
- 当前最大文件包括 `App.vue`、`KuboProfileSettingsHub.vue`、`KuboCanvas.vue`、`kubo-canvas.ts`、`KuboCard.vue`、`KuboDesktopChat.vue`、`KuboChatDialog.vue`。
- 按职责拆分，不按行数机械拆，不做无关重写。
- 业务组件禁止内嵌 SVG，抽成独立 Icon 组件。
- `KuboWaveBorder` 已经是独立组件，可以保留。
- 不要把所有 SVG 塞进一个万能文件。

## 11. Session 启动前验证

以下验证在 `feat/operate-widgets-mode` 的后台 Session 启动前完成：

- `npm run typecheck`：通过。
- `npm test`：18 个测试文件、124 项测试通过。
- `npm run build`：通过；仍有既有 `lottie-web` eval 和 bundle-size 警告。
- `git diff --check`：通过。
- Qoder 内置浏览器验证：
  - Operate Widgets 类型浮层。
  - 直接操作卡片时浮层收起。
  - `+ → × / 保存` 脏状态切换。
  - 尺寸 Dock 与底部胶囊联动。
  - 选尺寸后 Dock 收起、胶囊恢复。
  - 保存图标直接退出操作模式。
- 新主 Session 不能把上述结果当作后台 Session 完成后的新验证；Session 改动后必须重新检查。

## 12. Git、部署与安全边界

- 当前不提交、不推送、不部署，等待 Malloy 审查。
- 默认先创建功能分支，只暂存明确文件，不使用 `git add -A` / `git add .`。
- 不强制推送，不修改已发布提交，不跳过 hooks。
- `.qoder/`、`.StudyLens.qoder.site`、`agent-site/.StudyLens Agent.qoder.site`、密钥、`google-services.json`、service-account JSON、用户数据不得误提交或泄露。
- Qoder Site 改名属于后续 Session 的展示层任务；运行标识、数据库、Secrets、部署和迁移必须单独批准。
- 后台 Session 不能被主 Session 擅自停止，除非 Malloy 明确要求。

## 13. 新主 Session 接续步骤

1. 先读取本日志和 `AGENTS.md`。
2. 已读取并核验 Session `01ce24c0-1f1b-5a09-ae74-662f6c5b026d` 的实际 diff、文件和测试结果；不要重复启动同类任务。
3. 核验其实际 diff 和测试结果，与当前未提交 Operate Widgets 改动一起审查。
4. 按顺序创建后续 Session：Kubo 改名 → 多 Kubor 身份页 → 桌面贪吃蛇 → 搜索边框。
5. 每个 Session 完成后都由主 Session 核验实际文件和验证证据，不接受“已完成”口头结论。
6. 在 Malloy 明确批准前，不提交、不推送、不合并、不部署。
