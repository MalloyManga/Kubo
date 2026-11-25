const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions'
const MAX_BODY_BYTES = 8 * 1024 * 1024
const MAX_IMAGE_CHARS = 7 * 1024 * 1024
const RATE_LIMIT = 20
const RATE_WINDOW_MS = 60_000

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

function responseJson(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin'
    }
  })
}

function clientKey(request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'anonymous'
}

function isRateLimited(buckets, key, now) {
  const timestamps = (buckets.get(key) ?? []).filter((time) => now - time < RATE_WINDOW_MS)
  if (timestamps.length >= RATE_LIMIT) {
    buckets.set(key, timestamps)
    return true
  }
  timestamps.push(now)
  buckets.set(key, timestamps)
  return false
}

function validatePayload(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('请求体必须是 JSON 对象')
  if (typeof payload.image !== 'string' || !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(payload.image)) {
    throw new Error('image 必须是受支持的 base64 data URL')
  }
  if (payload.image.length > MAX_IMAGE_CHARS) throw new Error('图片过大')
  if (!['N5', 'N4', 'N3'].includes(payload.level)) throw new Error('level 无效')
}

function validateResult(result) {
  if (!result || typeof result !== 'object') return false
  if (!['sourceLanguage', 'originalText', 'summary', 'translation'].every((key) => typeof result[key] === 'string' && result[key].trim())) {
    return false
  }
  if (!Array.isArray(result.words) || !Array.isArray(result.grammarPoints)) return false
  if (typeof result.confidence !== 'number') return false
  return result.words.every((word) => word
    && typeof word.surface === 'string'
    && typeof word.meaning === 'string'
    && typeof word.isKnown === 'boolean')
    && result.grammarPoints.every((point) => point
      && typeof point.pattern === 'string'
      && typeof point.evidence === 'string'
      && typeof point.explanation === 'string'
      && typeof point.isKnown === 'boolean')
}

export function createHandler(env = {}, options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch
  const buckets = new Map()

  return async function handleRequest(request) {
    const url = new URL(request.url)

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '600',
          Vary: 'Origin'
        }
      })
    }

    if (request.method === 'GET' && url.pathname.endsWith('/health')) {
      return responseJson({ ok: true })
    }

    if (!url.pathname.endsWith('/analyze')) {
      return responseJson({ error: 'not_found' }, 404)
    }
    if (request.method !== 'POST') {
      return responseJson({ error: 'method_not_allowed' }, 405)
    }
    if (isRateLimited(buckets, clientKey(request), Date.now())) {
      return responseJson({ error: 'rate_limited' }, 429)
    }

    const apiKey = env.DEEPSEEK_API_KEY
    if (!apiKey) {
      return responseJson({ error: 'service_not_configured' }, 503)
    }

    const contentLength = Number(request.headers.get('content-length') ?? 0)
    if (contentLength > MAX_BODY_BYTES) {
      return responseJson({ error: 'payload_too_large' }, 413)
    }

    try {
      const rawBody = await request.text()
      if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
        return responseJson({ error: 'payload_too_large' }, 413)
      }

      let payload
      try {
        payload = JSON.parse(rawBody)
        validatePayload(payload)
      } catch (error) {
        return responseJson({ error: error instanceof Error ? error.message : 'invalid_payload' }, 400)
      }

      const upstream = await fetchImpl(DEEPSEEK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          model: 'deepseek-flash',
          max_tokens: 2048,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: `分析深度：${payload.level}。请分析这张截图。` },
                { type: 'image_url', image_url: { url: payload.image } }
              ]
            }
          ]
        })
      })

      if (!upstream.ok) {
        return responseJson({ error: 'upstream_error' }, 502)
      }

      const completion = await upstream.json()
      const content = completion.choices?.[0]?.message?.content
      if (!content?.trim()) {
        return responseJson({ error: 'empty_upstream_result' }, 502)
      }

      let result
      try {
        result = JSON.parse(content)
      } catch {
        return responseJson({ error: 'invalid_upstream_json' }, 502)
      }
      if (!validateResult(result)) {
        return responseJson({ error: 'invalid_upstream_result' }, 502)
      }

      return responseJson({ result })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        return responseJson({ error: 'upstream_timeout' }, 504)
      }
      return responseJson({ error: 'internal_error' }, 500)
    }
  }
}
