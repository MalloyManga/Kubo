import kuborAvatar from '../assets/kubor-avatar.png'
import kubiAvatar from '../assets/agents/kubi-triangle.png'
import kuboCircleAvatar from '../assets/agents/kubo-circle.png'
import kubeAvatar from '../assets/agents/kube-rectangle.png'
import kumoAvatar from '../assets/agents/kumo-cloud.png'
import seedImage from '../assets/pricing/seed.png'
import blockImage from '../assets/pricing/block.png'
import chunkImage from '../assets/pricing/chunk.png'
import worldImage from '../assets/pricing/world.png'

export type PromoLocale = 'zh' | 'en'
export type PromoPlatformId = 'windows' | 'android'
export type PromoKuborShape = 'oval' | 'triangle' | 'circle' | 'rectangle' | 'cloud'
export type PromoFeatureId = 'agent' | 'canvas' | 'memory' | 'sources'
export type PromoPlanId = 'seed' | 'block' | 'chunk' | 'world'
export type PromoStageMode = 'workspace' | 'companion'

export interface LocalizedPair {
  zh: string
  en: string
}

export interface PromoFeatureItem {
  id: PromoFeatureId
  index: string
  title: LocalizedPair
  description: LocalizedPair
  detail: LocalizedPair
}

export interface PromoKuborProfile {
  id: 'kubor' | 'kubi' | 'kubo-circle' | 'kube' | 'kumo'
  name: string
  shape: PromoKuborShape
  shapeLabel: LocalizedPair
  color: string
  avatar: string
  role: LocalizedPair
  tagline: LocalizedPair
  trait: LocalizedPair
  samplePrompt: LocalizedPair
  sampleLine: LocalizedPair
}

export interface PromoPricingPlan {
  id: PromoPlanId
  name: string
  price: string
  tagline: LocalizedPair
  image: string
  featured?: boolean
  features: readonly LocalizedPair[]
}

export interface PromoPlatformShowcase {
  id: PromoPlatformId
  name: LocalizedPair
  tagline: LocalizedPair
  buttonLabel: LocalizedPair
  highlights: readonly LocalizedPair[]
}

export interface PromoCopy {
  nav: readonly { href: string; label: string }[]
  headerCta: string
  heroSlogan: string
  heroSubtitle: string
  heroPrimary: string
  heroSecondary: string
  stageTabs: readonly { id: PromoStageMode; label: string }[]
  stageSpaceLabel: string
  stageScheduleTitle: string
  stageScheduleNow: string
  stageScheduleNext: string
  stageFocusTitle: string
  stageFocusItemA: string
  stageFocusItemB: string
  stageNoteTitle: string
  stageNoteBody: string
  stageAgentHeader: string
  stageAgentSpaceLine: string
  stageAgentPrompt: string
  stageAgentReply: string
  stageAgentMemoryNote: string
  workstationEyebrow: string
  workstationTitle: string
  workstationSubtitle: string
  clientsHeading: string
  kuborsEyebrow: string
  kuborsTitle: string
  kuborsSubtitle: string
  bannerCaption: string
  bannerFallbackTitle: string
  pricingEyebrow: string
  pricingTitle: string
  pricingSubtitle: string
  pricingPopular: string
  pricingPerMonth: string
  pricingSelected: string
  pricingChoose: string
  pricingNotice: string
  downloadEyebrow: string
  downloadTitle: string
  downloadSubtitle: string
  footerTagline: string
}

export const PROMO_SLOGAN = 'Kubo your world'

export const PROMO_BANNER_SRC = '/assets/aistudio/qingmo-20261128-191210-dEYa09_48429d6d.png'

