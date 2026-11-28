import { describe, expect, it } from 'vitest'
import { getCompassOffset, snapCompassIndex, wrapPresetIndex } from './kubo-agent-compass'

describe('Kubo agent compass', () => {
  it('places the focused preset at the center and neighbors along the arc', () => {
    expect(getCompassOffset(2, 2, 5)).toBe(0)
    expect(getCompassOffset(3, 2, 5)).toBe(1)
    expect(getCompassOffset(1, 2, 5)).toBe(-1)
    expect(getCompassOffset(0, 4, 5)).toBe(1)
    expect(getCompassOffset(4, 0, 5)).toBe(-1)
  })

  it('snaps to the nearest preset in either drag direction', () => {
    expect(snapCompassIndex(0, 0.2, 5)).toBe(0)
    expect(snapCompassIndex(0, 0.72, 5)).toBe(1)
    expect(snapCompassIndex(0, -0.72, 5)).toBe(4)
    expect(snapCompassIndex(4, 1, 5)).toBe(0)
    expect(snapCompassIndex(0, -1, 5)).toBe(4)
  })

  it('wraps repeated drags without leaving the five-preset roster', () => {
    expect(wrapPresetIndex(5, 5)).toBe(0)
    expect(wrapPresetIndex(-1, 5)).toBe(4)
    expect(snapCompassIndex(0, 12, 5)).toBe(2)
    expect(snapCompassIndex(2, -12, 5)).toBe(0)
  })
})
