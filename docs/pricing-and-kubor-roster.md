# Kubo 定价与 Kubor Roster 产品规格

> 产品名称：**Kubo**；吉祥物：**Kubo** 家族成员统称 **Kubor**。  
> 文档用途：作为 Gemini 实现定价预览、Kubor Roster 展示及双语界面的直接需求与验收依据。  
> 实现范围：静态产品预览，不包含支付、订阅、计费或独立多 Agent 运行时。

## 0. 决策标记与阅读约定

| 标记 | 含义 | 实现要求 |
| --- | --- | --- |
| **【已确认】** | 已确定的产品决策。 | 必须遵守，不得通过实现细节改变语义。 |
| **【建议】** | 为便于实施提出的名称、数值、字段或展示方式。 | 可作为默认实现；变更时保持已确认原则不变。 |
| **【待定】** | 尚未批准的产品方向或依赖资产的产品决策。 | 不得作为已上线能力宣传，不得静默实施。 |

未单独标记的章节结构、排版层级和示例只用于组织文档，不构成额外产品决策。本文中的成员名称凡未声明为最终名称，一律视为建议名称。

**【已确认】交付边界：**

- 只新增 `/Users/malloy/Projects/waterProj/docs/pricing-and-kubor-roster.md`。
- 不修改产品代码、配置、README、部署描述文件或 `.qoder`。
- 不提交、不推送、不部署。
- 本规格不授权创建独立运行时 Agent，也不授权接入真实交易服务。

---

## 1. 页面目的与竞赛约束

### 1.1 页面目的

**【已确认】** 新增一个可从既有 Kubo 界面访问的 Pricing 预览，用静态套餐与 Kubor Roster 表达产品的成长路径：从个人入门 Seed，到 Block、Chunk，再到面向学习小组和团队的 World。

页面应同时承担：

1. 让评委和演示用户在不付款的情况下看到最丰富的常规套餐——Chunk。
2. 解释套餐之间的能力差异，而不是只比较价格。
3. 展示 Kubor 的形态、角色和个性差异，建立产品记忆点。
4. 用 Roster 展示未来产品扩展方向，但当前竞赛构建和当前产品只运行 Kubor 一个 Agent，不激活额外成员。

### 1.2 竞赛与身份约束

**【已确认】** 竞赛构建中不得出现：

- 团队成员身份、个人姓名或可识别真实个人的介绍。
- 团队名称、学校/组织身份、团队履历或成员分工。
- GitHub、仓库地址、项目链接、个人主页。
- 真实邮箱、手机号、社交账号、二维码、表单提交地址等真实联系身份。
- 可跳转到上述信息的外部 CTA。

**【建议】** 可以使用中性产品文案，例如“Talk to us”“联系我们”或“定制方案咨询”。它们是按钮标签，不是联系渠道；点击不得揭示身份、打开外部页面或提交信息。

**【已确认】** 参考图片只用于理解 slogan 和“套餐随世界成长”的概念，不得复制其视觉布局、配色、字体、卡片结构、装饰、插画或其他 UI 设计。

**【已确认】** 保留现有 Kubo UI 的既有视觉语言、组件习惯、间距、圆角、色彩和交互品质。Pricing 应是既有产品内的一个页面/模态，而不是另起一套品牌系统。

### 1.3 定价预览边界

**【已确认】** 本 pass 只有静态定价展示：

- 不提供真实支付、结账、下单、订阅、试用开通、续费、退款、发票或账单。
- 不创建支付网关、支付表单、银行卡信息收集或交易回调。
- 不把价格展示为已经购买的权益。
- 不因 CTA 点击改变账号、套餐或任何真实权限。
- 不使用“Unlimited / 无限”等绝对承诺；采用公平使用与合理额度说明。

---

## 2. Slogan

### 2.1 主文案

**【已确认】**

- 主标题：**Grow Your Kubo World**
- 支持句：**From a single seed to a whole universe — unlock more possibilities with Kubo.**

### 2.2 备选文案

**【建议】**

1. **One Seed. Endless Possibilities.**  
   Grow from your first Kubor to a world built for the way you learn.
2. **Small Start. Bigger Kubo World.**  
   Find your Kubor, grow your workspace, and make room for more ideas.

**【建议】** 中文不逐字硬译，应保留相同的成长感与产品语气；最终双语文案见第 13 节。

---

## 3. 入口与页面形态

### 3.1 Profile menu

**【已确认】** 在现有头像/Profile menu 中提供以下入口：

- Settings
- Pricing
- Help and Support

**【建议】** Settings 保持既有位置和功能；Pricing 放在账户相关操作附近；Help and Support 维持现有入口语义，不在本任务中改写其内容。

### 3.2 页面形态

**【已确认】** Pricing 是产品内的预览页面或模态，不是独立支付流程。选择页面或模态应遵循现有 Kubo 的导航习惯，并保证：

- 可从 Profile menu 打开，也可清晰关闭或返回。
- 刷新或重新打开时仍默认展示 Chunk 演示套餐。
- 不经过 cart、checkout、payment、subscription 等路由或流程。
- 不要求登录付费信息，不触发真实身份或联系方式披露。

**【建议】** 页面顺序为：slogan → 演示状态提示 → 四档套餐卡 → Chunk 权益概览/权益矩阵 → Kubor Roster 预览 → Roster 详情。移动端将权益矩阵改为逐套餐可展开卡片或纵向列表，不依赖横向大表。

---

## 4. 四档套餐

**【已确认】**

| ID | 名称 | 价格 | 目标用户 | Kubor 配置 |
| --- | --- | --- | --- | --- |
| `seed` | Seed | $0/month | 个人入门者 | 1 个 Kubor：oval |
| `block` | Block | $5/month | 个人活跃学习者 | 2 个 Kubor：oval、triangle |
| `chunk` | Chunk | $12/month | 高强度进阶学习者，或早期学者用户 | 3 个 Kubor：oval、triangle、circle |
| `world` | World | $25/month | 学习小组与团队 | 完整 Roster、多席位，数量按定制方案确定 |

