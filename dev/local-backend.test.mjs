import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getWorkspaceCardIds } from '../functions/agent-handler.mjs'
import { createHandler } from '../functions/handler.mjs'
import {
  createLocalAuthRepository,
  createLocalNotificationRepository,
  createLocalScanRepository,
  createLocalStateRepository,
  createLocalWorkspaceRepository
} from './local-repositories.mjs'

// 2026-11-29: Exercise the complete local backend contract without cloud services.
function createLocalHandler(options = {}) {
  const authRepository = options.authRepository ?? createLocalAuthRepository()
  const stateRepository = options.stateRepository ?? createLocalStateRepository()
  return createHandler({
    APP_ORIGIN: 'http://127.0.0.1:5173',
    APP_AUTH_SECRET: 'local-test-secret',
    MODEL_PROVIDER: 'lm-studio',
    LM_STUDIO_BASE_URL: 'http://127.0.0.1:1234/v1',
    LM_STUDIO_MODEL: 'qwen/qwen3-vl-8b'
  }, {
    localMode: true,
    authRepository,
    stateRepository,
    workspaceRepository: options.workspaceRepository ?? createLocalWorkspaceRepository(),
    scanRepository: options.scanRepository ?? createLocalScanRepository(stateRepository),
    notificationRepository: options.notificationRepository ?? createLocalNotificationRepository(),
    fetch: options.fetch,
    ...options.handlerOptions
  })
}

function request(path, { method = 'POST', body, token, origin } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (origin) headers.Origin = origin
  return new Request(`http://127.0.0.1:8000/functions/v1/app${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })
}

function completion(content) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  })
}

const agentReply = {
  reply: '我会先整理工作区内的卡片。',
  memories: [],
  tasks: [],
  notification: null
}

// 2026-11-29: Local sign-in issues a real session used by protected routes.
test('local auth, state, workspace, and notification routes share one in-memory owner', async () => {
  const handler = createLocalHandler()
  const authResponse = await handler(request('/auth/local', { origin: 'http://127.0.0.1:5173' }))
  assert.equal(authResponse.status, 200)
  const { result } = await authResponse.json()
  const token = result.token
  assert.match(token, /^[A-Za-z0-9_-]{43}$/)

  const state = {
    messages: [],
    memories: [],
    goals: [],
    tasks: [],
    sources: [],
    notifications: [],
    emailNotificationsEnabled: false
  }
  const saveState = await handler(request('/state', {
    method: 'PUT',
    token,
    body: { state, revision: 0 }
  }))
  assert.equal(saveState.status, 200)
  assert.equal((await saveState.json()).result.revision, 1)

  const workspace = {
    widgets: [],
    settings: {
      themeMode: 'system',
      desktopChatMode: 'sidebar',
      onboardingDismissed: true,
      swapMobileActions: false,
      language: 'zh',
      sidebarWidth: 360
    }
  }
  const saveWorkspace = await handler(request('/workspace', {
    method: 'PUT',
    token,
    body: { workspace, revision: 0 }
  }))
  assert.equal(saveWorkspace.status, 200)
  assert.equal((await saveWorkspace.json()).result.revision, 1)

  const readWorkspace = await handler(request('/workspace', { method: 'GET', token }))
  assert.deepEqual((await readWorkspace.json()).workspace, workspace)

  const notification = await handler(request('/notifications/android', {
    token,
    body: { token: 'local-device-token' }
  }))
  assert.equal(notification.status, 200)
})

// 2026-11-29: The model tool returns only cards inside the strict-gap workspace.
test('workspace tool excludes outside and boundary-crossing cards', () => {
  const cards = [
    { id: 'inside', x: 24, y: 24, width: 240, height: 168 },
    { id: 'outside', x: 500, y: 24, width: 240, height: 168 },
    { id: 'crossing', x: 350, y: 24, width: 240, height: 168 }
  ]
  assert.deepEqual(getWorkspaceCardIds({ cards, region: { x: 0, y: 0, width: 400, height: 300 } }), ['inside'])
  assert.deepEqual(getWorkspaceCardIds({ cards, region: null }), ['inside', 'outside', 'crossing'])
})

// 2026-11-29: LM Studio receives no DeepSeek key and completes a real tool-call round trip.
test('agent uses LM Studio and executes get_workspace_card_ids before the final reply', async () => {
  const calls = []
  const handler = createLocalHandler({
    authRepository: { authenticate: async () => ({ id: 'user-1', email: 'local@kubo.app' }) },
    fetch: async (url, init) => {
      const body = JSON.parse(init.body)
      calls.push({ url, headers: init.headers, body })
      if (calls.length === 1) {
        return new Response(JSON.stringify({
          choices: [{
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [{
                id: 'call-1',
                type: 'function',
                function: { name: 'get_workspace_card_ids', arguments: '{}' }
              }]
            }
          }]
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      return completion(JSON.stringify(agentReply))
    }
  })

  const response = await handler(request('/agent', {
    token: 'A'.repeat(43),
    body: {
      message: '看看当前工作区',
      goals: [],
      memories: [],
      tasks: [],
      workspace: {
        cards: [
          { id: 'inside', type: 'note', x: 24, y: 24, width: 240, height: 168 },
          { id: 'outside', type: 'note', x: 500, y: 24, width: 240, height: 168 }
        ],
        region: { x: 0, y: 0, width: 400, height: 300 }
      }
    }
  }))

  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).result, agentReply)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'http://127.0.0.1:1234/v1/chat/completions')
  assert.equal(calls[0].headers.Authorization, undefined)
  assert.equal(calls[0].body.model, 'qwen/qwen3-vl-8b')
  assert.equal(calls[0].body.tools[0].function.name, 'get_workspace_card_ids')
  assert.equal(calls[0].body.response_format, undefined)
  assert.equal(calls[1].body.messages.at(-1).role, 'tool')
  assert.deepEqual(JSON.parse(calls[1].body.messages.at(-1).content), { cardIds: ['inside'] })
})

// 2026-11-29: Image analysis also uses the configured OpenAI-compatible local model.
test('analyze uses LM Studio without requiring an API key', async () => {
  let captured
  const handler = createLocalHandler({
    fetch: async (url, init) => {
      captured = { url, headers: init.headers, body: JSON.parse(init.body) }
      return completion(JSON.stringify({
        sourceLanguage: '日语',
        originalText: 'こんにちは',
        summary: '问候',
        translation: '你好',
        words: [],
        grammarPoints: [],
        confidence: 0.9
      }))
    }
  })
  const response = await handler(request('/analyze', {
    body: { image: 'data:image/png;base64,aGVsbG8=', level: 'N5' }
  }))
  assert.equal(response.status, 200)
  assert.equal(captured.url, 'http://127.0.0.1:1234/v1/chat/completions')
  assert.equal(captured.headers.Authorization, undefined)
  assert.equal(captured.body.model, 'qwen/qwen3-vl-8b')
})
