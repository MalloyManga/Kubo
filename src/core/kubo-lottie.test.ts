import { describe, expect, it } from 'vitest'
import { mapOrbStateToMood, resolveKuboOrbState, type KuboOrbState } from './kubo-lottie'

const none = { offline: false, toolCalling: false, thinking: false, answered: false, alert: false, hover: false }

describe('Kubor state machine', () => {
  it('maps the final seven states to the approved expressions', () => {
    const expected: Record<KuboOrbState, string> = {
      idle: 'unimpressed',
      hover: 'suspicious',
      thinking: 'skeptical',
      toolCalling: 'scheming',
      answered: 'confused',
      alert: 'surprised',
      offline: 'sad'
    }
    for (const [state, mood] of Object.entries(expected)) {
      expect(mapOrbStateToMood(state as KuboOrbState)).toBe(mood)
    }
  })

  it('uses offline > toolCalling > thinking > answered > alert > hover > idle', () => {
    expect(resolveKuboOrbState({ ...none, offline: true, toolCalling: true, thinking: true })).toBe('offline')
    expect(resolveKuboOrbState({ ...none, toolCalling: true, thinking: true })).toBe('toolCalling')
    expect(resolveKuboOrbState({ ...none, thinking: true, answered: true })).toBe('thinking')
    expect(resolveKuboOrbState({ ...none, answered: true, alert: true })).toBe('answered')
    expect(resolveKuboOrbState({ ...none, alert: true, hover: true })).toBe('alert')
    expect(resolveKuboOrbState({ ...none, hover: true })).toBe('hover')
    expect(resolveKuboOrbState(none)).toBe('idle')
  })
})
