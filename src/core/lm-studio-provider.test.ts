import { afterEach, describe, expect, it, vi } from 'vitest'
import { LMStudioProvider } from './lm-studio-provider'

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
