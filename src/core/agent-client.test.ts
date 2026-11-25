import { describe, expect, it, vi } from 'vitest'
import { AgentApiError, AgentClient } from './agent-client'

const reply = {
  reply: 'Here are the next steps.',
  memories: [{ content: 'User is preparing for a competition', confidence: 0.95 }],
  tasks: [{ title: 'Prepare submission materials', dueAt: null }],
  notification: { title: 'Competition updated', body: 'A new template is available' }
}

const chatInput = {
  message: 'What should I do next?',
  context: { originalText: 'Competition guidelines', summary: 'Submission required' },
  goals: ['Prepare for the software innovation competition'],
  memories: ['User is learning TypeScript'],
  tasks: [{ title: 'Build the prototype', dueAt: null }]
}


function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload
  } as Response
}

function emptyResponse(): Response {
  return {
    ok: true,
    status: 204,
    json: vi.fn()
  } as unknown as Response
}

describe('AgentClient', () => {
  it('posts agent context and returns a validated reply', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: reply }))
    const client = new AgentClient({
      baseUrl: 'https://example.test/',
      fetch: fetchMock,
      getToken: () => 'session-token'
    })

    await expect(client.sendMessage(chatInput)).resolves.toEqual(reply)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test/functions/v1/app/agent',
      expect.objectContaining({
        method: 'POST',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: 'Bearer session-token'
        }
      })
    )
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(options.body as string)).toEqual(chatInput)
  })

  it('starts an authenticated manual scan without a request body', async () => {
    const response = {
      result: reply,
      sources: [{
        id: 'source-1',
        url: 'https://example.com/competition',
        title: 'Competition page',
        changed: true,
        hash: 'sha256-value'
      }]
    }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(response))
    const client = new AgentClient({
      baseUrl: 'https://example.test',
      fetch: fetchMock,
      getToken: () => 'session-token'
    })

    await expect(client.scan()).resolves.toEqual(response)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test/functions/v1/app/scan/now',
      expect.objectContaining({ method: 'POST' })
    )
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(options).not.toHaveProperty('body')
    expect(options.headers).not.toHaveProperty('Content-Type')
    expect(options.headers).toHaveProperty('Authorization', 'Bearer session-token')
  })

  it('registers and removes Web Push and Android subscriptions', async () => {
    const subscription = {
      endpoint: 'https://push.example.test/subscription-1',
      expirationTime: null,
      keys: { p256dh: 'public-key', auth: 'auth-secret' }
    }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ result: { ok: true } }))
      .mockResolvedValueOnce(emptyResponse())
      .mockResolvedValueOnce(jsonResponse({ result: { ok: true } }))
      .mockResolvedValueOnce(emptyResponse())
    const client = new AgentClient({
      baseUrl: 'https://example.test',
      fetch: fetchMock,
      getToken: () => 'session-token'
    })

    await expect(client.registerWebPushSubscription(subscription)).resolves.toBeUndefined()
    await expect(client.removeWebPushSubscription(subscription.endpoint)).resolves.toBeUndefined()
    await expect(client.registerAndroidToken('fcm-token')).resolves.toBeUndefined()
    await expect(client.removeAndroidToken('fcm-token')).resolves.toBeUndefined()

    expect(fetchMock.mock.calls.map(call => [call[0], (call[1] as RequestInit).method])).toEqual([
      ['https://example.test/functions/v1/app/notifications/web-push', 'POST'],
      ['https://example.test/functions/v1/app/notifications/web-push', 'DELETE'],
      ['https://example.test/functions/v1/app/notifications/android', 'POST'],
      ['https://example.test/functions/v1/app/notifications/android', 'DELETE']
    ])
    const bodies = fetchMock.mock.calls.map(call => JSON.parse((call[1] as RequestInit).body as string))
    expect(bodies).toEqual([
      { subscription },
      { endpoint: subscription.endpoint },
      { token: 'fcm-token' },
      { token: 'fcm-token' }
    ])
    for (const call of fetchMock.mock.calls) {
      expect((call[1] as RequestInit).headers).toHaveProperty('Authorization', 'Bearer session-token')
    }
  })

  it('validates notification subscriptions and maps authentication failures', async () => {
    const fetchMock = vi.fn()
    const client = new AgentClient({ fetch: fetchMock })

    await expect(client.registerWebPushSubscription({
      endpoint: 'ftp://push.example.test/subscription-1',
      keys: { p256dh: 'public-key', auth: 'auth-secret' }
    })).rejects.toMatchObject({ code: 'invalid_input' })
    await expect(client.removeWebPushSubscription('')).rejects.toMatchObject({ code: 'invalid_input' })
    await expect(client.registerAndroidToken('   ')).rejects.toMatchObject({ code: 'invalid_input' })
    await expect(client.removeAndroidToken('')).rejects.toMatchObject({ code: 'invalid_input' })
    expect(fetchMock).not.toHaveBeenCalled()

    fetchMock.mockResolvedValue(jsonResponse({ error: 'unauthorized' }, 401))
    await expect(client.registerAndroidToken('fcm-token')).rejects.toMatchObject({ code: 'unauthorized' })
  })

  it('exposes auth routes without attaching the agent bearer token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ result: { expiresIn: 300 } }))
      .mockResolvedValueOnce(jsonResponse({ result: { token: 'session-token' } }))
    const client = new AgentClient({
      baseUrl: 'https://example.test',
      fetch: fetchMock,
      getToken: () => 'old-session-token'
    })

    await expect(client.requestCode('learner@example.com')).resolves.toEqual({ expiresIn: 300 })
    await expect(client.verifyCode('learner@example.com', '123456')).resolves.toEqual({
      token: 'session-token'
    })
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      'https://example.test/functions/v1/app/auth/request-code',
      'https://example.test/functions/v1/app/auth/verify'
    ])
    for (const call of fetchMock.mock.calls) {
      expect((call[1] as RequestInit).headers).not.toHaveProperty('Authorization')
    }
  })

  it('rejects invalid input and oversized request bodies before fetching', async () => {
    const fetchMock = vi.fn()
    const client = new AgentClient({ fetch: fetchMock })

    await expect(client.sendMessage({ ...chatInput, message: '   ' })).rejects.toMatchObject({
      code: 'invalid_input'
    })

    const oversized = {
      ...chatInput,
      memories: Array.from({ length: 70 }, () => 'x'.repeat(1_000))
    }
    await expect(client.sendMessage(oversized)).rejects.toMatchObject({ code: 'payload_too_large' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    [400, 'invalid_input'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [413, 'payload_too_large'],
    [429, 'rate_limited'],
    [500, 'upstream_error']
  ])('maps HTTP %s failures to %s', async (status, code) => {
    const client = new AgentClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({ error: 'unknown' }, status))
    })

    await expect(client.sendMessage(chatInput)).rejects.toMatchObject({ code, status })
  })

  it('prefers a known backend error code without exposing its message', async () => {
    const client = new AgentClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({
        error: { code: 'source_blocked', message: 'private implementation detail' }
      }, 400))
    })

    const error: unknown = await client.sendMessage(chatInput).catch((value: unknown) => value)
    expect(error).toBeInstanceOf(AgentApiError)
    if (!(error instanceof AgentApiError)) throw new Error('Expected AgentApiError')
    expect(error.code).toBe('source_blocked')
    expect(error.message).not.toContain('private implementation detail')
  })

  it('handles non-JSON failures and malformed successful responses', async () => {
    const failureClient = new AgentClient({
      fetch: vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => { throw new SyntaxError('not JSON') }
      } as unknown as Response)
    })
    await expect(failureClient.sendMessage(chatInput)).rejects.toMatchObject({ code: 'upstream_error' })

    const malformedClient = new AgentClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({ result: { reply: 'missing collections' } }))
    })
    await expect(malformedClient.sendMessage(chatInput)).rejects.toMatchObject({ code: 'invalid_response' })

    const nonJsonClient = new AgentClient({
      fetch: vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => { throw new SyntaxError('not JSON') }
      } as unknown as Response)
    })
    await expect(nonJsonClient.sendMessage(chatInput)).rejects.toMatchObject({ code: 'invalid_response' })
  })

  it('rejects oversized model output collections', async () => {
    const client = new AgentClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({
        result: { ...reply, memories: Array.from({ length: 101 }, () => reply.memories[0]) }
      }))
    })

    await expect(client.sendMessage(chatInput)).rejects.toMatchObject({ code: 'invalid_response' })
  })

  it('maps network failures and aborted requests to stable errors', async () => {
    const networkClient = new AgentClient({
      fetch: vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    })
    await expect(networkClient.sendMessage(chatInput)).rejects.toMatchObject({ code: 'network_error' })

    const timeoutClient = new AgentClient({
      timeoutMs: 5,
      fetch: vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      }))
    })
    await expect(timeoutClient.sendMessage(chatInput)).rejects.toMatchObject({ code: 'timeout' })
  })
})
