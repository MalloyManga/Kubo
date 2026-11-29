import { describe, expect, it } from 'vitest'
import {
  createKuboReplyPlan,
  normalizeKuboPersonality
} from './kubo-personality'

describe('Kubor personality reply planner', () => {
  it('returns only the primary reply', () => {
    const plan = createKuboReplyPlan({ personality: { energy: 3 }, primaryReply: '你好' })
    expect(plan.messages).toEqual([{ type: 'text', content: '你好', delayMs: 0 }])
  })

  it('clamps the energy value to the four discrete steps', () => {
    expect(normalizeKuboPersonality({ energy: 99 })).toEqual({ energy: 3 })
    expect(normalizeKuboPersonality({ energy: -3 })).toEqual({ energy: 0 })
  })
})
