export const KUBO_LOCAL_CREDENTIALS = Object.freeze({
  username: 'Malloy',
  password: 'kubo2026'
})

export const KUBO_LOCAL_SESSION_STORAGE_KEY = 'kubo.local-session.v1'
export const KUBO_AGREEMENT_VERSION = '2026-11-28'

export interface KuboLocalSession {
  signedIn: true
  agreementVersion: typeof KUBO_AGREEMENT_VERSION
  agreedAt: string
}

type SessionReadStorage = Pick<Storage, 'getItem'>
type SessionWriteStorage = Pick<Storage, 'setItem'>
type SessionClearStorage = Pick<Storage, 'removeItem'>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAgreementTime(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && Number.isFinite(Date.parse(value))
}

export function validateKuboLocalCredentials(username: string, password: string): boolean {
  return username.trim().toLowerCase() === KUBO_LOCAL_CREDENTIALS.username.toLowerCase()
    && password === KUBO_LOCAL_CREDENTIALS.password
}

export function isKuboAgreementAccepted(value: unknown): value is true {
  return value === true
}

export function createKuboLocalSession(agreedAt = new Date().toISOString()): KuboLocalSession {
  if (!isAgreementTime(agreedAt)) throw new RangeError('Invalid agreement time')
  return {
    signedIn: true,
    agreementVersion: KUBO_AGREEMENT_VERSION,
    agreedAt
  }
}

export function parseKuboLocalSession(raw: string | null): KuboLocalSession | null {
  if (!raw) return null

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)
      || parsed.signedIn !== true
      || parsed.agreementVersion !== KUBO_AGREEMENT_VERSION
      || !isAgreementTime(parsed.agreedAt)) {
      return null
    }

    return {
      signedIn: true,
      agreementVersion: KUBO_AGREEMENT_VERSION,
      agreedAt: parsed.agreedAt
    }
  } catch {
    return null
  }
}

export function loadKuboLocalSession(storage?: SessionReadStorage): KuboLocalSession | null {
  try {
    return parseKuboLocalSession((storage ?? globalThis.localStorage)?.getItem(KUBO_LOCAL_SESSION_STORAGE_KEY) ?? null)
  } catch {
    return null
  }
}

export function saveKuboLocalSession(session: KuboLocalSession, storage?: SessionWriteStorage): boolean {
  const parsed = parseKuboLocalSession(JSON.stringify(session))
  if (!parsed) return false

  try {
    const target = storage ?? globalThis.localStorage
    if (!target) return false
    target.setItem(KUBO_LOCAL_SESSION_STORAGE_KEY, JSON.stringify(parsed))
    return true
  } catch {
    return false
  }
}

export function clearKuboLocalSession(storage?: SessionClearStorage): boolean {
  try {
    const target = storage ?? globalThis.localStorage
    if (!target) return false
    target.removeItem(KUBO_LOCAL_SESSION_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}