export const PROMO_FEATURES: readonly PromoFeatureItem[] = [
  {
    id: 'sources',
    index: '01',
    title: {
      zh: '把精力集中到同一处',
      en: 'One Space for Your Full Focus'
    },
    description: {
      zh: '不再在日历、清单、笔记与聊天气泡之间来回切换，把所有重要的节奏与灵感收拢在同一视野里。',
      en: 'Stop scattering your attention across separate calendars, notes, and chat tabs—bring every thread into one calm view.'
    },
    detail: {
      zh: '一眼看清当下安排、手中思考与下一步行动，让注意力真正留给重要之事。',
      en: 'See what matters now alongside your ongoing notes and next steps, without context switching.'
    }
  },
  {
    id: 'canvas',
    index: '02',
    title: {
      zh: '随你心意生长的自由工作站',
      en: 'A Personalized Workstation Built Around You'
    },
    description: {
      zh: '没有固定死板的模板框架，工作区的位置、比重与秩序完全由你决定，按你习惯的方式自由铺展。',
      en: 'Free from rigid templates—arrange scale, placement, and priority the way your mind naturally works.'
    },
    detail: {
      zh: '从轻巧的日常计划到复杂的专题梳理，你的空间会随着你的节奏一起演进。',
      en: 'From a quiet daily routine to deep project study, your space grows naturally with your pace.'
    }
  },
  {
    id: 'agent',
    index: '03',
    title: {
      zh: '住进工作站里的 Personal Agent',
      en: 'A Personal Agent Inside Your Workspace'
    },
    description: {
      zh: '它不只是被动等待提问的对话框，而是与你的日程、笔记与想法同处一室的伙伴，在身边顺手帮你推进一步。',
      en: 'Not a disconnected chatbot in another tab—a personal companion sharing your canvas and helping move work forward.'
    },
    detail: {
      zh: '理解你眼前的完整上下文，让拆解任务、整理思路与日常提醒自然发生。',
      en: 'Grounded in everything on your workspace so planning, synthesis, and reminders feel effortless.'
    }
  },
  {
    id: 'memory',
    index: '04',
    title: {
      zh: '有性格，也记得住你的习惯',
      en: 'Distinct Personality & Lasting Memory'
    },
    description: {
      zh: '每位 Kubor 都有鲜明的表达风格与专注方向，同时沉淀你的长期目标与偏好，越用越默契。',
      en: 'Each companion carries a distinct voice while remembering your goals, style, and ongoing context over time.'
    },
    detail: {
      zh: '随时按当下需要切换不同伙伴，或微调它的性格设定，打造真正契合你的数字搭档。',
      en: 'Switch companions by mood or task and shape how they collaborate with you.'
    }
  }
] as const

export const PROMO_KUBORS: readonly PromoKuborProfile[] = [
  {
    id: 'kubor',
    name: 'Kubor',
    shape: 'oval',
    shapeLabel: { zh: '椭圆核心', en: 'Oval Core' },
    color: '#02A3FE',
    avatar: kuborAvatar,
    role: { zh: '日常节奏陪伴', en: 'Daily Rhythm' },
    tagline: {
      zh: '住在工作站里的核心伙伴，陪你理顺每日安排、目标与当下步调。',
      en: 'Your steady companion at the heart of the workstation, keeping daily rhythm clear.'
    },
    trait: { zh: '温暖 · 踏实 · 留白感', en: 'Warm · Grounded · Calm' },
    samplePrompt: { zh: '帮我把今天的安排和重点理顺', en: 'Help align today’s rhythm and focus' },
    sampleLine: {
      zh: '「下午时间已经给你留出整块空档，我把最重要的两件事放到了视线正中。」',
      en: '“I kept your afternoon block clear and placed your top two priorities right at center stage.”'
    }
  },
  {
    id: 'kubi',
    name: 'Kubi',
    shape: 'triangle',
    shapeLabel: { zh: '绿色三角', en: 'Green Triangle' },
    color: '#22A06B',
    avatar: kubiAvatar,
    role: { zh: '表达与写作搭档', en: 'Writing Partner' },
    tagline: {
      zh: '像别在草稿纸边的书签，把零散思考理成清楚、像你自己的表达。',
      en: 'Like a bookmark on draft paper, shaping scattered thoughts into clear prose that sounds like you.'
    },
    trait: { zh: '敏锐 · 温柔 · 讲节奏', en: 'Attentive · Gentle · Rhythmic' },
    samplePrompt: { zh: '把这几段随想顺成清晰的开头', en: 'Shape these rough thoughts into a clear opening' },
    sampleLine: {
      zh: '「核心画面已经很鲜明了，我们把过渡收短一点，整段会更有力量。」',
      en: '“Your core image already shines—tightening the transition will let the opening land cleanly.”'
    }
  },
  {
    id: 'kubo-circle',
    name: 'Kubo?',
    shape: 'circle',
    shapeLabel: { zh: '黄色圆形', en: 'Yellow Circle' },
    color: '#EAB308',
    avatar: kuboCircleAvatar,
    role: { zh: '灵感与创意玩伴', en: 'Creative Playmate' },
    tagline: {
      zh: '工作站里亮着的小夜灯，总能从意想不到的角度帮你打开思路。',
      en: 'A small light on your workspace that sparks unexpected directions when you feel stuck.'
    },
    trait: { zh: '好奇 · 跳脱 · 爱发散', en: 'Curious · Playful · Inventive' },
    samplePrompt: { zh: '这个主题还有没有更有意思的切入点？', en: 'Any fresher angle for this idea?' },
    sampleLine: {
      zh: '「不如先从你昨天记下的那句随笔出发，它比常规框架有意思得多。」',
      en: '“Why not open with that quick note you jotted down yesterday? It has way more spark.”'
    }
  },
  {
    id: 'kube',
    name: 'Kube',
    shape: 'rectangle',
    shapeLabel: { zh: '粉色矩形', en: 'Pink Rectangle' },
    color: '#EC4899',
    avatar: kubeAvatar,
    role: { zh: '构建与调试搭档', en: 'Builder Partner' },
    tagline: {
      zh: '一块贴着便签的工作台，先帮你想清结构与边界，再推进最小可行方案。',
      en: 'A focused workbench—clarify structure and constraints first, then move cleanly forward.'
    },
    trait: { zh: '冷静 · 直接 · 重逻辑', en: 'Calm · Direct · Structured' },
    samplePrompt: { zh: '这段方案卡住了，帮我理一下瓶颈', en: 'Help untangle where this plan is stuck' },
    sampleLine: {
      zh: '「真正阻塞的只有中间这一步，先把它拆开验证，其余流程可以保持原样。」',
      en: '“Only the middle link is blocking momentum—isolate and test that step while keeping the rest.”'
    }
  },
  {
    id: 'kumo',
    name: 'Kumo',
    shape: 'cloud',
    shapeLabel: { zh: '紫色云朵', en: 'Purple Cloud' },
    color: '#8B5CF6',
    avatar: kumoAvatar,
    role: { zh: '脉络与资料整理', en: 'Knowledge Curator' },
    tagline: {
      zh: '慢慢聚拢线索的云，陪你把零散资料与长期想法串联成清晰脉络。',
      en: 'A quiet cloud gathering threads together, turning scattered notes into connected insight.'
    },
    trait: { zh: '安静 · 耐心 · 重脉络', en: 'Quiet · Patient · Connected' },
    samplePrompt: { zh: '帮我把最近收集的几份材料捋成要点', en: 'Distill these recent notes into key threads' },
    sampleLine: {
      zh: '「我已经按主题把共通结论归到一起，另外两处待确认的点也为你标好了。」',
      en: '“I grouped the shared takeaways by theme and highlighted two points worth revisiting.”'
    }
  }
] as const

