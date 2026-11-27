import { describe, expect, it } from 'vitest'
import {
  buildKuboCompletionMessage,
  createKuboReplyPlan,
  normalizeKuboPersonality
} from './kubo-personality'

describe('Kubor personality reply planner', () => {
  it('clamps the energy value to the four discrete steps', () => {
    expect(normalizeKuboPersonality({ energy: 99 })).toEqual({ energy: 3 })
    expect(normalizeKuboPersonality({ energy: -3 })).toEqual({ energy: 0 })
  })

  it('always sends a primary reply and a separate completion message', () => {
    const plan = createKuboReplyPlan({
      personality: { energy: 0 },
      primaryReply: '主回复',
      cardCount: 5,
      random: () => 0.5
    })

    expect(plan.messages).toEqual([
      { type: 'text', content: '主回复', delayMs: 0 },
      { type: 'text', content: '处理了 5 张卡片，并炫了一袋坚果。', delayMs: expect.any(Number) }
    ])
  })

  it('adds more follow-up messages for lively personalities', () => {
    const plan = createKuboReplyPlan({
      personality: { energy: 3 },
      primaryReply: '主回复',
      cardCount: 2,
      random: () => 0.5
    })

    expect(plan.messages.length).toBeGreaterThan(2)
    expect(plan.messages[0]?.content).toBe('主回复')
    expect(plan.messages.at(-1)?.content).toBe(buildKuboCompletionMessage(2))
  })
})
