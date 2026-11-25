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
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
}

test('handles CORS preflight without credentials', async () => {
  const handler = createHandler({})
  const response = await handler(new Request('http://localhost/functions/v1/app/analyze', { method: 'OPTIONS' }))
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('access-control-allow-origin'), '*')
})

test('returns service_not_configured when the server secret is missing', async () => {
  const handler = createHandler({})
  const response = await handler(analyzeRequest())
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { error: 'service_not_configured' })
})

test('rejects invalid image payloads', async () => {
  const handler = createHandler({ DEEPSEEK_API_KEY: 'test-key' })
  const response = await handler(analyzeRequest({ image: 'https://example.com/image.png', level: 'N5' }))
  assert.equal(response.status, 400)
})

test('forwards a fixed DeepSeek request and returns validated JSON', async () => {
  let captured
  const handler = createHandler({ DEEPSEEK_API_KEY: 'test-key' }, {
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
