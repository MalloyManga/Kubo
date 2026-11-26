import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandler } from '../functions/handler.mjs'
import { HttpError } from '../functions/agent-handler.mjs'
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
    async get(ownerId) { calls.push(['get', ownerId]); return { state, revision: 4 } },
    async put(ownerId, value, revision, now) {
      calls.push(['put', ownerId, value, revision, now])
      return { updatedAt: now.toISOString(), revision: revision + 1 }
    }
  }
  const handler = createHandler({}, { authRepository, stateRepository: mock, now: () => Date.parse(createdAt) })
  return { handler, repository: mock, calls }
}

test('GET /state returns the exact AgentState document for the session owner', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('GET', undefined, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { state, revision: 4 })
  assert.deepEqual(calls, [['get', 'owner-1']])
})

test('GET /state returns null when the owner has no document', async () => {
  const { handler } = setup({ get: async () => ({ state: null, revision: 0 }) })
  const response = await handler(request('GET', undefined, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { state: null, revision: 0 })
})

test('PUT /state stores only the supplied state under the session owner', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('PUT', { state, revision: 4 }, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: { updatedAt: createdAt, revision: 5 } })
  assert.equal(calls[0][0], 'put')
  assert.equal(calls[0][1], 'owner-1')
  assert.deepEqual(calls[0][2], state)
  assert.equal(calls[0][3], 4)
})

test('POST /state is an authenticated alias for PUT /state', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('POST', { state, revision: 4 }, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: { updatedAt: createdAt, revision: 5 } })
  assert.equal(calls[0][1], 'owner-1')
})

test('state routes reject client owner_id and unknown top-level fields', async () => {
  const { handler, calls } = setup()
  for (const payload of [
    { state, revision: 4, owner_id: 'other-owner' },
    { state: { ...state, owner_id: 'other-owner' }, revision: 4 },
    { state, revision: 4, extra: true }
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
    const response = await handler(request('PUT', { state: invalid, revision: 4 }, { Authorization: bearer }))
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: 'invalid_payload' })
  }
  assert.equal(calls.length, 0)
})

test('PUT /state rejects raw JSON larger than 512 KiB', async () => {
  const { handler, calls } = setup()
  const body = `${JSON.stringify({ state, revision: 4 })}${' '.repeat(MAX_STATE_BYTES)}`
  const response = await handler(request('PUT', body, { Authorization: bearer }))
  assert.equal(response.status, 413)
  assert.deepEqual(await response.json(), { error: 'payload_too_large' })
  assert.equal(calls.length, 0)
})

test('state routes require a valid application session', async () => {
  const { handler, calls } = setup()
  for (const method of ['GET', 'PUT']) {
    const response = await handler(request(method, method === 'PUT' ? { state, revision: 4 } : undefined))
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { error: 'unauthorized' })
  }
  assert.equal(calls.length, 0)
})

test('PUT /state requires a non-negative safe integer base revision', async () => {
  const { handler, calls } = setup()
  for (const revision of [undefined, null, -1, 1.5, '4', Number.MAX_SAFE_INTEGER]) {
    const response = await handler(request('PUT', { state, revision }, { Authorization: bearer }))
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: 'invalid_payload' })
  }
  assert.equal(calls.length, 0)
})

test('PUT /state maps a stale revision to a stable 409 without retrying', async () => {
  const calls = []
  const repository = {
    async get() { return { state, revision: 5 } },
    async put(...args) {
      calls.push(args)
      throw new HttpError('state_conflict', 409)
    }
  }
  const handler = createHandler({}, {
    authRepository,
    stateRepository: repository,
    now: () => Date.parse(createdAt)
  })
  const response = await handler(request('PUT', { state, revision: 4 }, { Authorization: bearer }))
  assert.equal(response.status, 409)
  assert.deepEqual(await response.json(), { error: 'state_conflict' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0][2], 4)
})

class FunctionBackendQuery {
  constructor(db, table) {
    this.db = db
    this.table = table
    this.mode = 'select'
    this.filters = []
    this.selected = false
    this.maxRows = Infinity
  }
  select() { this.selected = true; return this }
  eq(column, value) { this.filters.push([column, value]); return this }
  limit(count) { this.maxRows = count; return this }
  update(values) { this.mode = 'update'; this.values = values; return this }
  insertIfAbsent(values, options) {
    this.mode = 'insertIfAbsent'
    this.values = values
    this.onConflict = options.onConflict.split(',')
    return this
  }
  then(resolve, reject) { return this.execute().then(resolve, reject) }
  async execute() {
    const rows = this.db.tables[this.table]
    const matches = rows.filter((row) => this.filters.every(([column, value]) => row[column] === value
      || (typeof value === 'number' && typeof row[column] === 'bigint' && row[column] === BigInt(value))))
    this.db.calls.push({ table: this.table, mode: this.mode, filters: [...this.filters], values: this.values })
    if (this.mode === 'select') return { data: matches.slice(0, this.maxRows).map((row) => ({ ...row })), error: null }
    if (this.mode === 'update') {
      this.db.beforeUpdate?.(this)
      for (const row of matches) Object.assign(row, this.values)
      return { data: this.selected ? matches.map((row) => ({ ...row })) : [], error: null }
    }
    if (this.mode === 'insertIfAbsent') {
      if (rows.some((row) => this.onConflict.every((column) => row[column] === this.values[column]))) {
        return { data: [], error: null }
      }
      rows.push({ ...this.values })
      return { data: this.selected ? [{ ...this.values }] : [], error: null }
    }
    throw new Error('unsupported function_backend query')
  }
}

