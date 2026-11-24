import { describe, expect, it } from 'vitest'
import { createAnalysisCacheKey, MemoryAnalysisCache } from './cache'
import type { AnalysisResult, ImagePayload } from './types'

const image: ImagePayload = {
  dataUrl: 'data:image/png;base64,abc',
  mimeType: 'image/png',
  width: 800,
  height: 200
}

const result: AnalysisResult = {
  sourceLanguage: '日语',
  originalText: '日本語',
  summary: '关于日语的文本。',
  translation: '日语',
  words: [],
  grammarPoints: []
}

describe('MemoryAnalysisCache', () => {
  it('returns the latest value for the same key', async () => {
    const cache = new MemoryAnalysisCache()
    const key = createAnalysisCacheKey(image, 'lm-studio', 'N5')

    await cache.set(key, result)
    expect(await cache.get(key)).toEqual(result)
  })

  it('separates cached analysis by learner level', () => {
    expect(createAnalysisCacheKey(image, 'lm-studio', 'N5'))
      .not.toBe(createAnalysisCacheKey(image, 'lm-studio', 'N4'))
  })

  it('evicts the least recently used entry', async () => {
    const cache = new MemoryAnalysisCache(2)
    await cache.set('a', result)
    await cache.set('b', result)
    await cache.get('a')
    await cache.set('c', result)

    expect(await cache.get('b')).toBeUndefined()
    expect(await cache.get('a')).toEqual(result)
  })
})
