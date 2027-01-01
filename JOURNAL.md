# Kubo 工作日志

更新时间：2026-11-28

> 状态口径：**已提交**指进入 Git 历史；**已实现**指仓库存在可运行代码；**已部署/真机验收**必须另有证据。后台 Session 的“已启动”不等于完成，主 Session 必须核验实际 diff、测试和文件。

完整压缩后交接文档见 [docs/handoff/README.md](docs/handoff/README.md)。

## 1. 当前检查点

- 产品名：**Kubo**；默认吉祥物/Agent：**Kubor**。
- 当前分支：`feat/operate-widgets-mode`。
- 当前 HEAD：`aa6f8f6 docs: finalize student session handoff`；本次规则与复盘文档单独提交。
- 2026-11-28 已按功能完成 17 个本地原子提交，尚未推送：
  1. `894a247 chore: add i18n and haptics dependencies`
  2. `d557484 refactor: modularize app shell and add bilingual UI`
  3. `b416f98 feat: bound freeform canvas and add edge glow`
  4. `cae2940 feat: separate search borders from agent waves`
  5. `166422d feat: add desktop snake easter egg`
  6. `a9931eb feat: add locked Kubor compass and profile theming`
  7. `cb3fcc6 docs: rename product surfaces and refresh support page`
  8. `39a43ba docs: record atomic feature commits and current handoff`
  9. `a453090 feat: add compact avatar actions menu`
  10. `dd42445 feat: localize pricing page copy`
  11. `c2ad7b4 feat: add local first-run login components`
  12. `c6e13d4 feat: add widget review matrix component`
  13. `8f9209c feat: add desktop search and workspace context`
  14. `e1d25b0 feat: expose widget review matrix route`
  15. `6ac0a40 fix: align snake idle avatar with canvas grid`
  16. `8f19d85 chore: remove competition-specific placeholder copy`
  17. `aa6f8f6 docs: finalize student session handoff`
