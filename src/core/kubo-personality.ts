export interface KuboPersonality {
  energy: number
}

export type KuboPersonalityTrait = keyof KuboPersonality

export const DEFAULT_KUBO_PERSONALITY: KuboPersonality = {
  energy: 2
}

export const KUBO_PERSONALITY_TRAIT = {
  id: 'energy' as const,
  label: 'Energy · 外向程度',
  description: '从内向安静到外向活泼，控制回复长度、表情包和主动语气',
  options: ['内向', '安静', '平衡', '活泼', '外向'] as const
}

export type KuboReplyMessageType = 'text' | 'emoji'

export interface KuboReplyMessage {
  type: KuboReplyMessageType
  content: string
  delayMs: number
}

export interface KuboReplyPlan {
  messages: KuboReplyMessage[]
}

function clampTrait(value: number): number {
  if (!Number.isFinite(value)) return 2
  return Math.max(0, Math.min(4, Math.round(value)))
}

export function normalizeKuboPersonality(value?: Partial<KuboPersonality> | null): KuboPersonality {
  return {
    energy: clampTrait(value?.energy ?? DEFAULT_KUBO_PERSONALITY.energy)
  }
}

function randomInt(min: number, max: number, random: () => number): number {
  return min + Math.floor(random() * (max - min + 1))
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    const current = result[index] as T
    result[index] = result[swapIndex] as T
    result[swapIndex] = current
  }
  return result
}

const EMOJIS = ['🫧', '🌰', '✨', '🎒', '🧭', '🦫', '🔮'] as const

const QUIET_FOLLOW_UPS = [
  '关键内容我都留在画布上了。',
  '需要的时候再继续叫我。'
] as const

const BALANCED_FOLLOW_UPS = [
  '我把关键内容都留在画布上了。',
  '下次可以直接把材料丢给我。',
  '还有哪里想让我继续整理吗？'
] as const

const LIVELY_FOLLOW_UPS = [
  '这块知识方块有点硬，我慢慢啃。',
  '坚果已补充，可以继续出发了。',
  '我觉得这里还能再挖深一点。',
  '刚给地狱门添了一块耐火砖。',
  '要不要我顺手帮你排个优先级？'
] as const

function getFollowUpCount(energy: number, random: () => number): number {
  const ranges = [[0, 0], [0, 1], [0, 2], [1, 2], [2, 3]] as const
  const [min, max] = ranges[energy] ?? ranges[2]
  return randomInt(min, max, random)
}

function buildFollowUpPool(energy: number, random: () => number): KuboReplyMessage[] {
  const texts = energy <= 1
    ? QUIET_FOLLOW_UPS
    : energy === 2
      ? BALANCED_FOLLOW_UPS
      : LIVELY_FOLLOW_UPS
  const pool: KuboReplyMessage[] = texts.map((content) => ({ type: 'text', content, delayMs: 0 }))
  const emojiCount = energy >= 4 ? 4 : energy >= 2 ? 2 : energy === 1 ? 1 : 0
  for (const emoji of shuffle(EMOJIS, random).slice(0, emojiCount)) {
    pool.push({ type: 'emoji', content: emoji, delayMs: 0 })
  }
  return pool
}

export function buildKuboCompletionMessage(cardCount: number): string {
  const count = Math.max(0, Math.round(cardCount))
  if (count === 0) return '检查了空白画布，并炫了一袋坚果。'
  return `处理了 ${count} 张卡片，并炫了一袋坚果。`
}

export function createKuboReplyPlan(input: {
  personality: KuboPersonality
  primaryReply: string
  cardCount: number
  random?: () => number
}): KuboReplyPlan {
  const random = input.random ?? Math.random
  const personality = normalizeKuboPersonality(input.personality)
  const followUpCount = getFollowUpCount(personality.energy, random)
  const followUps = shuffle(buildFollowUpPool(personality.energy, random), random).slice(0, followUpCount)
  const messages: KuboReplyMessage[] = [
    { type: 'text', content: input.primaryReply, delayMs: 0 }
  ]

  let delayCursor = 0
  for (const followUp of followUps) {
    delayCursor += randomInt(450, 1300, random)
    messages.push({ ...followUp, delayMs: delayCursor })
  }

  delayCursor += randomInt(500, 1000, random)
  messages.push({
    type: 'text',
    content: buildKuboCompletionMessage(input.cardCount),
    delayMs: delayCursor
  })

  return { messages }
}
