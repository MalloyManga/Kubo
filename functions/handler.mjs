import { handleAgent, HttpError, isRecord } from './agent-handler.mjs'
import {
  createScanRepository,
  handleCronScan,
  handleUserScan,
  validateCronPayload,
  validateManualScanPayload
} from './scan-handler.mjs'
import {
  createAuthRepository,
  handleAuth,
  hasBearerToken,
  requireAuth,
  validateAuthPayload
} from './auth-handler.mjs'
import { createNotificationRepository, handleNotification } from './notification-handler.mjs'
import {
  createStateRepository,
  handleStateGet,
  handleStatePut,
  MAX_STATE_BYTES
} from './state-handler.mjs'

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions'
const MAX_BODY_BYTES = 8 * 1024 * 1024
const MAX_IMAGE_BYTES = 7 * 1024 * 1024
const MAX_IMAGE_CHARS = Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 128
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

function responseJson(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
      ...headers
    }
  })
}

function clientKey(request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || 'anonymous'
}

function isRateLimited(buckets, key, now) {
  if (buckets.size > 1000) {
    for (const [storedKey, timestamps] of buckets) {
      if (!timestamps.some((time) => now - time < RATE_WINDOW_MS)) buckets.delete(storedKey)
    }
  }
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
  if (typeof payload.image !== 'string') throw new Error('image 必须是受支持的 base64 data URL')
  const match = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(payload.image)
  if (!match || match[2].length % 4 !== 0) throw new Error('image 必须是受支持的 base64 data URL')
  if (payload.image.length > MAX_IMAGE_CHARS) throw new Error('图片过大')
  const decoded = atob(match[2])
  if (!decoded.length) throw new Error('图片内容为空')
  if (decoded.length > MAX_IMAGE_BYTES) throw new Error('图片过大')
  if (!['N5', 'N4', 'N3'].includes(payload.level)) throw new Error('level 无效')
}

function validateResult(result) {
  if (!result || typeof result !== 'object') return false
  if (!['sourceLanguage', 'originalText', 'summary', 'translation'].every((key) => typeof result[key] === 'string' && result[key].trim())) {
    return false
  }
  if (!Array.isArray(result.words) || !Array.isArray(result.grammarPoints)) return false
  if (typeof result.confidence !== 'number' || !Number.isFinite(result.confidence) || result.confidence < 0 || result.confidence > 1) return false
  return result.words.slice(0, 6).every((word) => word
    && typeof word.surface === 'string' && word.surface.trim()
    && typeof word.meaning === 'string' && word.meaning.trim()
    && typeof word.isKnown === 'boolean')
    && result.grammarPoints.slice(0, 2).every((point) => point
      && typeof point.pattern === 'string' && point.pattern.trim()
      && typeof point.evidence === 'string' && point.evidence.trim()
      && typeof point.explanation === 'string' && point.explanation.trim()
      && typeof point.isKnown === 'boolean')
}

function createRepositoryResolver(options) {
  let databasePromise
  return async function resolveRepository(kind) {
    if (options[kind]) return options[kind]
    if (options.db) {
      if (kind === 'authRepository') return createAuthRepository(options.db)
      if (kind === 'scanRepository') return createScanRepository(options.db)
      if (kind === 'notificationRepository') return createNotificationRepository(options.db)
      if (kind === 'stateRepository') return createStateRepository(options.db)
      throw new HttpError('database_not_configured', 503)
    }

    if (!databasePromise) {
      databasePromise = (async () => {
        try {
          const { createDatabaseClient } = await import('./_qoder/backend.mjs')
          return createDatabaseClient()
        } catch (error) {
          if (error?.code === 'database_credential_rejected') {
            throw new HttpError('database_credential_rejected', 503)
          }
          throw new HttpError('database_not_configured', 503)
        }
      })().catch((error) => {
        databasePromise = null
        throw error
      })
    }
    const db = await databasePromise
    if (kind === 'authRepository') return createAuthRepository(db)
    if (kind === 'scanRepository') return createScanRepository(db)
    if (kind === 'notificationRepository') return createNotificationRepository(db)
    if (kind === 'stateRepository') return createStateRepository(db)
    throw new HttpError('database_not_configured', 503)
  }
}

function constantTimeEqual(left, right) {
  if (left.length !== right.length) return false
  let difference = 0
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  return difference === 0
}

function authorizeCron(request, secret) {
  if (!secret) throw new HttpError('service_not_configured', 503)
  const match = /^Bearer (\S{1,512})$/.exec(request.headers.get('authorization') ?? '')
  if (!match || !constantTimeEqual(match[1], secret)) throw new HttpError('unauthorized', 401)
}

function routeFor(pathname) {
  if (pathname.endsWith('/analyze')) return 'analyze'
  if (pathname.endsWith('/agent')) return 'agent'
  if (pathname.endsWith('/scan/now')) return 'scan-now'
  if (pathname.endsWith('/scan')) return 'scan'
  if (pathname.endsWith('/auth/request-code')) return 'request-code'
  if (pathname.endsWith('/auth/verify')) return 'verify'
  if (pathname.endsWith('/notifications/web-push')) return 'web-push'
  if (pathname.endsWith('/notifications/android')) return 'android'
  if (pathname.endsWith('/state')) return 'state'
  return null
}