- 提交前完整验收：类型检查、26 个测试文件/183 项测试、生产构建和 `git diff --check` 通过。
- 本轮贪吃蛇定向测试：12/12 通过；按 Malloy 要求，本轮不核验学生 Session 的 Workspace 等功能。
- Malloy 已明确要求提交但**不要推送**；`main` 仍在 `ea257e6`，上述提交尚未合并。
- 本次只提交 `AGENTS.md` 与 `JOURNAL.md`；学生 Session 正在进行的六类型代码改动保留在工作区，不纳入本次提交。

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
- 已完成：**大有限画布与边界光晕**，Session ID `dd342c88-3eff-5f52-a42a-6533dca84e06`。主 Session 已审查实际 diff；完整类型检查、23 个测试文件/156 项测试、生产构建和 `git diff --check` 均通过。Session 浏览器验证四边钳制、光晕、淡出和 Grid 无回归；Electron 桌面端真机待 Malloy 验证。
- 已完成：**搜索静态边框与波浪波高动画**，Session ID `ca6755fd-0276-5532-a8bb-6fee5b346f55`。主 Session 已审查实际 diff；完整类型检查、23 个测试文件/156 项测试、生产构建和 `git diff --check` 均通过。普通命中灰框、当前命中蓝框、搜索优先无波浪，Agent 波浪通过 0→1 波高渐入渐出。
- 已完成：**桌面贪吃蛇**，Session ID `5eab4c02-b017-584b-a6af-1402d83c79f2`。主 Session 已审查实际 diff；完整类型检查、23 个测试文件/156 项测试、生产构建和 `git diff --check` 均通过。浏览器模拟桌面端 验证通过；Electron 桌面端真机待 Malloy 验证。
- 学生 Session：**Kubo 学生 Session**，Session ID `f34066c1-c384-5bc3-a4f2-328c301d34c2`。本轮只阅读 AGENTS.md、JOURNAL.md、`/Users/malloy/Downloads/Kubo_Kubor_Design.md`、Widget/Pricing 文档和项目记忆，汇报对工作区域 idea 的理解；不修改代码。未来通过决策卡和简单任务逐步培养，退休前需完成毕业考核。
- 部分完成：**多 Kubor 展示与锁定体验补全**，Session ID `33c04623-5875-5ec2-ac66-8f81b03fc22e`。锁定罗盘、角色主题、Haptics、素材迁移、聊天静态头像、云端同步暂不可用和罗盘动态/静态状态均已实现；主 Session 独立复核类型检查、24 个测试文件/163 项测试、生产构建和 `git diff --check` 均通过。顶部大头像单图标方案与 Pricing 中文文案仍待 Malloy 审查后实施。
  - Kubor 是唯一真正激活的 Agent；其他 Kubor 只在设置中展示和只读预览，不能出现在首页面对话框。
  - 未解锁项点击进入 Pricing；状态文案：Kube「在GitHub走丢了」、Kubi「在稿纸上找灵感」、Kubo?「在云端做白日梦」、Kumo「在资料海里睡着了」。
  - 五头像选择器移到 Persona 最下方并改为可拖拽罗盘；Active 高亮，未解锁项弱化。手机端保留整页横滑 + 罗盘，桌面端使用最下方罗盘；Android 在罗盘吸附到新预设时尝试 Capacitor Haptics 震动。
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
5. **桌面端搜索胶囊（待实施）**
   - 当前只有手机/平板底部搜索入口，桌面端没有搜索胶囊。
   - 目标：桌面端搜索位于左上角个人胶囊下方，默认折叠为圆形，展开后与个人胶囊同宽；Settings 可隐藏，平板保持可见。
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
- 桌面端不做缩略图，不做滚轮缩放。
- macOS 使用三指拖拽画布；桌面端使用鼠标左键长按拖拽。
- 卡片绝不能重叠；新卡片自动寻找空位置。
- 拖拽时被拖动卡片跟手，其他卡片平滑避让；松手平滑吸附，不允许瞬移。
- 蓝色虚线框必须显示最终最近目标槽位；目标占用时自动让位；拖回原槽位时撤销重排和锁定。
- 创建卡片：缩小到正常的弹性出现。
- 删除卡片：先缩小/淡出，再移除，其他卡片平滑补位。
- 非编辑模式不允许删除课表条目或 todo 条目。
- 已删除卡片级“理解 / 让 Kubor 理解”、课表“今日与近期”和“其余…在完整视图”。
- 卡片详情弹窗标题显示当前卡片 Title，不再显示尺寸预设区块。

## 6. 聊天与附件

- 桌面网页端与 Electron 桌面端：链接在输入框内显示为**行内原子胶囊**，光标跳过整颗胶囊，Backspace/Delete 一次删除整颗。
- Android 手机/平板：附件使用透明容器中的独立胶囊，纵向排列，不使用实色整条背景。
- 桌面版聊天已有拍照、相册、文档、链接附件入口。
- 手机/平板全屏聊天已有拍照、相册、文档、链接附件入口。
- 当前对话仍是本地演示，不会请求真实 `/agent` API。

## 7. 多 Kubor 产品决策

多 Kubor 目前主要是画饼和配置展示，不是多 Agent runtime。

Agent 与形状/颜色/方向：

| Agent | 形状   | 颜色 | 方向            |
| ----- | ------ | ---- | --------------- |
| Kubor | 椭圆   | 蓝色 | 日常            |
| Kubi  | 三角形 | 绿色 | 文案            |
| Kubo? | 圆形   | 黄色 | 创意            |
| Kube  | 矩形   | 粉色 | Coding / 代码   |
| Kumo  | 云朵   | 紫色 | Research / 研究 |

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

