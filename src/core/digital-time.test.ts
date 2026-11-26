import { describe, expect, it } from 'vitest'
import {
  formatDigitalTime,
  getClockParts,
  getCountdownDigitAsset,
  getCountdownParts,
  getRemainingSeconds
} from './digital-time'

describe('countdown digit assets', () => {
  it('maps every digit to its own extracted SVG', () => {
    for (let digit = 0; digit <= 9; digit += 1) {
      expect(getCountdownDigitAsset(digit)).toMatch(new RegExp(`digit-${digit}\\.svg$`))
    }
  })

  it('clamps invalid digit input to a valid asset', () => {
    expect(getCountdownDigitAsset(-1)).toMatch(/digit-0\.svg$/)
    expect(getCountdownDigitAsset(12)).toMatch(/digit-9\.svg$/)
  })
})

describe('digital time formatting', () => {
  it('formats local clock parts with zero padding', () => {
    expect(getClockParts(new Date(2026, 10, 27, 3, 4, 5))).toEqual({
      hours: '03',
      minutes: '04',
      seconds: '05'
    })
  })

  it('formats countdown parts and clamps negative values', () => {
    expect(getCountdownParts(3661)).toEqual({ hours: '01', minutes: '01', seconds: '01' })
    expect(getCountdownParts(-5)).toEqual({ hours: '00', minutes: '00', seconds: '00' })
  })

  it('calculates remaining seconds from date targets', () => {
    expect(getRemainingSeconds('2026-11-27T00:01:05.000Z', Date.parse('2026-11-27T00:00:00.000Z'))).toBe(65)
    expect(getRemainingSeconds('invalid', 0)).toBe(0)
  })

  it('formats compact and full time strings', () => {
    expect(formatDigitalTime({ hours: '01', minutes: '02', seconds: '03' }, false)).toBe('01:02')
    expect(formatDigitalTime({ hours: '01', minutes: '02', seconds: '03' }, true)).toBe('01:02:03')
  })
})
