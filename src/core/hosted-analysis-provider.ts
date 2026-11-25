import { normalizeAnalysisResult } from './openai-compatible-provider'
import { parseAnalysisResult } from './schema'
import type { AnalysisResult, InferenceProvider, ProviderInput } from './types'

export interface HostedAnalysisProviderConfig {
  baseUrl: string
  timeoutMs?: number
}

export class HostedAnalysisProvider implements InferenceProvider {
  readonly name: string

  constructor(private readonly config: HostedAnalysisProviderConfig) {
    this.name = `hosted-analysis:${config.baseUrl}`
  }

  async analyze(input: ProviderInput): Promise<AnalysisResult> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 60_000)

    try {
      const response = await fetch(`${this.config.baseUrl.replace(/\/$/, '')}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          image: input.image.dataUrl,
          level: input.level
        })
      })

      const payload = await response.json() as {
        result?: unknown
        error?: string
      }
      if (!response.ok) {
        throw new Error(payload.error === 'rate_limited' ? '请求过于频繁，请稍后再试。' : '分析服务暂时不可用，请稍后重试。')
      }

      return normalizeAnalysisResult(parseAnalysisResult(payload.result))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error('分析服务请求超时')
      }
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }
}