- 已按 Malloy 明确要求完成 10 个本地原子提交；当前后续改动仍未提交。所有提交均未推送，`main` 未合并。
- 默认先创建功能分支，只暂存明确文件，不使用 `git add -A` / `git add .`。
- 不强制推送，不修改已发布提交，不跳过 hooks。
- `.qoder/`、`.StudyLens.qoder.site`、密钥、`google-services.json`、service-account JSON、用户数据不得误提交或泄露。
- Qoder Site 改名属于后续 Session 的展示层任务；运行标识、数据库、Secrets、部署和迁移必须单独批准。
- 后台 Session 不能被主 Session 擅自停止，除非 Malloy 明确要求。

## 13. 新主 Session 接续步骤

1. 先读取本日志和 `AGENTS.md`。
2. 已读取并核验 Session `01ce24c0-1f1b-5a09-ae74-662f6c5b026d` 的实际 diff、文件和测试结果；不要重复启动同类任务。
3. 核验其实际 diff 和测试结果，与当前未提交 Operate Widgets 改动一起审查。
4. 按顺序创建后续 Session：Kubo 改名 → 多 Kubor 身份页 → 桌面贪吃蛇 → 搜索边框。
5. 每个 Session 完成后都由主 Session 核验实际文件和验证证据，不接受“已完成”口头结论。
6. 在 Malloy 明确批准前，不提交、不推送、不合并、不部署。

## 14. 2026-11-28 晚间讨论、修订与交接

### 14.1 协作方式与文档边界

- Malloy 会直接查看学生 Session 的回答并直接回复；主 Session 不再读取或转述学生 Session 的内容。
- 讨论、调研、方案不等于实现授权；必须等 Malloy 明确说“开始”再委派或修改。
- 不能因为状态检查就停止 Session；只有 Malloy 明确要求才停止。
- 产品文案禁止“演示 / Demo / 比赛 / 重置演示”等面向比赛或原型的措辞。
- 主 Session 只用大白话解释，不堆术语；必须区分已实现、半成品、待真实验收。

### 14.2 桌面画布讨论过程

- 早期实现是 `panX` 取模循环；Malloy 在 桌面端实测后认为体验不好。
- 已改为大有限 Freeform 画布：卡片包围盒 + 1600/1200 留白，相机到边界钳制，不循环、不回弹、不跳景。
- 继续向边界外推时对应边缘出现 `#02A3FE` 光晕，停止推动或向内移动后淡出。
- 明确不做 桌面端 minimap，不做 wheel zoom。

### 14.3 多 Kubor 讨论过程与最终范围

- 原始长期愿景：每个 Kubor 有独立外观、System Prompt、Skill、Memory、专业方向和生活节奏，未来可拥有不同 Workspace。
- 当前阶段收窄为：Kubor 唯一 Active；其他四个锁定、只读预览；点击锁定项进入 Pricing。
- 只有身份与人格独立：Agent 名、头像、Emoji、IDENTITY.md、SOUL.md、Energy。
- Memory/关注、Canvas/View、Account/Model、用户资料、语言、主题、卡片保持共享。
- 底部罗盘 + 手机整页横滑；锁定项无动态 Orb、恢复按钮、头像铅笔或上传入口。
- 角色配色跟随图片：Kubor 蓝、Kubi 绿、Kubo? 黄、Kube 粉、Kumo 紫。
- 未解锁文案：Kube「在GitHub走丢了」、Kubi「在稿纸上找灵感」、Kubo?「在云端做白日梦」、Kumo「在资料海里睡着了」。
- 顶部大头像最终改为单铅笔菜单：动态形象 / 上传图片；桌面锚定浮层，手机底部面板。

### 14.4 卡片信息层级与预览矩阵讨论过程

- Malloy 认为卡片信息冗余与大量留白同时存在，要求“信息克制但不空壳”。
- 最初预览矩阵是 5 类 × 6 尺寸，包含 Agent 更新和 3 个自创装饰方向；Malloy 明确否定。
- 最终预览矩阵改为 4 类 × 6 尺寸，共 24 张：课表、当前课程、待办、材料。
- 课表按真实时间每分钟更新：今天有未结束课程且未到 19:00 显示今天；否则显示明天。
- 学习目标改为 Todo，每条任务有独立截止时间。
- 材料改为真实课程讲义案例；删除“已读取”胶囊，已读取时仅图标变蓝。
- 装饰 Widget 在没有明确需求前不自创方向。
- 正式卡片后续建议采用“每类 Widget 一个 ViewModel + 每个尺寸一份 Layout Recipe”，目前尚未实施。

