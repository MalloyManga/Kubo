import { describe, expect, it, vi } from 'vitest'
import { AnalysisService } from './analysis-service'
import { MemoryAnalysisCache } from './cache'
import type { AnalysisResult, ImagePayload, InferenceProvider, UserProfile } from './types'

const image: ImagePayload = {
  dataUrl: 'data:image/png;base64,abc',
  mimeType: 'image/png',
  width: 800,
  height: 200
}

const rawResult: AnalysisResult = {
  sourceLanguage: '日语',
  originalText: '文章を選択します。',
  summary: '选择一段文章。',
  translation: '选择文章。',
  words: [{ surface: '文章', meaning: '文章', isKnown: false }],
  grammarPoints: []
}

function createProvider(): InferenceProvider {
  return {
    name: 'test',
    analyze: vi.fn().mockResolvedValue(rawResult)
  }
}

const profile: UserProfile = {
  level: 'N5',
  knownWords: [],
  knownGrammar: [],
  reviewItems: []
}

describe('AnalysisService', () => {
  it('calls the provider once and re-filters cached results after profile changes', async () => {
    const provider = createProvider()
    const service = new AnalysisService(provider, new MemoryAnalysisCache())

    const first = await service.analyze(image, profile)
    const second = await service.analyze(image, { ...profile, knownWords: ['文章'] })

    expect(provider.analyze).toHaveBeenCalledTimes(1)
    expect(first.fromCache).toBe(false)
    expect(second.fromCache).toBe(true)
    expect(first.result.words[0]?.isKnown).toBe(false)
    expect(second.result.words[0]?.isKnown).toBe(true)
  })
})
