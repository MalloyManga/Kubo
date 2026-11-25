import { analysisResultJsonSchema, parseAnalysisResult } from './schema'
import type { AnalysisResult, InferenceProvider, ProviderInput, WordAnalysis } from './types'

export interface OpenAICompatibleProviderConfig {
  baseUrl: string
  model: string
  apiKey?: string
  timeoutMs?: number
  maxTokens?: number
  providerName?: string
  responseFormat?: 'json_schema' | 'json_object'
}

const SYSTEM_PROMPT = `你是通用内容学习分析器。分析图片中的任意文本，自动识别来源语言，只返回合法 JSON，不要 Markdown。
严格要求：
- sourceLanguage 填写图片原文的语言名称，例如日语、英语、中文、韩语。
- originalText 必须按图片逐字转录并保留原有换行，不纠正、不补写、不翻译。
- summary 用简洁中文概括主要内容；translation 提供自然中文翻译。
- 再从 originalText 提取关键概念，最终 words 数组不得超过 6 个，超限必须删到 6 个以内；grammarPoints 数组不得超过 2 个，不足不必补足。
- surface 必须是 originalText 中逐字存在的连续片段，禁止用 lemma 或变形后的词替代 surface。
- 优先有学习价值的概念和明确规则，跳过低价值虚词；不要逐词列举。
- reading 使用来源语言的读音体系；lemma 使用完整规范原型，禁止截断词尾。
- evidence 必须是 originalText 中逐字存在的连续片段，不可改写或使用省略号。
JSON 字段：
{
  "sourceLanguage": "来源语言",
  "originalText": "图片中的原文",
  "summary": "中文摘要",
  "translation": "自然中文翻译",
  "words": [{
    "surface": "原文中的概念",
    "reading": "读音，可为空",
    "lemma": "规范形式，可为空",
    "partOfSpeech": "类型",
    "meaning": "当前语境中的中文释义",
    "isKnown": false
  }],
  "grammarPoints": [{
    "pattern": "规则或句型",
    "evidence": "原文证据片段",
    "explanation": "中文解释",
    "isKnown": false
  }],
  "confidence": 0.0
}
words 只列关键概念，grammarPoints 只列明确存在的规则。isKnown 永远填 false。`

const READING_LANGUAGES = new Set(['日语', '韩语', '中文', '汉语'])

function normalizeWordLemma(word: WordAnalysis): WordAnalysis {
  if (word.partOfSpeech?.includes('形容詞')
    && word.lemma?.endsWith('し')
    && word.surface.endsWith('しい')) {
    return { ...word, lemma: `${word.lemma}い` }
  }
  return word
}

export function normalizeAnalysisResult(result: AnalysisResult): AnalysisResult {
  return {
    ...result,
    words: result.words.map((word) => {
      const normalized = normalizeWordLemma(word)
      return READING_LANGUAGES.has(result.sourceLanguage)
        ? normalized
        : { ...normalized, reading: undefined }
    })
  }
}

export class OpenAICompatibleProvider implements InferenceProvider {
  readonly name: string
  private readonly baseUrl: string
  private readonly providerName: string

  constructor(protected readonly config: OpenAICompatibleProviderConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '')
    this.providerName = config.providerName ?? 'openai-compatible'
    this.name = `${this.providerName}:${config.model}:${this.baseUrl}`
  }

  async analyze(input: ProviderInput): Promise<AnalysisResult> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 60_000)
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const apiKey = this.config.apiKey?.trim()
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`
    }

    const responseFormat = this.config.responseFormat ?? 'json_schema'

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: this.config.model,
          max_tokens: this.config.maxTokens ?? 2048,
          temperature: 0.2,
          response_format: responseFormat === 'json_schema' ? {
            type: 'json_schema',
            json_schema: {
              name: 'studylens_analysis',
              strict: true,
              schema: analysisResultJsonSchema
            }
          } : { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: `分析深度：${input.level}。请分析这张截图。` },
                { type: 'image_url', image_url: { url: input.image.dataUrl } }
              ]
            }
          ]
        })
      })

      if (!response.ok) {
        throw new Error(`${this.providerName} 请求失败：HTTP ${response.status}`)
      }

      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const content = payload.choices?.[0]?.message?.content
      if (!content?.trim()) {
        throw new Error(`${this.providerName} 未返回有效分析内容`)
      }

      return normalizeAnalysisResult(parseAnalysisResult(JSON.parse(content)))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error(`${this.providerName} 请求超时`)
      }
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }
}