export const PROMO_PRICING_PLANS: readonly PromoPricingPlan[] = [
  {
    id: 'seed',
    name: 'Seed',
    price: '$0',
    tagline: {
      zh: '开启属于你的个人工作站',
      en: 'Begin building your personal workstation'
    },
    image: seedImage,
    features: [
      { zh: '基础自由工作站与日常节奏整理', en: 'Essential free-form workstation & daily flow' },
      { zh: 'Kubor 伙伴陪伴与基础记忆连续性', en: 'Kubor companion chat & starter memory' },
      { zh: '轻量个人空间与跨端同步体验', en: 'Personal study space & multi-device sync' }
    ]
  },
  {
    id: 'block',
    name: 'Block',
    price: '$5',
    tagline: {
      zh: '搭好每天稳定使用的个人空间',
      en: 'Shape a steady daily workspace around your habits'
    },
    image: blockImage,
    features: [
      { zh: '更充裕的工作站整理与日程协同额度', en: 'Expanded planning & workspace organization' },
      { zh: '完整自定义 Agent 性格与长期记忆', en: 'Customizable companion persona & deep memory' },
      { zh: '桌面与移动端图文资料随时入画布', en: 'Seamless desktop and mobile material capture' }
    ]
  },
  {
    id: 'chunk',
    name: 'Chunk',
    price: '$12',
    tagline: {
      zh: '为专注创作与深度推进准备的主力档',
      en: 'Built for deep focus and multi-thread momentum'
    },
    image: chunkImage,
    featured: true,
    features: [
      { zh: '多线索并发整理与高频 Agent 协作', en: 'Multi-thread workflows & high-frequency guidance' },
      { zh: '更丰富的视觉理解与手写思考协同', en: 'Richer visual and handwritten workspace assistance' },
      { zh: '持续追踪关注主题，自动汇总动态', en: 'Ongoing topic tracking & quiet summaries' }
    ]
  },
  {
    id: 'world',
    name: 'World',
    price: '$25',
    tagline: {
      zh: '解锁完整伙伴阵容与个人知识宇宙',
      en: 'Unlock the full companion roster and study universe'
    },
    image: worldImage,
    features: [
      { zh: '五位 Kubor 性格与记忆空间自由切换', en: 'Seamless switching across all five Kubors' },
      { zh: '全天候主动节奏提醒与深度脉络梳理', en: 'Proactive rhythm check-ins & deep synthesis' },
      { zh: '更大容量的个人空间与长期知识归档', en: 'Expanded workspace capacity & long-term archive' }
    ]
  }
] as const

