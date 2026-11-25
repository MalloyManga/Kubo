import { HttpError, isRecord } from './agent-handler.mjs'

const CODE_TTL_MS = 10 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000
const MAX_CODE_ATTEMPTS = 5
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

function databaseError(error) {
  if (error?.code === 'database_not_configured' || error?.code === 'database_credential_rejected') {
    return new HttpError(error.code, 503)
  }
  return new HttpError('database_unavailable', 503)
}

function rows(result) {
  if (result?.error) throw databaseError(result.error)
  return result?.data
}

async function insertUnique(db, table, values, columns) {
  const result = await db.from(table).insert(values).select(columns)
  if (!result?.error) return result?.data?.[0] ?? null
  if (result.error.code === '23505') return null
  throw databaseError(result.error)
}

function iso(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) throw new HttpError('database_unavailable', 503)
  return date.toISOString()
}

function retryAt(row, now) {
  if (!row?.last_sent_at) return null
  const lastSent = new Date(row.last_sent_at)
  if (!Number.isFinite(lastSent.getTime())) throw new HttpError('database_unavailable', 503)
  const retry = new Date(lastSent.getTime() + RESEND_COOLDOWN_MS)
  return retry > now ? retry.toISOString() : null
}

function constantTimeEqual(left, right) {
  if (left.length !== right.length) return false
  let difference = 0
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  return difference === 0
}

export function createAuthRepository(db) {
  const run = (operation) => Promise.resolve().then(operation).catch((error) => {
    if (error instanceof HttpError) throw error
    throw databaseError(error)
  })

  return {
    issueCode(input) {
      return run(async () => {
        const now = input.now instanceof Date ? input.now : new Date(input.now)
        const existing = rows(await db.from('auth_codes')
          .select('id,last_sent_at')
          .eq('email', input.email)
          .limit(1))
        const current = existing?.[0]
        const blockedUntil = retryAt(current, now)
        if (blockedUntil) return { issued: false, retryAt: blockedUntil }

        const challenge = {
          id: input.challengeId,
          email: input.email,
          code_hash: input.codeHash,
          expires_at: iso(new Date(now.getTime() + CODE_TTL_MS)),
          attempts: 0,
          version: 0,
          consumed_at: null,
          created_at: iso(now),
          last_sent_at: iso(now)
        }
        if (!current) {
          const inserted = await insertUnique(db, 'auth_codes', challenge, 'id')
          if (inserted) return { issued: true, retryAt: null }
          const winner = rows(await db.from('auth_codes')
            .select('id,last_sent_at')
            .eq('email', input.email)
            .limit(1))?.[0]
          const winnerRetry = retryAt(winner, now)
          if (winnerRetry) return { issued: false, retryAt: winnerRetry }
          throw new HttpError('write_conflict', 409)
        }

        const updated = rows(await db.from('auth_codes')
          .update(challenge)
          .eq('email', input.email)
          .eq('id', current.id)
          .eq('last_sent_at', iso(current.last_sent_at))
          .select('id'))
        if (updated?.length) return { issued: true, retryAt: null }
        const winner = rows(await db.from('auth_codes')
          .select('id,last_sent_at')
          .eq('email', input.email)
          .limit(1))?.[0]
        const winnerRetry = retryAt(winner, now)
        if (winnerRetry) return { issued: false, retryAt: winnerRetry }
        throw new HttpError('write_conflict', 409)
      })
    },

    consumeCode(input) {
      return run(async () => {
        const now = input.now instanceof Date ? input.now : new Date(input.now)
        const found = rows(await db.from('auth_codes')
          .select('id,code_hash,expires_at,attempts,version,consumed_at')
          .eq('email', input.email)
          .limit(1))
        const challenge = found?.[0]
        if (!challenge || challenge.consumed_at !== null) return 'invalid'
        const expiresAt = new Date(challenge.expires_at)
        if (!Number.isFinite(expiresAt.getTime())) throw new HttpError('database_unavailable', 503)
        if (expiresAt.getTime() <= now.getTime()) return 'expired'
        if (!Number.isInteger(challenge.attempts) || challenge.attempts < 0
          || !Number.isInteger(challenge.version) || challenge.version < 0) {
          throw new HttpError('database_unavailable', 503)
        }
        if (challenge.attempts >= MAX_CODE_ATTEMPTS) return 'locked'
        if (!constantTimeEqual(challenge.code_hash, input.codeHash)) {
          rows(await db.from('auth_codes')
            .update({ attempts: challenge.attempts + 1, version: challenge.version + 1 })
            .eq('id', challenge.id)
            .eq('attempts', challenge.attempts)
            .eq('version', challenge.version)
            .eq('code_hash', challenge.code_hash)
            .select('id'))
          return 'invalid'
        }

        const consumed = rows(await db.from('auth_codes')
          .update({ consumed_at: iso(now), version: challenge.version + 1 })
          .eq('id', challenge.id)
          .eq('attempts', challenge.attempts)
          .eq('version', challenge.version)
          .eq('code_hash', input.codeHash)
          .select('id'))
        return consumed?.length ? 'valid' : 'invalid'
      })
    },

    findOrCreateUser(input) {
      return run(async () => {
        const existing = rows(await db.from('users')
          .select('id,email')
          .eq('email', input.email)
          .limit(1))
        if (existing?.[0]) return existing[0]
        const inserted = await insertUnique(db, 'users', {
          id: input.userId,
          email: input.email,
          created_at: iso(input.now)
        }, 'id,email')
        if (inserted) return inserted
        const winner = rows(await db.from('users')
          .select('id,email')
          .eq('email', input.email)
          .limit(1))?.[0]
        if (!winner) throw new HttpError('database_unavailable', 503)
        return winner
      })
    },

    authenticate(input) {
      return run(async () => {
        const sessions = rows(await db.from('auth_sessions')
          .select('user_id,expires_at')
          .eq('token_hash', input.tokenHash)
          .limit(1))
        const session = sessions?.[0]
        if (!session) return null
        const expiresAt = new Date(session.expires_at)
        if (!Number.isFinite(expiresAt.getTime())) throw new HttpError('database_unavailable', 503)
        if (expiresAt.getTime() <= input.now.getTime()) return null
        const users = rows(await db.from('users')
          .select('id,email')
          .eq('id', session.user_id)
          .limit(1))
        return users?.[0] ?? null
      })
    },

    createSession(input) {
      return run(async () => {
        const inserted = rows(await db.from('auth_sessions')
          .insert({
            id: input.sessionId,
            user_id: input.userId,
            token_hash: input.tokenHash,
            expires_at: iso(input.expiresAt),
            created_at: iso(input.createdAt)
          })
          .select('id'))
        if (!inserted?.length) throw new HttpError('database_unavailable', 503)
        return inserted[0]
      })
    }
  }
}