class FunctionBackendMock {
  constructor() {
    this.tables = { agent_state: [] }
    this.calls = []
  }
  from(table) { return new FunctionBackendQuery(this, table) }
}

test('function_backend mock increments revisions, rejects stale writes and isolates owners', async () => {
  const db = new FunctionBackendMock()
  const repository = createStateRepository(db)
  assert.deepEqual(await repository.get('owner-1'), { state: null, revision: 0 })
  assert.deepEqual(await repository.put('owner-1', state, 0, new Date(createdAt)), {
    updatedAt: createdAt,
    revision: 1
  })
  const updatedAt = '2026-11-25T09:00:00.000Z'
  const changed = { ...state, emailNotificationsEnabled: true }
  assert.deepEqual(await repository.put('owner-1', changed, 1, new Date(updatedAt)), {
    updatedAt,
    revision: 2
  })
  await assert.rejects(repository.put('owner-1', state, 1, new Date(updatedAt)), {
    code: 'state_conflict',
    status: 409
  })
  assert.deepEqual(await repository.get('owner-1'), { state: changed, revision: 2 })

  assert.deepEqual(await repository.get('owner-2'), { state: null, revision: 0 })
  assert.equal((await repository.put('owner-2', state, 0, new Date(createdAt))).revision, 1)
  assert.deepEqual(await repository.get('owner-1'), { state: changed, revision: 2 })
  assert.equal(db.tables.agent_state.length, 2)
  assert.equal(db.calls.some((call) => call.table === 'agent_state' && call.mode === 'insertIfAbsent'), true)
  const updates = db.calls.filter((call) => call.mode === 'update')
  assert.equal(updates.length, 2)
  assert.deepEqual(updates[0].filters, [['owner_id', 'owner-1'], ['revision', 1]])
  assert.equal(updates[0].values.revision, 2)
  assert.deepEqual(updates[1].filters, [['owner_id', 'owner-1'], ['revision', 1]])
})

test('concurrent first writes allow exactly one revision-zero writer to succeed', async () => {
  const db = new FunctionBackendMock()
  const repository = createStateRepository(db)
  const first = { ...state, emailNotificationsEnabled: true }
  const second = { ...state, emailNotificationsEnabled: false }
  const results = await Promise.allSettled([
    repository.put('owner-1', first, 0, new Date(createdAt)),
    repository.put('owner-1', second, 0, new Date(createdAt))
  ])
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1)
  const rejected = results.find((result) => result.status === 'rejected')
  assert.equal(rejected?.reason?.code, 'state_conflict')
  assert.equal(rejected?.reason?.status, 409)
  assert.equal(db.tables.agent_state.length, 1)
  assert.equal(db.tables.agent_state[0].revision, 1)
  assert.equal((await repository.get('owner-1')).revision, 1)
})

test('a nonzero base revision cannot create a missing document', async () => {
  const db = new FunctionBackendMock()
  const repository = createStateRepository(db)
  await assert.rejects(repository.put('owner-1', state, 7, new Date(createdAt)), {
    code: 'state_conflict',
    status: 409
  })
  assert.equal(db.tables.agent_state.length, 0)
})

test('database bigint revisions are returned as safe JSON numbers', async () => {
  const db = new FunctionBackendMock()
  db.tables.agent_state.push({ owner_id: 'owner-1', state, revision: 2n, updated_at: createdAt })
  const repository = createStateRepository(db)
  assert.deepEqual(await repository.get('owner-1'), { state, revision: 2 })
  const result = await repository.put('owner-1', state, 2, new Date(createdAt))
  assert.equal(result.revision, 3)
  assert.doesNotThrow(() => JSON.stringify(result))
})

test('a client write between state read and update is not overwritten', async () => {
  const db = new FunctionBackendMock()
  const repository = createStateRepository(db)
  await repository.put('owner-1', state, 0, new Date(createdAt))
  const observed = await repository.get('owner-1')
  const clientState = { ...state, messages: [...state.messages, {
    id: 'message-client', role: 'agent', content: 'Concrete client change', createdAt
  }] }
  await repository.put('owner-1', clientState, observed.revision, new Date(createdAt))
  await assert.rejects(repository.put('owner-1', state, observed.revision, new Date(createdAt)), {
    code: 'state_conflict',
    status: 409
  })
  assert.deepEqual(await repository.get('owner-1'), { state: clientState, revision: 2 })
})
