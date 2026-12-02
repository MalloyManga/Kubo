import { Capacitor, registerPlugin } from '@capacitor/core'

interface NativeHttpRequest {
  url: string
  method: string
  headers: Record<string, string>
  body: string | null
  timeoutMs: number
}

interface NativeHttpResponse {
  status: number
  body: string
  headers: Record<string, string>
}

interface NativeHttpPlugin {
  request(options: NativeHttpRequest): Promise<NativeHttpResponse>
}

const nativeHttp = registerPlugin<NativeHttpPlugin>('KuboHttp')
const DROPPED_RESPONSE_HEADERS = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection'])

export function createKuboApiFetch(apiOrigin: string, timeoutMs = 90_000): typeof fetch {
  const normalizedOrigin = apiOrigin.trim().replace(/\/+$/, '')
  if (!normalizedOrigin) return (input, init) => globalThis.fetch(input, init)

  let expectedOrigin = ''
  try {
    expectedOrigin = new URL(normalizedOrigin).origin
  } catch {
    return (input, init) => globalThis.fetch(input, init)
  }

  return async (input, init) => {
    if (Capacitor.getPlatform() !== 'android') return globalThis.fetch(input, init)
    const request = new Request(input, init)
    let requestOrigin = ''
    try {
      requestOrigin = new URL(request.url).origin
    } catch {
      return globalThis.fetch(input, init)
    }
    if (requestOrigin !== expectedOrigin) return globalThis.fetch(input, init)
    if (request.signal.aborted) throw new DOMException('Aborted', 'AbortError')

    const headers: Record<string, string> = {}
    request.headers.forEach((value, key) => {
      headers[key] = value
    })
    headers.origin = expectedOrigin
    if (!headers['user-agent']) headers['user-agent'] = navigator.userAgent
    if (!headers['accept-encoding']) headers['accept-encoding'] = 'identity'

    const body = request.method === 'GET' || request.method === 'HEAD'
      ? null
      : await request.clone().text()
    const response = await nativeHttp.request({
      url: request.url,
      method: request.method,
      headers,
      body,
      timeoutMs
    })

    const responseHeaders: Record<string, string> = {}
    for (const [key, value] of Object.entries(response.headers ?? {})) {
      if (!DROPPED_RESPONSE_HEADERS.has(key.toLowerCase())) responseHeaders[key] = value
    }
    return new Response(response.body, { status: response.status, headers: responseHeaders })
  }
}