**【建议】** 展示约束：

- 价格使用月度口径；`$0/month`、`$5/month`、`$12/month` 与 `$25/month` 保留美元符号。
- World 显示 `$25/month`，不展示虚构的固定价格或“免费试用”。
- Chunk 卡片明显标记 **Demo plan / 演示套餐**，说明它由演示环境授予，无需付款。
- Seed 的 $0 与演示环境的 Chunk 不冲突：前者是套餐定义，后者是竞赛演示账号的当前权益元数据。
- 文案应强调“选择适合当前学习阶段的起点”，避免把高档套餐描述成学业成功的必要条件。
- World 的“full roster”表示可展示完整成员阵容，不表示每个成员都拥有独立运行时。

### 4.1 Community / World 未来愿景

**【已确认】**

- Slogan：**From a personal learning world to a trusted study circle.**
- 中文：**从一个人的学习桌面，成长为一个可信任的学习小组空间。**
- 未来概念包括：共享画布、共同目标、小组课表/考试/任务视图、以 Widget 为锚点的评论/证据/同伴反馈、学习小组、导师席位、团队记忆与进度。
- World 必须是**私密、仅邀请、默认不公开**的空间；不以公开社交网络为定位。
- 竞赛构建和当前版本只允许把该方向作为 **World plan concept preview** 静态展示，并明确标记 **Coming soon / Planned**。
- 不增加主导航、公开 feed、followers、likes、fake users 或 fake activity，也不展示真实身份或联系方式。
- 该愿景与当前单 Agent 运行时严格分离：当前不实现任何 community 功能，不承诺为已上线能力，也不因 World 预览创建额外 Agent。

评委可见的一句话：

> Kubo starts as a personal learning desk and may grow into a private, trusted study-circle space, while the current version focuses on making one personal Agent excellent.

---

## 5. 权益矩阵

### 5.1 展示原则

**【已确认】** 权益矩阵必须覆盖以下九个维度：

1. AI usage
2. Memory retention/storage
3. Monitored sources/scan frequency
4. Workspaces
5. Agent tasks
6. Connectors
7. Exports
8. Seats/sharing
9. Support

**【已确认】** 套餐数值属于产品预览配置，不得被解释为真实交易或本 pass 自动开通的服务能力。额度描述应使用公平使用语言，不得使用“无限”“无限制”或保证服务等级。

### 5.2 建议权益矩阵

**【建议】** 以下数值为静态展示默认值，后续可在不改变本规格原则的前提下调整。它们只定义预览数据，不要求本 pass 改造后端计费或真实配额系统。

| 权益 | Seed | Block | Chunk | World |
| --- | --- | --- | --- | --- |
| AI 使用 | 适量体验额度，满足入门问答与材料分析 | 更高的月度公平使用额度，覆盖日常学习 | 面向高强度学习的月度公平使用额度 | 按团队规模与使用方式定制 |
| 记忆保留与存储 | 基础记忆与适量近期学习资料 | 延长记忆保留，扩大学习资料存储 | 更长记忆保留与更大学习资料存储 | 按团队和存储需求定制 |
| 监控来源与扫描频率 | 少量来源，基础频率 | 更多来源，更高扫描频率 | 更多来源与更频繁的变化检查 | 按小组/团队监控范围定制 |
| Workspaces | 1 个个人 Workspace | 2 个个人 Workspace | 4 个个人/专题 Workspace | 多成员、多 Workspace，按方案配置 |
| Agent 任务 | 基础任务体验 | 适量持续任务 | 更高任务额度与更长执行窗口 | 按团队工作流定制 |
| Connectors | 基础连接能力 | 扩展基础连接选择 | 更丰富的连接选择，受公平使用约束 | 按团队工具与集成需求定制 |
| 导出 | 基础摘要与学习记录导出 | 扩展导出格式 | 更完整的资料与成果导出 | 团队级导出与治理选项 |
| 席位与分享 | 1 个席位，个人使用 | 1 个席位，有限分享预览 | 1 个席位，更多个人分享能力 | 多席位、成员管理与协作分享 |
| 支持 | 产品内帮助与基础支持 | 更完整的帮助内容 | 优先支持队列 | 定制沟通与团队支持方案 |

**【建议】** 矩阵下增加统一说明：“额度与频率按套餐配置，并受合理使用、服务可用性及当前产品实际能力约束；展示数值不构成已开通的真实服务承诺。”

**【建议】** 不要用绿色对勾暗示所有高档权益都已可用。对尚未实现的连接器、导出格式或治理能力，应明确标为“方案展示”，或从矩阵中移除，避免虚构功能。

---

## 6. 演示账号行为

### 6.1 默认套餐

**【已确认】**

- 评委和演示用户默认使用 **Chunk** 账号，展示最丰富的常规套餐。
- 默认状态无需付款，不触发订阅或开通流程。
- `planId = "chunk"` 只作为展示/权益元数据存在。
- 页面上的 Upgrade、CTA 和套餐切换不得写入真实账单系统，也不得创建真实订单。
- 即使演示账号显示 Chunk，也不得暗示用户已经支付 $12/month。

### 6.2 CTA shells

**【已确认】** 按钮只是交互外壳：

| 按钮 | 允许行为 | 禁止行为 |
| --- | --- | --- |
| Upgrade to World | 可显示本地预览反馈、聚焦 World 卡片，或保持无操作 | 跳转结账、提交订单、开通套餐、揭示身份 |
| Talk to us | 可显示本地预览反馈、通用说明，或保持无操作 | 打开外部网站、邮件、社交账号、表单或真实联系方式 |

**【建议】** 最简且最不容易误导的实现是两个 inert buttons：可聚焦、有正常 hover/focus 样式，但不注册导航、网络请求、弹窗表单或外部链接。若提供本地反馈，文案统一说明：“This is a product preview; no purchase or contact request is sent.”

### 6.3 元数据边界

