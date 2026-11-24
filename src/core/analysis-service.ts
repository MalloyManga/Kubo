import { createAnalysisCacheKey, type AnalysisCache } from './cache'
import { filterAnalysis } from './filter'
import type { AnalysisResult, ImagePayload, InferenceProvider, UserProfile } from './types'

export interface AnalysisOutcome {
  result: AnalysisResult
  fromCache: boolean
}

export class AnalysisService {
  constructor(
    private readonly provider: InferenceProvider,
    private readonly cache: AnalysisCache
  ) {}

  async analyze(image: ImagePayload, profile: UserProfile): Promise<AnalysisOutcome> {
    const key = createAnalysisCacheKey(image, this.provider.name, profile.level)
    const cached = await this.cache.get(key)
    const rawResult = cached ?? await this.provider.analyze({ image, level: profile.level })

    if (!cached) {
      await this.cache.set(key, rawResult)
    }

    return {
      result: filterAnalysis(rawResult, profile),
      fromCache: Boolean(cached)
    }
  }

  async clearCache(): Promise<void> {
    await this.cache.clear()
  }
}
