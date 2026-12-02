import { createHandler } from '../functions/handler.mjs'
import {
  createLocalAuthRepository,
  createLocalNotificationRepository,
  createLocalScanRepository,
  createLocalStateRepository,
  createLocalWorkspaceRepository
} from '../functions/demo-repositories.mjs'

function createMemoryStorage() {
  const objects = new Map()
  return {
    async download(path) {
      const entry = objects.get(path)
      if (!entry) return new Response(null, { status: 404 })
      return new Response(entry.bytes, {
        status: 200,
        headers: { 'Content-Type': entry.contentType || 'application/octet-stream' }
      })
    },
    async upload(path, data, options = {}) {
      const bytes = data instanceof Uint8Array
        ? new Uint8Array(data)
        : new TextEncoder().encode(String(data ?? ''))
      objects.set(path, {
        bytes,
        contentType: options.contentType || 'application/octet-stream'
      })
    }
  }
}

export function createViteApiMiddleware() {
  const modelProvider = process.env.MODEL_PROVIDER ?? (process.env.DEEPSEEK_API_KEY ? 'deepseek' : 'lm-studio')
  const env = {
    ...process.env,
    APP_ORIGIN: process.env.APP_ORIGIN ?? 'http://127.0.0.1:3000',
    APP_AUTH_SECRET: process.env.APP_AUTH_SECRET ?? 'kubo-local-only-secret',
    RATE_LIMIT: process.env.RATE_LIMIT ?? '1000',
    MODEL_PROVIDER: modelProvider,
    LM_STUDIO_BASE_URL: modelProvider === 'lm-studio'
      ? process.env.LM_STUDIO_BASE_URL ?? 'http://127.0.0.1:1234/v1'
      : '',
    LM_STUDIO_MODEL: process.env.LM_STUDIO_MODEL ?? 'qwen/qwen3-vl-8b'
  }
  const authRepository = createLocalAuthRepository()
  const stateRepository = createLocalStateRepository()
  const handler = createHandler(env, {
    localMode: true,
    storage: createMemoryStorage(),
    authRepository,
    stateRepository,
    workspaceRepository: createLocalWorkspaceRepository(),
    scanRepository: createLocalScanRepository(stateRepository),
    notificationRepository: createLocalNotificationRepository(),
    sendCode: async ({ email, code }) => {
      console.log(`[Kubo local auth] ${email} code: ${code}`)
    }
  })

  return async function kuboApiMiddleware(request, response) {
    try {
      const chunks = []
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        for await (const chunk of request) chunks.push(chunk)
      }
      const body = chunks.length ? Buffer.concat(chunks) : undefined
      const protoHeader = request.headers['x-forwarded-proto']
      const proto = Array.isArray(protoHeader)
        ? protoHeader[0]
        : (typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'http')
      const forwardedHostHeader = request.headers['x-forwarded-host']
      const forwardedHost = Array.isArray(forwardedHostHeader)
        ? forwardedHostHeader[0]
        : (typeof forwardedHostHeader === 'string' ? forwardedHostHeader.split(',')[0].trim() : '')
      const host = forwardedHost || request.headers.host || '127.0.0.1:3000'
      const requestPath = request.originalUrl || request.url || '/functions/v1/app/health'
      const headers = new Headers()
      for (const [key, value] of Object.entries(request.headers)) {
        if (value === undefined) continue
        if (Array.isArray(value)) {
          for (const item of value) headers.append(key, item)
        } else {
          headers.set(key, value)
        }
      }
      if (forwardedHost) headers.set('host', forwardedHost)

      const result = await handler(new Request(`${proto}://${host}${requestPath}`, {
        method: request.method,
        headers,
        body
      }))

      const outHeaders = Object.fromEntries(result.headers)
      const setCookies = typeof result.headers.getSetCookie === 'function'
        ? result.headers.getSetCookie()
        : []
      if (setCookies.length > 0) {
        outHeaders['set-cookie'] = setCookies
      }

      response.writeHead(result.status, outHeaders)
      response.end(Buffer.from(await result.arrayBuffer()))
    } catch (error) {
      console.error('[Kubo local function]', error)
      response.writeHead(500, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ error: 'internal_error' }))
    }
  }
}