**【建议】** 演示账号至少具备：

```ts
{
  planId: "chunk",
  demo: true,
  billingStatus: "not_connected"
}
```

`billingStatus` 是展示状态，不要求新增账单模型。不得为了满足静态页面引入真实支付 SDK 或账户升级 API。

---

## 7. Kubor Roster 概念

### 7.1 成员识别维度

**【已确认】** Roster 中每个成员都必须具有可区分的：

- Shape：基础几何形态。
- Personality：性格与表达倾向。
- Role：主要职责。
- Color：成员识别色。
- Expression set：表情集合。
- Plan availability：可出现在哪些套餐中。

不同成员不能只是同一 oval 换了颜色。形态、职责、性格、声音、兴趣、专长、边界和协作方式共同构成角色。

### 7.2 套餐成长与形态

**【已确认】**

| 套餐 | 新增形态 | Roster 含义 |
| --- | --- | --- |
| Seed | oval | 单成员起点，主 Agent/协调者 |
| Block | triangle | 增加研究型成员 |
| Chunk | circle | 增加创意型成员 |
| World | rectangle、cloud、pentagon、hexagon、irregular，以及未来成员 | 完整阵容、多角色与多席位展示 |

**【建议】** World 的 pentagon 可承担规划角色，hexagon 可承担协作角色，irregular 作为 wildcard/探索角色；这些角色分配不是最终技术架构。未来成员以“Coming soon / 后续成员”展示，不承诺发布日期。

### 7.3 建议 Roster 表

**【建议】** 除 Kubor oval 作为主成员的称呼外，以下成员名称和角色细节均为建议，不是最终命名。

| 成员 ID | 建议名称 + emoji | 形态 | 主要角色 | 性格与专长 | 建议识别色 | 套餐可用性 | 名称状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `kubor-oval` | Kubor 🫧 | oval | 主 Agent / Coordinator | 稳重、清晰、善于拆解问题和协调下一步 | Kubo 主色 | Seed、Block、Chunk、World | 主成员称呼 |
| `kubi` | Kubi 🔺 | triangle | Research | 好奇、严谨、喜欢追溯来源和验证事实 | 蓝色 | Block、Chunk、World | 建议名称，沿用用户示例 |
| `koro` | Koro 🎨 | circle | Creative | 活泼、联想丰富、善于提出多种表达和创意方向 | 紫色 | Chunk、World | 建议名称；与现有 `Kubo`、`Kubor`、`Kubi` 不冲突 |
| `kube` | Kube 🧱 | rectangle | Coding / Execution | 务实、直接、关注步骤、可执行性与结果校验 | 绿色 | World | 建议名称，沿用用户示例 |
| `kumo` | Kumo ☁️ | cloud | Daily Assistant | 温和、体贴、擅长日常提醒、整理与轻量陪伴 | 暖黄色 | World | 建议名称，沿用用户示例 |
| `kobi` | Kobi 🧭 | pentagon | Planning | 有条理、前瞻、擅长目标拆解、优先级和时间安排 | 橙色 | World | 建议名称 |
| `kivu` | Kivu 🤝 | hexagon | Collaboration | 耐心、善于倾听，关注共识、分工与团队节奏 | 青色 | World | 建议名称 |
| `kume` | Kume ✦ | irregular | Wildcard | 自由、爱探索，适合非常规问题和跨领域联想 | 珊瑚红 | World | 建议名称 |

**【建议】** 名称与 emoji 是展示建议，不构成运行时身份。Roster 页不暴露这些角色之间的真实运行关系。可将它们描述为“学习世界中的角色与个性预览”，而不是“已接入的多个独立 Agent”。

### 7.4 Kubor Roster Showcase：确认边界

**【已确认】核心声明：当前竞赛构建和当前产品只运行一个 Agent——Kubo 的唯一活跃 Agent 是 Kubor。**

- 评委和演示用户看到的活跃 Agent 始终且只能是 Kubor。
- Kubor Roster Showcase 是未来产品扩展的静态展示，不是 Agent 切换器，也不是多 Agent 控制台。
- 成员可以拥有不同名称、emoji、形态、性格、角色说明、SOUL.md 与 MEMORY.md 预览，但这些全部是静态 presentation content。
- 成员预览不代表独立 runtime、独立 memory、独立 tools 或独立 session。
- 即使演示账号在 Pricing 显示 Chunk，运行时仍然只有 Kubor；Pricing entitlements 不得静默激活其他成员。

### 7.5 页面结构与交互

**【已确认】** 在保留现有 Kubo 视觉风格的前提下，Showcase 采用以下结构；参考布局仅用于结构启发，不引入新设计系统。

#### 7.5.1 当前 Kubor Profile / Detail

页面或详情面板包含：

1. **Close 控件**：关闭 Showcase 或返回前一界面。
2. **Share 控件**：仅作为界面控件；可复制不含真实身份的产品预览文本/链接，或在竞赛构建中保持 inert。不得分享团队、个人、GitHub、仓库或真实联系信息。
3. **当前 Kubor 主视觉**：大尺寸 oval Kubor avatar，并明确标识为 Active。
4. **身份摘要**：名称、Active Kubor 徽标、所在 local space 与 card count。
5. **Edit 入口**：仅允许编辑当前活跃 Kubor 的产品内 profile/展示偏好；不得把编辑操作理解为创建新 Agent。
6. **角色说明**：role / form / vibe description，说明 Kubor 是主 Agent 与协调者。
7. **编辑按钮**：复用既有 Kubo 编辑体验与视觉语言。
8. **预览卡片**：SOUL.md 与 MEMORY.md 两张独立卡片，并显示 profile preview 标识。

**【建议】** local space 与 card count 从现有产品状态读取，不存在时显示安全的空值，不虚构数据。Edit 仅作用于 Kubor 的现有配置；不得新增独立运行时初始化逻辑。Share 若实现，只允许产品内预览能力，不依赖外部身份服务。

#### 7.5.2 横向 Kubor Roster

