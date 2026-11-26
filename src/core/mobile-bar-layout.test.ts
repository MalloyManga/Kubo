import { describe, expect, it } from 'vitest'
import {
  getMobileSearchCapsuleClipPath,
  getMobileSearchCapsuleWidth,
  MOBILE_BAR_BUTTON_SIZE,
  MOBILE_BAR_GAP
} from './mobile-bar-layout'

describe('mobile search capsule layout', () => {
  it('keeps the opposite action button outside the expanded capsule', () => {
    expect(getMobileSearchCapsuleWidth(390)).toBe(390 - MOBILE_BAR_BUTTON_SIZE - MOBILE_BAR_GAP)
    expect(getMobileSearchCapsuleWidth(320)).toBe(320 - MOBILE_BAR_BUTTON_SIZE - MOBILE_BAR_GAP)
  })

  it('clips from the left when search is on the left', () => {
    expect(getMobileSearchCapsuleClipPath({ swapActions: false, open: false }))
      .toBe('inset(0 calc(100% - 44px) 0 0 round 22px)')
    expect(getMobileSearchCapsuleClipPath({ swapActions: false, open: true }))
      .toBe('inset(0 0 0 0 round 22px)')
  })

  it('clips from the right when search is on the right', () => {
    expect(getMobileSearchCapsuleClipPath({ swapActions: true, open: false }))
      .toBe('inset(0 0 0 calc(100% - 44px) round 22px)')
    expect(getMobileSearchCapsuleClipPath({ swapActions: true, open: true }))
      .toBe('inset(0 0 0 0 round 22px)')
  })
})
