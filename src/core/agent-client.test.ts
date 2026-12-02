import { describe, expect, it, vi } from 'vitest'
import { AgentApiError, AgentClient, type WorkspaceState } from './agent-client'
import { createDefaultAgentState } from './agent-store'
import type { AgentState } from './agent-types'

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

const remoteState: AgentState = {
  ...createDefaultAgentState(),
  messages: [{
    id: 'message-1',
    role: 'user',
    content: 'Remember my competition goal.',
    createdAt: '2026-11-25T12:00:00.000Z'
  }],
  emailNotificationsEnabled: true
}

const workspace: WorkspaceState = {
  cards: [{
    id: 'card-note-1',
    type: 'note',
    title: 'Reading note',
    x: 24,
    y: 24,
    width: 288,
    height: 264,
    createdAt: '2026-11-27T08:00:00.000Z',
    updatedAt: '2026-11-27T08:00:00.000Z',
    noteText: 'Remember the main idea.'
  }],
  settings: {
    gridSnap: true,
    layoutMode: 'auto',
    zoom: 1,
    panX: 0,
    panY: 0,
    onboardingDismissed: false,
    swapMobileActions: false,
    showWindowsSearch: true,
    desktopChatMode: 'floating',
    themeMode: 'light',
    language: 'en',
    personality: { energy: 1 }
  },
  kuborWorkspace: null
}

