import { HttpError, isIsoDate, isRecord } from './agent-handler.mjs'

export const MAX_STATE_BYTES = 512 * 1024
const ARRAY_LIMITS = {
  messages: 500,
  memories: 200,
  goals: 100,
  tasks: 300,
  sources: 5,
  notifications: 200
}
const STATE_KEYS = [...Object.keys(ARRAY_LIMITS), 'emailNotificationsEnabled']

function text(value, maxLength, required = true) {
  return typeof value === 'string' && value.length <= maxLength && (!required || value.trim().length > 0)
}

function date(value, nullable = false) {
  return nullable ? value === null || isIsoDate(value) : isIsoDate(value)
}

function collection(value, name) {
  if (!Array.isArray(value) || value.length > ARRAY_LIMITS[name]) throw new HttpError('invalid_payload', 400)
  return value
}

function sanitizeState(value) {
  if (!isRecord(value) || Object.keys(value).some((key) => !STATE_KEYS.includes(key))) {
    throw new HttpError('invalid_payload', 400)
  }
  for (const key of STATE_KEYS) {
    if (key !== 'emailNotificationsEnabled' && !Array.isArray(value[key])) throw new HttpError('invalid_payload', 400)
  }
  if (typeof value.emailNotificationsEnabled !== 'boolean') throw new HttpError('invalid_payload', 400)

  const messages = collection(value.messages, 'messages').map((item) => {
    if (!isRecord(item) || !text(item.id, 128) || !['user', 'agent'].includes(item.role)
      || !text(item.content, 12000, false) || !date(item.createdAt)) throw new HttpError('invalid_payload', 400)
    return { id: item.id, role: item.role, content: item.content, createdAt: item.createdAt }
  })
  const memories = collection(value.memories, 'memories').map((item) => {
    if (!isRecord(item) || !text(item.id, 128) || !text(item.content, 1000)
      || !['user', 'inferred'].includes(item.source) || typeof item.confirmed !== 'boolean'
      || !date(item.createdAt)) throw new HttpError('invalid_payload', 400)
    return {
      id: item.id,
      content: item.content,
      source: item.source,
      confirmed: item.confirmed,
      createdAt: item.createdAt
    }
  })
  const goals = collection(value.goals, 'goals').map((item) => {
    if (!isRecord(item) || !text(item.id, 128) || !text(item.title, 300)
      || !['active', 'paused', 'done'].includes(item.status) || !date(item.createdAt)) {
      throw new HttpError('invalid_payload', 400)
    }
    return { id: item.id, title: item.title, status: item.status, createdAt: item.createdAt }
  })
  const tasks = collection(value.tasks, 'tasks').map((item) => {
    if (!isRecord(item) || !text(item.id, 128) || !text(item.title, 300) || !date(item.dueAt, true)
      || !['open', 'done'].includes(item.status) || !date(item.createdAt)
      || (item.sourceId !== undefined && !text(item.sourceId, 128))) throw new HttpError('invalid_payload', 400)
    return {
      id: item.id,
      title: item.title,
      dueAt: item.dueAt,
      status: item.status,
      ...(item.sourceId === undefined ? {} : { sourceId: item.sourceId }),
      createdAt: item.createdAt
    }
  })
  const sources = collection(value.sources, 'sources').map((item) => {
    if (!isRecord(item) || !text(item.id, 128) || !text(item.url, 2048) || !text(item.title, 200)
      || !Array.isArray(item.keywords) || item.keywords.length > 10
      || !item.keywords.every((keyword) => text(keyword, 80, false)) || typeof item.enabled !== 'boolean'
      || !date(item.lastCheckedAt, true)
      || (item.contentHash !== null && !text(item.contentHash, 128))) throw new HttpError('invalid_payload', 400)
    return {
      id: item.id,
      url: item.url,
      title: item.title,
      keywords: [...item.keywords],
      enabled: item.enabled,
      lastCheckedAt: item.lastCheckedAt,
      contentHash: item.contentHash
    }
  })
  const notifications = collection(value.notifications, 'notifications').map((item) => {
    if (!isRecord(item) || !text(item.id, 128) || !text(item.title, 120)
      || !text(item.body, 4000, false) || !date(item.createdAt) || typeof item.read !== 'boolean'
      || (item.sourceUrl !== undefined && !text(item.sourceUrl, 2048))) throw new HttpError('invalid_payload', 400)
    return {
      id: item.id,
      title: item.title,
      body: item.body,
      ...(item.sourceUrl === undefined ? {} : { sourceUrl: item.sourceUrl }),
      createdAt: item.createdAt,
      read: item.read
    }
  })

  const state = { messages, memories, goals, tasks, sources, notifications, emailNotificationsEnabled: value.emailNotificationsEnabled }
  if (new TextEncoder().encode(JSON.stringify(state)).byteLength > MAX_STATE_BYTES) {
    throw new HttpError('payload_too_large', 413)
  }
  return state
}

export function validateStatePayload(payload) {
  if (!isRecord(payload) || Object.keys(payload).some((key) => key !== 'state')) {
    throw new HttpError('invalid_payload', 400)
  }
  return sanitizeState(payload.state)
}

function databaseRows(result) {
  if (result?.error) {
    if (result.error.code === 'database_not_configured' || result.error.code === 'database_credential_rejected') {
      throw new HttpError(result.error.code, 503)
    }
    throw new HttpError('database_unavailable', 503)
  }
  return result?.data
}

export function createStateRepository(db) {
  const run = (operation) => Promise.resolve().then(operation).catch((error) => {
    if (error instanceof HttpError) throw error
    if (error?.code === 'database_not_configured' || error?.code === 'database_credential_rejected') {
      throw new HttpError(error.code, 503)
    }
    throw new HttpError('database_unavailable', 503)
  })

  return {
    get(ownerId) {
      return run(async () => {
        const found = databaseRows(await db.from('agent_state')
          .select('state')
          .eq('owner_id', ownerId)
          .limit(1))
        return found?.[0]?.state ?? null
      })
    },

    put(ownerId, state, now) {
      return run(async () => {
        const updatedAt = now.toISOString()
        const existing = databaseRows(await db.from('agent_state')
          .select('owner_id')
          .eq('owner_id', ownerId)
          .limit(1))
        if (existing?.[0]) {
          const updated = databaseRows(await db.from('agent_state')
            .update({ state, updated_at: updatedAt })
            .eq('owner_id', ownerId)
            .select('updated_at'))
          if (!updated?.length) throw new HttpError('write_conflict', 409)
          return updated[0].updated_at
        }

        const inserted = await db.from('agent_state').insert({
          owner_id: ownerId,
          state,
          updated_at: updatedAt
        }).select('updated_at')
        if (!inserted?.error && inserted?.data?.[0]) return inserted.data[0].updated_at
        if (inserted?.error?.code === '23505') {
          const updated = databaseRows(await db.from('agent_state')
            .update({ state, updated_at: updatedAt })
            .eq('owner_id', ownerId)
            .select('updated_at'))
          if (updated?.length) return updated[0].updated_at
        }
        if (inserted?.error) databaseRows(inserted)
        throw new HttpError('database_unavailable', 503)
      })
    }
  }
}

export async function handleStateGet({ user, repository }) {
  return { result: await repository.get(user.id) }
}

export async function handleStatePut(payload, { user, repository, now }) {
  const state = validateStatePayload(payload)
  const timestamp = now instanceof Date ? now : new Date(now())
  if (!Number.isFinite(timestamp.getTime())) throw new HttpError('internal_error', 500)
  const updatedAt = await repository.put(user.id, state, timestamp)
  return { result: { updatedAt } }
}
