import { describe, expect, it } from 'vitest'
import {
  clearKuboLocalSession,
  createKuboLocalSession,
  isKuboAgreementAccepted,
  KUBO_AGREEMENT_VERSION,
  KUBO_LOCAL_CREDENTIALS,
  KUBO_LOCAL_SESSION_STORAGE_KEY,
  loadKuboLocalSession,
  parseKuboLocalSession,
  saveKuboLocalSession,
  validateKuboLocalCredentials,
  type KuboLocalSession
} from './kubo-demo-auth'

function createMemoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    removeItem: (key: string) => {
      values.delete(key)
    }
  }
}

const agreedAt = '2026-11-28T08:30:00.000Z'

describe('Kubo local authentication', () => {
  it('uses the approved preset credentials and storage key', () => {
    expect(KUBO_LOCAL_CREDENTIALS).toEqual({ username: 'Malloy', password: 'kubo2026' })
    expect(KUBO_LOCAL_SESSION_STORAGE_KEY).toBe('kubo.local-session.v1')
    expect(KUBO_AGREEMENT_VERSION).toBe('2026-11-28')
  })

  it('validates credentials without changing the password', () => {
    expect(validateKuboLocalCredentials('Malloy', 'kubo2026')).toBe(true)
    expect(validateKuboLocalCredentials('  malloy  ', 'kubo2026')).toBe(true)
    expect(validateKuboLocalCredentials('Malloy', ' kubo2026 ')).toBe(false)
    expect(validateKuboLocalCredentials('someone-else', 'kubo2026')).toBe(false)
    expect(validateKuboLocalCredentials('Malloy', 'wrong-password')).toBe(false)
  })

  it('requires an explicit agreement acceptance', () => {
    expect(isKuboAgreementAccepted(true)).toBe(true)
    expect(isKuboAgreementAccepted(false)).toBe(false)
    expect(isKuboAgreementAccepted('true')).toBe(false)
    expect(isKuboAgreementAccepted(1)).toBe(false)
    expect(isKuboAgreementAccepted(null)).toBe(false)
  })

  it('persists only the login marker, agreement version, and acceptance time', () => {
    const storage = createMemoryStorage()
    const session = createKuboLocalSession(agreedAt)

    expect(saveKuboLocalSession(session, storage)).toBe(true)
    expect(loadKuboLocalSession(storage)).toEqual(session)

    const raw = storage.getItem(KUBO_LOCAL_SESSION_STORAGE_KEY)
    expect(JSON.parse(raw ?? '{}')).toEqual({
      signedIn: true,
      agreementVersion: KUBO_AGREEMENT_VERSION,
      agreedAt
    })
    expect(raw).not.toContain(KUBO_LOCAL_CREDENTIALS.password)
    expect(raw).not.toContain(KUBO_LOCAL_CREDENTIALS.username)
  })

  it('returns no session for missing or corrupt data', () => {
    const storage = createMemoryStorage()
    expect(loadKuboLocalSession(storage)).toBeNull()

    storage.setItem(KUBO_LOCAL_SESSION_STORAGE_KEY, '{not-json')
    expect(loadKuboLocalSession(storage)).toBeNull()
    expect(parseKuboLocalSession('null')).toBeNull()
    expect(parseKuboLocalSession('[]')).toBeNull()
  })

  it('rejects an outdated agreement version', () => {
    const session = createKuboLocalSession(agreedAt)
    const raw = JSON.stringify({ ...session, agreementVersion: '2025-01-01' })

    expect(parseKuboLocalSession(raw)).toBeNull()
  })

  it('rejects invalid session fields and acceptance times', () => {
    const session = createKuboLocalSession(agreedAt)

    expect(parseKuboLocalSession(JSON.stringify({ ...session, signedIn: false }))).toBeNull()
    expect(parseKuboLocalSession(JSON.stringify({ ...session, agreedAt: 'not-a-date' }))).toBeNull()
    expect(parseKuboLocalSession(JSON.stringify({ signedIn: true, agreementVersion: KUBO_AGREEMENT_VERSION }))).toBeNull()
    expect(() => createKuboLocalSession('not-a-date')).toThrow(RangeError)
  })

  it('does not save an invalid session', () => {
    const storage = createMemoryStorage()
    const invalidSession = {
      ...createKuboLocalSession(agreedAt),
      agreementVersion: 'old'
    } as unknown as KuboLocalSession

    expect(saveKuboLocalSession(invalidSession, storage)).toBe(false)
    expect(storage.getItem(KUBO_LOCAL_SESSION_STORAGE_KEY)).toBeNull()
  })

  it('clears the local session without touching other stored values', () => {
    const storage = createMemoryStorage()
    storage.setItem('kubo.identity.v1', 'keep')
    saveKuboLocalSession(createKuboLocalSession(agreedAt), storage)

    expect(clearKuboLocalSession(storage)).toBe(true)
    expect(loadKuboLocalSession(storage)).toBeNull()
    expect(storage.getItem('kubo.identity.v1')).toBe('keep')
  })

  it('handles unavailable or failing storage safely', () => {
    const failingStorage = {
      getItem: () => {
        throw new Error('Storage unavailable')
      },
      setItem: () => {
        throw new Error('Storage unavailable')
      },
      removeItem: () => {
        throw new Error('Storage unavailable')
      }
    }
    const session = createKuboLocalSession(agreedAt)

    expect(loadKuboLocalSession(failingStorage)).toBeNull()
    expect(saveKuboLocalSession(session, failingStorage)).toBe(false)
    expect(clearKuboLocalSession(failingStorage)).toBe(false)
  })
})
