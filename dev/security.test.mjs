import test from 'node:test'
import assert from 'node:assert/strict'
import { createFunctionHandler } from '../functions/source-index.mjs'
import { createAiQuota } from '../functions/ai-quota.mjs'
import { createStorageAuthRepository } from '../functions/storage-auth-repository.mjs'

function createStorageFake() {
  const objects = new Map()
  return {
    objects,
    async download(path) {
      const value = objects.get(path)
      if (value === undefined) {
        const error = new Error('not_found')
        error.status = 404
        throw error
      }
      return new Response(value)
    },
    async upload(path, bytes) {
      objects.set(path, Buffer.from(bytes).toString('utf8'))
      return { ok: true }
    }
  }
}

const validResult = {
  sourceLanguage: '日语',
  originalText: '日本語',
  summary: '关于日语的文本。',
  translation: '日语',
  words: [],
  grammarPoints: [],
  confidence: 0.9
}

function analyzeRequest(token, origin = 'https://kubo.example') {
  return new Request('https://kubo.example/functions/v1/app/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: origin,
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ image: 'data:image/png;base64,YWJj', level: 'N5' })
  })
}

function createHandler(env = {}, options = {}) {
  const storage = options.storage ?? createStorageFake()
  const handler = createFunctionHandler({
    APP_ORIGIN: 'https://kubo.example',
    ...env
  }, {
    storage,
    model: { baseUrl: 'http://model.test/chat/completions', model: 'test-model', apiKey: 'test-key' },
    fetch: async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(validResult) } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }),
    ...options
  })
  return { handler, storage }
}

test('storage auth only accepts issued sessions', async () => {
  const storage = createStorageFake()
  const repository = createStorageAuthRepository(storage)
  const user = await repository.findOrCreateUser()
  assert.equal(user.id, 'public-demo-user')
  assert.equal(await repository.authenticate({ tokenHash: 'missing', now: new Date() }), null)

  await repository.createSession({
    sessionId: 'session',
    userId: user.id,
    tokenHash: 'token-hash',
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: new Date()
  })
  assert.equal((await repository.authenticate({ tokenHash: 'token-hash', now: new Date() })).id, 'public-demo-user')
  await repository.revokeSession({ tokenHash: 'token-hash', now: new Date() })
  assert.equal(await repository.authenticate({ tokenHash: 'token-hash', now: new Date() }), null)
})

test('ai quota persists across handler instances', async () => {
  const storage = createStorageFake()
  const env = { AI_DAILY_LIMIT: '2', AI_SESSION_DAILY_LIMIT: '2', AI_IP_DAILY_LIMIT: '2' }
  const quota = createAiQuota({ storage, env })
  const request = new Request('https://kubo.example', { headers: { Authorization: `Bearer ${'A'.repeat(43)}` } })
  await quota({ request, clientIp: '1.1.1.1', now: Date.now() })
  await quota({ request, clientIp: '1.1.1.1', now: Date.now() })
  await assert.rejects(
    quota({ request, clientIp: '1.1.1.1', now: Date.now() }),
    (error) => error.code === 'rate_limited' && error.status === 429
  )
  const nextInstance = createAiQuota({ storage, env })
  await assert.rejects(
    nextInstance({ request, clientIp: '1.1.1.1', now: Date.now() }),
    (error) => error.code === 'rate_limited' && error.status === 429
  )
})

test('analyze requires a real session and enforces the daily quota', async () => {
  const { handler } = createHandler({ AI_DAILY_LIMIT: '1' })

  const anonymous = await handler(analyzeRequest(''))
  assert.equal(anonymous.status, 401)

  const fake = await handler(analyzeRequest('B'.repeat(43)))
  assert.equal(fake.status, 401)

  const auth = await handler(new Request('https://kubo.example/functions/v1/app/auth/local', {
    method: 'POST',
    headers: { Origin: 'https://kubo.example' }
  }))
  const token = (await auth.json()).result.token
  const first = await handler(analyzeRequest(token))
  assert.equal(first.status, 200)
  const second = await handler(analyzeRequest(token))
  assert.equal(second.status, 429)
})
