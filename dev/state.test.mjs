import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandler } from '../functions/handler.mjs'
import { createStateRepository, MAX_STATE_BYTES } from '../functions/state-handler.mjs'

const createdAt = '2026-11-25T08:00:00.000Z'
const state = {
  messages: [{ id: 'message-1', role: 'user', content: '准备比赛', createdAt }],
  memories: [{ id: 'memory-1', content: '用户是学生', source: 'user', confirmed: true, createdAt }],
  goals: [{ id: 'goal-1', title: '准备比赛', status: 'active', createdAt }],
  tasks: [{ id: 'task-1', title: '完成原型', dueAt: null, status: 'open', sourceId: 'source-1', createdAt }],
  sources: [{
    id: 'source-1',
    url: 'https://example.com/competition',
    title: '比赛页面',
    keywords: ['AI', '比赛'],
    enabled: true,
    lastCheckedAt: null,
    contentHash: null
  }],
  notifications: [{ id: 'notification-1', title: '更新', body: '请查看', sourceUrl: 'https://example.com/competition', createdAt, read: false }],
  emailNotificationsEnabled: false
}

const authRepository = { authenticate: async () => ({ id: 'owner-1', email: 'owner@example.com' }) }
const bearer = `Bearer ${'A'.repeat(43)}`

function request(method, body, headers = {}) {
  return new Request('http://localhost/functions/v1/app/state', {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
  })
}

function setup(repository) {
  const calls = []
  const mock = repository ?? {
    async get(ownerId) { calls.push(['get', ownerId]); return state },
    async put(ownerId, value, now) { calls.push(['put', ownerId, value, now]); return now.toISOString() }
  }
  const handler = createHandler({}, { authRepository, stateRepository: mock, now: () => Date.parse(createdAt) })
  return { handler, repository: mock, calls }
}

test('GET /state returns the exact AgentState document for the session owner', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('GET', undefined, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: state })
  assert.deepEqual(calls, [['get', 'owner-1']])
})

test('GET /state returns null when the owner has no document', async () => {
  const { handler } = setup({ get: async () => null })
  const response = await handler(request('GET', undefined, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: null })
})

test('PUT /state stores only the supplied state under the session owner', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('PUT', { state }, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: { updatedAt: createdAt } })
  assert.equal(calls[0][0], 'put')
  assert.equal(calls[0][1], 'owner-1')
  assert.deepEqual(calls[0][2], state)
})

test('POST /state is an authenticated alias for PUT /state', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('POST', { state }, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: { updatedAt: createdAt } })
  assert.equal(calls[0][1], 'owner-1')
})

test('state routes reject client owner_id and unknown top-level fields', async () => {
  const { handler, calls } = setup()
  for (const payload of [
    { state, owner_id: 'other-owner' },
    { state: { ...state, owner_id: 'other-owner' } },
    { state, extra: true }
  ]) {
    const response = await handler(request('PUT', payload, { Authorization: bearer }))
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: 'invalid_payload' })
  }
  assert.equal(calls.length, 0)
})

test('state validation enums, dates, required fields and array limits', async () => {
  const { handler, calls } = setup()
  const invalidStates = [
    { ...state, messages: [{ ...state.messages[0], role: 'system' }] },
    { ...state, memories: [{ ...state.memories[0], source: 'web' }] },
    { ...state, goals: [{ ...state.goals[0], status: 'unknown' }] },
    { ...state, tasks: [{ ...state.tasks[0], dueAt: 'tomorrow' }] },
    { ...state, sources: [{ ...state.sources[0], contentHash: undefined }] },
    { ...state, notifications: [{ ...state.notifications[0], read: 'false' }] },
    { ...state, emailNotificationsEnabled: 'false' },
    { ...state, sources: Array.from({ length: 6 }, (_, index) => ({ ...state.sources[0], id: `source-${index}` })) },
    { ...state, messages: Array.from({ length: 501 }, (_, index) => ({ ...state.messages[0], id: `message-${index}` })) }
  ]
  for (const invalid of invalidStates) {
    const response = await handler(request('PUT', { state: invalid }, { Authorization: bearer }))
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: 'invalid_payload' })
  }
  assert.equal(calls.length, 0)
})

test('PUT /state rejects raw JSON larger than 512 KiB', async () => {
  const { handler, calls } = setup()
  const body = `${JSON.stringify({ state })}${' '.repeat(MAX_STATE_BYTES)}`
  const response = await handler(request('PUT', body, { Authorization: bearer }))
  assert.equal(response.status, 413)
  assert.deepEqual(await response.json(), { error: 'payload_too_large' })
  assert.equal(calls.length, 0)
})

test('state routes require a valid application session', async () => {
  const { handler, calls } = setup()
  for (const method of ['GET', 'PUT']) {
    const response = await handler(request(method, method === 'PUT' ? { state } : undefined))
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { error: 'unauthorized' })
  }
  assert.equal(calls.length, 0)
})

test('state repository filters reads and writes by owner_id', async () => {
  const queries = []
  class Query {
    constructor(table, mode = 'select') {
      this.table = table
      this.mode = mode
      this.filters = []
      queries.push(this)
    }
    select() { return this }
    eq(column, value) { this.filters.push([column, value]); return this }
    limit() { return this }
    update() { this.mode = 'update'; return this }
    then(resolve, reject) {
      const data = this.mode === 'update' ? [{ updated_at: createdAt }] : [{ owner_id: 'owner-1' }]
      return Promise.resolve({ data, error: null }).then(resolve, reject)
    }
  }
  const repository = createStateRepository({ from: (table) => new Query(table) })
  await repository.get('owner-1')
  await repository.put('owner-1', state, new Date(createdAt))
  assert.equal(queries.every((query) => query.table === 'agent_state'), true)
  assert.equal(queries.every((query) => query.filters.some(([column, value]) => column === 'owner_id' && value === 'owner-1')), true)
})
