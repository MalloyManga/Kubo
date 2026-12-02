import kuborAvatar from '../assets/kubor-avatar.png'
import kubiAvatar from '../assets/agents/kubi-triangle.png'
import kuboCircleAvatar from '../assets/agents/kubo-circle.png'
import kubeAvatar from '../assets/agents/kube-rectangle.png'
import kumoAvatar from '../assets/agents/kumo-cloud.png'

export type PromoLocale = 'zh' | 'en'
export type PromoPlatformId = 'windows' | 'android'
export type PromoKuborShape = 'oval' | 'triangle' | 'circle' | 'rectangle' | 'cloud'

export interface LocalizedPair {
  zh: string
  en: string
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

export interface PromoPlatformShowcase {
  id: PromoPlatformId
  name: LocalizedPair
  packageTag: string
  architecture: LocalizedPair
  buttonLabel: LocalizedPair
  highlights: readonly LocalizedPair[]
}

export const PROMO_KUBORS: readonly PromoKuborProfile[] = [
  {
    id: 'kubor',
    name: 'Kubor',
    shape: 'oval',
    shapeLabel: { zh: '椭圆核心', en: 'Oval Core' },
    color: '#02A3FE',
    avatar: kuborAvatar,
    role: { zh: '日常陪伴与节奏协调', en: 'Daily Companion' },
    tagline: {
      zh: '住在你画布里的学习伙伴，帮你把课表、目标和日常理顺。',
      en: 'The companion living on your canvas to keep schedules, goals, and rhythm clear.'
    },
    trait: { zh: '温暖 · 踏实 · 留白感', en: 'Warm · Grounded · Calm' },
    samplePrompt: { zh: '帮我理一下今天的课程和待办', en: 'Organize today’s classes and tasks' },
    sampleLine: {
      zh: '「下午两点有专业课，我先帮你把课前预习拆成两件小事放在旁边。」',
      en: '“Your seminar starts at 2:00 PM—I placed two light prep steps right beside it.”'
    }
  },
  {
    id: 'kubi',
    name: 'Kubi',
    shape: 'triangle',
    shapeLabel: { zh: '绿色三角', en: 'Green Triangle' },
    color: '#22A06B',
    avatar: kubiAvatar,
    role: { zh: '写作与表达搭档', en: 'Writing Partner' },
    tagline: {
      zh: '像别在草稿纸边的书签，把零散灵感理成清楚、像你自己的文字。',
      en: 'Like a bookmark on draft paper, shaping scattered notes into prose that sounds like you.'
    },
    trait: { zh: '敏锐 · 温柔 · 讲节奏', en: 'Attentive · Gentle · Rhythmic' },
    samplePrompt: { zh: '把这几句笔记顺成一段开头', en: 'Turn these rough notes into an opening paragraph' },
    sampleLine: {
      zh: '「第一句已经很有画面感了，我们把后面的转折收短一点会更有力。」',
      en: '“Your opening image already works—tightening the transition will let it land cleanly.”'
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
      zh: '画布上亮着的小夜灯，总能从意想不到的角度帮你打开思路。',
      en: 'A small night light on your canvas that sparks unexpected directions.'
    },
    trait: { zh: '好奇 · 跳脱 · 爱发散', en: 'Curious · Playful · Inventive' },
    samplePrompt: { zh: '这个展示还有没有更有趣的切入点？', en: 'Any fresher angle for this project demo?' },
    sampleLine: {
      zh: '「如果先不讲功能清单，而是直接从一张清晨的课表开始呢？」',
      en: '“What if we skip the feature list and open directly with a quiet morning schedule?”'
    }
  },
  {
    id: 'kube',
    name: 'Kube',
    shape: 'rectangle',
    shapeLabel: { zh: '粉色矩形', en: 'Pink Rectangle' },
    color: '#EC4899',
    avatar: kubeAvatar,
    role: { zh: '代码与调试搭档', en: 'Coding Partner' },
    tagline: {
      zh: '一块贴着便签的开发板，先定位原因，再给最小且可验证的解法。',
      en: 'A dev board with a sticky note—reproduce first, then ship the smallest verified fix.'
    },
    trait: { zh: '冷静 · 直接 · 重验证', en: 'Calm · Direct · Verified' },
    samplePrompt: { zh: '帮我定位这段状态为什么没同步', en: 'Trace why this state stopped syncing' },
    sampleLine: {
      zh: '「先把边界条件复现出来，改三行就够了，顺便补一条单元测试。」',
      en: '“Reproduce the edge case first—a three-line fix plus one unit test settles it.”'
    }
  },
  {
    id: 'kumo',
    name: 'Kumo',
    shape: 'cloud',
    shapeLabel: { zh: '紫色云朵', en: 'Purple Cloud' },
    color: '#8B5CF6',
    avatar: kumoAvatar,
    role: { zh: '资料与线索梳理', en: 'Research Curator' },
    tagline: {
      zh: '书页间慢慢聚拢的云，安静翻阅线索，把事实与推断分清楚。',
      en: 'A quiet cloud gathering clues between pages, separating facts from guesses.'
    },
    trait: { zh: '安静 · 耐心 · 重出处', en: 'Quiet · Patient · Source-minded' },
    samplePrompt: { zh: '帮我把这三份参考材料捋成要点', en: 'Distill these three references into key takeaways' },
    sampleLine: {
      zh: '「已确认的结论有两条，另外一处说法缺少原始出处，我帮你标出来了。」',
      en: '“Two claims are backed by sources; I flagged the third point as unverified.”'
    }
  }
] as const

export const PROMO_PLATFORMS: readonly PromoPlatformShowcase[] = [
  {
    id: 'windows',
    name: { zh: 'Windows 桌面端', en: 'Windows Desktop' },
    packageTag: 'Electron · .exe',
    architecture: { zh: 'Windows 10 / 11 (x64)', en: 'Windows 10 / 11 (x64)' },
    buttonLabel: { zh: '下载 Windows 安装包', en: 'Download for Windows' },
    highlights: [
      { zh: '无限点阵画布与 24px 网格吸附自由排布', en: 'Infinite dot-grid canvas with 24px snap placement' },
      { zh: '侧边栏 / 悬浮窗 / 全屏三态 Kubor 对话', en: 'Sidebar, floating, and fullscreen Kubor chat modes' },
      { zh: '桌面端快捷截图识别与画布即时卡片化', en: 'Instant desktop capture and visual card parsing' }
    ]
  },
  {
    id: 'android',
    name: { zh: 'Android 手机与平板端', en: 'Android Mobile & Tablet' },
    packageTag: 'Android · .apk',
    architecture: { zh: 'Android 手机 & 平板', en: 'Android Phone & Tablet' },
    buttonLabel: { zh: '下载 Android APK', en: 'Download Android APK' },
    highlights: [
      { zh: '四列自适应模块网格，长按拖拽与预设缩放', en: 'Adaptive 4-column card grid with long-press layout controls' },
      { zh: '底部「问问 Kubor」长按输入框即可语音输入', en: 'Long-press the bottom chat box to speak with built-in ASR' },
      { zh: '随手拍照、相册选图与链接快速放入学习空间', en: 'Quick camera capture, gallery photos, and link cards' },
      { zh: '平板端专属手写笔记：压感笔迹、插图裁剪与矩形圈选解释', en: 'Tablet-exclusive handwriting canvas with ink, photo layers, and marquee Q&A' }
    ]
  }
] as const

export function getDownloadPreviewMessage(platform: PromoPlatformId, locale: PromoLocale): string {
  const target = platform === 'windows'
    ? (locale === 'zh' ? 'Windows 桌面端 (.exe)' : 'Windows Desktop (.exe)')
    : (locale === 'zh' ? 'Android 端 (.apk)' : 'Android (.apk)')
  return locale === 'zh'
    ? `${target} 安装包链接暂未开放，当前为产品展示页面。`
    : `${target} download link is not published yet—this is a showcase preview.`
}
