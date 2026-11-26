import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createEmailProvider } from '../functions/email-provider.mjs'

const message = {
  email: 'learner@example.com',
  code: '123456',
  expiresAt: new Date('2026-11-25T08:10:00Z')
}
const config = {
  apiKey: 'test-resend-api-key',
  from: 'StudyLens <login@example.com>'
}

test('email provider sends a branded Chinese code email through Resend', async () => {
  let captured
  const sendCode = createEmailProvider({
    ...config,
    fetchImpl: async (url, options) => {
      captured = { url, options, body: JSON.parse(options.body) }
      return new Response(JSON.stringify({ id: 'test-message-id' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    }
  })

  await sendCode(message)
  assert.equal(captured.url, 'https://api.resend.com/emails')
  assert.equal(captured.options.method, 'POST')
  assert.equal(captured.options.headers.Authorization, `Bearer ${config.apiKey}`)
  assert.equal(captured.options.headers['Content-Type'], 'application/json')
  assert.ok(captured.options.signal instanceof AbortSignal)
  assert.deepEqual(captured.body.to, [message.email])
  assert.equal(captured.body.from, config.from)
  assert.equal(captured.body.subject, 'StudyLens 学习助手 | 登录验证码')
  for (const content of [captured.body.text, captured.body.html]) {
    assert.match(content, /StudyLens 学习助手/)
    assert.match(content, /123456/)
    assert.match(content, /10 分钟内有效/)
    assert.match(content, /请勿向任何人透露此验证码/)
    assert.match(content, /如非本人操作，请忽略本邮件/)
    assert.doesNotMatch(content, /ByteDance|字节跳动|Resend|API|request-id|expiresAt/i)
  }
  assert.match(captured.body.html, /<!doctype html>/)
  assert.match(captured.body.html, /lang="zh-CN"/)
  assert.doesNotMatch(JSON.stringify(captured.body), new RegExp(config.apiKey))
})

test('email provider fails safely without both required configuration values', async () => {
  for (const missing of [
    {},
    { apiKey: config.apiKey },
    { from: config.from },
    { apiKey: '   ', from: config.from },
    { apiKey: config.apiKey, from: '   ' }
  ]) {
    let fetchCalled = false
    const sendCode = createEmailProvider({
      ...missing,
      fetchImpl: async () => {
        fetchCalled = true
        throw new Error('must not fetch')
      }
    })
    await assert.rejects(sendCode(message), (error) => {
      assert.equal(error.code, 'service_not_configured')
      assert.equal(error.status, 503)
      return true
    })
    assert.equal(fetchCalled, false)
  }
})

test('email provider rejects non-2xx Resend responses without leaking details', async () => {
  const sendCode = createEmailProvider({
    ...config,
    fetchImpl: async () => new Response(`provider failure ${config.apiKey}`, {
      status: 401,
      headers: { 'x-request-id': 'internal-request-id' }
    })
  })

  await assert.rejects(sendCode(message), (error) => {
    assert.equal(error.message, 'email_delivery_failed')
    assert.doesNotMatch(String(error.stack), /test-resend-api-key|internal-request-id|provider failure/)
    return true
  })
})

test('email provider rejects timeout and network errors without leaking details', async () => {
  const timeoutProvider = createEmailProvider({
    ...config,
    timeoutMs: 5,
    fetchImpl: async (_url, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => {
        reject(new DOMException('provider timeout', 'TimeoutError'))
      }, { once: true })
    })
  })
  await assert.rejects(timeoutProvider(message), { message: 'email_delivery_failed' })

  const networkProvider = createEmailProvider({
    ...config,
    fetchImpl: async () => {
      throw new Error(`network failure ${config.apiKey}`)
    }
  })
  await assert.rejects(networkProvider(message), (error) => {
    assert.equal(error.message, 'email_delivery_failed')
    assert.doesNotMatch(String(error.stack), /test-resend-api-key|network failure/)
    return true
  })
})