function stateWithMessageContent(length: number): AgentState {
  return {
    ...createDefaultAgentState(),
    messages: [{
      id: 'message-large',
      role: 'agent',
      content: 'x'.repeat(length),
      createdAt: '2026-11-25T12:00:00.000Z'
    }]
  }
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
        credentials: 'same-origin',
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

  // 2026-11-29: Forward the workspace boundary used by the backend tool call.
  it('posts workspace cards and region with agent chat requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: reply }))
    const client = new AgentClient({ fetch: fetchMock })
    const workspaceInput = {
      cards: [{
        id: 'card-1',
        type: 'note' as const,
        title: 'Test note',
        x: 24,
        y: 24,
        width: 240,
        height: 168,
        createdAt: '2026-11-29T00:00:00.000Z',
        updatedAt: '2026-11-29T00:00:00.000Z'
      }],
      region: { x: 0, y: 0, width: 400, height: 300 }
    }

    await client.sendMessage({ ...chatInput, workspace: workspaceInput })
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(options.body as string).workspace).toEqual(workspaceInput)
  })

  // 2026-11-29: Preserve full card content and return real tool events to the UI.
  it('forwards full cards and accepts tool events with updated workspace cards', async () => {
    const card = {
      id: 'note-1',
      type: 'note' as const,
      title: 'Before',
      noteText: 'Original note',
      x: 24,
      y: 24,
      width: 288,
      height: 264,
      createdAt: '2026-11-29T00:00:00.000Z',
      updatedAt: '2026-11-29T00:00:00.000Z'
    }
    const updatedCard = { ...card, title: 'After', noteText: 'Updated note' }
    const result = {
      ...reply,
      toolEvents: [{ id: 'update-1', name: 'update_card' as const, status: 'done' as const, summary: '已更新卡片「After」' }],
      workspaceCards: [updatedCard]
    }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result }))
    const client = new AgentClient({ fetch: fetchMock })

    await expect(client.sendMessage({
      ...chatInput,
      workspace: { cards: [card], region: null }
    })).resolves.toEqual(result)
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(options.body as string).workspace.cards[0].noteText).toBe('Original note')
  })

  // 2026-11-29: Reject malformed workspace geometry before contacting the backend.
  it('rejects invalid workspace cards before sending a request', async () => {
    const fetchMock = vi.fn()
    const client = new AgentClient({ fetch: fetchMock })

    await expect(client.sendMessage({
      ...chatInput,
      workspace: {
        cards: [{
          id: 'card-1',
          type: 'note',
          title: 'Test note',
          x: 0,
          y: 0,
          width: 0,
          height: 168,
          createdAt: '2026-11-29T00:00:00.000Z',
          updatedAt: '2026-11-29T00:00:00.000Z'
        }],
        region: null
      }
    })).rejects.toMatchObject({ code: 'invalid_input' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // 2026-11-29: Local development exchanges a local session for a bearer token.
  it('creates a local backend session without an authorization header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: { token: 'local-token' } }))
    const client = new AgentClient({ baseUrl: 'http://127.0.0.1:8000', fetch: fetchMock })

    await expect(client.createLocalSession()).resolves.toEqual({ token: 'local-token' })
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://127.0.0.1:8000/functions/v1/app/auth/local')
    expect(options.method).toBe('POST')
    expect(options.credentials).toBe('include')
    expect(options.headers).not.toHaveProperty('Authorization')
  })

  // 2026-11-29: GitHub card data is fetched from the server without exposing OAuth tokens.
  it('reads validated GitHub integration data', async () => {
    const data = {
      githubConnected: true,
      githubUsername: 'MalloyManga',
      githubContributionDays: [{ date: '2026-11-29', count: 3 }],
      githubContributionCount: 12,
      githubPullRequestCount: 1,
      githubPullRequests: [{
        id: '1',
        title: 'Improve widget layout',
        url: 'https://github.com/MalloyManga/Kubo/pull/1',
        repository: 'MalloyManga/Kubo',
        state: 'open',
        updatedAt: '2026-11-29T00:00:00Z'
      }]
    }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(data))
    const client = new AgentClient({ baseUrl: 'https://example.test', fetch: fetchMock })

    await expect(client.refreshGitHub()).resolves.toEqual(data)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test/functions/v1/app/github/data',
      expect.objectContaining({ method: 'GET' })
    )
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

  it('reads validated remote state and its base revision with GET /state', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ state: remoteState, revision: 7 }))
    const client = new AgentClient({
      baseUrl: 'https://example.test',
      fetch: fetchMock,
      getToken: () => 'session-token'
    })

    await expect(client.getRemoteStateWithRevision()).resolves.toEqual({ state: remoteState, revision: 7 })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test/functions/v1/app/state',
      expect.objectContaining({ method: 'GET' })
    )
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(options).not.toHaveProperty('body')
    expect(options.headers).not.toHaveProperty('Content-Type')
    expect(options.headers).toHaveProperty('Authorization', 'Bearer session-token')
  })

  it('parses absent remote state as revision zero and rejects malformed revisions', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ state: null, revision: 0 }))
      .mockResolvedValueOnce(jsonResponse({ state: createDefaultAgentState(), revision: 3 }))
    const client = new AgentClient({ fetch: fetchMock })

    await expect(client.getRemoteStateWithRevision()).resolves.toEqual({ state: null, revision: 0 })
    await expect(client.getRemoteStateWithRevision()).resolves.toEqual({ state: createDefaultAgentState(), revision: 3 })

    for (const response of [
      { state: null },
      { state: null, revision: -1 },
      { state: null, revision: 1.5 },
      { state: null, revision: Number.MAX_SAFE_INTEGER + 1 }
    ]) {
      fetchMock.mockResolvedValueOnce(jsonResponse(response))
      await expect(client.getRemoteStateWithRevision()).rejects.toMatchObject({ code: 'invalid_response' })
    }
  })

  it('rejects malformed remote state', async () => {
    const client = new AgentClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({
        state: { ...createDefaultAgentState(), tasks: null }
      }))
    })

    await expect(client.getRemoteStateWithRevision()).rejects.toMatchObject({ code: 'invalid_response' })
  })

  it('sends the observed revision with PUT /state and returns the new revision', async () => {
    const result = { updatedAt: '2026-11-25T12:01:00.000Z', revision: 8 }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result }))
    const client = new AgentClient({
      baseUrl: 'https://example.test',
      fetch: fetchMock,
      getToken: () => 'session-token'
    })

    await expect(client.saveRemoteState(remoteState, 7)).resolves.toEqual(result)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test/functions/v1/app/state',
      expect.objectContaining({ method: 'PUT' })
    )
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(options.body as string)).toEqual({ state: remoteState, revision: 7 })
    expect(options.headers).toHaveProperty('Authorization', 'Bearer session-token')
  })

  it('rejects invalid local state before saving', async () => {
    const fetchMock = vi.fn()
    const client = new AgentClient({ fetch: fetchMock })
    const invalid = { ...createDefaultAgentState(), goals: null } as unknown as AgentState

    await expect(client.saveRemoteState(invalid, 0)).rejects.toMatchObject({ code: 'invalid_input' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects invalid base revisions and malformed save responses before using them', async () => {
    const fetchMock = vi.fn()
    const client = new AgentClient({ fetch: fetchMock })
    for (const revision of [-1, 1.5, NaN, Number.MAX_SAFE_INTEGER]) {
      await expect(client.saveRemoteState(remoteState, revision)).rejects.toMatchObject({ code: 'invalid_input' })
    }
    expect(fetchMock).not.toHaveBeenCalled()

    fetchMock.mockResolvedValueOnce(jsonResponse({ result: { updatedAt: 'now' } }))
    await expect(client.saveRemoteState(remoteState, 0)).rejects.toMatchObject({ code: 'invalid_response' })
  })

  it('maps state_conflict responses without retrying or hiding local work', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: 'state_conflict' }, 409))
    const client = new AgentClient({ fetch: fetchMock })

    const error: unknown = await client.saveRemoteState(remoteState, 7).catch((value: unknown) => value)
    expect(error).toBeInstanceOf(AgentApiError)
    expect(error).toMatchObject({ code: 'state_conflict', status: 409 })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('supports Gemini legacy state sync without an explicit revision', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ state: remoteState, revision: 7 }))
      .mockResolvedValueOnce(jsonResponse({ result: { updatedAt: '2026-11-27T12:00:00.000Z', revision: 8 } }))
    const client = new AgentClient({ fetch: fetchMock })

    await expect(client.getRemoteState()).resolves.toEqual(remoteState)
    await expect(client.saveRemoteState(remoteState)).resolves.toBeUndefined()
    const options = fetchMock.mock.calls[1]?.[1] as RequestInit
    expect(JSON.parse(options.body as string)).toEqual({ state: remoteState, revision: 7 })
  })

  it('reads and saves Workspace with revision/CAS', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ workspace, revision: 3 }))
      .mockResolvedValueOnce(jsonResponse({ result: { updatedAt: '2026-11-27T12:00:00.000Z', revision: 4 } }))
    const client = new AgentClient({ baseUrl: 'https://example.test', fetch: fetchMock, getToken: () => 'session-token' })

    await expect(client.getWorkspace()).resolves.toEqual({ workspace, revision: 3 })
    await expect(client.saveWorkspace(workspace, 3)).resolves.toEqual({ updatedAt: '2026-11-27T12:00:00.000Z', revision: 4 })
    const options = fetchMock.mock.calls[1]?.[1] as RequestInit
    expect(JSON.parse(options.body as string)).toEqual({ workspace, revision: 3 })
    expect(options.headers).toHaveProperty('Authorization', 'Bearer session-token')
  })

  it('maps workspace_conflict responses without retrying', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: 'workspace_conflict' }, 409))
    const client = new AgentClient({ fetch: fetchMock })
    const error: unknown = await client.saveWorkspace(workspace, 2).catch((value: unknown) => value)
    expect(error).toMatchObject({ code: 'workspace_conflict', status: 409 })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('sends the selected UI locale with Agent chat requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: reply }))
    const client = new AgentClient({ fetch: fetchMock })
    await client.sendMessage({ ...chatInput, locale: 'en' })
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(JSON.parse(options.body as string).locale).toBe('en')
  })

  it('allows state saves above 64 KiB but rejects bodies above 512 KiB', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      result: { updatedAt: '2026-11-25T12:01:00.000Z', revision: 1 }
    }))
    const client = new AgentClient({ fetch: fetchMock })

    await expect(client.saveRemoteState(stateWithMessageContent(70 * 1024), 0)).resolves.toMatchObject({ revision: 1 })
    expect(fetchMock).toHaveBeenCalledOnce()

    await expect(client.saveRemoteState(stateWithMessageContent(512 * 1024), 0)).rejects.toMatchObject({
      code: 'payload_too_large'
    })
    expect(fetchMock).toHaveBeenCalledOnce()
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

  it('refreshes a persistent session with cookies and without a bearer token or body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: { token: 'refreshed-token' } }))
    const client = new AgentClient({
      baseUrl: 'https://example.test',
      fetch: fetchMock,
      getToken: () => 'expired-token',
      credentials: 'omit'
    })

    await expect(client.refreshSession()).resolves.toEqual({ token: 'refreshed-token' })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test/functions/v1/app/auth/refresh',
      expect.objectContaining({ method: 'POST', credentials: 'include' })
    )
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit
    expect(options).not.toHaveProperty('body')
    expect(options.headers).not.toHaveProperty('Content-Type')
    expect(options.headers).not.toHaveProperty('Authorization')
  })

  it('logs out with cookies and accepts empty or JSON responses', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(emptyResponse())
      .mockResolvedValueOnce(jsonResponse({ result: { ok: true } }))
    const client = new AgentClient({
      baseUrl: 'https://example.test',
      fetch: fetchMock,
      getToken: () => 'session-token'
    })

    await expect(client.logout()).resolves.toBeUndefined()
    await expect(client.logout()).resolves.toBeUndefined()
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual([
      'https://example.test/functions/v1/app/auth/logout',
      'https://example.test/functions/v1/app/auth/logout'
    ])
    for (const call of fetchMock.mock.calls) {
      const options = call[1] as RequestInit
      expect(options.method).toBe('POST')
      expect(options.credentials).toBe('include')
      expect(options).not.toHaveProperty('body')
      expect(options.headers).not.toHaveProperty('Authorization')
    }
  })

  it('applies configured credentials to ordinary requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ result: reply }))
    const client = new AgentClient({
      fetch: fetchMock,
      credentials: 'include'
    })

    await client.sendMessage(chatInput)
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).credentials).toBe('include')
  })

  it('maps refresh and logout failures to stable API errors', async () => {
    const refreshClient = new AgentClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({ error: 'unauthorized' }, 401))
    })
    await expect(refreshClient.refreshSession()).rejects.toMatchObject({ code: 'unauthorized', status: 401 })

    const malformedClient = new AgentClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({ result: { token: '' } }))
    })
    await expect(malformedClient.refreshSession()).rejects.toMatchObject({ code: 'invalid_response' })

    const logoutClient = new AgentClient({
      fetch: vi.fn().mockResolvedValue(jsonResponse({ error: 'unknown' }, 500))
    })
    await expect(logoutClient.logout()).rejects.toMatchObject({ code: 'upstream_error', status: 500 })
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

    const limitedFetch = vi.fn()
    const limitedClient = new AgentClient({ fetch: limitedFetch, maxRequestBytes: 128 })
    await expect(limitedClient.sendMessage(chatInput)).rejects.toMatchObject({ code: 'payload_too_large' })
    expect(limitedFetch).not.toHaveBeenCalled()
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

  it('syncs a saved snapshot to production with owner cookies and a demo bearer token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ workspace: null, updatedAt: null }))
    const client = new AgentClient({ getToken: () => 'local-secret-token', fetch: fetchMock })
    await client.saveDemoWorkspace(workspace as never, 'https://kubo-i68p2x8jx2u.qoder.zone')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://kubo-i68p2x8jx2u.qoder.zone/functions/v1/app/demo/workspace')
    expect(init.credentials).toBe('include')
    expect(init.headers.Authorization).toBe('Bearer local-secret-token')
    expect(JSON.parse(init.body).workspace).toEqual(workspace)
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
