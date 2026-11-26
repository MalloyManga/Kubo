import { describe, expect, it } from 'vitest'
import rawExpressionsData from '../assets/kubo-expressions.json'
import {
  getBridgeSegmentForMoods,
  KUBO_BRIDGE_END_FRAME,
  mapOrbStateToMood,
  prepareOrbLottieData,
  resolveKuboOrbState,
  type KuboOrbState
} from './kubo-lottie'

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

  it('builds true keyframe bridge segments between settled expression poses', () => {
    const prepared = prepareOrbLottieData(rawExpressionsData)
    expect(prepared.op).toBe(KUBO_BRIDGE_END_FRAME)
    const bridge = getBridgeSegmentForMoods('unimpressed', 'skeptical')
    expect(bridge).not.toBeNull()
    expect(getBridgeSegmentForMoods('skeptical', 'skeptical')).toBeNull()

    const face = prepared.assets?.find((asset) => asset.nm === 'Pre-comp 2') as {
      layers?: Array<{
        nm?: string
        masksProperties?: Array<{ pt?: { k?: Array<{ t: number; s: unknown }> } }>
      }>
    } | undefined
    const eye = face?.layers?.find((layer) => layer.nm === 'Eye R')
    const keyframes = eye?.masksProperties?.[0]?.pt?.k
    const fromSettled = keyframes?.find((keyframe) => keyframe.t === 0)?.s
    const toSettled = keyframes?.find((keyframe) => keyframe.t === 288)?.s
    const bridgeStart = keyframes?.find((keyframe) => keyframe.t === bridge?.[0])?.s
    const bridgeEnd = keyframes?.find((keyframe) => keyframe.t === bridge?.[1])?.s
    expect(bridgeStart).toEqual(fromSettled)
    expect(bridgeEnd).toEqual(toSettled)
  })
})
