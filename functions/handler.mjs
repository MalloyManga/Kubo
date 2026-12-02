import { handleAgent, HttpError, isRecord } from './agent-handler.mjs'
import { createAiQuota } from './ai-quota.mjs'
import {
  handleGitHubData,
  handleGitHubOAuthCallback,
  handleGitHubOAuthStart,
  isDemoOwnerRequest
} from './github-handler.mjs'
import { handleDemoWorkspaceGet, handleDemoWorkspacePut } from './demo-workspace-handler.mjs'
import { handleBookmarkPreview } from './bookmark-handler.mjs'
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
  handleLocalAuth,
  hasBearerToken,
  normalizeAppOrigin,
  requireAuth,
  requireAuthOrigin,
  validateAuthPayload
} from './auth-handler.mjs'
import { createNotificationRepository, handleNotification } from './notification-handler.mjs'
import {
  createStateRepository,
  handleStateGet,
  handleStatePut,
  MAX_STATE_BYTES
} from './state-handler.mjs'
import {
  createWorkspaceRepository,
  handleWorkspaceGet,
  handleWorkspacePut,
  MAX_WORKSPACE_BYTES
} from './workspace-handler.mjs'

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions'
const MAX_BODY_BYTES = 8 * 1024 * 1024
const MAX_IMAGE_BYTES = 7 * 1024 * 1024
const MAX_IMAGE_CHARS = Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 128
const RATE_LIMIT = 20
const RATE_WINDOW_MS = 60_000
const LOCAL_CORS_ORIGINS = new Set([
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'https://localhost:5173',
  'http://127.0.0.1:5173',
  'https://127.0.0.1:5173',
  'http://localhost:5174',
  'https://localhost:5174',
  'http://127.0.0.1:5174',
  'https://127.0.0.1:5174'
])

function modelConfigFromEnv(env) {
  const localBaseUrl = env.LM_STUDIO_BASE_URL?.trim()
  if (env.MODEL_PROVIDER === 'lm-studio' || localBaseUrl) {
    return {
      baseUrl: `${(localBaseUrl || 'http://127.0.0.1:1234/v1').replace(/\/+$/, '')}/chat/completions`,
      model: env.LM_STUDIO_MODEL?.trim() || 'qwen/qwen3-vl-8b',
      apiKey: env.LM_STUDIO_API_KEY?.trim() || ''
    }
  }
  return {
    baseUrl: DEEPSEEK_URL,
    model: 'deepseek-flash',
    apiKey: env.DEEPSEEK_API_KEY
  }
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

function responseJson(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
      ...headers
    }
  })
}

function isRequestOrigin(request, origin) {
  if (!origin) return false
  try {
    const forwardedProtocol = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
    const protocol = forwardedProtocol || new URL(request.url).protocol.slice(0, -1)
    const host = request.headers.get('host')
    const candidate = host ? `${protocol}://${host}` : request.url
    return new URL(candidate).origin === origin
  } catch {
    return false
  }
}

function corsHeaders(request, appOrigin) {
  const origin = request.headers.get('origin')
  if (origin) {
    if (origin !== appOrigin && !isRequestOrigin(request, origin) && !LOCAL_CORS_ORIGINS.has(origin)) return { Vary: 'Origin' }
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      Vary: 'Origin'
    }
  }
  if (request.headers.has('cookie') || request.headers.has('authorization')) return { Vary: 'Origin' }
  return { 'Access-Control-Allow-Origin': '*', Vary: 'Origin' }
}

function clientKey(request) {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')
    .map((value) => value.trim())
    .filter((value) => /^[0-9a-f:.]+$/i.test(value))
  const lastForwarded = forwarded?.at(-1)
  if (lastForwarded) return lastForwarded
  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp && /^[0-9a-f:.]+$/i.test(realIp)) return realIp
  return 'anonymous'
}

