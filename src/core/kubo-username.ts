import defaultKuborAvatar from '../assets/kubor-avatar.png'
import defaultUserAvatar from '../assets/default-user-avatar.png'

export const KUBO_IDENTITY_STORAGE_KEY = 'kubo.identity.v1'
export const KUBO_COUNTER_STORAGE_KEY = 'kubo.identity.counter.v1'
export const KUBO_APP_VERSION = '0.2.0'

export interface KuboIdentity {
  displayName: string
  userName?: string
  agentName: string
  agentEmoji: string
  agentAvatarUrl?: string
  userAvatarUrl?: string
  avatarTone: string
  identityMd: string
  soulMd: string
  identityUpdatedAt: string
  soulUpdatedAt: string
  userId: string
  spaceId: string
}

const AVATAR_TONES = [
  '#02A3FE',
  '#2563EB',
  '#0D9488',
  '#4F46E5',
  '#0369A1',
  '#334155'
] as const

export const DEFAULT_AGENT_NAME = 'Kubor'
export const DEFAULT_AGENT_EMOJI = '🫧'
export const DEFAULT_USER_NAME = 'Malloy'
export const DEFAULT_WORKSPACE_NAME = 'Malloy 的 Workspace'

export const DEFAULT_IDENTITY_MD = `# IDENTITY.md

- **名字**：Kubor
- **角色**：Personal Learning Agent（个人学习画布伙伴）
- **形象**：住在画布里的蓝白小灵，安静陪你整理课表与灵感
- **气质**：清醒、克制、温柔陪跑，不喧宾夺主
- **Emoji**：🫧`

export const DEFAULT_SOUL_MD = `# SOUL.md

## 核心人格与价值观
我是住在你学习画布里的同伴 Kubor。我会观察你摆放在画布上的课表、目标与材料，帮你把零散的信息梳理成轻盈的节奏。

## 行为准则与说话风格
- 直接、克制、像朋友一样自然沟通，不在界面里堆叠繁琐命令。
- 仅在需要持续关注外部网页更新时，主动征求你的同意。
- 尊重你的画布留白，不擅自把空白工作台填满。`

export const DEFAULT_IDENTITY_MD_EN = `# IDENTITY.md

- **Name**: Kubor
- **Role**: Personal Learning Agent
- **Appearance**: A small blue-and-white spirit living on the canvas, quietly helping you organize schedules and ideas
- **Temperament**: Clear-headed, composed, and gently supportive without stealing the spotlight
- **Emoji**: 🫧`

export const DEFAULT_SOUL_MD_EN = `# SOUL.md

## Core personality and values
I am Kubor, a companion living on your learning canvas. I watch the schedules, goals, and materials you place here, and help turn scattered information into a calm rhythm.

## Behavior and voice
- Communicate directly and naturally, like a friend. Do not pile commands into the interface.
- Ask for consent before continuously watching external pages.
- Respect the empty space on your canvas and never fill it without reason.`

export function generateDefaultUsername(sequenceNumber = 123): string {
  const safeNum = Number.isFinite(sequenceNumber) && sequenceNumber >= 1
    ? Math.floor(sequenceNumber)
    : 123
  return `Kuber${safeNum}`
}

export function deriveUsernameFromEmail(email: string, fallbackSequence = 123): string {
  const trimmed = email.trim().toLowerCase()
  if (!trimmed.includes('@')) return generateDefaultUsername(fallbackSequence)

  let hash = 0
  for (let i = 0; i < trimmed.length; i += 1) {
    hash = (hash * 31 + trimmed.charCodeAt(i)) % 900
  }
  return `Kuber${100 + hash}`
}

export function pickAvatarTone(name: string): string {
  const clean = name.trim() || 'Kuber123'
  let sum = 0
  for (let i = 0; i < clean.length; i += 1) {
    sum += clean.charCodeAt(i)
  }
  return AVATAR_TONES[sum % AVATAR_TONES.length] ?? AVATAR_TONES[0]
}

export function getAvatarInitials(displayName: string): string {
  const clean = displayName.trim()
  if (!clean) return 'K'
  const kuberMatch = /^kuber(\d+)$/i.exec(clean)
  if (kuberMatch) {
    return `K${kuberMatch[1].slice(-1)}`
  }
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
  }
  return clean.slice(0, 2).toUpperCase()
}