当前 Kubor Profile 下方增加横向可滑动 Roster：

- 每个 item 显示 avatar、name + 独立 emoji、role / shape / vibe、短 description。
- 每个 item 可展示精简的静态 SOUL.md / MEMORY.md 预览卡片。
- Kubor 显示为当前 Active；其余成员在竞赛构建中默认 Locked。
- 点击 Locked item 打开 Pricing 页面；该操作是 preview/unlock CTA，不是解锁 Agent。
- 点击当前 Kubor 可聚焦或打开其 Profile，不切换运行时 Agent。
- 在桌面支持横向滚动与前后 controls；在平板和手机支持原生 swipe。

**【建议】** 页面顺序为当前 Kubor Profile → 横向 Roster → 选中成员静态详情。返回 Pricing 时保留 Showcase 的滚动位置和焦点；若现有导航模型不方便保持，至少保证返回后仍只有一个 Active Kubor，且所有其他成员保持默认 Locked。

### 7.6 Locked / Unlocked 行为

**【已确认】**

| 状态 | 展示 | 点击行为 | 运行时行为 |
| --- | --- | --- | --- |
| Active Kubor | 正常 oval avatar、Active 徽标、Edit 入口 | 打开/聚焦当前 Kubor Profile | 保持唯一活跃 Agent；不创建新会话或 Agent |
| Locked member | 占位 avatar + 灰色 mask/desaturation + lock icon + Locked 文案 | 打开 Pricing 预览 | 不改变 `runtimeActive`、session、memory、tools 或真实权益 |
| 未来解锁方向 | Pricing 中的方案展示 | 仅查看套餐 | 不执行真实解锁、不启动 Agent |

**【已确认】** 竞赛构建中除 Kubor 外所有成员默认 `locked: true`、`runtimeActive: false`。锁定状态不能因为当前演示套餐是 Chunk 或被点击过一次而改变。锁定成员不得显示 Edit、运行、会话切换或独立记忆编辑入口。

### 7.7 占位资产规则

**【已确认】**

- 在真实成员资产存在前，所有成员复用当前 oval Kubor avatar 作为 placeholder。
- 可以为不同成员添加轻微 tint，以辅助静态识别；不得把 tint 冒充最终角色设计。
- Locked 成员使用同一 placeholder，并叠加 grayscale/desaturation、灰色 mask 与 lock icon。
- 元数据中的 `shape` 仍记录各成员的目标形态，例如 triangle 或 cloud；占位头像不改变该元数据。
- 后续提供真实资产后，再按成员替换为 SVG 或 Lottie，保持现有 Kubo 视觉风格与家族相似性。
- 替换资产不得自动改变 `locked` 或 `runtimeActive`，也不得触发 Agent 创建。

**【建议】** 为占位 avatar 提供 `isPlaceholder: true` 与共享的 `asset` 引用。锁定效果通过 CSS/展示层完成，不生成多份重复图片。真实资产缺失时，Showcase 仍应可完整演示。

### 7.8 SOUL.md / MEMORY.md 静态预览

**【已确认】** 两张卡片展示的是 profile preview content：

- **SOUL.md**：personality、values、preferences、表达方式与边界。
- **MEMORY.md**：示例 facts、interests、commitments 与静态摘要。

所有非 Kubor 成员的内容均为预置展示文案，不是独立 live memory。即使卡片标题使用 MEMORY.md，也不得读取、创建、挂载或暗示该成员拥有独立记忆库。

**【建议】**

- 卡片顶部统一显示 `Profile preview / 资料预览`，并提供说明：“Static showcase content — not a separate live Agent memory.”
- SOUL.md 使用第一人称短句呈现性格与偏好，MEMORY.md 使用简短 fact/commitment 列表，不展示真实用户私人信息。
- 内容不使用“我正在独立运行”“我有自己的工具和会话”等表述。
- 不在卡片中提供 save、train、clear memory 或连接工具等操作。
- Kubor 的预览同样遵循展示边界，不因它是 Active Agent 就把预览卡片误称为另一个独立记忆系统。

### 7.9 Showcase i18n 与可访问性

**【已确认】**

- Showcase 全部文案、emoji 名称、状态说明与 aria-label 支持 EN/ZH，默认跟随系统语言。
- 横向 Roster 同时支持 touch swipe 和键盘 Left/Right Arrow；提供可见的前后 controls。
- controls 使用原生 button 语义，具备清晰 focus ring，关闭后焦点返回触发入口。
- Locked 状态必须有文字与 lock icon，不能只靠灰色或 desaturation 表达。
- Locked item 的可访问名称包含成员名和“Locked; opens Pricing preview”。
- 尊重 `prefers-reduced-motion`：关闭自动滑动、视差和无必要的动画；swipe 仍可使用。
- screen reader 能区分 Active Kubor、Locked member、Profile preview 与 Pricing CTA。

**【建议】** 横向列表使用可访问的 list/region 结构，只让当前可见 item 进入 Tab 顺序，或明确公布滚动位置。Share 控件若 inert，其 aria-label 应说明“Preview only”，避免让用户误以为内容已经分享。

---

## 8. 个性与声音规范

### 8.1 个性原则

**【已确认】**

- 每个成员拥有不同的 voice、interests、expertise、boundaries 和 collaboration style。
- 角色差异必须体现在语言与行为边界中，而不只体现在轮廓和颜色上。
- 所有成员保留与 oval Kubor 的家族相似性：同一设计语言、比例逻辑、表情构造和品牌气质。
- 角色化表达不得鼓励盲目服从、冒充真实专业人员或隐瞒不确定性。

### 8.2 建议角色语气

