import { normalizeAnalysisResult } from './openai-compatible-provider'
import { parseAnalysisResult } from './schema'
import { AUTH_SESSION_STORAGE_KEY } from './auth-client'
import type { AnalysisResult, InferenceProvider, ProviderInput } from './types'

export interface HostedAnalysisProviderConfig {
  baseUrl: string
  timeoutMs?: number
}

function readSessionToken(): string | null {
  try {
    return globalThis.sessionStorage?.getItem(AUTH_SESSION_STORAGE_KEY) ?? null
  } catch {
    return null
  }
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
      const token = readSessionToken()
      const response = await fetch(`${this.config.baseUrl.replace(/\/$/, '')}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        signal: controller.signal,
        body: JSON.stringify({
          image: input.image.dataUrl,
          level: input.level
        })
      })

      let payload: { result?: unknown, error?: string }
      try {
        payload = await response.json() as typeof payload
      } catch {
        throw new Error(response.ok ? '分析服务返回了无法识别的结果，请重试。' : '分析服务暂时不可用，请稍后重试。')
      }

      if (!response.ok) {
        const messages: Record<string, string> = {
          unauthorized: '登录状态已失效，请重新登录。',
          rate_limited: '请求过于频繁，请稍后再试。',
          payload_too_large: '图片过大，请缩小截图后重试。',
          upstream_timeout: '分析服务响应超时，请稍后重试。',
          storage_unavailable: '分析服务暂时不可用，请稍后重试。'
        }
        throw new Error(messages[payload.error ?? ''] ?? '分析服务暂时不可用，请稍后重试。')
      }

      try {
        return normalizeAnalysisResult(parseAnalysisResult(payload.result))
      } catch {
        throw new Error('分析结果格式异常，请重新截图后重试。')
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('分析服务请求超时')
      }
      if (error instanceof TypeError) {
        throw new Error('无法连接分析服务，请检查网络后重试。')
      }
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }
}
