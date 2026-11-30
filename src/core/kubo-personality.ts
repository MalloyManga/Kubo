export interface KuboPersonality {
  energy: number
}

export type KuboPersonalityTrait = keyof KuboPersonality

export const DEFAULT_KUBO_PERSONALITY: KuboPersonality = {
  energy: 1
}

export const KUBO_PERSONALITY_TRAIT = {
  id: 'energy' as const,
  label: 'Energy · 外向程度',
  description: '从内向安静到外向活泼，控制回复长度、表情包和主动语气',
  options: ['内向', '温和', '活泼', '外向'] as const
}

export type KuboReplyMessageType = 'text'

export interface KuboReplyMessage {
  type: KuboReplyMessageType
  content: string
  delayMs: number
}

export interface KuboReplyPlan {
  messages: KuboReplyMessage[]
}

function clampTrait(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.max(0, Math.min(3, Math.round(value)))
}

export function normalizeKuboPersonality(value?: Partial<KuboPersonality> | null): KuboPersonality {
  return {
    energy: clampTrait(value?.energy ?? DEFAULT_KUBO_PERSONALITY.energy)
  }
}

export function createKuboReplyPlan(input: {
  personality: KuboPersonality
  primaryReply: string
}): KuboReplyPlan {
  return {
    messages: [{ type: 'text', content: input.primaryReply, delayMs: 0 }]
  }
}
