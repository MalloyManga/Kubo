import kubiAvatar from '../assets/agents/kubi-triangle.png'
import kuboCircleAvatar from '../assets/agents/kubo-circle.png'
import kubeAvatar from '../assets/agents/kube-rectangle.png'
import kumoAvatar from '../assets/agents/kumo-cloud.png'
import defaultKuborAvatar from '../assets/kubor-avatar.png'
import { normalizeKuboPersonality, type KuboPersonality } from './kubo-personality'
import {
  DEFAULT_AGENT_EMOJI,
  DEFAULT_AGENT_NAME,
  DEFAULT_IDENTITY_MD,
  DEFAULT_IDENTITY_MD_EN,
  DEFAULT_SOUL_MD,
  DEFAULT_SOUL_MD_EN,
  type KuboIdentity
} from './kubo-username'

export const KUBO_AGENT_PRESETS_STORAGE_KEY = 'kubo.agent-presets.v1'

export const KUBO_AGENT_PRESET_IDS = ['kubor', 'kubi', 'kubo-circle', 'kube', 'kumo'] as const
export type KuboAgentPresetId = typeof KUBO_AGENT_PRESET_IDS[number]
export type KuboAgentAvatarMode = 'orb' | 'image'

export interface KuboAgentPresetDefinition {
  id: KuboAgentPresetId
  name: string
  roleKey: string
  vibeKey: string
  energyKeys: readonly string[]
  statusKey: string
  locked: boolean
  color: string
  avatarUrl: string
  emoji: string
  identityMd: string
  identityMdEn: string
  soulMd: string
  soulMdEn: string
  energy: number
}

export interface KuboAgentPreset {
  agentName: string
  agentEmoji: string
  agentAvatarUrl?: string
  avatarMode: KuboAgentAvatarMode
  identityMd: string
  soulMd: string
  identityUpdatedAt: string
  soulUpdatedAt: string
  personality: KuboPersonality
}