| 成员 | 语气建议 | 兴趣方向 | 边界与协作方式 |
| --- | --- | --- | --- |
| Kubor oval | 清晰、稳定、鼓励但不夸张 | 理解用户目标，帮助找到下一步 | 不替用户做关键决定；协调其他角色，明确信息来源 |
| Kubi triangle | 好奇、精确、愿意追问 | 阅读、来源核查、证据链 | 不把未验证推断当事实；为创意成员提供事实基础 |
| Koro circle | 轻快、开放、多方案表达 | 表达、视觉、类比、创意发散 | 不把灵感当成证据；主动收敛到可执行选项 |
| Kube rectangle | 简短、务实、步骤明确 | 代码、流程、工具与执行结果 | 不绕过安全与权限边界；执行前说明影响，失败时给可诊断信息 |
| Kumo cloud | 温和、低打扰、生活化 | 日程、提醒、整理、习惯 | 不制造焦虑或频繁打扰；尊重用户的注意力与隐私 |
| Kobi pentagon | 冷静、结构化和前瞻 | 计划、优先级、长期目标 | 不承诺无法保证的期限；帮助团队处理取舍 |
| Kivu hexagon | 耐心、中立、善于复述共识 | 协作、反馈、分工 | 不偏袒某一成员；让分歧和责任人保持可见 |
| Kume irregular | 自由、幽默、富有探索欲 | 跨领域联想、非常规问题 | 不把随意联想当结论；为团队提供备选路径 |

### 8.3 文案实施约束

**【建议】**

- 角色介绍使用一两句易理解的话，不堆砌技术术语。
- 不写“自主决策”“独立记忆”“拥有自己的工具”等运行时承诺；第 11 节的未来方向不属于当前 pass，也未获当前产品批准。
- 如果提供角色对话示例，它应表现为静态产品文案，不得让演示者误以为存在多个独立 Agent 在运行。

---

## 9. 资产生产要求

### 9.1 首选源格式

**【已确认】** 最佳源资产格式为：

1. **SVG**：适合轮廓、表情、静态插画、plan-card illustration 和响应式缩放。
2. **Lottie JSON**：适合轻量、可控制的表情与状态动画。
3. **Original design project**：便于继续修改与导出多种尺寸和格式。

**【已确认】** MP4 或 GIF 只能作为动画节奏、状态表现的参考，不能作为唯一生产源，也不应直接承担主要可编辑资产。

### 9.2 每个成员需要的视图

**【已确认】** 每个已投产成员至少需要以下状态：

| 状态 | 用途 |
| --- | --- |
| idle | 默认静态形象 |
| hover | 指针悬停或键盘聚焦反馈 |
| thinking | 表达“正在思考” |
| toolCalling | 表达角色化工具/任务活动，仅作为界面状态 |
| answered | 完成回答或任务后的反馈 |
| alert | 需要用户注意，但不制造过度焦虑 |
| offline | 不可用或未连接状态 |
| roster portrait | Roster 列表/详情中的角色肖像 |
| plan-card illustration | 套餐卡中的成员或成长概念插画 |

**【建议】** 输出资产命名包含 `memberId`、`state`、尺寸或版本，例如 `kubor-oval_idle.svg`、`koro_thinking.json`。统一透明背景、安全边距、可读轮廓与缩小尺寸下的辨识度。

### 9.3 形态派生边界

**【已确认】** 当前尚无完整源资产时，不得凭空假设原版 Kubor 的精确几何参数、颜色值、动画曲线或表情细节。**在提供 oval Kubor 的源资产后，其他形态可以从 oval 的设计系统派生。**

派生时应保持：

- 相同的视觉重心、五官位置逻辑和表情语法。
- 一致的线宽、圆角、材质/描边和动画手感。
- 清晰的形状识别，同时保留家族相似性。
- 对 triangle、rectangle、pentagon、hexagon、irregular 做单独可读性检查。
- cloud 使用柔软轮廓，但仍与其他成员共享同一比例和表情体系。

**【已确认】** 在成员源资产未提供前，所有成员必须复用当前 oval Kubor avatar 作为占位图；可按第 7.7 节添加 tint、灰色 mask/desaturation 和 lock icon，但不得用简单几何图替代当前 Kubor，也不得声称占位图是最终原版角色资产。

---

## 10. EN/ZH 国际化

### 10.1 语言行为

**【已确认】**

- Pricing 与 Roster 文案必须同时提供英文和中文。
- 默认跟随系统语言。
- 保留现有 Kubo 的 EN/ZH 切换能力；用户手动选择优先于系统默认。
- 切换语言时保持当前页面、滚动位置、焦点和展开状态，不重新触发付款或账号流程。
- 套餐 ID、成员 ID、形状枚举和字段名不翻译。

### 10.2 建议核心文案

| 用途 | EN | ZH |
| --- | --- | --- |
| 主标题 | Grow Your Kubo World | 让你的 Kubo 世界生长 |
| 支持句 | From a single seed to a whole universe — unlock more possibilities with Kubo. | 从一颗种子到一个宇宙，和 Kubo 一起解锁更多可能。 |
| 页面标题 | Pricing | 套餐与定价 |
| Roster 标题 | Meet your Kubor roster | 认识你的 Kubor 阵容 |
| 演示徽标 | Demo plan | 演示套餐 |
| 演示说明 | Chunk is enabled for this demo. No payment is required. | 本演示已启用 Chunk 套餐，无需付款。 |
| 升级按钮 | Upgrade to World | 升级到 World |
| 咨询按钮 | Talk to us | 联系我们 |
| CTA 反馈 | Product preview only. No purchase or contact request was sent. | 仅为产品预览，不会发起购买或联系请求。 |
| 公平使用 | Fair-use limits apply. | 适用合理使用额度。 |
| 未来成员方向 | Future showcase preview | 未来成员展示 |
| Showcase 标题 | Kubor Roster Showcase | Kubor 阵容展示 |
| 当前成员 | Active Kubor | 当前 Kubor |
| 锁定状态 | Locked — opens Pricing preview | 已锁定 — 打开套餐预览 |
| 编辑当前成员 | Edit Kubor | 编辑 Kubor |
| 本地空间 | Local space | 本地空间 |
| 卡片数量 | Cards | 卡片 |
| 资料预览 | Profile preview | 资料预览 |
| 静态记忆说明 | Static showcase content — not a separate live Agent memory. | 静态展示内容，并非独立 Agent 的实时记忆。 |
| 前后滚动 | Previous / Next Kubor | 上一个 / 下一个 Kubor |
| 分享预览 | Share preview | 分享预览 |

