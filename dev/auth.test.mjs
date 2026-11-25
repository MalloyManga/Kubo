import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandler } from '../functions/handler.mjs'
import { createAuthRepository } from '../functions/auth-handler.mjs'

class FakeQuery {
  constructor(db, table) {
    this.db = db
    this.table = table
    this.mode = 'select'
    this.filters = []
    this.maxRows = Infinity
    this.selected = false
  }

  select() {
    this.selected = true
    return this
  }

  eq(column, value) {
    this.filters.push([column, value])
    return this
  }

  limit(count) {
    this.maxRows = count
    return this
  }

  update(values) {
    this.mode = 'update'
    this.values = values
    return this
  }

  insert(values) {
    this.mode = 'insert'
    this.values = values
    return this
  }

  delete() {
    this.mode = 'delete'
    return this
  }

  insertIfAbsent(values, options) {
    this.mode = 'insertIfAbsent'
    this.values = values
    this.conflictColumns = options.onConflict.split(',')
    return this
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject)
  }

  async execute() {
    if (this.db.error) return { data: null, error: { code: this.db.error } }
    const table = this.db.tables[this.table] ?? []
    const matches = table.filter((row) => this.filters.every(([column, value]) => row[column] === value))
    if (this.mode === 'select') return { data: matches.slice(0, this.maxRows), error: null }
    if (this.mode === 'insert' || this.mode === 'insertIfAbsent') {
      const uniqueColumns = {
        users: ['email'],
        auth_codes: ['email'],
        auth_sessions: ['token_hash'],
        notification_subscriptions: ['owner_id', 'channel', 'device_key']
      }[this.table] ?? []
      if (this.mode === 'insert' && uniqueColumns.length > 0
        && table.some((row) => uniqueColumns.every((column) => row[column] === this.values[column]))) {
        return { data: null, error: { code: '23505' } }
      }
      if (this.mode === 'insertIfAbsent' && table.some((row) => this.conflictColumns.every((column) => row[column] === this.values[column]))) {
        this.db.calls.push({ table: this.table, mode: this.mode, onConflict: this.conflictColumns.join(',') })
        return { data: [], error: null }
      }
      if (this.mode === 'insertIfAbsent') this.db.calls.push({ table: this.table, mode: this.mode, onConflict: this.conflictColumns.join(',') })
      table.push({ ...this.values })
      return { data: this.selected ? [{ ...this.values }] : null, error: null }
    }
    if (this.mode === 'delete') {
      for (let index = matches.length - 1; index >= 0; index -= 1) table.splice(table.indexOf(matches[index]), 1)
      return { data: this.selected ? matches : null, error: null }
    }
    if (this.mode === 'update') {
      for (const row of matches) Object.assign(row, this.values)
      return { data: this.selected ? matches.slice(0, this.maxRows) : null, error: null }
    }
    throw new Error('unsupported query')
  }
}

class FakeDb {
  constructor() {
    this.tables = { users: [], auth_codes: [], auth_sessions: [] }
    this.calls = []
    this.error = null
  }

  from(table) {
    return new FakeQuery(this, table)
  }
}

