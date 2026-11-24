import { analysisResultJsonSchema, parseAnalysisResult } from './schema'
import type { AnalysisResult, InferenceProvider, ProviderInput, WordAnalysis } from './types'

export interface LMStudioProviderConfig {
  baseUrl: string
  model: string
  timeoutMs?: number
}

const SYSTEM_PROMPT = `你是日语学习分析器。分析图片中的日文，只返回合法 JSON，不要 Markdown。
严格要求：
- originalText 必须按图片逐字转录，不纠正、不补写、不翻译。
- 先逐字转录 originalText 并保留原有换行；再从 originalText 选词，最终 words 数组不得超过 6 个，超限必须删到 6 个以内；grammarPoints 数组不得超过 2 个，不足不必补足。
- surface 必须是 originalText 中逐字存在的连续片段，禁止用 lemma 或变形后的词替代 surface。
- 优先有学习价值的实词和明确句型，跳过低价值助词；不要逐词列举。
- reading 使用日文假名；lemma 使用完整规范原型，禁止截断词尾，形容词使用终止形。
- evidence 只允许日文文字和日文标点，必须是 originalText 中逐字存在的连续片段，绝不可包含中文字符、改写或省略号。
JSON 字段：
{
  "originalText": "图片中的日文原文",
  "translation": "自然中文翻译",
  "words": [{
    "surface": "原文中的词形",
    "reading": "读音，可为空",
    "lemma": "原型，可为空",
    "partOfSpeech": "词性",
    "meaning": "当前语境中的中文释义",
    "isKnown": false
  }],
  "grammarPoints": [{
    "pattern": "语法句型",
    "evidence": "原文证据片段",
    "explanation": "中文解释",
    "isKnown": false
  }],
  "confidence": 0.0
}
words 只列有学习价值的词，grammarPoints 只列明确存在的句型。isKnown 永远填 false。`

function normalizeWordLemma(word: WordAnalysis): WordAnalysis {
  if (word.partOfSpeech?.includes('形容詞')
    && word.lemma?.endsWith('し')
    && word.surface.endsWith('しい')) {
    return { ...word, lemma: `${word.lemma}い` }
  }
  return word
}

export class LMStudioProvider implements InferenceProvider {
  readonly name: string

  constructor(private readonly config: LMStudioProviderConfig) {
    this.name = `lm-studio:${config.model}`
  }

  async analyze(input: ProviderInput): Promise<AnalysisResult> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 60_000)

    try {
      const response = await fetch(`${this.config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0.2,
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'studylens_analysis',
              strict: true,
              schema: analysisResultJsonSchema
            }
          },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: `学习者等级：${input.level}。请分析这张截图。` },
                { type: 'image_url', image_url: { url: input.image.dataUrl } }
              ]
            }
          ]
        })
      })

      if (!response.ok) {
        throw new Error(`LM Studio 请求失败：HTTP ${response.status}`)
      }

      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const content = payload.choices?.[0]?.message?.content
      if (!content) {
        throw new Error('LM Studio 未返回分析内容')
      }

      const result = parseAnalysisResult(JSON.parse(content))
      return { ...result, words: result.words.map(normalizeWordLemma) }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error('LM Studio 请求超时')
      }
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }
}
