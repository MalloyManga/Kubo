import { describe, expect, it } from 'vitest'
import {
  PROMO_BANNER_SRC,
  PROMO_FEATURES,
  PROMO_KUBORS,
  PROMO_PLATFORMS,
  PROMO_PRICING_PLANS,
  PROMO_SLOGAN,
  getDownloadPreviewMessage
} from './promo-data'

describe('promo-data', () => {
  it('exposes Kubo your world slogan, banner path, and core workstation features', () => {
    expect(PROMO_SLOGAN).toBe('Kubo your world')
    expect(PROMO_BANNER_SRC).toMatch(/^\/assets\/aistudio\//)
    expect(PROMO_FEATURES.map((f) => f.id)).toEqual(['agent', 'canvas', 'memory', 'sources'])
  })

  it('includes all five Kubor personalities and four pricing tiers matching built-in pricing', () => {
    expect(PROMO_KUBORS).toHaveLength(5)
    expect(PROMO_KUBORS.map((item) => item.id)).toEqual(['kubor', 'kubi', 'kubo-circle', 'kube', 'kumo'])
    expect(PROMO_PRICING_PLANS.map((plan) => plan.id)).toEqual(['seed', 'block', 'chunk', 'world'])
    expect(PROMO_PRICING_PLANS.find((plan) => plan.featured)?.id).toBe('chunk')
  })

  it('covers Windows and Android download placeholders without external URLs', () => {
    expect(PROMO_PLATFORMS.map((p) => p.id)).toEqual(['windows', 'android'])
    expect(getDownloadPreviewMessage('windows', 'zh')).toMatch(/Windows/)
    expect(getDownloadPreviewMessage('android', 'en')).toMatch(/APK|Android/)
  })
})
