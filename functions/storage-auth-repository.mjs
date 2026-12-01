import { HttpError } from './agent-handler.mjs'

const DEMO_USER = { id: 'public-demo-user', email: 'local@kubo.app' }

function sessionPath(tokenHash) {
  return `auth/sessions/${tokenHash}.json`
}

function refreshPath(tokenHash) {
  return `auth/refresh/${tokenHash}.json`
}

function iso(value) {
  return (value instanceof Date ? value : new Date(value)).toISOString()
}

function isFuture(value, now) {
  const expiresAt = Date.parse(value)
  return Number.isFinite(expiresAt) && expiresAt > new Date(now).getTime()
}

async function readDocument(storage, path) {
  try {
    const response = await storage.download(path)
    const value = JSON.parse(await response.text())
    return value && typeof value === 'object' ? value : null
  } catch (error) {
    if (error?.status === 404 || error?.response?.status === 404) return null
    throw new HttpError('storage_unavailable', 503)
  }
}

async function writeDocument(storage, path, value) {
  try {
    await storage.upload(path, new TextEncoder().encode(JSON.stringify(value)), {
      contentType: 'application/json; charset=utf-8',
      upsert: true
    })
  } catch {
    throw new HttpError('storage_unavailable', 503)
  }
}

export function createStorageAuthRepository(storage) {
  return {
    async findOrCreateUser() {
      return { ...DEMO_USER }
    },

    async authenticate({ tokenHash, now }) {
      const session = await readDocument(storage, sessionPath(tokenHash))
      if (!session || session.revokedAt !== null || !isFuture(session.expiresAt, now)) {
        return null
      }
      return { ...DEMO_USER }
    },

    async createSession(input) {
      await writeDocument(storage, sessionPath(input.tokenHash), {
        id: input.sessionId,
        userId: DEMO_USER.id,
        expiresAt: iso(input.expiresAt),
        createdAt: iso(input.createdAt),
        revokedAt: null
      })
      return { id: input.sessionId }
    },

    async revokeSession({ tokenHash, now }) {
      const session = await readDocument(storage, sessionPath(tokenHash))
      if (!session) return false
      session.revokedAt = iso(now)
      await writeDocument(storage, sessionPath(tokenHash), session)
      return true
    },

    async createRefreshToken(input) {
      await writeDocument(storage, refreshPath(input.tokenHash), {
        id: input.refreshTokenId,
        userId: DEMO_USER.id,
        expiresAt: iso(input.expiresAt),
        createdAt: iso(input.createdAt),
        revokedAt: null
      })
      return { id: input.refreshTokenId }
    },

    async rotateRefreshToken({ tokenHash, now }) {
      const token = await readDocument(storage, refreshPath(tokenHash))
      if (!token) return { status: 'invalid', userId: null }
      if (token.revokedAt !== null) return { status: 'reused', userId: token.userId }
      if (!isFuture(token.expiresAt, now)) {
        return { status: 'expired', userId: token.userId }
      }
      token.revokedAt = iso(now)
      token.expiresAt = iso(now)
      await writeDocument(storage, refreshPath(tokenHash), token)
      return { status: 'valid', userId: token.userId }
    },

    async revokeRefreshToken({ tokenHash, now }) {
      const token = await readDocument(storage, refreshPath(tokenHash))
      if (!token) return false
      token.revokedAt = iso(now)
      await writeDocument(storage, refreshPath(tokenHash), token)
      return true
    }
  }
}
