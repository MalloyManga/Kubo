# Kubo 产品方向与类型契约

更新时间：2026-11-28

## 1. 原始长期愿景

原始设计来源：`/Users/malloy/Downloads/Kubo_Kubor_Design.md`。

Kubo 的长期方向不是普通聊天工具，而是由多个具有持续存在感的 Kubor 组成的个人学习空间：

- 每个 Kubor 拥有独立外观、System Prompt、专属 Skill、专业方向、Memory 和生活节奏。
- Kubor 可以通过共同经历成长，并逐渐具备不同专业能力。
- 未来 Workspace 可通过 `ownerKuborId` 归属不同 Kubor，也允许无归属的自由工作区。
- 当前阶段只运行一个 Agent，不做 Sub Agent、Agent 间通信、任务委派或多 Session 同步。

以上属于长期想象，不是当前实现授权。

## 2. 当前阶段范围

当前只做：

- 一个真正激活的 Agent：Kubor。
- 多 Kubor 的锁定、只读展示与身份/人格预设。
- 身份与人格独立：Agent 名、头像、Emoji、`IDENTITY.md`、`SOUL.md`、Energy。
- Memory/关注、Canvas/View、Account/Model、用户资料、语言、主题、卡片保持共享。
- 本地预设登录，不做真实密码认证。
- Windows 搜索、Windows Workspace 上下文范围、桌面贪吃蛇等明确的平台功能。

当前不做：

- 多 Agent runtime。
- 独立 Memory/Skill runtime。
- `ownerKuborId` 或多工作区管理。
- 真实支付、订阅、账单。
- 真实后端登录、邮件、推送、云同步验收。

## 3. 卡片/Widget 类型契约

### 3.1 当前六类型基线

当前代码正在收敛到以下六个正式类型：

```ts
type CanvasCardType =
  | 'schedule'
  | 'clock-course'
  | 'goal'
  | 'note'
  | 'link'
  | 'image'
```

说明：

- `schedule`：课表。
- `clock-course`：时间与当前课程。
- `goal`：学习目标/待办集合。
- `note`：随手笔记。
- `link`：网页链接。
- `image`：图片材料。

文档材料、装饰类型等后续正式类型必须由 Malloy 逐项确认，AI 不得自行合并、删除或新增。

### 3.2 绝对禁止的类型简化

- 禁止把链接、图片、文档、笔记合并成一个 `material` 类型。
- 禁止新增特殊 `agent-update` 类型。
- 禁止把呈现状态升级为对象类型。
- 禁止为预览编写 `PreviewCardType` 等简化替代联合类型。
- 禁止让预览组件脱离生产类型和组件，自行创造产品 taxonomy。
- 任何类型变更必须先列清单，说明新增、合并、删除和迁移影响，再取得 Malloy 逐项明确批准。

### 3.3 已确认的事故来源

- `agent-update` 最早由 AI 提议，Malloy 明确反对；它通过 Gemini 基线恢复提交 `67998ba` 成为历史遗留。
- `material.kind: 'link' | 'image' | 'note'` 来自 Gemini 基线，不是 Malloy 的产品决策。
- 预览矩阵曾错误地把正式类型简化为四类型联合，导致链接、图片、文档被合并。
- 正式规范 `docs/widget-system.md` 已明确：不存在特殊 Agent 动态类型，Agent 创建项使用正式类型并附加来源元数据。

## 4. UI 与交互契约

### 4.1 Gemini 基线

- Gemini UI 源码仓库是唯一权威 UI 基线。
- 只做精确保留或精确恢复，不得自行优化、现代化或重新设计。
- 不得重新引入已撤回的 Activity Group、Rolling Cubes、生成式吉祥物、大范围玻璃重设计等元素。

### 4.2 画布

- 桌面使用大有限 Freeform 画布，不循环、不反弹、不跳景。
- 卡片包围盒加大留白决定相机边界；越界时对应边缘出现 `#02A3FE` 光晕。
- Windows 不做 minimap，不做 wheel zoom。
- 平板横屏 12 列、竖屏 6 列；手机 4 列。
- 卡片不能重叠；新卡片自动寻找空位。
- 拖拽时被拖卡片跟手，其他卡片平滑避让；松手吸附，不允许瞬移。

### 4.3 Operate Widgets

- 点击手机/平板 `+` 直接进入操作模式。
- 类型选择为纵向浮层。
- 创建、移动、缩放、删除在同一状态连续完成。
- 无修改时退出按钮是 `×`；有修改后变为保存图标。
- 不再显示“完成”。

### 4.4 搜索与贪吃蛇

- 搜索命中使用静态灰框，当前命中使用静态蓝框。
- 波浪只用于 Agent 操作/处理状态，并通过波高渐入渐出。
- Windows 搜索位于左上角个人胶囊下方，固定 240px，可在设置中隐藏。
- 贪吃蛇只在 Windows 桌面出现，使用 24px 背景点阵。
- 空闲头像为发光蓝色圆点；鼠标移动不隐藏，点击其他区域、拖动画布或按键才隐藏。
- 游戏不写 Workspace、卡片或 Agent 状态。

### 4.5 Kubor Roster

- Kubor 蓝色椭圆，日常。
- Kubi 绿色三角形，文案。
- Kubo? 黄色圆形，创意。
- Kube 粉色矩形，Coding。
- Kumo 紫色云朵，Research。
- 只有 Kubor 激活；其他锁定、只读，点击进入 Pricing。
- 锁定项无动态 Orb、恢复按钮、头像铅笔或上传入口。
- 角色配色跟随图片颜色。

### 4.6 登录与文案

- 首次加载显示本地预设登录页。
- 预设账号当前为 `Malloy / kubo2026`。
- 必须同意用户协议与隐私政策。
- 只保存登录标记、协议版本和同意时间，不保存密码。
- 产品 UI 禁止“演示 / Demo / 比赛 / 重置演示”等措辞。
- 信息可以克制，但不能留下大量无意义留白。