function request(path, body) {
  return new Request(`http://localhost/functions/v1/app${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
}

function setup(options = {}) {
  const db = options.db ?? new FakeDb()
  let clock = options.now ?? Date.parse('2026-11-25T08:00:00Z')
  let uuid = 0
  const sent = []
  const repository = createAuthRepository(db)
  const handler = createHandler({}, {
    authRepository: repository,
    sendCode: options.sendCode ?? (async (message) => sent.push(message)),
    now: () => clock,
    randomBytes: (size) => {
      if (size === 4) {
        const bytes = new Uint8Array(4)
        new DataView(bytes.buffer).setUint32(0, 123456)
        return bytes
      }
      return new Uint8Array(32).fill(7)
    },
    randomUUID: () => `00000000-0000-4000-8000-${String(++uuid).padStart(12, '0')}`
  })
  return {
    db,
    repository,
    sent,
    handler,
    advance(milliseconds) {
      clock += milliseconds
    }
  }
}

test('POST /auth/request-code normalizes email and stores only a hash', async () => {
  const { db, sent, handler } = setup()
  const response = await handler(request('/auth/request-code', { email: ' User@Example.COM ' }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: { expiresIn: 600 } })
  assert.equal(sent.length, 1)
  assert.equal(sent[0].email, 'user@example.com')
  assert.equal(sent[0].code, '123456')
  assert.equal(db.tables.auth_codes.length, 1)
  assert.equal(db.tables.auth_codes[0].email, 'user@example.com')
  assert.match(db.tables.auth_codes[0].code_hash, /^[0-9a-f]{64}$/)
  assert.equal(db.tables.auth_codes[0].code_hash.includes('123456'), false)
  assert.equal(db.tables.auth_codes[0].attempts, 0)
  assert.equal(db.tables.auth_codes[0].version, 0)
})

test('POST /auth/request-code enforces a resend cooldown', async () => {
  const { db, sent, handler, advance } = setup()
  assert.equal((await handler(request('/auth/request-code', { email: 'user@example.com' }))).status, 200)
  const blocked = await handler(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(blocked.status, 429)
  assert.equal(blocked.headers.get('retry-after'), '60')
  assert.deepEqual(await blocked.json(), { error: 'code_cooldown' })
  assert.equal(sent.length, 1)

  advance(61_000)
  const retry = await handler(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(retry.status, 200)
  assert.equal(sent.length, 2)
  assert.equal(db.tables.auth_codes.length, 1)
  assert.equal(db.tables.auth_codes[0].version, 0)
})

test('POST /auth/verify creates a user and stores only a session token hash', async () => {
  const { db, handler } = setup()
  await handler(request('/auth/request-code', { email: 'user@example.com' }))
  const wrong = await handler(request('/auth/verify', { email: 'user@example.com', code: '000000' }))
  assert.equal(wrong.status, 400)
  assert.equal(db.tables.auth_codes[0].attempts, 1)
  assert.equal(db.tables.auth_codes[0].version, 1)

  const response = await handler(request('/auth/verify', { email: 'USER@example.com', code: '123456' }))
  assert.equal(response.status, 200)
  const body = await response.json()
  const expectedToken = Buffer.alloc(32, 7).toString('base64url')
  assert.deepEqual(body, { result: { token: expectedToken } })
  assert.equal(db.tables.users.length, 1)
  assert.equal(db.tables.auth_sessions.length, 1)
  assert.equal(db.tables.auth_sessions[0].user_id, db.tables.users[0].id)
  assert.match(db.tables.auth_sessions[0].token_hash, /^[0-9a-f]{64}$/)
  assert.equal(db.tables.auth_sessions[0].token_hash.includes(body.result.token), false)
  assert.notEqual(db.tables.auth_codes[0].consumed_at, null)

  const replay = await handler(request('/auth/verify', { email: 'user@example.com', code: '123456' }))
  assert.equal(replay.status, 400)
  assert.deepEqual(await replay.json(), { error: 'invalid_code' })
  assert.equal(db.tables.auth_sessions.length, 1)
})

test('auth repository resolves only valid unexpired session hashes', async () => {
  const { handler, repository, advance } = setup()
  await handler(request('/auth/request-code', { email: 'user@example.com' }))
  const verified = await handler(request('/auth/verify', { email: 'user@example.com', code: '123456' }))
  const { token } = (await verified.json()).result
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const tokenHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  const authenticated = await repository.authenticate({ tokenHash, now: new Date('2026-11-25T08:00:00Z') })
  assert.equal(authenticated.id, '00000000-0000-4000-8000-000000000002')
  assert.equal(authenticated.email, 'user@example.com')
  assert.equal(await repository.authenticate({ tokenHash: '0'.repeat(64), now: new Date('2026-11-25T08:00:00Z') }), null)
  advance(31 * 24 * 60 * 60 * 1000)
  assert.equal(await repository.authenticate({ tokenHash, now: new Date('2026-12-26T08:00:00Z') }), null)
})

test('POST /auth/verify rejects expired codes', async () => {
  const { handler, advance } = setup()
  await handler(request('/auth/request-code', { email: 'user@example.com' }))
  advance(11 * 60 * 1000)
  const response = await handler(request('/auth/verify', { email: 'user@example.com', code: '123456' }))
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: 'invalid_code' })
})

test('POST /auth/verify locks a code after five failed attempts', async () => {
  const { db, handler } = setup()
  await handler(request('/auth/request-code', { email: 'user@example.com' }))
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await handler(request('/auth/verify', { email: 'user@example.com', code: '000000' }))
    assert.equal(response.status, 400)
  }
  assert.equal(db.tables.auth_codes[0].attempts, 5)
  const locked = await handler(request('/auth/verify', { email: 'user@example.com', code: '123456' }))
  assert.equal(locked.status, 429)
  assert.deepEqual(await locked.json(), { error: 'too_many_attempts' })
  assert.equal(db.tables.users.length, 0)
})

test('POST /auth/verify allows only one concurrent verification', async () => {
  const { db, handler } = setup()
  await handler(request('/auth/request-code', { email: 'user@example.com' }))
  const responses = await Promise.all([
    handler(request('/auth/verify', { email: 'user@example.com', code: '123456' })),
    handler(request('/auth/verify', { email: 'user@example.com', code: '123456' }))
  ])
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 400])
  assert.equal(db.tables.auth_sessions.length, 1)
})

test('function_backend mock uses insertIfAbsent for concurrent code issuance', async () => {
  const db = new FakeDb()
  const repository = createAuthRepository(db)
  const now = new Date('2026-11-25T08:00:00Z')
  const results = await Promise.all([
    repository.issueCode({ email: 'user@example.com', challengeId: 'challenge-1', codeHash: 'hash-1', now }),
    repository.issueCode({ email: 'user@example.com', challengeId: 'challenge-2', codeHash: 'hash-2', now })
  ])
  assert.equal(results.filter((result) => result.issued).length, 1)
  assert.equal(results.filter((result) => !result.issued && result.retryAt).length, 1)
  assert.equal(db.tables.auth_codes.length, 1)
  assert.equal(db.calls.some((call) => call.table === 'auth_codes' && call.mode === 'insertIfAbsent' && call.onConflict === 'email'), true)
})

test('auth routes reject invalid email and code input', async () => {
  const { db, handler } = setup()
  const invalidEmail = await handler(request('/auth/request-code', { email: 'not-an-email' }))
  assert.equal(invalidEmail.status, 400)
  const invalidCode = await handler(request('/auth/verify', { email: 'user@example.com', code: 'abcdef' }))
  assert.equal(invalidCode.status, 400)
  assert.equal(db.tables.auth_codes.length, 0)
})

test('auth request fails safely when mail delivery is unavailable', async () => {
  const db = new FakeDb()
  const missing = createHandler({}, { authRepository: createAuthRepository(db) })
  const missingResponse = await missing(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(missingResponse.status, 503)
  assert.deepEqual(await missingResponse.json(), { error: 'service_not_configured' })
  assert.equal(db.tables.auth_codes.length, 0)

  const failed = setup({ sendCode: async () => { throw new Error('provider secret') } })
  const failedResponse = await failed.handler(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(failedResponse.status, 503)
  assert.deepEqual(await failedResponse.json(), { error: 'code_delivery_failed' })
})

test('auth routes map database configuration failures without provider details', async () => {
  const db = new FakeDb()
  db.error = 'database_credential_rejected'
  const { handler } = setup({ db })
  const response = await handler(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { error: 'database_credential_rejected' })

  const unconfigured = createHandler({})
  const unconfiguredResponse = await unconfigured(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(unconfiguredResponse.status, 503)
  assert.deepEqual(await unconfiguredResponse.json(), { error: 'database_not_configured' })
})

test('all protected routes reject a well-formed but invalid Bearer session', async () => {
  const handler = createHandler({ DEEPSEEK_API_KEY: 'test-key' }, {
    authRepository: { authenticate: async () => null },
    scanRepository: {},
    notificationRepository: {},
    stateRepository: {}
  })
  const headers = { Authorization: `Bearer ${'A'.repeat(43)}`, 'Content-Type': 'application/json' }
  const requests = [
    new Request('http://localhost/functions/v1/app/agent', { method: 'POST', headers, body: JSON.stringify({ message: 'hello' }) }),
    new Request('http://localhost/functions/v1/app/scan/now', { method: 'POST', headers: { Authorization: headers.Authorization } }),
    new Request('http://localhost/functions/v1/app/state', { method: 'GET', headers: { Authorization: headers.Authorization } }),
    new Request('http://localhost/functions/v1/app/notifications/android', { method: 'POST', headers, body: JSON.stringify({ token: 'fcm-token' }) })
  ]
  for (const request of requests) {
    const response = await handler(request)
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { error: 'unauthorized' })
  }
})

test('auth validates input before resolving an unavailable production repository', async () => {
  const handler = createHandler({})
  const response = await handler(request('/auth/verify', { email: 'invalid', code: '123456' }))
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: 'invalid_payload' })
})