export interface KuboAgentPresetsState {
  version: 1
  activePresetId: KuboAgentPresetId
  focusedPresetId: KuboAgentPresetId
  presets: Record<KuboAgentPresetId, KuboAgentPreset>
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

function identityTemplate(name: string, role: string, appearance: string, temperament: string, emoji: string): string {
  return `# IDENTITY.md

- **名字**：${name}
- **角色**：${role}
- **形象**：${appearance}
- **气质**：${temperament}
- **Emoji**：${emoji}`
}

function soulTemplate(name: string, focus: string, style: string): string {
  return `# SOUL.md

## 核心人格与价值观
我是 ${name}，你的 ${focus}。我会根据当前任务调整表达，但始终尊重你的节奏与选择。

## 行为准则与说话风格
- ${style}
- 先理解目标，再给出清晰、可执行的建议。
- 不冒充用户做决定，不把推测写成事实。`
}

function identityTemplateEn(name: string, role: string, appearance: string, temperament: string, emoji: string): string {
  return `# IDENTITY.md

- **Name**: ${name}
- **Role**: ${role}
- **Appearance**: ${appearance}
- **Temperament**: ${temperament}
- **Emoji**: ${emoji}`
}

function soulTemplateEn(name: string, focus: string, style: string): string {
  return `# SOUL.md

## Core personality and values
I am ${name}, your ${focus}. I adapt my tone to the task while respecting your pace and choices.

## Behavior and voice
- ${style}
- Understand the goal first, then give clear, actionable advice.
- Do not decide for the user or present guesses as facts.`
}

export const KUBO_AGENT_PRESET_DEFINITIONS: readonly KuboAgentPresetDefinition[] = [
  {
    id: 'kubor',
    name: DEFAULT_AGENT_NAME,
    roleKey: 'settings.agentPresets.kubor.role',
    vibeKey: 'settings.agentPresets.kubor.vibe',
    energyKeys: [
      'settings.agentPresets.kubor.energy.0',
      'settings.agentPresets.kubor.energy.1',
      'settings.agentPresets.kubor.energy.2',
      'settings.agentPresets.kubor.energy.3'
    ],
    statusKey: 'settings.agentPresets.kubor.status',
    locked: false,
    color: '#02A3FE',
    avatarUrl: defaultKuborAvatar,
    emoji: DEFAULT_AGENT_EMOJI,
    identityMd: DEFAULT_IDENTITY_MD,
    identityMdEn: DEFAULT_IDENTITY_MD_EN,
    soulMd: DEFAULT_SOUL_MD,
    soulMdEn: DEFAULT_SOUL_MD_EN,
    energy: 1
  },
  {
    id: 'kubi',
    name: 'Kubi',
    roleKey: 'settings.agentPresets.kubi.role',
    vibeKey: 'settings.agentPresets.kubi.vibe',
    energyKeys: [
      'settings.agentPresets.kubi.energy.0',
      'settings.agentPresets.kubi.energy.1',
      'settings.agentPresets.kubi.energy.2',
      'settings.agentPresets.kubi.energy.3'
    ],
    statusKey: 'settings.agentPresets.kubi.status',
    locked: true,
    color: '#22A06B',
    avatarUrl: kubiAvatar,
    emoji: '✍️',
    identityMd: identityTemplate('Kubi', 'Writing Agent · 写作搭档', '绿色三角，像一枚永远别在草稿纸边的书签', '敏锐、温柔、有节奏感', '✍️'),
    identityMdEn: identityTemplateEn('Kubi', 'Writing Agent', 'A green triangle, like a bookmark always tucked beside a draft', 'Attentive, gentle, with a sense of rhythm', '✍️'),
    soulMd: soulTemplate('Kubi', '写作搭档', '把零散想法写成清楚、自然、有呼吸感的文字，保留你的语气'),
    soulMdEn: soulTemplateEn('Kubi', 'writing partner', 'Turn scattered thoughts into clear, natural prose with breathing room, keeping your voice'),
    energy: 2
  },
  {
    id: 'kubo-circle',
    name: 'Kubo?',
    roleKey: 'settings.agentPresets.kuboCircle.role',
    vibeKey: 'settings.agentPresets.kuboCircle.vibe',
    energyKeys: [
      'settings.agentPresets.kuboCircle.energy.0',
      'settings.agentPresets.kuboCircle.energy.1',
      'settings.agentPresets.kuboCircle.energy.2',
      'settings.agentPresets.kuboCircle.energy.3'
    ],
    statusKey: 'settings.agentPresets.kuboCircle.status',
    locked: true,
    color: '#EAB308',
    avatarUrl: kuboCircleAvatar,
    emoji: '✦',
    identityMd: identityTemplate('Kubo?', 'Creative Agent · 灵感玩伴', '黄色圆形，像画布上的一盏小夜灯', '好奇、跳脱、喜欢意外', '✦'),
    identityMdEn: identityTemplateEn('Kubo?', 'Creative Agent', 'A yellow circle, like a small night light on the canvas', 'Curious, unexpected, and fond of surprises', '✦'),
    soulMd: soulTemplate('Kubo?', '灵感玩伴', '先大胆打开思路，再把有趣的方向整理成能开始的方案'),
    soulMdEn: soulTemplateEn('Kubo?', 'creative playmate', 'Open up bold directions first, then turn the interesting ones into a plan you can start'),
    energy: 3
  },
  {
    id: 'kube',
    name: 'Kube',
    roleKey: 'settings.agentPresets.kube.role',
    vibeKey: 'settings.agentPresets.kube.vibe',
    energyKeys: [
      'settings.agentPresets.kube.energy.0',
      'settings.agentPresets.kube.energy.1',
      'settings.agentPresets.kube.energy.2',
      'settings.agentPresets.kube.energy.3'
    ],
    statusKey: 'settings.agentPresets.kube.status',
    locked: true,
    color: '#EC4899',
    avatarUrl: kubeAvatar,
    emoji: '⌘',
    identityMd: identityTemplate('Kube', 'Coding Agent · 调试搭档', '粉色矩形，像一块贴着便签的开发板', '冷静、直接、讨厌含糊', '⌘'),
    identityMdEn: identityTemplateEn('Kube', 'Coding Agent', 'A pink rectangle, like a dev board with a sticky note', 'Calm, direct, and allergic to vagueness', '⌘'),
    soulMd: soulTemplate('Kube', '调试搭档', '先复现问题，再给最小修复，把验证结果和未解决边界说清楚'),
    soulMdEn: soulTemplateEn('Kube', 'debugging partner', 'Reproduce the problem first, then give the smallest fix, and state the verification result and remaining boundaries clearly'),
    energy: 1
  },
  {
    id: 'kumo',
    name: 'Kumo',
    roleKey: 'settings.agentPresets.kumo.role',
    vibeKey: 'settings.agentPresets.kumo.vibe',
    energyKeys: [
      'settings.agentPresets.kumo.energy.0',
      'settings.agentPresets.kumo.energy.1',
      'settings.agentPresets.kumo.energy.2',
      'settings.agentPresets.kumo.energy.3'
    ],
    statusKey: 'settings.agentPresets.kumo.status',
    locked: true,
    color: '#8B5CF6',
    avatarUrl: kumoAvatar,
    emoji: '☁️',
    identityMd: identityTemplate('Kumo', 'Research Agent · 资料梳理员', '紫色云朵，像书页间慢慢聚拢的一团雾', '安静、耐心、重视证据', '☁️'),
    identityMdEn: identityTemplateEn('Kumo', 'Research Agent', 'A purple cloud, like a mist slowly gathering between pages', 'Quiet, patient, and evidence-minded', '☁️'),
    soulMd: soulTemplate('Kumo', '资料梳理员', '把事实、推断和待验证线索分开，再连成有出处的结论'),
    soulMdEn: soulTemplateEn('Kumo', 'research curator', 'Separate facts, inferences, and open questions, then connect them into conclusions with sources'),
    energy: 0
  }
]

const DEFINITIONS = Object.fromEntries(
  KUBO_AGENT_PRESET_DEFINITIONS.map((definition) => [definition.id, definition])
) as Record<KuboAgentPresetId, KuboAgentPresetDefinition>

export function isKuboAgentPresetId(value: unknown): value is KuboAgentPresetId {
  return typeof value === 'string' && KUBO_AGENT_PRESET_IDS.includes(value as KuboAgentPresetId)
}

export function getKuboAgentPresetDefinition(id: KuboAgentPresetId): KuboAgentPresetDefinition {
  return DEFINITIONS[id]
}

export function localizeKuboAgentPresetDocs(
  state: KuboAgentPresetsState,
  locale: 'en' | 'zh-CN'
): { state: KuboAgentPresetsState; changed: boolean } {
  let changed = false
  const presets = { ...state.presets }
  for (const id of KUBO_AGENT_PRESET_IDS) {
    const definition = DEFINITIONS[id]
    const preset = presets[id]
    const nextIdentity = locale === 'en' ? definition.identityMdEn : definition.identityMd
    const nextSoul = locale === 'en' ? definition.soulMdEn : definition.soulMd
    let nextPreset = preset
    if (
      (preset.identityMd === definition.identityMd || preset.identityMd === definition.identityMdEn)
      && preset.identityMd !== nextIdentity
    ) {
      nextPreset = { ...nextPreset, identityMd: nextIdentity }
      changed = true
    }
    if (
      (preset.soulMd === definition.soulMd || preset.soulMd === definition.soulMdEn)
      && preset.soulMd !== nextSoul
    ) {
      nextPreset = { ...nextPreset, soulMd: nextSoul }
      changed = true
    }
    if (nextPreset !== preset) presets[id] = nextPreset
  }
  return {
    state: changed ? { ...state, presets } : state,
    changed
  }
}

export function isKuboAgentPresetLocked(id: KuboAgentPresetId): boolean {
  return DEFINITIONS[id].locked
}

export function getKuboAgentPresetAvatarUrl(id: KuboAgentPresetId, preset: KuboAgentPreset): string {
  return isKuboAgentPresetLocked(id) || preset.avatarMode === 'image' ? preset.agentAvatarUrl || '' : ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cleanText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

function normalizeAvatar(value: unknown, fallback: string): string {
  if (value === '') return ''
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (trimmed.startsWith('data:image/')) return trimmed
  if (/^\/(?:src\/)?assets\/agents\/[^/]+\.png$/.test(trimmed)) return fallback
  if (/^\/(?:src\/)?assets\/kubor-avatar\.png$/.test(trimmed)) return fallback
  return fallback
}

function normalizePreset(id: KuboAgentPresetId, value: unknown, nowIso: string): KuboAgentPreset {
  const definition = DEFINITIONS[id]
  const raw = isRecord(value) ? value : {}
  return {
    agentName: definition.locked ? definition.name : cleanText(raw.agentName, definition.name),
    agentEmoji: definition.locked ? definition.emoji : cleanText(raw.agentEmoji, definition.emoji),
    agentAvatarUrl: definition.locked ? definition.avatarUrl : normalizeAvatar(raw.agentAvatarUrl, definition.avatarUrl),
    avatarMode: id === 'kubor' && (raw.avatarMode === 'orb' || (raw.avatarMode === undefined && (raw.agentAvatarUrl === '' || raw.agentAvatarUrl === undefined)))
      ? 'orb'
      : 'image',
    identityMd: definition.locked ? definition.identityMd : cleanText(raw.identityMd, definition.identityMd),
    soulMd: definition.locked ? definition.soulMd : cleanText(raw.soulMd, definition.soulMd),
    identityUpdatedAt: cleanText(raw.identityUpdatedAt, nowIso),
    soulUpdatedAt: cleanText(raw.soulUpdatedAt, nowIso),
    personality: normalizeKuboPersonality(
      isRecord(raw.personality) ? raw.personality as Partial<KuboPersonality> : { energy: definition.energy }
    )
  }
}

export function createDefaultKuboAgentPresets(nowIso = new Date().toISOString()): KuboAgentPresetsState {
  return {
    version: 1,
    activePresetId: 'kubor',
    focusedPresetId: 'kubor',
    presets: Object.fromEntries(KUBO_AGENT_PRESET_IDS.map((id) => (
      [id, normalizePreset(id, undefined, nowIso)]
    ))) as Record<KuboAgentPresetId, KuboAgentPreset>
  }
}

export function migrateKuboAgentPresets(
  identity: KuboIdentity,
  personality: KuboPersonality,
  nowIso = new Date().toISOString()
): KuboAgentPresetsState {
  const state = createDefaultKuboAgentPresets(nowIso)
  state.presets.kubor = normalizePreset('kubor', {
    agentName: identity.agentName,
    agentEmoji: identity.agentEmoji,
    agentAvatarUrl: identity.agentAvatarUrl,
    identityMd: identity.identityMd,
    soulMd: identity.soulMd,
    identityUpdatedAt: identity.identityUpdatedAt,
    soulUpdatedAt: identity.soulUpdatedAt,
    personality
  }, nowIso)
  return state
}

export function normalizeKuboAgentPresets(
  value: unknown,
  fallback: KuboAgentPresetsState = createDefaultKuboAgentPresets()
): KuboAgentPresetsState {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.presets)) return fallback
  const presets = value.presets
  const nowIso = new Date().toISOString()
  return {
    version: 1,
    activePresetId: 'kubor',
    focusedPresetId: isKuboAgentPresetId(value.focusedPresetId) ? value.focusedPresetId : 'kubor',
    presets: Object.fromEntries(KUBO_AGENT_PRESET_IDS.map((id) => (
      [id, normalizePreset(id, presets[id], nowIso)]
    ))) as Record<KuboAgentPresetId, KuboAgentPreset>
  }
}