function isRateLimited(buckets, key, now, limit = RATE_LIMIT) {
  if (buckets.size > 1000) {
    for (const [storedKey, timestamps] of buckets) {
      if (!timestamps.some((time) => now - time < RATE_WINDOW_MS)) buckets.delete(storedKey)
    }
  }
  const timestamps = (buckets.get(key) ?? []).filter((time) => now - time < RATE_WINDOW_MS)
  if (timestamps.length >= limit) {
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
  return async function resolveRepository(kind) {
    if (options[kind]) return options[kind]
    if (!options.db) throw new HttpError('database_not_configured', 503)
    if (kind === 'authRepository') return createAuthRepository(options.db)
    if (kind === 'scanRepository') return createScanRepository(options.db)
    if (kind === 'notificationRepository') return createNotificationRepository(options.db)
    if (kind === 'stateRepository') return createStateRepository(options.db)
    if (kind === 'workspaceRepository') return createWorkspaceRepository(options.db)
    throw new HttpError('database_not_configured', 503)
  }
}

async function requireRouteUser(request, repository, _options, now) {
  return requireAuth(request, { repository, now })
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
  if (pathname.endsWith('/github/oauth/start')) return 'github-oauth-start'
  if (pathname.endsWith('/github/oauth/callback')) return 'github-oauth-callback'
  if (pathname.endsWith('/github/data')) return 'github-data'
  if (pathname.endsWith('/demo/workspace')) return 'demo-workspace'
  if (pathname.endsWith('/bookmark/preview')) return 'bookmark-preview'
  if (pathname.endsWith('/auth/local')) return 'local-auth'
  if (pathname.endsWith('/auth/request-code')) return 'request-code'
  if (pathname.endsWith('/auth/verify')) return 'verify'
  if (pathname.endsWith('/auth/refresh')) return 'refresh'
  if (pathname.endsWith('/auth/logout')) return 'logout'
  if (pathname.endsWith('/notifications/web-push')) return 'web-push'
  if (pathname.endsWith('/notifications/android')) return 'android'
  if (pathname.endsWith('/state')) return 'state'
  if (pathname.endsWith('/workspace')) return 'workspace'
  return null
}

export function createHandler(env = {}, options = {}) {
  const fetchImpl = options.fetch ?? options.modelFetch ?? globalThis.fetch
  const buckets = new Map()
  const now = options.now ?? Date.now
  const randomBytes = options.randomBytes ?? ((size) => crypto.getRandomValues(new Uint8Array(size)))
  const randomUUID = options.randomUUID ?? (() => crypto.randomUUID())
  const resolveRepository = createRepositoryResolver(options)
  const model = options.model ?? modelConfigFromEnv(env)
  const configuredRateLimit = Number(env.RATE_LIMIT ?? RATE_LIMIT)
  const rateLimit = Number.isFinite(configuredRateLimit) && configuredRateLimit > 0
    ? Math.floor(configuredRateLimit)
    : RATE_LIMIT
  const appOrigin = normalizeAppOrigin(env.APP_ORIGIN)
  const sendCode = options.sendCode
  const consumeAiQuota = createAiQuota({ storage: options.storage, env })

  return async function handleRequest(request) {
    const url = new URL(request.url)
    const requestOrigin = request.headers.get('origin')
    if (requestOrigin && requestOrigin !== appOrigin && !isRequestOrigin(request, requestOrigin) && !LOCAL_CORS_ORIGINS.has(requestOrigin)) {
      return responseJson({ error: 'origin_not_allowed' }, 403)
    }
    const cors = corsHeaders(request, appOrigin)
    const respond = (body, status = 200, headers = {}) => responseJson(body, status, { ...cors, ...headers })

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '600'
        }
      })
    }

    if (request.method === 'GET' && url.pathname.endsWith('/health')) {
      return respond({ ok: true })
    }

    const route = routeFor(url.pathname)
    if (!route) return respond({ error: 'not_found' }, 404)
    const notificationRoute = route === 'web-push' || route === 'android'
    const githubRoute = route === 'github-oauth-start' || route === 'github-oauth-callback' || route === 'github-data'
    const allowedMethods = githubRoute ? ['GET'] : notificationRoute ? ['POST', 'DELETE'] : route === 'state' || route === 'workspace' ? ['GET', 'PUT', 'POST'] : route === 'demo-workspace' ? ['GET', 'PUT'] : route === 'bookmark-preview' ? ['GET'] : ['POST']
    if (!allowedMethods.includes(request.method)) return respond({ error: 'method_not_allowed' }, 405)
    if (isRateLimited(buckets, clientKey(request), now(), rateLimit)) {
      return respond({ error: 'rate_limited' }, 429, { 'Retry-After': String(Math.ceil(RATE_WINDOW_MS / 1000)) })
    }
    if ((route === 'agent' || route === 'analyze' || route === 'scan-now' || route === 'state' || route === 'workspace' || notificationRoute || (route === 'demo-workspace' && request.method === 'PUT')) && !hasBearerToken(request)) {
      return respond({ error: 'unauthorized' }, 401)
    }

    if (route === 'analyze' && model.baseUrl === DEEPSEEK_URL && !model.apiKey) {
      return respond({ error: 'service_not_configured' }, 503)
    }

    try {
      if (route === 'github-oauth-start') return handleGitHubOAuthStart({ env })
      if (route === 'github-oauth-callback') return handleGitHubOAuthCallback({ url, env, storage: options.storage, fetchImpl })
      if (route === 'github-data') return respond(await handleGitHubData({ storage: options.storage, fetchImpl }))
      if (route === 'demo-workspace' && request.method === 'GET') {
        return respond(await handleDemoWorkspaceGet({ storage: options.storage }), 200, { 'Cache-Control': 'no-store' })
      }
      if (route === 'bookmark-preview') {
        return respond(await handleBookmarkPreview({ rawUrl: url.searchParams.get('url'), fetchImpl }), 200, { 'Cache-Control': 'no-store' })
      }
      if (route === 'scan') authorizeCron(request, env.SCAN_CRON_SECRET)
      if (route === 'refresh' || route === 'logout') requireAuthOrigin(request, appOrigin)
      const contentLength = Number(request.headers.get('content-length') ?? 0)
      if (contentLength > MAX_BODY_BYTES) return respond({ error: 'payload_too_large' }, 413)
      const rawBody = await request.text()
      const bodyBytes = new TextEncoder().encode(rawBody).byteLength
      if (bodyBytes > MAX_BODY_BYTES) return respond({ error: 'payload_too_large' }, 413)
      if (route === 'state' && request.method !== 'GET' && bodyBytes > MAX_STATE_BYTES) {
        return respond({ error: 'payload_too_large' }, 413)
      }
      if (route === 'workspace' && request.method !== 'GET' && bodyBytes > MAX_WORKSPACE_BYTES) {
        return respond({ error: 'payload_too_large' }, 413)
      }

      let payload
      if (!rawBody.trim()) {
        const allowEmpty = route === 'scan' || route === 'scan-now' || route === 'refresh' || route === 'logout'
          || route === 'local-auth'
          || (route === 'state' && request.method === 'GET')
          || (route === 'workspace' && request.method === 'GET')
          || (route === 'demo-workspace' && request.method === 'GET')
          || (notificationRoute && request.method === 'DELETE')
        if (!allowEmpty) return respond({ error: 'invalid_json' }, 400)
        payload = {}
      } else {
        try {
          payload = JSON.parse(rawBody)
        } catch {
          return respond({ error: 'invalid_json' }, 400)
        }
      }

      if (route === 'demo-workspace' && request.method === 'PUT') {
        const isOwner = await isDemoOwnerRequest(request, env.GITHUB_OAUTH_CLIENT_SECRET)
        return respond(await handleDemoWorkspacePut({ payload, storage: options.storage, isOwner }), 200, { 'Cache-Control': 'no-store' })
      }

      if (route === 'analyze') {
        const authRepository = await resolveRepository('authRepository')
        await requireRouteUser(request, authRepository, options, now)
        try {
          validatePayload(payload)
        } catch (error) {
          return respond({ error: error instanceof Error ? error.message : 'invalid_payload' }, 400)
        }

        await consumeAiQuota({ request, clientIp: clientKey(request), now: now() })

        const upstream = await fetchImpl(model.baseUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(model.apiKey ? { Authorization: `Bearer ${model.apiKey}` } : {})
          },
          signal: AbortSignal.timeout(60_000),
          body: JSON.stringify({
            model: model.model,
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
            return respond({ error: 'upstream_rate_limited' }, 429, { 'Retry-After': upstream.headers.get('retry-after') ?? '60' })
          }
          return respond({ error: 'upstream_error' }, 502)
        }

        let completion
        try {
          completion = await upstream.json()
        } catch {
          return respond({ error: 'invalid_upstream_response' }, 502)
        }
        const content = completion?.choices?.[0]?.message?.content
        if (!content?.trim()) return respond({ error: 'empty_upstream_result' }, 502)

        let result
        try {
          result = JSON.parse(content)
        } catch {
          return respond({ error: 'invalid_upstream_json' }, 502)
        }
        if (!validateResult(result)) return respond({ error: 'invalid_upstream_result' }, 502)
        return respond({
          result: {
            ...result,
            words: result.words.slice(0, 6),
            grammarPoints: result.grammarPoints.slice(0, 2)
          }
        })
      }

      if (route === 'local-auth') {
        if (!options.localMode && !options.demoMode) return respond({ error: 'not_found' }, 404)
        const repository = await resolveRepository('authRepository')
        const result = await handleLocalAuth({
          request,
          appOrigin,
          repository,
          now,
          randomBytes,
          randomUUID
        })
        return respond(result.body, 200, result.headers)
      }

      if (route === 'agent') {
        const repository = await resolveRepository('authRepository')
        const user = await requireRouteUser(request, repository, options, now)
        let quotaConsumed = false
        const beforeModel = async () => {
          if (quotaConsumed) return
          quotaConsumed = true
          await consumeAiQuota({ request, clientIp: clientKey(request), now: now() })
        }
        return respond(await handleAgent(payload, { ...model, fetchImpl, beforeModel }))
      }
      if (route === 'scan-now') {
        validateManualScanPayload(payload)
        const repository = await resolveRepository('scanRepository')
        const authRepository = await resolveRepository('authRepository')
        const user = await requireRouteUser(request, authRepository, options, now)
        await consumeAiQuota({ request, clientIp: clientKey(request), now: now() })
        return respond(await handleUserScan(payload, {
          user,
          repository,
          ...model,
          fetchImpl,
          sourceFetch: options.fetch,
          lookup: options.lookup,
          now
        }))
      }
      if (route === 'scan') {
        validateCronPayload(payload)
        const repository = await resolveRepository('scanRepository')
        return respond(await handleCronScan(payload, {
          repository,
          ...model,
          fetchImpl,
          sourceFetch: options.fetch,
          lookup: options.lookup,
          now
        }))
      }
      if (route === 'state') {
        const repository = await resolveRepository('stateRepository')
        const authRepository = await resolveRepository('authRepository')
        const user = await requireRouteUser(request, authRepository, options, now)
        if (request.method === 'GET') return respond(await handleStateGet({ user, repository }))
        return respond(await handleStatePut(payload, { user, repository, now }))
      }
      if (route === 'workspace') {
        const repository = await resolveRepository('workspaceRepository')
        const authRepository = await resolveRepository('authRepository')
        const user = await requireRouteUser(request, authRepository, options, now)
        if (request.method === 'GET') return respond(await handleWorkspaceGet({ user, repository }))
        return respond(await handleWorkspacePut(payload, { user, repository, now }))
      }
      if (notificationRoute) {
        const repository = await resolveRepository('notificationRepository')
        const authRepository = await resolveRepository('authRepository')
        const user = await requireRouteUser(request, authRepository, options, now)
        return respond(await handleNotification(request.method, route, payload, { user, repository }))
      }

      const authRoute = route === 'request-code' || route === 'verify'
      let authPayload
      if (authRoute) {
        authPayload = validateAuthPayload(route, payload)
        if (!env.APP_AUTH_SECRET?.trim() || (route === 'request-code' && !sendCode)) {
          return respond({ error: 'service_not_configured' }, 503)
        }
      }
      const repository = await resolveRepository('authRepository')
      const result = await handleAuth(route, authPayload ?? payload, {
        request,
        appOrigin,
        repository,
        sendCode,
        authSecret: env.APP_AUTH_SECRET,
        now,
        randomBytes,
        randomUUID
      })
      return respond(result.body, 200, result.headers)
    } catch (error) {
      if (error instanceof HttpError) return respond({ error: error.code }, error.status, error.headers)
      if (error?.name === 'TimeoutError') return respond({ error: 'upstream_timeout' }, 504)
      return respond({ error: 'internal_error' }, 500)
    }
  }
}