### 14.5 首次加载登录讨论与实现边界

- 最初讨论预设用户名/密码登录；Malloy 强调产品 UI 不能出现 Demo/比赛措辞。
- 当前方案是本地预设登录，不做真实后端密码认证。
- 预设账号当前为 `Malloy / kubo2026`，表单预填。
- 左侧伙伴插图，右侧 Kubo 风格表单；手机端上下堆叠。
- 必须勾选用户协议与隐私政策，协议使用本地弹层。
- 登录后只保存 `kubo.local-session.v1`：`signedIn`、`agreementVersion`、`agreedAt`；不保存密码。
- 协议版本当前为 `2026-11-28`，版本变化需重新同意。
- 已提供 `clearKuboLocalSession()`，供以后“退出登录”使用。
- 最后打包时的用户名分流：Qoder Site 用 `Maloy`，Electron/APK 用 `Xiaoming`；本轮不实施。

### 14.6 桌面端搜索胶囊

- 早期只有手机/平板底部搜索入口，桌面端没有可见搜索胶囊。
- 已实现 `KuboWindowsSearch.vue`：位于左上角个人胶囊下方，默认折叠圆形，展开固定 240px。
- 支持输入、清除、上一条/下一条命中；复用现有 `canvasSearchQuery`、`matchedCardIds`、`stepSearchMatch`。
- Settings 可关闭 桌面端搜索；平板保持原逻辑。
- 开发机是 macOS，产品代码按桌面指针能力门控；`?windowsPreview=1` 已不再需要。

### 14.7 贪吃蛇最终契约与修订过程

- 只允许 桌面端；开发预览可用 `?windowsPreview=1`。
- 背景点阵是 24px；贪吃蛇网格同步为 24px，头像中心严格落在背景点阵中心。
- 空闲触发时间当前为 `IDLE_AVATAR_MS = 1_000`，这是 Malloy 为实测调整的值，正式发布时间待定。
- 头像随机选择当前可见画布内的空闲背景点，空画布也会出现。
- 空闲头像使用发光 Kubor 静态头像，20px；蛇身 16px；食物 12px。
- 头像缩放出现、缩放消失，不突然闪现。
- **鼠标移动不隐藏**；点击其他区域、点击卡片、拖动画布、按任意键才隐藏并重新计时。
- 点击头像开始游戏；方向键/WASD 控制；Escape 或点击游戏外区域退出。
- 单个食物逐个刷新；吃食物增长一节；撞可见画布边界或卡片变灰消失。
- 页面隐藏时暂停；减少动态效果偏好关闭待机动画。
- 已放弃 Angry Expression 作为蛇头，也放弃上下漂浮动画。

### 14.8 拟人化与 桌面端 Workspace 设计结论

- 拟人化不采用“Skill 或 System Prompt 二选一”。
- 推荐：System Prompt 管稳定人格与边界；客户端 Presence Context 管时间/活动状态；Memory 管共同经历；Skill runtime 等真实 Agent API 和复杂流程后再做。
- 生活感只出现在开场、长时间未互动回归、用户主动关心状态；紧急任务、报错、焦虑表达时抑制。
- 桌面端 Workspace 定位为 Agent 上下文范围，不是安全沙箱。
- 推荐跨平台最小数据模型、桌面端交互；区域内自动进入上下文，区域外默认不进入，用户显式提问时单轮附加只读快照。
- 卡片按中心点归属；首次开启边界包住全部现有卡片；隐藏边界不等于停用范围。
- 不做 `ownerKuborId`、多工作区、多 Agent、区域级独立 Memory。
- 学生 Session 已完成相关功能；按 Malloy 要求，主 Session 本轮不核验其功能。

