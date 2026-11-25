import { afterEach, describe, expect, it, vi } from 'vitest'
import { DeepSeekProvider } from './deepseek-provider'
import { LMStudioProvider } from './lm-studio-provider'
import { OpenAICompatibleProvider } from './openai-compatible-provider'

const validPayload = {
  choices: [{
    message: {
      content: JSON.stringify({
        sourceLanguage: '日语',
        originalText: '日本語',
        summary: '关于日语的文本。',
        translation: '日语',
        words: [{
          surface: '新しい',
          reading: 'あたらしい',
          lemma: '新し',
          partOfSpeech: '形容詞',
          meaning: '新的',
          isKnown: false
        }],
        grammarPoints: [],
        confidence: 0.9
      })
    }
  }]
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OpenAICompatibleProvider', () => {
  const input = {
    image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
    level: 'N5'
  } as const

  it('sends a Bearer header when an API key is configured', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => validPayload })
    vi.stubGlobal('fetch', fetchMock)
    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://example.test/v1',
      model: 'vision',
      apiKey: 'test-key'
    })

    await provider.analyze(input)

    expect(fetchMock.mock.calls[0]?.[1]?.headers.Authorization).toBe('Bearer test-key')
  })

  it('omits Authorization when no API key is configured', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => validPayload })
    vi.stubGlobal('fetch', fetchMock)
    const provider = new OpenAICompatibleProvider({ baseUrl: 'http://localhost/v1', model: 'vision' })

    await provider.analyze(input)

    expect(fetchMock.mock.calls[0]?.[1]?.headers).not.toHaveProperty('Authorization')
  })

  it('isolates cache identities by provider, model, and base URL', () => {
    const first = new OpenAICompatibleProvider({ baseUrl: 'https://one.test/v1', model: 'vision' })
    const otherModel = new OpenAICompatibleProvider({ baseUrl: 'https://one.test/v1', model: 'other' })
    const otherUrl = new OpenAICompatibleProvider({ baseUrl: 'https://two.test/v1', model: 'vision' })

    expect(new Set([first.name, otherModel.name, otherUrl.name]).size).toBe(3)
    expect(first.name).toContain('vision')
    expect(first.name).toContain('https://one.test/v1')
  })
})

describe('DeepSeekProvider', () => {
  it('uses DeepSeek defaults, json_object, and the existing base64 image format', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => validPayload })
    vi.stubGlobal('fetch', fetchMock)
    const provider = new DeepSeekProvider({ apiKey: 'test-key' })

    const result = await provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.deepseek.com/chat/completions',
      expect.objectContaining({ method: 'POST' })
    )
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string)
    expect(body.model).toBe('deepseek-flash')
    expect(body.max_tokens).toBe(2048)
    expect(body.response_format).toEqual({ type: 'json_object' })
    expect(body.messages[0].content).toContain('JSON')
    expect(body.messages[1].content[1]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,abc' }
    })
    expect(result.words[0]?.lemma).toBe('新しい')
    expect(provider.name).toContain('deepseek-flash')
    expect(provider.name).toContain('https://api.deepseek.com')
  })
})

describe('LMStudioProvider', () => {
  it('sends an OpenAI-compatible multimodal request and parses the result', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => validPayload
    })
    vi.stubGlobal('fetch', fetchMock)

    const provider = new LMStudioProvider({
      baseUrl: 'http://127.0.0.1:1234/v1',
      model: 'test-vlm'
    })
    const result = await provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })

    expect(result.translation).toBe('日语')
    expect(result.words[0]?.lemma).toBe('新しい')
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:1234/v1/chat/completions',
      expect.objectContaining({ method: 'POST' })
    )
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      model: string
      response_format: { type: string }
    }
    expect(body.model).toBe('test-vlm')
    expect(body.response_format.type).toBe('json_schema')
  })

  it('omits phonetic readings for languages that do not use them', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              sourceLanguage: '英语',
              originalText: 'learn',
              summary: '学习。',
              translation: '学习',
              words: [{
                surface: 'learn',
                reading: '林',
                lemma: 'learn',
                partOfSpeech: '动词',
                meaning: '学习',
                isKnown: false
              }],
              grammarPoints: []
            })
          }
        }]
      })
    }))

    const provider = new LMStudioProvider({
      baseUrl: 'http://127.0.0.1:1234/v1',
      model: 'test-vlm'
    })
    const result = await provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })

    expect(result.words[0]?.reading).toBeUndefined()
  })

  it('rejects whitespace-only model content', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '   ' } }] })
    }))

    const provider = new DeepSeekProvider({ apiKey: 'test-key' })
    await expect(provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })).rejects.toThrow('未返回有效分析内容')
  })

  it('rejects invalid model JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'not-json' } }] })
    }))

    const provider = new LMStudioProvider({
      baseUrl: 'http://127.0.0.1:1234/v1',
      model: 'test-vlm'
    })

    await expect(provider.analyze({
      image: { dataUrl: 'data:image/png;base64,abc', mimeType: 'image/png' },
      level: 'N5'
    })).rejects.toThrow()
  })
})
