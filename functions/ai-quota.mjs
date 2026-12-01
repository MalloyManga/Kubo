import { HttpError } from './agent-handler.mjs'

const DEFAULT_GLOBAL_DAILY_LIMIT = 200
const DEFAULT_SESSION_DAILY_LIMIT = 80
const DEFAULT_IP_DAILY_LIMIT = 60

function positiveInt(value, fallback) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

function dayKey(now) {
  return new Date(now).toISOString().slice(0, 10)
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function readCount(storage, path) {
  try {
    const response = await storage.download(path)
    const value = JSON.parse(await response.text())
    return Number.isSafeInteger(value?.count) && value.count >= 0 ? value.count : 0
  } catch (error) {
    if (error?.status === 404 || error?.response?.status === 404) return 0
    throw new HttpError('storage_unavailable', 503)
  }
}

async function writeCount(storage, path, count, date) {
  try {
    await storage.upload(path, new TextEncoder().encode(JSON.stringify({ date, count })), {
      contentType: 'application/json; charset=utf-8',
      upsert: true
    })
  } catch {
    throw new HttpError('storage_unavailable', 503)
  }
}

export function createAiQuota({ storage, env = {} } = {}) {
  const globalLimit = positiveInt(env.AI_DAILY_LIMIT, DEFAULT_GLOBAL_DAILY_LIMIT)
  const sessionLimit = positiveInt(env.AI_SESSION_DAILY_LIMIT, DEFAULT_SESSION_DAILY_LIMIT)
  const ipLimit = positiveInt(env.AI_IP_DAILY_LIMIT, DEFAULT_IP_DAILY_LIMIT)
  const memoryCounts = new Map()

  return async function consume({ request, clientIp, now = Date.now() }) {
    const date = dayKey(now)
    const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? 'anonymous'
    const [sessionKey, ipKey] = await Promise.all([
      sha256(`session:${token}`),
      sha256(`ip:${clientIp || 'anonymous'}`)
    ])
    const buckets = [
      { path: `quota/global-${date}.json`, limit: globalLimit },
      { path: `quota/session-${sessionKey}-${date}.json`, limit: sessionLimit },
      { path: `quota/ip-${ipKey}-${date}.json`, limit: ipLimit }
    ]

    const counts = []
    for (const bucket of buckets) {
      const count = storage ? await readCount(storage, bucket.path) : (memoryCounts.get(bucket.path) ?? 0)
      if (count >= bucket.limit) {
        throw new HttpError('rate_limited', 429, { 'Retry-After': '3600' })
      }
      counts.push(count + 1)
    }

    for (const [index, bucket] of buckets.entries()) {
      if (storage) await writeCount(storage, bucket.path, counts[index], date)
      else memoryCounts.set(bucket.path, counts[index])
    }
  }
}