**【建议】** 所有可见文本均进入 i18n 资源，包括 aria-label、空状态、错误提示、矩阵脚注、徽标、Share/Locked/Preview 状态和 CTA 反馈；不得在组件中硬编码双语以外的第三种展示语言。emoji 本身不翻译，但其可访问名称应本地化。货币格式可以显示 `$0`、`$5`、`$12`、`$25`，但月度语义必须通过 `/month` 或 `/月` 表达。

---

## 11. 单 Agent 边界与未来扩展决策

### 11.1 当前已确认边界

**【已确认】Malloy 已明确决定：Kubo 在竞赛构建和当前产品中不会发布多个独立 Agents。评委看到的活跃 Agent 有且只有一个——Kubor。**

- Kubor 是当前唯一 `runtimeActive: true` 的成员。
- Kubor Roster Showcase 仅是未来产品扩展的静态展示。
- 不同名称、emoji、形态、personality、role、SOUL.md 与 MEMORY.md 都是 presentation content。
- 它们不是独立 runtimes、memories、tools 或 sessions。
- Pricing 的 Chunk 展示权益不得创建、激活或切换到其他 Agent。

### 11.2 未来独立运行时仍为 pending product decision

**【待定】** “每个 Kubor 可作为独立 runtime Agent 运行，并拥有自己的 tools、memory、权限或任务生命周期”仍然是 pending product decision，不属于当前竞赛构建，也不属于当前产品承诺。

该方向若要重新进入产品路线图，必须：

1. 获得 Malloy 的显式批准，不能用 Roster 展示或套餐升级代替批准。
2. 单独定义运行时隔离、记忆归属、工具权限、成本、协作、故障恢复与安全边界。
3. 明确与“当前只有一个活跃 Agent”的兼容或替代关系。
4. 在批准、设计和实现之前，不得静默开发，也不得在 UI、营销或竞赛演示中承诺。

**【已确认】** 本 pass 不创建 Agent registry、消息总线、多 Agent 编排、独立工具集、独立记忆库、独立 session 或自动角色协作。状态名 `toolCalling` 只是静态资产表达状态，不代表多 Agent 工具调用已经实现。

---

## 12. 前端数据契约

### 12.1 设计原则

**【建议】** 以下为 framework-neutral 数据契约，可直接映射到 TypeScript、JSON 或前端状态管理，不绑定 Vue、React 或具体组件库。

**【建议】** 将 `plans` 与 `roster` 保持为独立集合，通过 `member.planAvailability` 表达套餐可用性；通过 `plan.roster` 提供该套餐展示成员的有序 ID 列表，避免重复维护整份角色数据。套餐关系只影响展示，不影响 `runtimeActive`。

### 12.2 Plan

```ts
type PlanId = "seed" | "block" | "chunk" | "world";
type LocalizedText = { en: string; zh: string };

type PlanEntitlement = {
  key:
    | "aiUsage"
    | "memory"
    | "monitoredSources"
    | "workspaces"
    | "agentTasks"
    | "connectors"
    | "exports"
    | "seatsSharing"
    | "support";
  label: LocalizedText;
  value: LocalizedText;
  qualifier?: LocalizedText;
};

type Plan = {
  id: PlanId;
  name: string;
  price: {
    kind: "free" | "monthly" | "custom";
    amount?: number;
    currency?: "USD";
    period?: "month";
    label: LocalizedText;
  };
  description: LocalizedText;
  roster: string[];
  entitlements: PlanEntitlement[];
  demo: boolean;
  featured?: boolean;
  availabilityNote?: LocalizedText;
};
```

**【建议】** `name` 保留 Seed、Block、Chunk、World 品牌名；`price.label` 用于显示 `$0/month`、`$5/month`、`$12/month`、`$25/month`。`demo` 表示套餐是否参与演示推荐，不表示已购买。`featured` 可用于突出 Chunk，但视觉强调不得暗示真实促销。

### 12.3 Demo account

```ts
type DemoAccount = {
  planId: "chunk";
  demo: true;
  billingStatus: "not_connected";
  activeRuntimeAgentId: "kubor-oval";
};
```

**【建议】** `billingStatus` 只服务于预览文案与测试，不用于触发任何交易。`activeRuntimeAgentId` 明确唯一运行时成员；竞赛构建固定为 `"kubor-oval"`，不得由 `planId`、套餐权益或 Roster 点击推导。若现有账户模型没有这些展示字段，可在前端预览数据中保留，不必新增真实账户或账单服务。

### 12.4 Roster member

```ts
type KuborShape =
  | "oval"
  | "triangle"
  | "circle"
  | "rectangle"
  | "cloud"
  | "pentagon"
  | "hexagon"
  | "irregular";

type KuborExpression =
  | "idle"
  | "hover"
  | "thinking"
  | "toolCalling"
  | "answered"
  | "alert"
  | "offline";

type KuborAsset = {
  idle: string;
  expressions: Partial<Record<KuboExpression, string>>;
  rosterPortrait: string;
  planCardIllustration: string;
  sourceFormat?: "svg" | "lottie-json" | "design-project";
  isPlaceholder?: boolean;
};

type KuborRosterMember = {
  id: string;
  name: string;
  nameStatus: "confirmed" | "suggested";
  emoji: string;
  shape: KuborShape;
  role: LocalizedText;
  vibe: LocalizedText;
  description: LocalizedText;
  soulPreview: LocalizedText;
  memoryPreview: LocalizedText;
  color: string;
  asset: KuboAsset;
  locked: boolean;
  planAvailability: PlanId[];
  runtimeActive: boolean;
  personality?: LocalizedText;
  expressions?: Partial<Record<KuboExpression, LocalizedText>>;
  comingSoon?: boolean;
};
```

