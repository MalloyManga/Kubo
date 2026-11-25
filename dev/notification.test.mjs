import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandler } from '../functions/handler.mjs'
import { createNotificationDispatcher, createNotificationRepository } from '../functions/notification-handler.mjs'

const authRepository = { authenticate: async () => ({ id: 'owner-1', email: 'owner@example.com' }) }
const bearer = `Bearer ${'A'.repeat(43)}`
const webPush = {
  endpoint: 'https://push.example.com/subscription',
  keys: { p256dh: 'p256dh-key', auth: 'auth-key' }
}
const storedWebPush = { ...webPush, expirationTime: null }

function request(path, { method = 'POST', body, headers = {} } = {}) {
  return new Request(`http://localhost/functions/v1/app${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
  })
}

function setup() {
  const calls = []
  const repository = {
    async saveWebPush(...args) { calls.push(['saveWebPush', ...args]) },
    async deleteWebPush(...args) { calls.push(['deleteWebPush', ...args]) },
    async saveFcm(...args) { calls.push(['saveFcm', ...args]) },
    async deleteFcm(...args) { calls.push(['deleteFcm', ...args]) }
  }
  const handler = createHandler({}, { authRepository, notificationRepository: repository })
  return { handler, repository, calls }
}

test('POST /notifications/web-push stores the session owner subscription', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('/notifications/web-push', {
    headers: { Authorization: bearer },
    body: { subscription: webPush }
  }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: { ok: true } })
  assert.equal(calls[0][0], 'saveWebPush')
  assert.equal(calls[0][1], 'owner-1')
  assert.deepEqual(calls[0][2], storedWebPush)
})

test('DELETE /notifications/web-push removes only the current owner endpoint', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('/notifications/web-push', {
    method: 'DELETE',
    headers: { Authorization: bearer },
    body: { endpoint: webPush.endpoint }
  }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: { ok: true } })
  assert.deepEqual(calls[0], ['deleteWebPush', 'owner-1', webPush.endpoint])
})

test('POST and DELETE /notifications/android manage the current owner FCM token', async () => {
  const { handler, calls } = setup()
  const saved = await handler(request('/notifications/android', {
    headers: { Authorization: bearer },
    body: { token: 'fcm-token' }
  }))
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), { result: { ok: true } })
  const removed = await handler(request('/notifications/android', {
    method: 'DELETE',
    headers: { Authorization: bearer },
    body: { token: 'fcm-token' }
  }))
  assert.equal(removed.status, 200)
  assert.deepEqual(await removed.json(), { result: { ok: true } })
  assert.deepEqual(calls, [['saveFcm', 'owner-1', 'fcm-token'], ['deleteFcm', 'owner-1', 'fcm-token']])
})

test('notification subscription routes require a valid session', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('/notifications/android', { body: { token: 'fcm-token' } }))
  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { error: 'unauthorized' })
  assert.equal(calls.length, 0)
})

test('notification routes reject unsafe endpoints and invalid tokens', async () => {
  const { handler, calls } = setup()
  for (const endpoint of ['http://push.example.com/sub', 'https://localhost/sub', 'https://127.0.0.1/sub', 'https://172.16.0.1/sub']) {
    const response = await handler(request('/notifications/web-push', {
      headers: { Authorization: bearer },
      body: { ...webPush, endpoint }
    }))
    assert.equal(response.status, 400)
  }
  for (const token of ['', 'token with spaces', 'a'.repeat(4097)]) {
    const response = await handler(request('/notifications/android', {
      headers: { Authorization: bearer },
      body: { token }
    }))
    assert.equal(response.status, 400)
  }
  assert.equal(calls.length, 0)
})

test('notification routes reject unsupported methods', async () => {
  const { handler } = setup()
  const response = await handler(request('/notifications/web-push', {
    method: 'GET',
    headers: { Authorization: bearer }
  }))
  assert.equal(response.status, 405)
  assert.deepEqual(await response.json(), { error: 'method_not_allowed' })
})

test('notification dispatcher sends mocked Web Push and FCM payloads', async () => {
  const calls = []
  const dispatch = createNotificationDispatcher({
    webPush: async (...args) => calls.push(['web_push', ...args]),
    fcm: async (...args) => calls.push(['fcm', ...args])
  })
  const payload = { title: '比赛更新', body: '请检查新材料。' }
  assert.deepEqual(await dispatch({ channel: 'web_push', subscription: webPush, ...payload }), { delivered: true })
  assert.deepEqual(await dispatch({ channel: 'fcm', subscription: { token: 'fcm-token' }, ...payload }), { delivered: true })
  assert.deepEqual(calls, [
    ['web_push', webPush, payload],
    ['fcm', 'fcm-token', payload]
  ])
})

test('notification dispatcher fails safely without a provider or on provider errors', async () => {
  const missing = createNotificationDispatcher()
  await assert.rejects(
    missing({ channel: 'web_push', subscription: webPush, title: 'title', body: 'body' }),
    (error) => error.code === 'service_not_configured' && error.status === 503
  )
  const failed = createNotificationDispatcher({ fcm: async () => { throw new Error('provider secret') } })
  await assert.rejects(
    failed({ channel: 'fcm', subscription: { token: 'token' }, title: 'title', body: 'body' }),
    (error) => error.code === 'notification_delivery_failed' && error.status === 502
  )
})

test('function_backend mock saves subscriptions with insertIfAbsent', async () => {
  const captured = []
  class Query {
    insertIfAbsent(values, options) {
      captured.push({ values, onConflict: options.onConflict })
      return this
    }
    select() { return this }
    then(resolve, reject) { return Promise.resolve({ data: [{ id: 'subscription-1' }], error: null }).then(resolve, reject) }
  }
  const repository = createNotificationRepository({ from: () => new Query() })
  assert.equal(await repository.saveWebPush('owner-1', storedWebPush), 'subscription-1')
  assert.equal(captured[0].onConflict, 'owner_id,channel,device_key')
  assert.equal(captured[0].values.owner_id, 'owner-1')
  assert.equal(captured[0].values.channel, 'web_push')
})

test('notification repository filters deletions by owner, channel and device key', async () => {
  const filters = []
  class Query {
    select() { return this }
    eq(column, value) { filters.push([column, value]); return this }
    limit() { return this }
    delete() { return this }
    then(resolve, reject) { return Promise.resolve({ data: [], error: null }).then(resolve, reject) }
  }
  const repository = createNotificationRepository({ from: () => new Query() })
  assert.equal(await repository.deleteFcm('owner-1', 'fcm-token'), false)
  assert.deepEqual(filters, [
    ['owner_id', 'owner-1'],
    ['channel', 'fcm'],
    ['device_key', 'fcm-token']
  ])
})