function normalizeEmail(value) {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

export function validateAuthPayload(action, payload) {
  if (!isRecord(payload)) throw new HttpError('invalid_payload', 400)
  const email = normalizeEmail(payload.email)
  if (!email) throw new HttpError('invalid_payload', 400)
  if (action === 'request-code') return { email }
  if (action === 'verify') {
    if (typeof payload.code !== 'string' || !/^\d{6}$/.test(payload.code)) {
      throw new HttpError('invalid_payload', 400)
    }
    return { email, code: payload.code }
  }
  throw new HttpError('not_found', 404)
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function hasBearerToken(request) {
  return /^Bearer [A-Za-z0-9_-]{43}$/.test(request.headers.get('authorization') ?? '')
}

export async function requireAuth(request, { repository, now = Date.now }) {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') ?? '')
  if (!match) throw new HttpError('unauthorized', 401)
  const timestamp = currentDate(now)
  const user = await repository.authenticate({ tokenHash: await sha256Hex(match[1]), now: timestamp })
  if (!user) throw new HttpError('unauthorized', 401)
  return user
}

function generateCode(randomBytes) {
  const limit = Math.floor(0x100000000 / 1000000) * 1000000
  let value
  do {
    const bytes = randomBytes(4)
    value = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0)
  } while (value >= limit)
  return String(value % 1000000).padStart(6, '0')
}

function generateToken(randomBytes) {
  const bytes = randomBytes(32)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function currentDate(now) {
  const value = now()
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) throw new HttpError('internal_error', 500)
  return date
}

export async function handleAuth(action, payload, {
  repository,
  sendCode,
  now = Date.now,
  randomBytes = (size) => crypto.getRandomValues(new Uint8Array(size)),
  randomUUID = () => crypto.randomUUID()
}) {
  const input = validateAuthPayload(action, payload)
  const timestamp = currentDate(now)

  if (action === 'request-code') {
    if (typeof sendCode !== 'function') throw new HttpError('service_not_configured', 503)
    const code = generateCode(randomBytes)
    const issued = await repository.issueCode({
      email: input.email,
      challengeId: randomUUID(),
      codeHash: await sha256Hex(`${input.email}\n${code}`),
      now: timestamp
    })
    if (!issued.issued) {
      const seconds = Math.max(1, Math.ceil((new Date(issued.retryAt).getTime() - timestamp.getTime()) / 1000))
      throw new HttpError('code_cooldown', 429, { 'Retry-After': String(seconds) })
    }
    try {
      await sendCode({
        email: input.email,
        code,
        expiresAt: new Date(timestamp.getTime() + CODE_TTL_MS)
      })
    } catch {
      throw new HttpError('code_delivery_failed', 503)
    }
    return { result: { expiresInSeconds: CODE_TTL_MS / 1000 } }
  }

  const status = await repository.consumeCode({
    email: input.email,
    codeHash: await sha256Hex(`${input.email}\n${input.code}`),
    now: timestamp
  })
  if (status === 'locked') throw new HttpError('too_many_attempts', 429, { 'Retry-After': String(CODE_TTL_MS / 1000) })
  if (status !== 'valid') throw new HttpError('invalid_code', 400)

  const user = await repository.findOrCreateUser({
    email: input.email,
    userId: randomUUID(),
    now: timestamp
  })
  const token = generateToken(randomBytes)
  const expiresAt = new Date(timestamp.getTime() + SESSION_TTL_MS)
  await repository.createSession({
    sessionId: randomUUID(),
    userId: user.id,
    tokenHash: await sha256Hex(token),
    expiresAt,
    createdAt: timestamp
  })
  return {
    result: {
      token,
      user: { id: user.id, email: user.email },
      expiresAt: expiresAt.toISOString()
    }
  }
}
