import type { KuboOrbState } from './kubo-lottie'

export const KUBO_ACTIVITY_ROTATE_MS = 2200

const ACTIVITY_COPY: Partial<Record<KuboOrbState, readonly string[]>> = {
  thinking: [
    '正在挖掘黑曜石…',
    '正在浇筑地狱门…',
    '正在合成新想法…',
    '正在点亮红石灯…',
    '正在翻找学习背包…',
    '正在收集散落的经验…'
  ],
  toolCalling: [
    '正在检查材料…',
    '正在读取知识卷轴…',
    '正在连接经验方块…'
  ],
  answered: [
    '合成完成！',
    '新想法已装进背包。'
  ],
  alert: [
    '发现新的经验矿石！'
  ],
  offline: [
    '能量不足，稍后再试…'
  ]
}

export function getKuboActivityCopy(state: KuboOrbState, index = 0): string {
  const phrases = ACTIVITY_COPY[state]
  if (!phrases?.length) return ''
  return phrases[Math.abs(index) % phrases.length] ?? ''
}

export function getRandomKuboActivityCopy(state: KuboOrbState, random: () => number = Math.random): string {
  const phrases = ACTIVITY_COPY[state]
  if (!phrases?.length) return ''
  const index = Math.min(phrases.length - 1, Math.max(0, Math.floor(random() * phrases.length)))
  return phrases[index] ?? ''
}

export function getNextRandomKuboActivityCopy(
  state: KuboOrbState,
  current: string,
  random: () => number = Math.random
): string {
  const phrases = ACTIVITY_COPY[state]
  if (!phrases?.length) return ''
  if (phrases.length === 1) return phrases[0] ?? ''
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const next = getRandomKuboActivityCopy(state, random)
    if (next !== current) return next
  }
  return phrases.find((phrase) => phrase !== current) ?? current
}
