import { describe, expect, it, vi } from 'vitest'
import {
  AUTH_SESSION_STORAGE_KEY,
  AuthClient,
  createSessionTokenStorage,
  type AuthTokenStorage
} from './auth-client'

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

function createTokenStorage(): AuthTokenStorage & {
  set: ReturnType<typeof vi.fn>
  clear: ReturnType<typeof vi.fn>
} {
  let token: string | null = null
  return {
    get: () => token,
    set: vi.fn((value: string) => { token = value }),
    clear: vi.fn(() => { token = null })
  }
}

describe('AuthClient', () => {
  it('requests a verification code and validates the email before fetching', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: { expiresIn: 300 } }))
    const client = new AuthClient({ baseUrl: 'https://example.test', fetch: fetchMock })

    await expect(client.requestCode(' learner@example.com ')).resolves.toEqual({ expiresIn: 300 })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test/functions/v1/app/auth/request-code',
      expect.objectContaining({ method: 'POST' })
    )
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(options.body as string)).toEqual({ email: 'learner@example.com' })

    await expect(client.requestCode('not-an-email')).rejects.toMatchObject({ code: 'invalid_input' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('verifies a code and stores the returned session token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: { token: 'session-token' } }))
    const tokenStorage = createTokenStorage()
    const client = new AuthClient({ baseUrl: 'https://example.test', fetch: fetchMock }, tokenStorage)

    await expect(client.verifyCode('learner@example.com', '123456')).resolves.toEqual({
      token: 'session-token'
    })
    expect(tokenStorage.set).toHaveBeenCalledWith('session-token')
    expect(client.getToken()).toBe('session-token')

    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(options.body as string)).toEqual({
      email: 'learner@example.com',
      code: '123456'
    })

    client.clearSession()
    expect(tokenStorage.clear).toHaveBeenCalledOnce()
    expect(client.getToken()).toBeNull()
  })

  it('attaches the stored session token to scans and notification subscriptions', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        result: { reply: 'Scan complete.', memories: [], tasks: [], notification: null },
        sources: []
      }))
      .mockResolvedValueOnce(jsonResponse({ result: { ok: true } }))
      .mockResolvedValueOnce(emptyResponse())
    const tokenStorage = createTokenStorage()
    tokenStorage.set('session-token')
    const client = new AuthClient({ baseUrl: 'https://example.test', fetch: fetchMock }, tokenStorage)

    await client.scan()
    await client.registerAndroidToken('fcm-token')
    await client.removeWebPushSubscription('https://push.example.test/subscription-1')

    expect(fetchMock.mock.calls.map(call => [call[0], (call[1] as RequestInit).method])).toEqual([
      ['https://example.test/functions/v1/app/scan/now', 'POST'],
      ['https://example.test/functions/v1/app/notifications/android', 'POST'],
      ['https://example.test/functions/v1/app/notifications/web-push', 'DELETE']
    ])
    for (const call of fetchMock.mock.calls) {
      expect((call[1] as RequestInit).headers).toHaveProperty('Authorization', 'Bearer session-token')
    }
  })

  it('rejects invalid codes without changing the current session', async () => {
    const fetchMock = vi.fn()
    const tokenStorage = createTokenStorage()
    tokenStorage.set('existing-token')
    const client = new AuthClient({ fetch: fetchMock }, tokenStorage)

    await expect(client.verifyCode('learner@example.com', '12345')).rejects.toMatchObject({
      code: 'invalid_input'
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(client.getToken()).toBe('existing-token')
  })

  it('maps verification failures and does not store malformed tokens', async () => {
    const tokenStorage = createTokenStorage()
    const failedClient = new AuthClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({ error: 'auth_failed' }, 401))
    }, tokenStorage)
    await expect(failedClient.verifyCode('learner@example.com', '123456')).rejects.toMatchObject({
      code: 'auth_failed'
    })
    expect(tokenStorage.set).not.toHaveBeenCalled()

    const malformedClient = new AuthClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({ result: { token: '' } }))
    }, tokenStorage)
    await expect(malformedClient.verifyCode('learner@example.com', '123456')).rejects.toMatchObject({
      code: 'invalid_response'
    })
    expect(tokenStorage.set).not.toHaveBeenCalled()
  })
})

describe('session token storage', () => {
  it('uses the session-only storage key and supports clearing', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: vi.fn((key: string) => values.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => { values.set(key, value) }),
      removeItem: vi.fn((key: string) => { values.delete(key) })
    }
    const tokenStorage = createSessionTokenStorage(storage)

    tokenStorage.set('session-token')
    expect(values.get(AUTH_SESSION_STORAGE_KEY)).toBe('session-token')
    expect(tokenStorage.get()).toBe('session-token')

    tokenStorage.clear()
    expect(tokenStorage.get()).toBeNull()
  })

  it('fails closed when browser storage is unavailable', () => {
    const storage = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('denied') },
      removeItem: () => { throw new Error('denied') }
    }
    const tokenStorage = createSessionTokenStorage(storage)

    expect(tokenStorage.get()).toBeNull()
    expect(() => tokenStorage.set('session-token')).not.toThrow()
    expect(() => tokenStorage.clear()).not.toThrow()
    expect(tokenStorage.get()).toBeNull()
  })
})