export function createHandler(env = {}, options = {}) {
  const fetchImpl = options.fetch ?? options.modelFetch ?? globalThis.fetch
  const buckets = new Map()
  const now = options.now ?? Date.now
  const randomBytes = options.randomBytes ?? ((size) => crypto.getRandomValues(new Uint8Array(size)))
  const randomUUID = options.randomUUID ?? (() => crypto.randomUUID())
  const resolveRepository = createRepositoryResolver(options)

  return async function handleRequest(request) {
    const url = new URL(request.url)

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '600',
          Vary: 'Origin'
        }
      })
    }

    if (request.method === 'GET' && url.pathname.endsWith('/health')) {
      return responseJson({ ok: true })
    }

    const route = routeFor(url.pathname)
    if (!route) return responseJson({ error: 'not_found' }, 404)
    const notificationRoute = route === 'web-push' || route === 'android'
    const allowedMethods = notificationRoute ? ['POST', 'DELETE'] : route === 'state' ? ['GET', 'PUT', 'POST'] : ['POST']
    if (!allowedMethods.includes(request.method)) return responseJson({ error: 'method_not_allowed' }, 405)
    if (isRateLimited(buckets, clientKey(request), now())) {
      return responseJson({ error: 'rate_limited' }, 429, { 'Retry-After': String(Math.ceil(RATE_WINDOW_MS / 1000)) })
    }
    if ((route === 'agent' || route === 'scan-now' || route === 'state' || notificationRoute) && !hasBearerToken(request)) {
      return responseJson({ error: 'unauthorized' }, 401)
    }

    const apiKey = env.DEEPSEEK_API_KEY
    if (route === 'analyze' && !apiKey) return responseJson({ error: 'service_not_configured' }, 503)

    try {
      if (route === 'scan') authorizeCron(request, env.SCAN_CRON_SECRET)
      const contentLength = Number(request.headers.get('content-length') ?? 0)
      if (contentLength > MAX_BODY_BYTES) return responseJson({ error: 'payload_too_large' }, 413)
      const rawBody = await request.text()
      const bodyBytes = new TextEncoder().encode(rawBody).byteLength
      if (bodyBytes > MAX_BODY_BYTES) return responseJson({ error: 'payload_too_large' }, 413)
      if (route === 'state' && request.method !== 'GET' && bodyBytes > MAX_STATE_BYTES) {
        return responseJson({ error: 'payload_too_large' }, 413)
      }

      let payload
      if (!rawBody.trim()) {
        const allowEmpty = route === 'scan' || route === 'scan-now'
          || (route === 'state' && request.method === 'GET')
          || (notificationRoute && request.method === 'DELETE')
        if (!allowEmpty) return responseJson({ error: 'invalid_json' }, 400)
        payload = {}
      } else {
        try {
          payload = JSON.parse(rawBody)
        } catch {
          return responseJson({ error: 'invalid_json' }, 400)
        }
      }

      if (route === 'analyze') {
        try {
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
          if (upstream.status === 429) {
            return responseJson({ error: 'upstream_rate_limited' }, 429, { 'Retry-After': upstream.headers.get('retry-after') ?? '60' })
          }
          return responseJson({ error: 'upstream_error' }, 502)
        }

        let completion
        try {
          completion = await upstream.json()
        } catch {
          return responseJson({ error: 'invalid_upstream_response' }, 502)
        }
        const content = completion?.choices?.[0]?.message?.content
        if (!content?.trim()) return responseJson({ error: 'empty_upstream_result' }, 502)

        let result
        try {
          result = JSON.parse(content)
        } catch {
          return responseJson({ error: 'invalid_upstream_json' }, 502)
        }
        if (!validateResult(result)) return responseJson({ error: 'invalid_upstream_result' }, 502)
        return responseJson({
          result: {
            ...result,
            words: result.words.slice(0, 6),
            grammarPoints: result.grammarPoints.slice(0, 2)
          }
        })
      }

      if (route === 'agent') {
        const repository = await resolveRepository('authRepository')
        const user = await requireAuth(request, { repository, now })
        return responseJson(await handleAgent(payload, { apiKey, fetchImpl }))
      }
      if (route === 'scan-now') {
        validateManualScanPayload(payload)
        const repository = await resolveRepository('scanRepository')
        const authRepository = await resolveRepository('authRepository')
        const user = await requireAuth(request, { repository: authRepository, now })
        return responseJson(await handleUserScan(payload, {
          user,
          repository,
          apiKey,
          fetchImpl,
          sourceFetch: options.fetch,
          lookup: options.lookup,
          now
        }))
      }
      if (route === 'scan') {
        validateCronPayload(payload)
        const repository = await resolveRepository('scanRepository')
        return responseJson(await handleCronScan(payload, {
          repository,
          apiKey,
          fetchImpl,
          sourceFetch: options.fetch,
          lookup: options.lookup,
          now
        }))
      }
      if (route === 'state') {
        const repository = await resolveRepository('stateRepository')
        const authRepository = await resolveRepository('authRepository')
        const user = await requireAuth(request, { repository: authRepository, now })
        if (request.method === 'GET') return responseJson(await handleStateGet({ user, repository }))
        return responseJson(await handleStatePut(payload, { user, repository, now }))
      }
      if (notificationRoute) {
        const repository = await resolveRepository('notificationRepository')
        const authRepository = await resolveRepository('authRepository')
        const user = await requireAuth(request, { repository: authRepository, now })
        return responseJson(await handleNotification(request.method, route, payload, { user, repository }))
      }

      validateAuthPayload(route, payload)
      const repository = await resolveRepository('authRepository')
      return responseJson(await handleAuth(route, payload, {
        repository,
        sendCode: options.sendCode,
        now,
        randomBytes,
        randomUUID
      }))
    } catch (error) {
      if (error instanceof HttpError) return responseJson({ error: error.code }, error.status, error.headers)
      if (error?.name === 'TimeoutError') return responseJson({ error: 'upstream_timeout' }, 504)
      return responseJson({ error: 'internal_error' }, 500)
    }
  }
}
