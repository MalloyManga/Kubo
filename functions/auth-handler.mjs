import { HttpError, isRecord } from './agent-handler.mjs'

const CODE_TTL_MS = 10 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000
const MAX_CODE_ATTEMPTS = 5
const SESSION_TTL_MS = 24 * 60 * 60 * 1000
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000
const REFRESH_COOKIE = 'studylens_refresh'
const MAX_COOKIE_HEADER = 8192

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

async function insertIfAbsent(db, table, values, columns, onConflict) {
  const result = await db.from(table).insertIfAbsent(values, { onConflict }).select(columns)
  return rows(result)?.[0] ?? null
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

  async function revokeAllRefreshTokens(userId, now) {
    rows(await db.from('auth_refresh_tokens')
      .update({ revoked_at: iso(now) })
      .eq('user_id', userId)
      .select('id'))
  }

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
          const inserted = await insertIfAbsent(db, 'auth_codes', challenge, 'id', 'email')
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
        const inserted = await insertIfAbsent(db, 'users', {
          id: input.userId,
          email: input.email,
          created_at: iso(input.now)
        }, 'id,email', 'email')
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
          .select('user_id,expires_at,revoked_at')
          .eq('token_hash', input.tokenHash)
          .limit(1))
        const session = sessions?.[0]
        if (!session || session.revoked_at !== null) return null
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
            created_at: iso(input.createdAt),
            revoked_at: null
          })
          .select('id'))
        if (!inserted?.length) throw new HttpError('database_unavailable', 503)
        return inserted[0]
      })
    },

    revokeSession(input) {
      return run(async () => {
        const revoked = rows(await db.from('auth_sessions')
          .update({ revoked_at: iso(input.now) })
          .eq('token_hash', input.tokenHash)
          .select('id'))
        return Boolean(revoked?.length)
      })
    },

    createRefreshToken(input) {
      return run(async () => {
        const inserted = rows(await db.from('auth_refresh_tokens')
          .insertIfAbsent({
            id: input.refreshTokenId,
            user_id: input.userId,
            token_hash: input.tokenHash,
            expires_at: iso(input.expiresAt),
            created_at: iso(input.createdAt),
            revoked_at: null
          }, { onConflict: 'token_hash' })
          .select('id'))
        if (!inserted?.length) throw new HttpError('database_unavailable', 503)
        return inserted[0]
      })
    },

    rotateRefreshToken(input) {
      return run(async () => {
        const now = input.now instanceof Date ? input.now : new Date(input.now)
        const found = rows(await db.from('auth_refresh_tokens')
          .select('id,user_id,expires_at,revoked_at')
          .eq('token_hash', input.tokenHash)
          .limit(1))
        const token = found?.[0]
        if (!token) return { status: 'invalid', userId: null }
        if (token.revoked_at !== null) {
          await revokeAllRefreshTokens(token.user_id, now)
          return { status: 'reused', userId: token.user_id }
        }
        const expiresAt = new Date(token.expires_at)
        if (!Number.isFinite(expiresAt.getTime())) throw new HttpError('database_unavailable', 503)
        if (expiresAt.getTime() <= now.getTime()) return { status: 'expired', userId: token.user_id }

        const rotated = rows(await db.from('auth_refresh_tokens')
          .update({ revoked_at: iso(now), expires_at: iso(now) })
          .eq('id', token.id)
          .eq('expires_at', token.expires_at)
          .select('id'))
        if (rotated?.length) return { status: 'valid', userId: token.user_id }

        const latest = rows(await db.from('auth_refresh_tokens')
          .select('user_id,revoked_at')
          .eq('token_hash', input.tokenHash)
          .limit(1))?.[0]
        if (latest && latest.revoked_at != null) {
          await revokeAllRefreshTokens(latest.user_id, now)
          return { status: 'reused', userId: latest.user_id }
        }
        return { status: 'invalid', userId: null }
      })
    },

    revokeRefreshToken(input) {
      return run(async () => {
        const revoked = rows(await db.from('auth_refresh_tokens')
          .update({ revoked_at: iso(input.now) })
          .eq('token_hash', input.tokenHash)
          .select('id'))
        return Boolean(revoked?.length)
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

function requireAuthSecret(secret) {
  if (typeof secret !== 'string' || !secret.trim()) throw new HttpError('service_not_configured', 503)
  return secret
}

async function codeHash(email, code, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(requireAuthSecret(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${email}\n${code}`))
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

export function normalizeAppOrigin(value) {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
      || url.search || url.hash || url.pathname !== '/') return null
    return url.origin
  } catch {
    return null
  }
}

export function requireAuthOrigin(request, appOrigin) {
  const origin = request.headers.get('origin')
  if (!origin || (origin !== new URL(request.url).origin && origin !== appOrigin)) {
    throw new HttpError('origin_forbidden', 403)
  }
}

function readRefreshToken(request) {
  const header = request.headers.get('cookie') ?? ''
  if (!header) return null
  if (header.length > MAX_COOKIE_HEADER) throw new HttpError('invalid_credentials', 400)
  const values = []
  for (const part of header.split(';')) {
    const trimmed = part.trim()
    const at = trimmed.indexOf('=')
    if (at < 1 || trimmed.slice(0, at).trim() !== REFRESH_COOKIE) continue
    values.push(trimmed.slice(at + 1))
  }
  if (values.length === 0) return null
  if (values.length > 1 || !/^[A-Za-z0-9_-]{43}$/.test(values[0])) {
    throw new HttpError('invalid_credentials', 400)
  }
  return values[0]
}

function secureCookie(request, appOrigin) {
  return new URL(request.url).protocol === 'https:' || appOrigin?.startsWith('https:')
}

export function refreshCookie(token, request, appOrigin, maxAgeSeconds = REFRESH_TTL_MS / 1000) {
  return `${REFRESH_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secureCookie(request, appOrigin) ? '; Secure' : ''}`
}

export function clearRefreshCookie(request, appOrigin) {
  return `${REFRESH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureCookie(request, appOrigin) ? '; Secure' : ''}`
}

async function issueTokenPair(repository, userId, timestamp, randomBytes, randomUUID) {
  const accessToken = generateToken(randomBytes)
  const accessExpiresAt = new Date(timestamp.getTime() + SESSION_TTL_MS)
  await repository.createSession({
    sessionId: randomUUID(),
    userId,
    tokenHash: await sha256Hex(accessToken),
    expiresAt: accessExpiresAt,
    createdAt: timestamp
  })

  const refreshToken = generateToken(randomBytes)
  const refreshExpiresAt = new Date(timestamp.getTime() + REFRESH_TTL_MS)
  await repository.createRefreshToken({
    refreshTokenId: randomUUID(),
    userId,
    tokenHash: await sha256Hex(refreshToken),
    expiresAt: refreshExpiresAt,
    createdAt: timestamp
  })
  return { accessToken, refreshToken }
}

export async function handleLocalAuth({
  request,
  appOrigin,
  repository,
  now = Date.now,
  randomBytes = (size) => crypto.getRandomValues(new Uint8Array(size)),
  randomUUID = () => crypto.randomUUID()
}) {
  const timestamp = currentDate(now)
  const user = await repository.findOrCreateUser({
    email: 'local@kubo.app',
    userId: 'local-user',
    now: timestamp
  })
  const { accessToken, refreshToken } = await issueTokenPair(repository, user.id, timestamp, randomBytes, randomUUID)
  return {
    body: { result: { token: accessToken } },
    headers: { 'Set-Cookie': refreshCookie(refreshToken, request, appOrigin) }
  }
}

export async function handleAuth(action, payload, {
  request,
  appOrigin,
  repository,
  sendCode,
  authSecret,
  now = Date.now,
  randomBytes = (size) => crypto.getRandomValues(new Uint8Array(size)),
  randomUUID = () => crypto.randomUUID()
}) {
  const timestamp = currentDate(now)

  if (action === 'request-code') {
    const input = validateAuthPayload(action, payload)
    if (typeof sendCode !== 'function') throw new HttpError('service_not_configured', 503)
    requireAuthSecret(authSecret)
    const code = generateCode(randomBytes)
    const issued = await repository.issueCode({
      email: input.email,
      challengeId: randomUUID(),
      codeHash: await codeHash(input.email, code, authSecret),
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
    return { body: { result: { expiresIn: CODE_TTL_MS / 1000 } } }
  }

  if (action === 'verify') {
    const input = validateAuthPayload(action, payload)
    requireAuthSecret(authSecret)
    const status = await repository.consumeCode({
      email: input.email,
      codeHash: await codeHash(input.email, input.code, authSecret),
      now: timestamp
    })
    if (status === 'locked') throw new HttpError('too_many_attempts', 429, { 'Retry-After': String(CODE_TTL_MS / 1000) })
    if (status !== 'valid') throw new HttpError('invalid_code', 400)

    const user = await repository.findOrCreateUser({
      email: input.email,
      userId: randomUUID(),
      now: timestamp
    })
    const { accessToken, refreshToken } = await issueTokenPair(repository, user.id, timestamp, randomBytes, randomUUID)
    return {
      body: { result: { token: accessToken } },
      headers: { 'Set-Cookie': refreshCookie(refreshToken, request, appOrigin) }
    }
  }

  if (action === 'refresh') {
    requireAuthOrigin(request, appOrigin)
    const refreshToken = readRefreshToken(request)
    if (!refreshToken) throw new HttpError('unauthorized', 401, { 'Set-Cookie': clearRefreshCookie(request, appOrigin) })
    const rotated = await repository.rotateRefreshToken({ tokenHash: await sha256Hex(refreshToken), now: timestamp })
    if (rotated.status !== 'valid') {
      throw new HttpError('unauthorized', 401, { 'Set-Cookie': clearRefreshCookie(request, appOrigin) })
    }
    const tokens = await issueTokenPair(repository, rotated.userId, timestamp, randomBytes, randomUUID)
    return {
      body: { result: { token: tokens.accessToken } },
      headers: { 'Set-Cookie': refreshCookie(tokens.refreshToken, request, appOrigin) }
    }
  }

  if (action === 'logout') {
    requireAuthOrigin(request, appOrigin)
    let refreshToken
    try {
      refreshToken = readRefreshToken(request)
    } catch (error) {
      if (error instanceof HttpError && error.code === 'invalid_credentials') {
        return {
          body: { result: { ok: true } },
          headers: { 'Set-Cookie': clearRefreshCookie(request, appOrigin) }
        }
      }
      throw error
    }
    if (refreshToken) await repository.revokeRefreshToken({ tokenHash: await sha256Hex(refreshToken), now: timestamp })
    const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') ?? '')
    if (bearer) await repository.revokeSession({ tokenHash: await sha256Hex(bearer[1]), now: timestamp })
    return {
      body: { result: { ok: true } },
      headers: { 'Set-Cookie': clearRefreshCookie(request, appOrigin) }
    }
  }

  throw new HttpError('not_found', 404)
}
