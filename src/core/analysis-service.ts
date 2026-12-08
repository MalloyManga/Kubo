import { createAnalysisCacheKey, type AnalysisCache } from './cache'
import type { AnalysisResult, ImagePayload, InferenceProvider } from './types'

export interface AnalysisOutcome {
  result: AnalysisResult
  fromCache: boolean
}

export class AnalysisService {
  constructor(
    private readonly provider: InferenceProvider,
    private readonly cache: AnalysisCache
  ) {}

  async analyze(image: ImagePayload): Promise<AnalysisOutcome> {
    const key = createAnalysisCacheKey(image, this.provider.name)
    const cached = await this.cache.get(key)
    const result = cached ?? await this.provider.analyze({ image })

    if (!cached) {
      await this.cache.set(key, result)
    }

    return {
      result,
      fromCache: Boolean(cached)
    }
  }

  async clearCache(): Promise<void> {
    await this.cache.clear()
  }
}
