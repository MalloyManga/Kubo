import { isIP } from 'node:net'
import { HttpError, isRecord } from './agent-handler.mjs'
import { isPublicIp } from './scan-handler.mjs'

function rows(result) {
  if (result?.error) {
    if (result.error.code === 'database_not_configured' || result.error.code === 'database_credential_rejected') {
      throw new HttpError(result.error.code, 503)
    }
    throw new HttpError('database_unavailable', 503)
  }
  return result?.data
}

function privateHostname(hostname) {
  const value = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (value === 'localhost' || value.endsWith('.localhost') || value.endsWith('.local')
    || value.endsWith('.internal') || value.endsWith('.lan')) return true
  if (isIP(value)) return !isPublicIp(value)
  return false
}

function normalizeWebPushEndpoint(value) {
  if (typeof value !== 'string' || !value || value.length > 2048) throw new HttpError('invalid_payload', 400)
  let url
  try {
    url = new URL(value)
  } catch {
    throw new HttpError('invalid_payload', 400)
  }
  if (url.protocol !== 'https:' || url.username || url.password || privateHostname(url.hostname)) {
    throw new HttpError('invalid_payload', 400)
  }
  return url.href
}

export function normalizeWebPushSubscription(payload) {
  const value = isRecord(payload?.subscription) ? payload.subscription : payload
  if (!isRecord(value) || !isRecord(value.keys) || typeof value.keys.p256dh !== 'string' || typeof value.keys.auth !== 'string') {
    throw new HttpError('invalid_payload', 400)
  }
  const endpoint = normalizeWebPushEndpoint(value.endpoint)
  for (const key of [value.keys.p256dh, value.keys.auth]) {
    if (!key || key.length > 512 || !/^[A-Za-z0-9_-]+={0,2}$/.test(key)) {
      throw new HttpError('invalid_payload', 400)
    }
  }
  if (value.expirationTime !== undefined && value.expirationTime !== null
    && (typeof value.expirationTime !== 'number' || !Number.isFinite(value.expirationTime))) {
    throw new HttpError('invalid_payload', 400)
  }
  return {
    endpoint,
    expirationTime: value.expirationTime ?? null,
    keys: { p256dh: value.keys.p256dh, auth: value.keys.auth }
  }
}

export function normalizeFcmToken(payload) {
  const token = payload?.token
  if (typeof token !== 'string' || !token || token.length > 4096 || /[\s\u0000-\u001f]/.test(token)) {
    throw new HttpError('invalid_payload', 400)
  }
  return token
}

export function createNotificationRepository(db) {
  const run = (operation) => Promise.resolve().then(operation).catch((error) => {
    if (error instanceof HttpError) throw error
    if (error?.code === 'database_not_configured' || error?.code === 'database_credential_rejected') {
      throw new HttpError(error.code, 503)
    }
    throw new HttpError('database_unavailable', 503)
  })

  async function save(ownerId, channel, deviceKey, subscription) {
    const existing = rows(await db.from('notification_subscriptions')
      .select('id')
      .eq('owner_id', ownerId)
      .eq('channel', channel)
      .eq('device_key', deviceKey)
      .limit(1))
    const now = new Date().toISOString()
    if (existing?.[0]) {
      const updated = rows(await db.from('notification_subscriptions')
        .update({ subscription, updated_at: now })
        .eq('id', existing[0].id)
        .eq('owner_id', ownerId)
        .select('id'))
      if (!updated?.length) throw new HttpError('write_conflict', 409)
      return updated[0].id
    }

    const id = crypto.randomUUID()
    const inserted = await db.from('notification_subscriptions').insert({
      id,
      owner_id: ownerId,
      channel,
      device_key: deviceKey,
      subscription,
      created_at: now,
      updated_at: now
    }).select('id')
    if (!inserted?.error && inserted?.data?.[0]) return inserted.data[0].id
    if (inserted?.error?.code === '23505') {
      const updated = rows(await db.from('notification_subscriptions')
        .update({ subscription, updated_at: now })
        .eq('owner_id', ownerId)
        .eq('channel', channel)
        .eq('device_key', deviceKey)
        .select('id'))
      if (updated?.length) return updated[0].id
    }
    if (inserted?.error) rows(inserted)
    throw new HttpError('database_unavailable', 503)
  }

  return {
    saveWebPush(ownerId, subscription) {
      return run(() => save(ownerId, 'web_push', subscription.endpoint, subscription))
    },

    deleteWebPush(ownerId, endpoint) {
      return run(async () => {
        const deleted = rows(await db.from('notification_subscriptions')
          .delete()
          .eq('owner_id', ownerId)
          .eq('channel', 'web_push')
          .eq('device_key', endpoint)
          .select('id'))
        return Boolean(deleted?.length)
      })
    },

    saveFcm(ownerId, token) {
      return run(() => save(ownerId, 'fcm', token, { token }))
    },

    deleteFcm(ownerId, token) {
      return run(async () => {
        const deleted = rows(await db.from('notification_subscriptions')
          .delete()
          .eq('owner_id', ownerId)
          .eq('channel', 'fcm')
          .eq('device_key', token)
          .select('id'))
        return Boolean(deleted?.length)
      })
    },

    listSubscriptions(ownerId, channel) {
      return run(async () => rows(await db.from('notification_subscriptions')
        .select('id,subscription')
        .eq('owner_id', ownerId)
        .eq('channel', channel)
        .limit(20)))
    }
  }
}

export async function handleNotification(method, channel, payload, { user, repository }) {
  if (channel === 'web-push') {
    if (method === 'POST') {
      const subscription = normalizeWebPushSubscription(payload)
      await repository.saveWebPush(user.id, subscription)
      return { result: { ok: true } }
    }
    if (method === 'DELETE') {
      const endpoint = normalizeWebPushEndpoint(payload?.endpoint)
      await repository.deleteWebPush(user.id, endpoint)
      return { result: { ok: true } }
    }
  }
  if (channel === 'android') {
    if (method === 'POST') {
      const token = normalizeFcmToken(payload)
      await repository.saveFcm(user.id, token)
      return { result: { ok: true } }
    }
    if (method === 'DELETE') {
      const token = normalizeFcmToken(payload)
      await repository.deleteFcm(user.id, token)
      return { result: { ok: true } }
    }
  }
  throw new HttpError('method_not_allowed', 405)
}

export function createNotificationDispatcher({ webPush, fcm } = {}) {
  return async ({ channel, subscription, title, body }) => {
    if (typeof title !== 'string' || !title.trim() || title.length > 120
      || typeof body !== 'string' || !body.trim() || body.length > 600) {
      throw new HttpError('invalid_payload', 400)
    }
    const payload = { title: title.trim(), body: body.trim() }
    try {
      if (channel === 'web_push' && typeof webPush === 'function') await webPush(subscription, payload)
      else if (channel === 'fcm' && typeof fcm === 'function') await fcm(subscription.token, payload)
      else throw new HttpError('service_not_configured', 503)
      return { delivered: true }
    } catch (error) {
      if (error instanceof HttpError) throw error
      throw new HttpError('notification_delivery_failed', 502)
    }
  }
}