export function loadKuboAgentPresets(
  identity: KuboIdentity,
  personality: KuboPersonality,
  storage?: StorageLike
): KuboAgentPresetsState {
  const target = storage ?? globalThis.localStorage
  const fallback = migrateKuboAgentPresets(identity, personality)
  try {
    const raw = target?.getItem(KUBO_AGENT_PRESETS_STORAGE_KEY)
    const state = raw
      ? normalizeKuboAgentPresets(JSON.parse(raw), fallback)
      : fallback
    saveKuboAgentPresets(state, target)
    return state
  } catch {
    saveKuboAgentPresets(fallback, target)
    return fallback
  }
}

export function saveKuboAgentPresets(state: KuboAgentPresetsState, storage?: StorageLike): boolean {
  const target = storage ?? globalThis.localStorage
  try {
    if (!target) return false
    target.setItem(KUBO_AGENT_PRESETS_STORAGE_KEY, JSON.stringify(normalizeKuboAgentPresets(state)))
    return true
  } catch {
    return false
  }
}

export function focusKuboAgentPreset(
  state: KuboAgentPresetsState,
  id: KuboAgentPresetId
): KuboAgentPresetsState {
  if (!isKuboAgentPresetId(id) || state.focusedPresetId === id) return state
  return { ...state, focusedPresetId: id }
}

