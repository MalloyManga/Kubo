import { describe, expect, it } from 'vitest'
import {
  PROMO_BANNER_SRC,
  PROMO_COPY,
  PROMO_FEATURES,
  PROMO_KUBORS,
  PROMO_PLATFORMS,
  PROMO_PRICING_PLANS,
  PROMO_SLOGAN,
  getDownloadPreviewMessage,
  getPromoCopy
} from './promo-data'

describe('promo-data', () => {
  it('exposes Kubo your world slogan, banner path, and core workstation features', () => {
    expect(PROMO_SLOGAN).toBe('Kubo your world')
    expect(PROMO_BANNER_SRC).toMatch(/^\/assets\/aistudio\//)
    expect(PROMO_FEATURES.map((f) => f.id)).toEqual(['sources', 'canvas', 'agent', 'memory'])
  })

  it('includes all five Kubor personalities and four pricing tiers matching built-in pricing', () => {
    expect(PROMO_KUBORS).toHaveLength(5)
    expect(PROMO_KUBORS.map((item) => item.id)).toEqual(['kubor', 'kubi', 'kubo-circle', 'kube', 'kumo'])
    expect(PROMO_PRICING_PLANS.map((plan) => plan.id)).toEqual(['seed', 'block', 'chunk', 'world'])
    expect(PROMO_PRICING_PLANS.find((plan) => plan.featured)?.id).toBe('chunk')
  })

  it('provides full bilingual promo copy focused on personalized workstation & agent without meta leaks', () => {
    expect(Object.keys(PROMO_COPY)).toEqual(['zh', 'en'])
    const zh = getPromoCopy('zh')
    const en = getPromoCopy('en')
    expect(zh.workstationTitle).toContain('自由工作站')
    expect(en.heroSubtitle).toContain('Personal Agent')
    const serialized = JSON.stringify({ PROMO_COPY, PROMO_FEATURES, PROMO_PLATFORMS })
    expect(serialized).not.toMatch(/比赛|八类|24px|Electron/)
  })

  it('covers Windows and Android download placeholders without external URLs', () => {
    expect(PROMO_PLATFORMS.map((p) => p.id)).toEqual(['windows', 'android'])
    expect(getDownloadPreviewMessage('windows', 'zh')).toMatch(/Windows/)
    expect(getDownloadPreviewMessage('android', 'en')).toMatch(/APK|Android/)
  })
})