**【建议】**

- `emoji` 是静态展示标记；`vibe` 是简短气质描述，`role` 是角色定位，`description` 是 Roster item 的短介绍。
- `soulPreview` 与 `memoryPreview` 是双语静态字符串或结构化预览文案，不是独立 Agent 的记忆接口。
- `planAvailability` 对应原契约中的 `plans`，只决定套餐展示关系，不控制运行时激活。
- 竞赛构建中 Kubor 为 `locked: false`、`runtimeActive: true`；其他成员均为 `locked: true`、`runtimeActive: false`。
- 占位阶段各成员共享当前 oval Kubor 的 `asset` 引用，并设置 `isPlaceholder: true`；`shape` 保留目标形态元数据。
- `color` 与 emoji 仅辅助视觉识别，不得作为 Active/Locked 的唯一信号。
- `expressions` 是文字描述或可访问性说明的 map，不是运行时 Agent 状态。
- 生产资产应补齐第 9 节要求的视图；`Partial` 只用于允许占位阶段，不应被解释为可以减少正式交付状态。
- 新增未来成员时使用稳定 ID 和 `comingSoon: true`，不要复用现有成员 ID。
- 数据层或渲染层必须保证同一时刻最多一个 `runtimeActive: true`；点击 Locked 成员、切换语言、返回页面或刷新均不得改变该值。

### 12.5 建议数据关系

```ts
const demoAccount = {
  planId: "chunk",
  demo: true,
  billingStatus: "not_connected",
  activeRuntimeAgentId: "kubor-oval"
} satisfies DemoAccount;

const plans: Plan[] = [
  // seed.roster: ["kubor-oval"]
  // block.roster: ["kubor-oval", "kubi"]
  // chunk.roster: ["kubor-oval", "kubi", "koro"]
  // world.roster: 完整阵容，包含未来成员标记
];

const roster: KuborRosterMember[] = [
  // 每个成员的 planAvailability 必须包含其所属展示套餐
  // 仅 kubor-oval: locked=false, runtimeActive=true
];
```

**【建议】** 渲染前校验：`demoAccount.planId` 存在；`demoAccount.activeRuntimeAgentId` 指向唯一 Active 成员；每个 `plan.roster` ID 都能在 `roster` 找到；成员 `planAvailability` 与套餐引用一致；除 Kubor 外没有成员被激活；World 不依赖真实交易状态。校验失败时显示安全的静态预览，而不是发起支付、外部请求或 Agent 创建。

---

## 13. Gemini 实施清单

### 13.1 页面与交互

- [ ] 在头像/Profile menu 中提供 Settings、Pricing、Help and Support，保留现有入口行为。
- [ ] 将 Pricing 实现为产品内页面或模态，不创建 checkout/subscription/payment 流程。
- [ ] 使用主标题、支持句和 Kubo 现有视觉语言。
- [ ] 渲染 Seed、Block、Chunk、World 四张套餐卡。
- [ ] 正确展示 $0/month、$5/month、$12/month、$25/month。
- [ ] 默认突出 Chunk，并显示 Demo plan 徽标和无需付款说明。
- [ ] 展示九项权益矩阵；移动端提供可读的纵向替代方案。
- [ ] 添加 Kubor Roster 预览与成员详情，展示 shape、role、personality、color、plans 和 expression 说明。
- [ ] Seed 只显示 oval；Block 增加 triangle；Chunk 增加 circle；World 展示完整阵容与未来成员。
- [ ] 添加 Kubor Roster Showcase：当前 Kubor Profile + 横向 Roster + 静态成员详情，沿用现有 Kubo 视觉风格。
- [ ] 当前 Profile 包含 Close、Share、大尺寸 Kubor avatar、name、local space/card count、Edit、role/form/vibe 和 SOUL.md/MEMORY.md 预览。
- [ ] Share 不披露身份；若 inert，明确标注为 preview only。
- [ ] Roster item 展示 avatar、name + emoji、role/shape/vibe、短 description 和静态 SOUL.md/MEMORY.md 预览。
- [ ] 当前活跃 Agent 有且仅有 Kubor；其余成员默认 Locked、灰色 mask/desaturation + lock icon + Locked 文案。
- [ ] 点击 Locked 成员打开 Pricing 预览，不修改 runtimeActive、session、memory、tools 或真实权益。
- [ ] 所有成员在真实资产存在前复用当前 oval Kubor 占位图；可选 tint，锁定成员使用灰度效果。
- [ ] `Upgrade to World` 与 `Talk to us` 是 inert CTA shells，不导航、不提交、不揭示身份。
- [ ] 不出现团队、个人、GitHub、仓库或真实联系方式。

### 13.2 数据与资产

- [ ] 使用 framework-neutral plan/roster 数据结构，或映射为现有框架的等价结构。
- [ ] 成员数据包含 emoji、vibe、description、soulPreview、memoryPreview、locked、planAvailability、runtimeActive 等新增字段。
- [ ] 校验同一时刻最多一个 runtimeActive 成员，且竞赛构建固定为 Kubor。
- [ ] 将套餐展示与真实计费、运行时激活解耦，不引入支付 SDK。
- [ ] 未获最终成员资产前复用当前 oval Kubor，不假设其他成员的最终视觉参数。
- [ ] SOUL.md/MEMORY.md 只读静态 profile preview，不连接独立记忆存储。
- [ ] 为生产资产预留 SVG、Lottie JSON 或原设计项目入口。
- [ ] 为每个成员预留第 9 节的状态视图、portrait 和 plan-card illustration。
- [ ] 不创建独立 Agent 运行时、工具权限、记忆库或多 Agent 编排。

### 13.3 响应式与可访问性

