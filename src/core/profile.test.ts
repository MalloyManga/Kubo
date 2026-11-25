import { describe, expect, it } from 'vitest'
import { createDefaultProfile, parseUserProfile } from './profile'

const reviewItem = {
  id: 'review-1',
  surface: 'learn',
  meaning: '学习',
  originalText: 'learn English',
  createdAt: '2026-11-25T00:00:00.000Z',
  mastered: false
}

describe('parseUserProfile', () => {
  it('fills missing fields with safe defaults', () => {
    expect(parseUserProfile({ reviewItems: [reviewItem] })).toEqual({
      ...createDefaultProfile(),
      reviewItems: [reviewItem]
    })
  })

  it('rejects malformed review collections instead of crashing the UI', () => {
    expect(() => parseUserProfile({ reviewItems: null })).toThrow()
    expect(() => parseUserProfile({ reviewItems: [{ ...reviewItem, mastered: 'yes' }] })).toThrow()
  })

  it('rejects unknown analysis levels', () => {
    expect(() => parseUserProfile({ level: 'expert' })).toThrow()
  })
})