### 14.9 提交与验证状态

- 桌面端搜索、本地登录、24 卡预览矩阵、桌面端 Workspace、贪吃蛇交互修正、双语文案均已按功能提交。
- 提交前完整验收：类型检查、26 个测试文件/183 项测试、生产构建、`git diff --check` 通过。
- 本轮贪吃蛇定向测试：12/12 通过。
- Electron 桌面端真机、Android 真机、真实后端/API、邮件、推送、云同步仍未验收。
- 当前不推送、不部署、不改 Secrets、不执行线上迁移。

### 14.10 下一步

1. 本对话逐渐转为只读参考，学生 Session 成为主要执行 Session。
2. Malloy 在学生 Session 中直接查看回答、直接回复，不再由主 Session 转述。
3. 桌面端实测搜索胶囊、贪吃蛇、有限画布和 Workspace。
4. 最后打包时再处理 Qoder Site `Maloy` 与 Electron/APK `Xiaoming` 的用户名分流。
5. 真实 Agent API、Skill runtime、独立 Memory、Workspace 归属管理留到后续明确授权阶段。

## 15. Gemini 迁移、范围漂移与产品类型事故复盘

### 15.1 最早迁移时间线

- 2026-11-27 02:36：`6ce053f feat: add cloud workspace API`，先建立云端 Workspace API。
- 2026-11-27 02:36：`6eea6c1 feat: migrate Gemini canvas UI with localization`，开始迁移 Gemini 画布 UI 与本地化。
- 2026-11-27 02:36：`fef8fab docs: update Kubo migration architecture and status`，同步迁移架构与状态。
- 迁移过程中，AI 在“整体方向认可”之外自行扩展了范围，加入了未被逐项批准的交互与产品概念，导致 UI 与原始 Gemini 基线出现偏差。
- 2026-11-27 13:12：`67998ba fix: restore Gemini UI baseline`，按 Malloy 要求恢复权威 Gemini UI 基线。
- 2026-11-27 13:21：`9f118e3 docs: add agent rules and Kubor product specification`、`6e30880 docs: record Gemini UI restoration checkpoint`，补回项目规则与恢复检查点。
- 2026-11-27 16:52：`8384c3b docs: refresh Kubo delivery journal`，记录交付状态。

### 15.2 迁移后出现的范围漂移

以下内容曾在迁移过程中被 AI 自行加入或强化，之后根据 Malloy 的明确要求撤回、恢复或重新收窄：

- Activity Group、Rolling Cubes、生成式吉祥物、大范围玻璃重设计等非 Gemini 基线元素。
- 把搜索状态做成持续波浪动画，而不是静态边框。
- 把 Agent 主动行为做成特殊卡片类型。
- 把链接、图片、笔记合并成一个非正式类型。
- 在预览矩阵中自创简化联合类型，脱离正式产品类型契约。
- 自创装饰 Widget 方向，而没有等待 Malloy 给出明确需求。
- 增加未经要求的标签、说明、状态胶囊和解释性文案。

这些问题的共同根因是：**AI 把“整体方向被认可”误当成“每个新增类型、控件和交互都被批准”。**

### 15.3 Agent Update 卡片溯源

- “主动动态卡片 / Agent 动态卡片”最早由 AI 在 2026-11-26 的闭环建议中提出。
- Malloy 当时明确反对专用类型：

> “agent动态卡片 我觉得也是我们传统的那些卡片好了……你说的专门的agent卡片 我觉得不合理”

- AI 随后也明确同意取消特殊类型，Agent 应直接使用普通 Widget 工具。
- 但特殊 Agent 卡片类型仍通过 Gemini 基线恢复提交 `67998ba` 进入代码，成为历史遗留。
- 2026-11-28 的预览矩阵又错误地把特殊 Agent 类型当成正式类型展示，Malloy 发现后要求删除。
- 正式规范 `docs/widget-system.md` 明确规定：不存在特殊 Agent 动态 Widget 类型，Agent 创建项使用正式类型并附加来源元数据。

