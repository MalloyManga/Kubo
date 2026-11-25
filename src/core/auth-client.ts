import {
  AgentClient,
  type AgentApiConfig,
  type AuthCodeRequestResult,
  type AuthSession
} from './agent-client'

export const AUTH_SESSION_STORAGE_KEY = 'studylens.auth.session.v1'

export interface AuthTokenStorage {
  get(): string | null
  set(token: string): void
  clear(): void
}

type SessionStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function createSessionTokenStorage(storage?: SessionStorage): AuthTokenStorage {
  return {
    get() {
      try {
        const target = storage ?? globalThis.sessionStorage
        return target?.getItem(AUTH_SESSION_STORAGE_KEY) ?? null
      } catch {
        return null
      }
    },
    set(token) {
      try {
        const target = storage ?? globalThis.sessionStorage
        target?.setItem(AUTH_SESSION_STORAGE_KEY, token)
      } catch {
        return
      }
    },
    clear() {
      try {
        const target = storage ?? globalThis.sessionStorage
        target?.removeItem(AUTH_SESSION_STORAGE_KEY)
      } catch {
        return
      }
    }
  }
}

export class AuthClient {
  private readonly client: AgentClient
  private readonly tokenStorage: AuthTokenStorage

  constructor(config: AgentApiConfig = {}, tokenStorage = createSessionTokenStorage()) {
    this.client = new AgentClient({
      baseUrl: config.baseUrl,
      fetch: config.fetch,
      timeoutMs: config.timeoutMs
    })
    this.tokenStorage = tokenStorage
  }

  async requestCode(email: string): Promise<AuthCodeRequestResult> {
    return this.client.requestCode(email)
  }

  async verifyCode(email: string, code: string): Promise<AuthSession> {
    const session = await this.client.verifyCode(email, code)
    this.tokenStorage.set(session.token)
    return session
  }

  getToken(): string | null {
    return this.tokenStorage.get()
  }

  clearSession(): void {
    this.tokenStorage.clear()
  }
}
