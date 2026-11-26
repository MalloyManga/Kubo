import assert from 'node:assert/strict'
import { createHash, createHmac } from 'node:crypto'
import { test } from 'node:test'
import { createHandler } from '../functions/handler.mjs'
import { createAuthRepository } from '../functions/auth-handler.mjs'
import { createEmailProvider } from '../functions/email-provider.mjs'

const TEST_AUTH_SECRET = 'test-only-auth-pepper'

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
        auth_refresh_tokens: ['token_hash'],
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
    this.tables = { users: [], auth_codes: [], auth_sessions: [], auth_refresh_tokens: [] }
    this.calls = []
    this.error = null
  }

  from(table) {
    return new FakeQuery(this, table)
  }
}

function request(path, body, options = {}) {
  return new Request(options.url ?? `http://localhost/functions/v1/app${path}`, {
    method: options.method ?? 'POST',
    headers: options.headers ?? { 'Content-Type': 'application/json' },
    body: options.body === undefined ? JSON.stringify(body) : options.body
  })
}

function setup(options = {}) {
  const db = options.db ?? new FakeDb()
  let clock = options.now ?? Date.parse('2026-11-25T08:00:00Z')
  let uuid = 0
  let tokenSequence = 0
  const sent = []
  const repository = createAuthRepository(db)
  const handler = createHandler({ APP_ORIGIN: 'http://localhost', APP_AUTH_SECRET: TEST_AUTH_SECRET, ...options.env }, {
    authRepository: repository,
    sendCode: options.sendCode ?? (async (message) => sent.push(message)),
    now: () => clock,
    randomBytes: (size) => {
      if (size === 4) {
        const bytes = new Uint8Array(4)
        new DataView(bytes.buffer).setUint32(0, 123456)
        return bytes
      }
      return new Uint8Array(32).fill(7 + tokenSequence++)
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
  const expectedHash = createHmac('sha256', TEST_AUTH_SECRET).update('user@example.com\n123456').digest('hex')
  const plainHash = createHash('sha256').update('user@example.com\n123456').digest('hex')
  assert.equal(db.tables.auth_codes[0].code_hash, expectedHash)
  assert.notEqual(db.tables.auth_codes[0].code_hash, plainHash)
  assert.equal(db.tables.auth_codes[0].code_hash.includes('123456'), false)
  assert.equal(db.tables.auth_codes[0].attempts, 0)
  assert.equal(db.tables.auth_codes[0].version, 0)
})

test('POST /auth/verify uses the configured HMAC pepper', async () => {
  const { db, handler } = setup()
  await handler(request('/auth/request-code', { email: 'user@example.com' }))
  const storedHash = db.tables.auth_codes[0].code_hash

  const differentPepper = setup({
    db,
    env: { APP_AUTH_SECRET: 'different-test-pepper' }
  })
  const rejected = await differentPepper.handler(request('/auth/verify', { email: 'user@example.com', code: '123456' }))
  assert.equal(rejected.status, 400)
  assert.deepEqual(await rejected.json(), { error: 'invalid_code' })
  assert.equal(db.tables.auth_codes[0].code_hash, storedHash)
  assert.equal(db.tables.users.length, 0)

  const accepted = await handler(request('/auth/verify', { email: 'user@example.com', code: '123456' }))
  assert.equal(accepted.status, 200)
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
  assert.equal(Date.parse(db.tables.auth_sessions[0].expires_at) - Date.parse('2026-11-25T08:00:00Z'), 24 * 60 * 60 * 1000)
  assert.match(db.tables.auth_sessions[0].token_hash, /^[0-9a-f]{64}$/)
  assert.equal(db.tables.auth_sessions[0].token_hash.includes(body.result.token), false)
  assert.equal(db.tables.auth_refresh_tokens.length, 1)
  assert.equal(db.tables.auth_refresh_tokens[0].user_id, db.tables.users[0].id)
  assert.equal(Date.parse(db.tables.auth_refresh_tokens[0].expires_at) - Date.parse('2026-11-25T08:00:00Z'), 30 * 24 * 60 * 60 * 1000)
  assert.match(db.tables.auth_refresh_tokens[0].token_hash, /^[0-9a-f]{64}$/)
  const setCookie = response.headers.get('set-cookie')
  assert.match(setCookie, /^studylens_refresh=/)
  assert.match(setCookie, /HttpOnly/)
  assert.match(setCookie, /Path=\//)
  assert.match(setCookie, /SameSite=Lax/)
  assert.equal(setCookie.includes('Secure'), false)
  const refreshToken = setCookie.split(';')[0].slice('studylens_refresh='.length)
  assert.equal(db.tables.auth_refresh_tokens[0].token_hash.includes(refreshToken), false)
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
  advance(25 * 60 * 60 * 1000)
  assert.equal(await repository.authenticate({ tokenHash, now: new Date('2026-11-26T09:00:00Z') }), null)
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
  const missing = createHandler({ APP_AUTH_SECRET: TEST_AUTH_SECRET }, { authRepository: createAuthRepository(db) })
  const missingResponse = await missing(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(missingResponse.status, 503)
  assert.deepEqual(await missingResponse.json(), { error: 'service_not_configured' })
  assert.equal(db.tables.auth_codes.length, 0)

  const failed = setup({ sendCode: async () => { throw new Error('provider secret') } })
  const failedResponse = await failed.handler(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(failedResponse.status, 503)
  assert.deepEqual(await failedResponse.json(), { error: 'code_delivery_failed' })
})

test('auth code issuance and verification require APP_AUTH_SECRET', async () => {
  for (const authSecret of [undefined, '', '   ']) {
    const db = new FakeDb()
    let sendCount = 0
    const handler = createHandler({ APP_AUTH_SECRET: authSecret }, {
      authRepository: createAuthRepository(db),
      sendCode: async () => { sendCount += 1 }
    })
    const issued = await handler(request('/auth/request-code', { email: 'user@example.com' }))
    assert.equal(issued.status, 503)
    assert.deepEqual(await issued.json(), { error: 'service_not_configured' })
    assert.equal(sendCount, 0)
    assert.equal(db.tables.auth_codes.length, 0)

    const verified = await handler(request('/auth/verify', { email: 'user@example.com', code: '123456' }))
    assert.equal(verified.status, 503)
    assert.deepEqual(await verified.json(), { error: 'service_not_configured' })
    assert.equal(db.tables.users.length, 0)
  }
})

test('auth request uses the injected Resend provider callback contract', async () => {
  let captured
  const sendCode = createEmailProvider({
    apiKey: 'test-resend-key',
    from: 'StudyLens <login@example.com>',
    fetchImpl: async (url, options) => {
      captured = { url, body: JSON.parse(options.body) }
      return new Response(JSON.stringify({ id: 'test-message-id' }), { status: 200 })
    }
  })
  const { handler } = setup({ sendCode })
  const response = await handler(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(response.status, 200)
  assert.equal(captured.url, 'https://api.resend.com/emails')
  assert.deepEqual(captured.body.to, ['user@example.com'])
  assert.match(captured.body.text, /123456/)
  assert.match(captured.body.html, /123456/)
})

test('auth routes map database configuration failures without provider details', async () => {
  const db = new FakeDb()
  db.error = 'database_credential_rejected'
  const { handler } = setup({ db })
  const response = await handler(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { error: 'database_credential_rejected' })

  const unconfigured = createHandler({ APP_AUTH_SECRET: TEST_AUTH_SECRET }, { sendCode: async () => {} })
  const unconfiguredResponse = await unconfigured(request('/auth/request-code', { email: 'user@example.com' }))
  assert.equal(unconfiguredResponse.status, 503)
  assert.deepEqual(await unconfiguredResponse.json(), { error: 'database_not_configured' })
})

async function login(handler, { email = 'user@example.com', url = 'http://localhost/functions/v1/app' } = {}) {
  await handler(request('/auth/request-code', { email }, { url: `${url}/auth/request-code` }))
  const verified = await handler(request('/auth/verify', { email, code: '123456' }, { url: `${url}/auth/verify` }))
  assert.equal(verified.status, 200)
  const token = (await verified.json()).result.token
  const setCookie = verified.headers.get('set-cookie')
  return { token, cookie: setCookie.split(';')[0], setCookie }
}

function refreshRequest(cookie, { origin = 'http://localhost', url = 'http://localhost/functions/v1/app/auth/refresh' } = {}) {
  return request('/auth/refresh', undefined, {
    url,
    body: '',
    headers: { Cookie: cookie, ...(origin ? { Origin: origin } : {}) }
  })
}

test('POST /auth/refresh rotates the refresh token and issues a 24-hour access token', async () => {
  const { db, handler, repository } = setup()
  const loggedIn = await login(handler)
  const oldRefreshToken = loggedIn.cookie.slice('studylens_refresh='.length)
  const oldRefreshHash = db.tables.auth_refresh_tokens[0].token_hash

  const response = await handler(refreshRequest(loggedIn.cookie))
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.notEqual(body.result.token, loggedIn.token)
  assert.equal(db.tables.auth_sessions.length, 2)
  assert.equal(Date.parse(db.tables.auth_sessions[1].expires_at) - Date.parse('2026-11-25T08:00:00Z'), 24 * 60 * 60 * 1000)
  assert.equal(db.tables.auth_refresh_tokens.length, 2)
  assert.equal(db.tables.auth_refresh_tokens[0].token_hash, oldRefreshHash)
  assert.notEqual(db.tables.auth_refresh_tokens[0].revoked_at, null)
  assert.equal(db.tables.auth_refresh_tokens[1].revoked_at, null)
  const newCookie = response.headers.get('set-cookie')
  const newRefreshToken = newCookie.split(';')[0].slice('studylens_refresh='.length)
  assert.notEqual(newRefreshToken, oldRefreshToken)
  assert.equal(db.tables.auth_refresh_tokens[1].token_hash.includes(newRefreshToken), false)

  const oldAccessHash = db.tables.auth_sessions[0].token_hash
  assert.notEqual(await repository.authenticate({ tokenHash: oldAccessHash, now: new Date('2026-11-25T08:00:00Z') }), null)
})

test('concurrent refresh requests allow only one rotation', async () => {
  const { db, handler } = setup()
  const loggedIn = await login(handler)
  const responses = await Promise.all([
    handler(refreshRequest(loggedIn.cookie)),
    handler(refreshRequest(loggedIn.cookie))
  ])
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 401])
  assert.notEqual(db.tables.auth_refresh_tokens[0].revoked_at, null)
})

test('POST /auth/refresh rejects expired refresh tokens', async () => {
  const { db, handler } = setup()
  const loggedIn = await login(handler)
  db.tables.auth_refresh_tokens[0].expires_at = '2026-11-24T08:00:00.000Z'
  const response = await handler(refreshRequest(loggedIn.cookie))
  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { error: 'unauthorized' })
  assert.match(response.headers.get('set-cookie'), /Max-Age=0/)
})

test('reusing a revoked refresh token revokes all refresh tokens for that user', async () => {
  const { db, handler } = setup()
  const loggedIn = await login(handler)
  const rotated = await handler(refreshRequest(loggedIn.cookie))
  assert.equal(rotated.status, 200)
  assert.equal(db.tables.auth_refresh_tokens.length, 2)

  const replay = await handler(refreshRequest(loggedIn.cookie))
  assert.equal(replay.status, 401)
  assert.deepEqual(await replay.json(), { error: 'unauthorized' })
  assert.equal(db.tables.auth_refresh_tokens.every((row) => row.revoked_at !== null), true)
  assert.match(replay.headers.get('set-cookie'), /Max-Age=0/)
})

test('POST /auth/logout revokes the refresh token and current Bearer session', async () => {
  const { db, handler, repository } = setup()
  const loggedIn = await login(handler)
  const response = await handler(request('/auth/logout', undefined, {
    body: '',
    headers: {
      Cookie: loggedIn.cookie,
      Origin: 'http://localhost',
      Authorization: `Bearer ${loggedIn.token}`
    }
  }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: { ok: true } })
  assert.match(response.headers.get('set-cookie'), /Max-Age=0/)
  assert.notEqual(db.tables.auth_refresh_tokens[0].revoked_at, null)
  assert.notEqual(db.tables.auth_sessions[0].revoked_at, null)
  assert.equal(await repository.authenticate({ tokenHash: db.tables.auth_sessions[0].token_hash, now: new Date('2026-11-25T08:00:00Z') }), null)
})

test('refresh cookie uses Secure for HTTPS and remains HttpOnly on local HTTP', async () => {
  const https = setup({ env: { APP_ORIGIN: 'https://site.example' } })
  const httpsLogin = await login(https.handler, { url: 'https://site.example/functions/v1/app' })
  assert.match(httpsLogin.setCookie, /Secure/)

  const local = setup()
  const localLogin = await login(local.handler)
  assert.equal(localLogin.setCookie.includes('Secure'), false)
  assert.match(localLogin.setCookie, /HttpOnly/)
  assert.match(localLogin.setCookie, /SameSite=Lax/)
})

test('refresh and logout reject missing, cross-origin and non-same-origin Origin headers', async () => {
  const { handler } = setup()
  const loggedIn = await login(handler)
  for (const origin of [null, 'https://evil.example', 'http://localhost:5173']) {
    const response = await handler(refreshRequest(loggedIn.cookie, { origin }))
    assert.equal(response.status, 403)
    assert.equal(response.headers.get('access-control-allow-origin'), origin === 'http://localhost:5173' ? origin : null)
  }

  const logoutCrossOrigin = await handler(request('/auth/logout', undefined, {
    body: '',
    headers: { Cookie: loggedIn.cookie, Origin: 'https://evil.example' }
  }))
  assert.equal(logoutCrossOrigin.status, 403)
  const logoutMissingOrigin = await handler(request('/auth/logout', undefined, {
    body: '',
    headers: { Cookie: loggedIn.cookie }
  }))
  assert.equal(logoutMissingOrigin.status, 403)

  const localFrontend = setup({ env: { APP_ORIGIN: 'http://localhost:5173' } })
  const localLogin = await login(localFrontend.handler)
  const allowed = await localFrontend.handler(refreshRequest(localLogin.cookie, { origin: 'http://localhost:5173' }))
  assert.equal(allowed.status, 200)
})

test('CORS echoes approved origins with credentials and never uses wildcard for credentialed requests', async () => {
  const handler = createHandler({ APP_ORIGIN: 'https://site.example' })
  for (const origin of ['https://site.example', 'http://localhost:5173']) {
    const response = await handler(new Request('http://localhost/functions/v1/app/auth/refresh', {
      method: 'OPTIONS',
      headers: { Origin: origin }
    }))
    assert.equal(response.status, 204)
    assert.equal(response.headers.get('access-control-allow-origin'), origin)
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true')
  }
  const rejected = await handler(new Request('http://localhost/functions/v1/app/auth/refresh', {
    method: 'OPTIONS',
    headers: { Origin: 'https://evil.example' }
  }))
  assert.equal(rejected.status, 403)
  assert.equal(rejected.headers.get('access-control-allow-origin'), null)

  const credentialed = await handler(new Request('http://localhost/functions/v1/app/health', {
    headers: { Authorization: `Bearer ${'A'.repeat(43)}` }
  }))
  assert.equal(credentialed.headers.get('access-control-allow-origin'), null)
})

test('refresh rejects duplicate or malformed refresh cookies', async () => {
  const { handler } = setup()
  const loggedIn = await login(handler)
  const duplicate = await handler(refreshRequest(`${loggedIn.cookie}; ${loggedIn.cookie}`))
  assert.equal(duplicate.status, 400)
  assert.deepEqual(await duplicate.json(), { error: 'invalid_credentials' })
  const malformed = await handler(refreshRequest('studylens_refresh=invalid'))
  assert.equal(malformed.status, 400)
  assert.deepEqual(await malformed.json(), { error: 'invalid_credentials' })

  const logout = await handler(request('/auth/logout', undefined, {
    body: '',
    headers: { Cookie: 'studylens_refresh=invalid', Origin: 'http://localhost' }
  }))
  assert.equal(logout.status, 200)
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/)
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