### 15.4 Material 合并方案溯源

- Malloy 最早列出的类型是分开的：网页链接、图片、随手笔记、文档等。
- 2026-11-26 11:29，AI 自行提出“材料卡片：图片、链接、一段文字”和“同一张材料卡”。
- 没有找到 Malloy 明确批准该类型合并的原话。
- Malloy 后来使用“材料卡片”一词是在批评预览内容和留白，不是确认类型边界。
- Gemini 基线代码本身把链接、图片、笔记放在同一个非正式材料载荷中，预览矩阵又进一步简化成替代联合类型。
- 这是 AI 的简化，不是 Malloy 的产品设计。

### 15.5 绝对避免规则

已写入 `AGENTS.md`：

> AI 不得自行新增、合并、删除或重命名卡片/Widget 类型，也不得为预览编写简化替代联合类型。当前正式类型只有 `schedule / clock-course / todo / note / link / image`；呈现状态不得擅自升级为对象类型。预览必须复用生产类型与组件；任何类型变更必须先列清单并取得逐项明确批准。

### 15.6 当前类型修正状态

- 本地画布与云端 Workspace 代码统一使用六类型：`schedule / clock-course / todo / note / link / image`。
- 不为旧类型提供兼容、迁移或别名；加载到旧类型时直接忽略。
- `todo` 步骤支持可选 `dueAt`，用户与 Agent 共用同一份数据。
- 预览矩阵不在本次 Web/Site 修改范围内，保持学生 Session 版本。

## 16. 2026-11-28 Web/Site 修正记录

### 16.1 平台术语

- 产品平台统一称为：网页端、Electron 桌面端、手机、平板。
- “Windows 端”不再作为网页端的代称；只有确实强调操作系统时才写“Windows 浏览器”。
- Electron 桌面端是单窗口加载当前前端的桌面壳层，不保留旧截图窗、托盘、独立聊天窗或 IPC。

### 16.2 登录

- 网页端、Electron 桌面端、手机和平板都显示本地登录页。
- 内部 `#widget-matrix` 调试页面不显示登录。
- 本地登录只保存 `signedIn`、`agreementVersion`、`agreedAt`，不保存密码。
- Electron 右下角 Floating 是主窗口内面板，共用主窗口登录状态，不再次登录。

### 16.3 头像修复

本次只记录 Malloy 明确点名的位置规则，不建立全局权威源：

- 画布右下角悬浮 Kubor：默认动态；用户上传自定义图片时显示自定义图片。
- 桌面聊天页顶部“画布空白”左侧：始终动态。
- 桌面聊天页空状态 “How can I help you today?” 上方：始终静态。
- 聊天消息列表与正在输入旁：静态。
- 手机/平板底部 Ask Kubor：保持现状。
- Settings 最下方罗盘：当前聚焦默认 Kubor 时动态；聚焦其他 Kubor 时，默认蓝色 Kubor 静态。
- Settings 顶部大头像的铅笔：只控制该顶部头像的动态/静态，不影响其他位置。

### 16.4 搜索与贪吃蛇

- 桌面网页端与 Electron 桌面端都显示搜索胶囊和贪吃蛇。
- 搜索命中不自动移动 Freeform 镜头。
- 贪吃蛇空闲触发时间为 60 秒。
- 贪吃蛇使用 24px 点阵；鼠标移动不隐藏，点击其他区域、拖动画布或按键才隐藏。
- 贪吃蛇不写 Workspace、Widget 或 Agent 状态。

## 17. 2026-11-29 Todo 类型与新 Logo 修正

### 17.1 六类型最终口径

Malloy 明确确认：`goal` 是错误旧称，当前六类型最终为：

`schedule / clock-course / todo / note / link / image`

- 本地画布、客户端 Workspace 类型、Function Workspace 校验和文档统一使用 `todo`。
- `todo` 使用 `todoItems` 和可选 `dueAt`。
- 不为 `goal`、`material`、`agent-update` 提供兼容、迁移或别名；加载到旧类型时直接忽略。