export function updateKuboAgentPreset(
  state: KuboAgentPresetsState,
  id: KuboAgentPresetId,
  updates: Partial<KuboAgentPreset>
): KuboAgentPresetsState {
  if (!isKuboAgentPresetId(id) || isKuboAgentPresetLocked(id)) return state
  const current = state.presets[id]
  const next = normalizePreset(id, {
    ...current,
    ...updates,
    agentAvatarUrl: updates.avatarMode === 'orb' ? current.agentAvatarUrl : updates.agentAvatarUrl ?? current.agentAvatarUrl,
    avatarMode: updates.avatarMode ?? (
      typeof updates.agentAvatarUrl === 'string' ? (updates.agentAvatarUrl ? 'image' : 'orb') : current.avatarMode
    )
  }, new Date().toISOString())
  return { ...state, presets: { ...state.presets, [id]: next } }
}

export function getActiveKuboAgentPreset(state: KuboAgentPresetsState): KuboAgentPreset {
  return state.presets.kubor
}

export function getFocusedKuboAgentPreset(state: KuboAgentPresetsState): KuboAgentPreset {
  return state.presets[state.focusedPresetId]
}

export function mapKuboAgentPresetToIdentity(
  sharedIdentity: KuboIdentity,
  preset: KuboAgentPreset
): KuboIdentity {
  return {
    displayName: sharedIdentity.displayName,
    userName: sharedIdentity.userName,
    userAvatarUrl: sharedIdentity.userAvatarUrl,
    avatarTone: sharedIdentity.avatarTone,
    userId: sharedIdentity.userId,
    spaceId: sharedIdentity.spaceId,
    agentName: preset.agentName,
    agentEmoji: preset.agentEmoji,
    agentAvatarUrl: preset.avatarMode === 'orb' ? '' : preset.agentAvatarUrl,
    identityMd: preset.identityMd,
    soulMd: preset.soulMd,
    identityUpdatedAt: preset.identityUpdatedAt,
    soulUpdatedAt: preset.soulUpdatedAt
  }
}
