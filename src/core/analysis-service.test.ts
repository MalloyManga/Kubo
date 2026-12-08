import { describe, expect, it, vi } from 'vitest'
import { AnalysisService } from './analysis-service'
import { MemoryAnalysisCache } from './cache'
import type { AnalysisResult, ImagePayload, InferenceProvider } from './types'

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
  translation: '选择文章。'
}

function createProvider(): InferenceProvider {
  return {
    name: 'test',
    analyze: vi.fn().mockResolvedValue(rawResult)
  }
}

describe('AnalysisService', () => {
  it('calls the provider once and serves the second request from cache', async () => {
    const provider = createProvider()
    const service = new AnalysisService(provider, new MemoryAnalysisCache())

    const first = await service.analyze(image)
    const second = await service.analyze(image)

    expect(provider.analyze).toHaveBeenCalledTimes(1)
    expect(first.fromCache).toBe(false)
    expect(second.fromCache).toBe(true)
    expect(second.result).toEqual(rawResult)
  })
})