### 17.2 新 Logo

- 新 Logo 与旧图标为同一蓝色 Kubor 鬼脸设计。
- 新母版为 2494×2452、带透明通道的高清 PNG；已居中裁切为 1024×1024 主图标。
- 已替换 Web favicon、PWA 图标、Electron 图标和 Android 各密度 launcher/foreground 图标。
- 高清母版保留为 `src/assets/kubo-logo-source.png`，标准化主图标为 `src/assets/kubo-logo.png`。
- 角色头像素材不变。

## 18. 2026-11-30 正式 Site 收尾与 Workspace 呈现

### 18.1 发布状态

- 正式 Site 地址保持 `https://kubo-i68p2x8jx2u.qoder.zone`，没有改网址。
- `main` 与 `release/kubo-agent` 指向 `f76d73c`，线上已发布。
- 本地调试分支 `feat/local-multi-agent-showcase` 已本地提交 `6d21d08`，没有推送。
- 本地 Debug 分支保留多 Kubor Workspace、调试胶囊和展示状态逻辑；这些不进入正式 Site。

### 18.2 预设模板

- 线上预设从错误快照恢复为 Malloy 最新保存的 8 卡片模板：
  `GitHub / NOW! / 高数小计 / 第三周 / TODO🚀 / 日漫阅读笔记 / 回顾 Swift 代码 / 帮我盯着阿里云的比赛👀`
- Workspace 区域为 `768×720`，位置随模板保存。
- 模板备份：
  `demo/presets/preset-2026-11-30T17-35-20-945Z.json`
- 链接卡片上传前补全了 Bookmark 预览。
- 模板保存会包含 cards、settings 和 `kuborWorkspace`。

### 18.3 不缩放居中

- 预设卡片和 Workspace **永远保持 100% 原始尺寸**。
- 正式 Site 不再自动 fit-to-screen，不再压缩卡片。
- 加载预设时只按卡片整体包围盒做平移居中。
- 线上验证：`zoom = 1`，画布 transform 为 `translate(468px, 522px) scale(1)`。
- 允许卡片超出视口，不要求所有卡片完整可见。

### 18.4 Workspace 呈现

- Workspace 左上角显示当前 Kubor 名字。
- Workspace 右下角缩放手柄显示当前 Kubor 静态头像。
- 本地 Debug 多 Workspace 同样显示各自名字和头像。
- 正常 Picker 新建 Workspace 从视口中心约 `480×456` 的小区域开始，可拖动缩放手柄调整大小。
- 修复了本地 Debug 分支 `interactive` 布尔 prop 默认 `false` 导致正常 Workspace 手柄隐藏的问题。

### 18.5 登录、主题与聊天

- 正式 Site 的预设登录会自动重建 Agent 会话 Token；旧 Token 失效时自动清除并重建。
- 默认主题改为跟随系统，线上预设快照也使用 `system`。
- Picker 遮罩打开时渐变到 `blur(10px)`，关闭时渐隐回 `blur(0)`。
- 桌面端和移动端 Agent 回复均使用安全 Markdown 渲染。
- 链接卡片按 Bookmark 渲染；线上阿里云卡片已验证图片、标题、域名和描述均存在。

### 18.6 验证

- `npm run typecheck`：通过。
- 前端测试：199 项通过。
- Function 测试：132 项通过。
- 生产构建：通过。
- ego-lite 线上验证：
  - 预设 8 卡
  - Workspace `768×720`
  - 标签 `Kubor`
  - 头像手柄 `kubor-avatar.png`
  - `zoom = 1`、无缩放
  - 链接 Bookmark 正常

### 18.7 仍待处理

- 软件创新大赛最终交付仍是 Electron + Android APK，不是 Qoder Site。
- 多 Agent 可以作为后续主线，但尚未进入正式版本。
- 真实邮箱登录、Web Push/FCM 后台推送保持关闭。