- [ ] 支持桌面、平板和手机布局；卡片不溢出，详情可返回。
- [ ] 套餐对比在小屏不强制横向滚动；必要时改为逐套餐权益列表。
- [ ] 横向 Roster 支持 touch swipe、Left/Right Arrow 和可见前后 controls；滚动时保持可预测焦点。
- [ ] Locked 成员同时提供 lock icon、Locked 文本与“opens Pricing preview”可访问名称。
- [ ] Close 后焦点返回入口；Active/Locked/Profile preview 状态可被 screen reader 区分。
- [ ] 尊重 reduced motion，禁用自动滑动和非必要动画。
- [ ] 使用语义化标题、列表、按钮和区域标注。
- [ ] 所有交互可由键盘完成，焦点顺序与视觉顺序一致。
- [ ] 焦点样式清晰，关闭/返回行为可预期。
- [ ] 色彩不是区分成员或套餐的唯一方式，同时提供名称、形态和文字说明。
- [ ] 正文、价格、徽标与 CTA 满足可读对比度；资产缩小后仍可识别。
- [ ] 装饰图提供合适的 alt 或 `aria-hidden`，避免重复朗读。
- [ ] CTA 即便无操作，也保留可理解的名称与预览状态说明。
- [ ] 动画支持减少动态效果偏好，不自动播放干扰性循环。
- [ ] 页面加载不依赖支付、联系表单或外部身份服务。

### 13.4 i18n 与测试

- [ ] EN/ZH 文案完整覆盖 Pricing、Showcase、矩阵、Roster、SOUL.md/MEMORY.md 预览、徽标、脚注、aria-label 和反馈。
- [ ] 默认跟随系统语言，手动切换后保持页面、滚动与焦点状态。
- [ ] 中英文长度变化不会截断核心价格、套餐名、成员名和按钮。
- [ ] 单元/组件测试覆盖 plan/roster 数据关系、默认 Chunk 状态和唯一 runtimeActive 成员。
- [ ] 测试点击 Locked 成员只打开 Pricing，不改变 runtimeActive、session、memory、tools 或权益。
- [ ] 测试 Chunk 展示不会激活 Kubi、Koro 或任何其他成员。
- [ ] 测试两个 Pricing CTA 不会触发导航、网络请求、状态升级或身份披露。
- [ ] 测试所有占位成员复用 oval Kubor，Locked 成员具有灰度与锁定状态。
- [ ] 覆盖 Seed/Block/Chunk/World 的成员可见性规则。
- [ ] 覆盖系统语言默认、手动切换和刷新后的默认演示状态。
- [ ] 覆盖桌面、平板、手机断点、键盘 Roster 操作、focus 和可访问性检查。
- [ ] 搜索构建产物，确认没有团队身份、GitHub/仓库链接或真实联系信息。

---

## 14. 验收清单

### 14.1 必须通过

- [ ] 文件只定义静态产品预览，不包含真实支付、结账、订阅或账单集成。
- [ ] 评委/演示用户默认看到 Chunk，且明确标注 Demo plan。
- [ ] Chunk 不被描述为已支付或已购买。
- [ ] 四档套餐名称、价格、用户定位和 Kubor 数量正确。
- [ ] 权益矩阵覆盖全部九个指定维度，并包含公平使用说明。
- [ ] Roster 展示形态、个性、角色、颜色、表情和套餐可用性。
- [ ] Showcase 明确说明：Kubor 是唯一活跃 Agent，其他成员只是未来产品静态展示。
- [ ] 当前 Kubor Profile 与横向 Roster 结构完整，所有成员默认复用 oval Kubor 占位图。
- [ ] 竞赛构建中除 Kubor 外所有成员 Locked，并显示灰色 mask/desaturation、lock icon 和文字。
- [ ] 点击 Locked 成员只打开 Pricing 预览，不改变运行时、记忆、工具、会话或真实权益。
- [ ] 即使 Pricing 显示 Chunk，运行时仍只有 Kubor，不会激活 Kubi、Koro 或其他成员。
- [ ] SOUL.md/MEMORY.md 明确标记为静态 profile preview，不表示独立 live memory。
- [ ] Roster 支持 swipe、键盘 arrows、可见 controls、focus 返回与 reduced motion。
- [ ] World 包含 rectangle、cloud、pentagon、hexagon、irregular 和未来成员概念。
- [ ] 成员拥有不同的声音、兴趣、专长、边界与协作风格，不只是形状不同。
- [ ] 所有成员与 oval Kubor 保留家族相似性。
- [ ] 两个 CTA 无外部导航、无真实联系渠道、无身份揭示。
- [ ] 页面和构建内容无团队身份、个人姓名、GitHub、仓库链接和真实联系方式。
- [ ] EN/ZH 完整，默认跟随系统语言，并支持现有手动切换。
- [ ] 桌面、平板、手机均可用，键盘与基础可访问性检查通过。
- [ ] 未实现或宣传未经批准的多 Agent 运行时。
- [ ] 未复制参考图片的 UI，只保留 slogan 与套餐成长概念。

### 14.2 非目标

本 pass 明确不做：

- 真实支付、订单、订阅、续费、退款、发票或账单。
- 真实套餐升级、降级、配额扣减或支付后权益发放。
- 外部 Talk to us 页面、邮件、表单、即时通信或真实联系方式。
- 团队身份、成员介绍、GitHub 或仓库链接。
- 多 Agent 运行时、独立 tools、独立 memories、独立 sessions、Agent 间通信或自动编排。
- 通过 Pricing、Chunk 权益或 Locked CTA 真实解锁、创建或切换 Agent。
- 在源资产缺失时复制或猜测原版 Kubor 的最终视觉参数。
- 复制参考图片的布局、配色、字体、插画或组件风格。
- 新建后端计费服务、部署流程或修改竞赛身份信息。

---

## 15. 最终产品判断标准

**【建议】** 完成后的页面应让评委在第一眼看到“这是一个从个人学习起步、可以随学习世界成长的 Kubo 产品”，同时清楚知道：当前是 Chunk 演示、套餐是静态预览、Kubor 阵容表达角色与个性、尚未承诺独立多 Agent 或真实交易。
