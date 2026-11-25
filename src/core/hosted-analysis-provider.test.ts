import { afterEach, describe, expect, it, vi } from 'vitest'
import { HostedAnalysisProvider } from './hosted-analysis-provider'

const result = {
  sourceLanguage: '英语',
  originalText: 'learn',
  summary: '学习。',
  translation: '学习',
  words: [{ surface: 'learn', reading: '林', meaning: '学习', isKnown: false }],
  grammarPoints: [],
  confidence: 0.9
}

afterEach(() => vi.unstubAllGlobals())

describe('HostedAnalysisProvider', () => {
  it('calls the hosted analyze route without browser credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result })
    })
    vi.stubGlobal('fetch', fetchMock)

    const provider = new HostedAnalysisProvider({ baseUrl: 'https://example.test/functions/v1/app' })
    const analysis = await provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })

    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test/functions/v1/app/analyze',
      expect.objectContaining({ method: 'POST' })
    )
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(options.headers).not.toHaveProperty('Authorization')
    expect(JSON.parse(options.body as string)).toEqual({
      image: 'data:image/png;base64,abc',
      level: 'N5'
    })
    expect(analysis.words[0]?.reading).toBeUndefined()
  })

  it('maps upstream failures to safe user messages', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'rate_limited' })
    }))

    const provider = new HostedAnalysisProvider({ baseUrl: 'https://example.test/functions/v1/app' })
    await expect(provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })).rejects.toThrow('请求过于频繁')
  })

  it('handles non-JSON service errors without exposing parser details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      json: async () => { throw new SyntaxError('Unexpected token') }
    }))

    const provider = new HostedAnalysisProvider({ baseUrl: 'https://example.test/functions/v1/app' })
    await expect(provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })).rejects.toThrow('分析服务暂时不可用')
  })

  it('maps malformed successful responses to a retry message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: { originalText: 'incomplete' } })
    }))

    const provider = new HostedAnalysisProvider({ baseUrl: 'https://example.test/functions/v1/app' })
    await expect(provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })).rejects.toThrow('分析结果格式异常')
  })

  it('maps network failures to a stable user message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    const provider = new HostedAnalysisProvider({ baseUrl: 'https://example.test/functions/v1/app' })
    await expect(provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })).rejects.toThrow('无法连接分析服务')
  })
})
