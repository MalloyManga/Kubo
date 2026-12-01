import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandler } from '../functions/handler.mjs'

const image = 'data:image/png;base64,YWJj'
const validResult = {
  sourceLanguage: '日语',
  originalText: '日本語',
  summary: '关于日语的文本。',
  translation: '日语',
  words: [{ surface: '日本語', meaning: '日语', isKnown: false }],
  grammarPoints: [],
  confidence: 0.9
}

function analyzeRequest(body = { image, level: 'N5' }) {
  return new Request('http://localhost/functions/v1/app/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${'A'.repeat(43)}`
    },
    body: JSON.stringify(body)
  })
}

const testAuthRepository = {
  authenticate: async () => ({ id: 'test-user', email: 'test@example.com' })
}

function createTestHandler(env = {}, options = {}) {
  return createHandler(env, { authRepository: testAuthRepository, ...options })
}

test('handles CORS preflight without credentials', async () => {
  const handler = createTestHandler({})
  const response = await handler(new Request('http://localhost/functions/v1/app/analyze', { method: 'OPTIONS' }))
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('access-control-allow-origin'), '*')
})

test('returns service_not_configured when the server secret is missing', async () => {
  const handler = createTestHandler({})
  const response = await handler(analyzeRequest())
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { error: 'service_not_configured' })
})

test('rejects invalid image payloads', async () => {
  const handler = createTestHandler({ DEEPSEEK_API_KEY: 'test-key' })
  const response = await handler(analyzeRequest({ image: 'https://example.com/image.png', level: 'N5' }))
  assert.equal(response.status, 400)
})

test('forwards a fixed DeepSeek request and returns validated JSON', async () => {
  let captured
  const handler = createTestHandler({ DEEPSEEK_API_KEY: 'test-key' }, {
    fetch: async (url, options) => {
      captured = { url, options, body: JSON.parse(options.body) }
      return new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify(validResult) } }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
  })

  const response = await handler(analyzeRequest())
  assert.equal(response.status, 200)
  assert.equal(captured.url, 'https://api.deepseek.com/chat/completions')
  assert.equal(captured.options.headers.Authorization, 'Bearer test-key')
  assert.equal(captured.body.model, 'deepseek-flash')
  assert.deepEqual(captured.body.response_format, { type: 'json_object' })
  assert.equal(captured.body.messages[1].content[1].image_url.url, image)
  assert.deepEqual((await response.json()).result, validResult)
})

test('rejects invalid base64 data before contacting the upstream service', async () => {
  let called = false
  const handler = createTestHandler({ DEEPSEEK_API_KEY: 'test-key' }, {
    fetch: async () => {
      called = true
      throw new Error('must not be called')
    }
  })

  const response = await handler(analyzeRequest({ image: 'data:image/png;base64,%%%%', level: 'N5' }))
  assert.equal(response.status, 400)
  assert.equal(called, false)
})

test('rejects declared oversized request bodies', async () => {
  const handler = createTestHandler({ DEEPSEEK_API_KEY: 'test-key' })
  const request = new Request('http://localhost/functions/v1/app/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': String(9 * 1024 * 1024),
      Authorization: `Bearer ${'A'.repeat(43)}`
    },
    body: JSON.stringify({ image, level: 'N5' })
  })

  const response = await handler(request)
  assert.equal(response.status, 413)
})

test('limits analysis requests per client and returns retry guidance', async () => {
  const handler = createTestHandler({})
  for (let index = 0; index < 20; index += 1) {
    assert.equal((await handler(analyzeRequest())).status, 503)
  }

  const response = await handler(analyzeRequest())
  assert.equal(response.status, 429)
  assert.equal(response.headers.get('retry-after'), '60')
})

test('maps upstream rate limiting without exposing provider details', async () => {
  const handler = createTestHandler({ DEEPSEEK_API_KEY: 'test-key' }, {
    fetch: async () => new Response('rate limited', { status: 429, headers: { 'Retry-After': '30' } })
  })

  const response = await handler(analyzeRequest())
  assert.equal(response.status, 429)
  assert.equal(response.headers.get('retry-after'), '30')
  assert.deepEqual(await response.json(), { error: 'upstream_rate_limited' })
})

test('rejects non-JSON upstream responses', async () => {
  const handler = createTestHandler({ DEEPSEEK_API_KEY: 'test-key' }, {
    fetch: async () => new Response('<html>gateway</html>', { status: 200 })
  })

  const response = await handler(analyzeRequest())
  assert.equal(response.status, 502)
  assert.deepEqual(await response.json(), { error: 'invalid_upstream_response' })
})

test('caps model-generated concept and grammar arrays', async () => {
  const largeResult = {
    ...validResult,
    words: Array.from({ length: 8 }, (_, index) => ({ surface: `word-${index}`, meaning: '含义', isKnown: false })),
    grammarPoints: Array.from({ length: 3 }, (_, index) => ({
      pattern: `pattern-${index}`,
      evidence: 'evidence',
      explanation: 'explanation',
      isKnown: false
    }))
  }
  const handler = createTestHandler({ DEEPSEEK_API_KEY: 'test-key' }, {
    fetch: async () => new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(largeResult) } }]
    }), { status: 200 })
  })

  const response = await handler(analyzeRequest())
  assert.equal(response.status, 200)
  const { result } = await response.json()
  assert.equal(result.words.length, 6)
  assert.equal(result.grammarPoints.length, 2)
})

test('maps upstream timeouts to a gateway timeout response', async () => {
  const handler = createTestHandler({ DEEPSEEK_API_KEY: 'test-key' }, {
    fetch: async () => { throw new DOMException('Timed out', 'TimeoutError') }
  })

  const response = await handler(analyzeRequest())
  assert.equal(response.status, 504)
  assert.deepEqual(await response.json(), { error: 'upstream_timeout' })
})