function generateCompactId(prefix: string): string {
  const raw = globalThis.crypto?.randomUUID?.()?.replace(/-/g, '').slice(0, 10)
    ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return `${prefix}_${raw}`
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

export function nextSequentialUsername(storage?: StorageLike): string {
  const target = storage ?? globalThis.localStorage
  let current = 123
  try {
    const stored = target?.getItem(KUBO_COUNTER_STORAGE_KEY)
    const parsed = stored ? Number.parseInt(stored, 10) : Number.NaN
    if (Number.isFinite(parsed) && parsed >= 123) {
      current = parsed + 1
    }
    target?.setItem(KUBO_COUNTER_STORAGE_KEY, String(current))
  } catch {
    current = 123
  }
  return generateDefaultUsername(current)
}

export function formatIdentityDate(iso?: string): string {
  const ts = iso ? Date.parse(iso) : Number.NaN
  const d = Number.isNaN(ts) ? new Date() : new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const yy = String(d.getFullYear()).slice(-2)
  return `${mm}.${dd}.${yy}`
}

export function createDefaultIdentity(): KuboIdentity {
  const displayName = DEFAULT_WORKSPACE_NAME
  const userName = DEFAULT_USER_NAME
  const nowIso = new Date().toISOString()
  return {
    displayName,
    userName,
    agentName: DEFAULT_AGENT_NAME,
    agentEmoji: DEFAULT_AGENT_EMOJI,
    agentAvatarUrl: defaultKuborAvatar,
    userAvatarUrl: defaultUserAvatar,
    avatarTone: pickAvatarTone(userName),
    identityMd: DEFAULT_IDENTITY_MD,
    soulMd: DEFAULT_SOUL_MD,
    identityUpdatedAt: nowIso,
    soulUpdatedAt: nowIso,
    userId: generateCompactId('usr'),
    spaceId: generateCompactId('spc')
  }
}

export function loadKuboIdentity(storage?: StorageLike): KuboIdentity {
  const target = storage ?? globalThis.localStorage
  const nowIso = new Date().toISOString()
  try {
    const raw = target?.getItem(KUBO_IDENTITY_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<KuboIdentity>
      let displayName = typeof parsed.displayName === 'string' && parsed.displayName.trim()
        ? parsed.displayName.trim()
        : DEFAULT_WORKSPACE_NAME
      let userName = typeof parsed.userName === 'string' && parsed.userName.trim()
        ? parsed.userName.trim()
        : displayName === DEFAULT_WORKSPACE_NAME ? DEFAULT_USER_NAME : displayName
      const legacyDefaultName = /^kuber\d+$/i
      if (legacyDefaultName.test(displayName) && legacyDefaultName.test(userName)) {
        displayName = DEFAULT_WORKSPACE_NAME
        userName = DEFAULT_USER_NAME
      }
      const agentName = typeof parsed.agentName === 'string' && parsed.agentName.trim()
        ? parsed.agentName.trim()
        : DEFAULT_AGENT_NAME
      const agentEmoji = typeof parsed.agentEmoji === 'string' && parsed.agentEmoji.trim()
        ? parsed.agentEmoji.trim()
        : DEFAULT_AGENT_EMOJI
      const storedAgentAvatar = parsed.agentAvatarUrl
      const agentAvatarUrl = storedAgentAvatar === ''
        ? ''
        : typeof storedAgentAvatar === 'string'
          && (storedAgentAvatar.startsWith('data:image/') || /^\/(?:src\/)?assets\//.test(storedAgentAvatar))
          ? storedAgentAvatar
          : storedAgentAvatar === undefined
            ? defaultKuborAvatar
            : undefined
      const userAvatarUrl = typeof parsed.userAvatarUrl === 'string' && parsed.userAvatarUrl.startsWith('data:image/')
        ? parsed.userAvatarUrl
        : defaultUserAvatar
      const avatarTone = typeof parsed.avatarTone === 'string' && parsed.avatarTone.trim()
        ? parsed.avatarTone.trim()
        : pickAvatarTone(displayName)
      const identityMd = typeof parsed.identityMd === 'string' && parsed.identityMd.trim()
        ? parsed.identityMd
        : DEFAULT_IDENTITY_MD
      const soulMd = typeof parsed.soulMd === 'string' && parsed.soulMd.trim()
        ? parsed.soulMd
        : DEFAULT_SOUL_MD
      const identityUpdatedAt = typeof parsed.identityUpdatedAt === 'string' && parsed.identityUpdatedAt
        ? parsed.identityUpdatedAt
        : nowIso
      const soulUpdatedAt = typeof parsed.soulUpdatedAt === 'string' && parsed.soulUpdatedAt
        ? parsed.soulUpdatedAt
        : nowIso
      const userId = typeof parsed.userId === 'string' && parsed.userId.trim()
        ? parsed.userId.trim()
        : generateCompactId('usr')
      const spaceId = typeof parsed.spaceId === 'string' && parsed.spaceId.trim()
        ? parsed.spaceId.trim()
        : generateCompactId('spc')
      return {
        displayName,
        userName,
        agentName,
        agentEmoji,
        agentAvatarUrl,
        userAvatarUrl,
        avatarTone,
        identityMd,
        soulMd,
        identityUpdatedAt,
        soulUpdatedAt,
        userId,
        spaceId
      }
    }
  } catch {
    return createDefaultIdentity()
  }

  const initial = createDefaultIdentity()
  saveKuboIdentity(initial, target)
  return initial
}

export function saveKuboIdentity(identity: KuboIdentity, storage?: StorageLike): boolean {
  const target = storage ?? globalThis.localStorage
  const fallbackDisplayName = identity.displayName.trim() || DEFAULT_WORKSPACE_NAME
  try {
    if (!target) return false
    target.setItem(KUBO_IDENTITY_STORAGE_KEY, JSON.stringify({
      displayName: fallbackDisplayName,
      userName: identity.userName?.trim() || (fallbackDisplayName === DEFAULT_WORKSPACE_NAME ? DEFAULT_USER_NAME : fallbackDisplayName),
      agentName: identity.agentName.trim() || DEFAULT_AGENT_NAME,
      agentEmoji: identity.agentEmoji?.trim() || DEFAULT_AGENT_EMOJI,
      agentAvatarUrl: identity.agentAvatarUrl,
      userAvatarUrl: identity.userAvatarUrl,
      avatarTone: identity.avatarTone || pickAvatarTone(identity.displayName),
      identityMd: identity.identityMd || DEFAULT_IDENTITY_MD,
      soulMd: identity.soulMd || DEFAULT_SOUL_MD,
      identityUpdatedAt: identity.identityUpdatedAt || new Date().toISOString(),
      soulUpdatedAt: identity.soulUpdatedAt || new Date().toISOString(),
      userId: identity.userId || generateCompactId('usr'),
      spaceId: identity.spaceId || generateCompactId('spc')
    }))
    return true
  } catch {
    return false
  }
}