export const PROMO_PLATFORMS: readonly PromoPlatformShowcase[] = [
  {
    id: 'windows',
    name: { zh: 'Windows 桌面端', en: 'Windows Desktop' },
    tagline: {
      zh: '宽阔自由的主力工作站',
      en: 'Expansive Free-Form Workstation'
    },
    buttonLabel: { zh: '下载 Windows 桌面端', en: 'Download for Windows' },
    highlights: [
      { zh: '自由排布日程、思考笔记与项目材料', en: 'Arrange schedules, notes, and materials freely in one place' },
      { zh: 'Personal Agent 常驻身侧，不打断你的专注流', en: 'Personal Agent stays beside your work without breaking flow' }
    ]
  },
  {
    id: 'android',
    name: { zh: 'Android 客户端', en: 'Android' },
    tagline: {
      zh: '手机与平板随身延续同一份节奏',
      en: 'Continuity Across Phone & Tablet'
    },
    buttonLabel: { zh: '下载 Android 客户端', en: 'Download for Android' },
    highlights: [
      { zh: '随时记录一闪而过的灵感、语音与手写草稿', en: 'Capture fleeting thoughts, voice, and handwriting anywhere' },
      { zh: '与桌面工作站保持同源同步，无缝接续进度', en: 'Stay synced with your desktop workstation effortlessly' }
    ]
  }
] as const

