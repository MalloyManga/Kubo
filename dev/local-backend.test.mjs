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
} from '../functions/demo-repositories.mjs'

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
    cards: [{
      id: 'local-note-1',
      type: 'note',
      title: 'Local note',
      x: 24,
      y: 24,
      width: 288,
      height: 264,
      sizePreset: 'sm',
      noteText: 'Local workspace',
      createdAt: '2026-11-29T08:00:00.000Z',
      updatedAt: '2026-11-29T08:00:00.000Z'
    }],
    settings: {
      gridSnap: true,
      layoutMode: 'auto',
      zoom: 1,
      panX: 0,
      panY: 0,
      onboardingDismissed: true,
      swapMobileActions: false,
      showWindowsSearch: true,
      desktopChatMode: 'floating',
      themeMode: 'system',
      language: 'zh',
      personality: { energy: 1 }
    },
    kuborWorkspace: null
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
  const body = await response.json()
  assert.deepEqual(body.result.reply, agentReply.reply)
  assert.equal(body.result.toolEvents[0].name, 'get_workspace_card_ids')
  assert.deepEqual(body.result.workspaceCards.map((card) => card.id), ['inside', 'outside'])
  assert.equal(calls.length, 3)
  assert.equal(calls[0].url, 'http://127.0.0.1:1234/v1/chat/completions')
  assert.equal(calls[0].headers.Authorization, undefined)
  assert.equal(calls[0].body.model, 'qwen/qwen3-vl-8b')
  assert.deepEqual(calls[0].body.tools.map((tool) => tool.function.name), ['get_workspace_card_ids', 'read_card_content', 'read_card_image', 'monitor_link', 'create_card', 'update_card'])
  assert.equal(calls[0].body.response_format, undefined)
  assert.equal(calls[1].body.messages.at(-1).role, 'tool')
  assert.deepEqual(JSON.parse(calls[1].body.messages.at(-1).content), { cardIds: ['inside'] })
  assert.equal(calls[2].body.response_format.type, 'json_schema')
  assert.equal(calls[2].body.response_format.json_schema.name, 'agent_reply')
})

// 2026-11-29: The agent can create a card and then edit its content through real tool calls.
test('agent creates and updates canvas cards through tool calls', async () => {
  const calls = []
  const handler = createLocalHandler({
    authRepository: { authenticate: async () => ({ id: 'user-1', email: 'local@kubo.app' }) },
    fetch: async (url, init) => {
      const body = JSON.parse(init.body)
      calls.push(body)
      if (calls.length === 1) {
        return new Response(JSON.stringify({
          choices: [{ message: { role: 'assistant', content: null, tool_calls: [{
            id: 'create-1', type: 'function', function: {
              name: 'create_card',
              arguments: JSON.stringify({ type: 'todo', title: 'Agent 待办', fields: { todoItems: [{ id: 'item-1', text: '整理笔记', done: false }] } })
            }
          }] } }]
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      if (calls.length === 2) {
        const toolMessage = body.messages.findLast((message) => message.role === 'tool')
        const created = JSON.parse(toolMessage.content).card
        return new Response(JSON.stringify({
          choices: [{ message: { role: 'assistant', content: null, tool_calls: [{
            id: 'update-1', type: 'function', function: {
              name: 'update_card',
              arguments: JSON.stringify({ cardId: created.id, fields: { title: 'Agent 已编辑待办', todoItems: [{ id: 'item-1', text: '整理完成', done: true }] } })
            }
          }] } }]
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      return completion(JSON.stringify(agentReply))
    }
  })

  const response = await handler(request('/agent', {
    token: 'A'.repeat(43),
    body: {
      message: '创建一个待办卡片，然后把第一条待办标记为完成。',
      goals: [],
      memories: [],
      tasks: [],
      workspace: { cards: [], region: null }
    }
  }))

  assert.equal(response.status, 200)
  const body = await response.json()
  assert.deepEqual(body.result.toolEvents.map((event) => event.name), ['create_card', 'update_card'])
  assert.equal(body.result.toolEvents[0].cardId, body.result.workspaceCards[0].id)
  assert.equal(body.result.toolEvents[1].cardId, body.result.workspaceCards[0].id)
  assert.equal(body.result.workspaceCards.length, 1)
  assert.equal(body.result.workspaceCards[0].title, 'Agent 已编辑待办')
  assert.equal(body.result.workspaceCards[0].todoItems[0].done, true)
})

// 2026-11-29: The public AI demo enables local sessions without a cloud database.
test('demo mode exposes local auth without localMode', async () => {
  const handler = createHandler({ APP_ORIGIN: 'http://127.0.0.1:5173' }, {
    demoMode: true,
    authRepository: createLocalAuthRepository()
  })
  const response = await handler(request('/auth/local'))
  assert.equal(response.status, 200)
  assert.match((await response.json()).result.token, /^[A-Za-z0-9_-]{43}$/)
})

// 2026-11-29: Same-origin browser requests remain valid when APP_ORIGIN is not configured.
test('accepts same-origin requests without APP_ORIGIN', async () => {
  const handler = createHandler({}, {
    demoMode: true,
    authRepository: createLocalAuthRepository()
  })
  const response = await handler(new Request('http://internal/functions/v1/app/auth/local', {
    method: 'POST',
    headers: {
      Origin: 'https://kubo.test',
      Host: 'kubo.test',
      'X-Forwarded-Proto': 'https'
    }
  }))
  assert.equal(response.status, 200)
})

// 2026-12-01: Demo mode validates bearer sessions against storage-backed auth instead of accepting any token.
test('demo mode rejects a bearer session without an authenticated record', async () => {
  const handler = createHandler({}, {
    demoMode: true,
    authRepository: { authenticate: async () => null },
    model: { baseUrl: 'http://model.test/chat/completions', model: 'test-model', apiKey: '' },
    fetch: async () => completion(JSON.stringify(agentReply))
  })
  const response = await handler(request('/agent', {
    token: 'B'.repeat(43),
    body: { message: 'Hello', goals: [], memories: [], tasks: [] }
  }))
  assert.equal(response.status, 401)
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
  const session = await handler(request('/auth/local'))
  const token = (await session.json()).result.token
  const response = await handler(request('/analyze', {
    token,
    body: { image: 'data:image/png;base64,aGVsbG8=', level: 'N5' }
  }))
  assert.equal(response.status, 200)
  assert.equal(captured.url, 'http://127.0.0.1:1234/v1/chat/completions')
  assert.equal(captured.headers.Authorization, undefined)
  assert.equal(captured.body.model, 'qwen/qwen3-vl-8b')
})
