import type { AnalysisResult, ImagePayload } from './types'

export interface AnalysisCache {
  get(key: string): Promise<AnalysisResult | undefined>
  set(key: string, value: AnalysisResult): Promise<void>
  clear(): Promise<void>
}

export class MemoryAnalysisCache implements AnalysisCache {
  private readonly values = new Map<string, AnalysisResult>()

  constructor(private readonly maxEntries = 50) {}

  async get(key: string): Promise<AnalysisResult | undefined> {
    const value = this.values.get(key)
    if (!value) return undefined
    this.values.delete(key)
    this.values.set(key, value)
    return value
  }

  async set(key: string, value: AnalysisResult): Promise<void> {
    this.values.delete(key)
    this.values.set(key, value)
    while (this.values.size > this.maxEntries) {
      const oldest = this.values.keys().next().value
      if (oldest === undefined) break
      this.values.delete(oldest)
    }
  }

  async clear(): Promise<void> {
    this.values.clear()
  }
}

function hashDataUrl(dataUrl: string): string {
  let hash = 2166136261
  for (let index = 0; index < dataUrl.length; index += 1) {
    hash ^= dataUrl.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16)
}

export function createAnalysisCacheKey(image: ImagePayload, providerName: string, level: string): string {
  return `${providerName}:${level}:${image.width ?? '?'}:${image.height ?? '?'}:${hashDataUrl(image.dataUrl)}`
}