export const PROMO_COPY: Record<PromoLocale, PromoCopy> = {
  zh: {
    nav: [
      { href: '#overview', label: '概览' },
      { href: '#workstation', label: '工作站' },
      { href: '#kubors', label: 'Kubor 们' },
      { href: '#pricing', label: 'Pricing' }
    ],
    headerCta: '获取 Kubo',
    heroSlogan: PROMO_SLOGAN,
    heroSubtitle: '把分散在各处的精力、日程与想法集中到一处。打造真正属于你的个性化自由工作站，让 Personal Agent 在身侧陪你向前推进。',
    heroPrimary: '探索工作站',
    heroSecondary: '认识 Kubor 们',
    stageTabs: [
      { id: 'workspace', label: '个性化工作站' },
      { id: 'companion', label: 'Personal Agent' }
    ],
    stageSpaceLabel: '你的个人空间',
    stageScheduleTitle: '今日节奏',
    stageScheduleNow: '14:00  专题研讨与核心推导',
    stageScheduleNext: '16:30  整理阶段笔记并收尾',
    stageFocusTitle: '当下推进',
    stageFocusItemA: '把散落的想法收拢成一条清晰主线',
    stageFocusItemB: '完成下午讨论的重点提纲',
    stageNoteTitle: '思考随记',
    stageNoteBody: '所有重要线索都留在同一块画布里，不再切来切去丢失注意力。',
    stageAgentHeader: 'Kubor · Personal Agent',
    stageAgentSpaceLine: '我已经看到你今天的时间和笔记，下午留出一整块专注时段给你，两项重点就放在手边。',
    stageAgentPrompt: '帮我把这周零散的思路收拢到一起，列个推进顺序。',
    stageAgentReply: '已经按关联度整理成三个轻重分明的步骤：先定核心框架，再补素材佐证，最后留半小时复盘。',
    stageAgentMemoryNote: '结合你的个人习惯与长期目标，工作站会一直记住你正在推进的事。',
    workstationEyebrow: 'Personal Workstation · Personal Agent',
    workstationTitle: '把用户的全部精力，收拢进一个自由工作站',
    workstationSubtitle: '好工具不该把你的注意力切碎。Kubo 让空间、日程、思考与你的 Personal Agent 共生一处，按照你的方式自然运转。',
    clientsHeading: '多端相伴',
    kuborsEyebrow: 'Personal Agents · Kubor 们',
    kuborsTitle: '认识五位性格迥异的 Kubor',
    kuborsSubtitle: '选一位合拍的伙伴住进你的工作站——它们不只是工具，而是各有脾气与特长的个人智能体。',
    bannerCaption: 'Kubo 与五位伙伴一起，构成你随时可以进入的个人工作站世界。',
    bannerFallbackTitle: 'Kubo 世界全景',
    pricingEyebrow: 'Grow your Kubo World',
    pricingTitle: '选择适合你的 Kubo 世界',
    pricingSubtitle: '从一颗种子到一整个宇宙，用 Kubo 开启更多可能。',
    pricingPopular: '热门',
    pricingPerMonth: '/ 月',
    pricingSelected: '已选择',
    pricingChoose: '选择此档',
    pricingNotice: '当前定价仅作产品方案预览。',
    downloadEyebrow: '桌面端与移动端',
    downloadTitle: '把你的工作站带在身边',
    downloadSubtitle: '支持 Windows 桌面端与 Android 客户端。',
    footerTagline: PROMO_SLOGAN
  },
  en: {
    nav: [
      { href: '#overview', label: 'Overview' },
      { href: '#workstation', label: 'Workstation' },
      { href: '#kubors', label: 'Kubors' },
      { href: '#pricing', label: 'Pricing' }
    ],
    headerCta: 'Get Kubo',
    heroSlogan: PROMO_SLOGAN,
    heroSubtitle: 'Bring your scattered energy, plans, and thoughts into one calm space—a deeply personal free-form workstation powered by a Personal Agent right beside you.',
    heroPrimary: 'Explore Workstation',
    heroSecondary: 'Meet Kubors',
    stageTabs: [
      { id: 'workspace', label: 'Free Workstation' },
      { id: 'companion', label: 'Personal Agent' }
    ],
    stageSpaceLabel: 'Your Personal Space',
    stageScheduleTitle: 'Today’s Rhythm',
    stageScheduleNow: '14:00  Deep Focus & Synthesis',
    stageScheduleNext: '16:30  Wrap Up & Distill Notes',
    stageFocusTitle: 'Current Momentum',
    stageFocusItemA: 'Pull scattered threads into one clear storyline',
    stageFocusItemB: 'Finalize outline for this afternoon’s session',
    stageNoteTitle: 'Working Notes',
    stageNoteBody: 'Everything meaningful stays together on one canvas—so your attention never fractures across tabs.',
    stageAgentHeader: 'Kubor · Personal Agent',
    stageAgentSpaceLine: 'I kept your afternoon wide open and placed your two key steps right next to your notes.',
    stageAgentPrompt: 'Pull my scattered thoughts from this week into one clear sequence.',
    stageAgentReply: 'Organized into three calm steps: lock the core outline first, attach your references, then leave 30 minutes to review.',
    stageAgentMemoryNote: 'Guided by your preferences and long-term goals, your workstation remembers what matters.',
    workstationEyebrow: 'Personal Workstation · Personal Agent',
    workstationTitle: 'Gather All Your Energy Into One Free Workstation',
    workstationSubtitle: 'Great tools shouldn’t fragment your mind. Kubo brings your space, plans, notes, and Personal Agent together so everything moves in one flow.',
    clientsHeading: 'Across Devices',
    kuborsEyebrow: 'Personal Agents · The Kubors',
    kuborsTitle: 'Meet Five Distinct Personal Agents',
    kuborsSubtitle: 'Invite the companion that matches your mindset—each Kubor brings a unique voice and strength to your workstation.',
    bannerCaption: 'Kubo and five companions sharing one calm, personal space.',
    bannerFallbackTitle: 'Kubo World Panorama',
    pricingEyebrow: 'Grow your Kubo World',
    pricingTitle: 'Choose the Kubo World that fits you',
    pricingSubtitle: 'From a single seed to a whole universe — unlock more possibilities with Kubo.',
    pricingPopular: 'Popular',
    pricingPerMonth: '/ month',
    pricingSelected: 'Selected',
    pricingChoose: 'Choose this plan',
    pricingNotice: 'Plan tiers are shown for product overview.',
    downloadEyebrow: 'Desktop & Mobile',
    downloadTitle: 'Carry Your Workstation Everywhere',
    downloadSubtitle: 'Designed for Windows Desktop and Android.',
    footerTagline: PROMO_SLOGAN
  }
}

export function getPromoCopy(locale: PromoLocale): PromoCopy {
  return PROMO_COPY[locale]
}

export function getDownloadPreviewMessage(platform: PromoPlatformId, locale: PromoLocale): string {
  if (platform === 'windows') {
    return locale === 'zh'
      ? 'Windows 桌面端安装包即将开放下载。'
      : 'Windows Desktop installer will be available soon.'
  }
  return locale === 'zh'
    ? 'Android 客户端（.apk）即将开放下载。'
    : 'Android (.apk) download will be available soon.'
}
