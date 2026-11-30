import { z } from 'zod'
import { agentStateSchema } from './agent-store'
import type { CanvasCardType, DesktopChatMode, ThemeMode } from './kubo-canvas-types'
import type { AppLocale } from './locale'
import type { BookmarkPreview, KuboWorkspaceState } from './kubo-canvas-types'
import type {
  AgentContext,
  AgentReply,
  AgentState,
  AgentWorkspace,
  GitHubIntegrationData,
  ScanResponse,
  WebPushSubscriptionInput
} from './agent-types'

export interface WorkspaceWidget {
  id: string
  type: CanvasCardType
  title: string
  cols: 2 | 4
  rows: 1 | 2 | 4
  wide: { colStart: number; rowStart: number }
  compact: { colStart: number; rowStart: number }
  createdAt: string
  updatedAt: string
  status: 'draft' | 'processing' | 'ready' | 'error' | 'archived'
  creator: 'user' | 'agent'
  pinned: boolean
  content: Record<string, unknown>
}

export interface WorkspaceState {
  widgets: WorkspaceWidget[]
  settings: {
    themeMode: ThemeMode
    desktopChatMode: DesktopChatMode
    onboardingDismissed: boolean
    swapMobileActions: boolean
    language: AppLocale
    sidebarWidth: number
  }
}

const API_BASE_PATH = '/functions/v1/app'
const DEFAULT_MAX_REQUEST_BYTES = 64 * 1024
const MAX_REMOTE_STATE_BYTES = 512 * 1024
const DEFAULT_TIMEOUT_MS = 30_000
const MAX_CONTENT_LENGTH = 12_000

export type AgentApiErrorCode =
  | 'invalid_input'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'payload_too_large'
  | 'rate_limited'
  | 'invalid_response'
  | 'network_error'
  | 'timeout'
  | 'upstream_error'
  | 'source_blocked'
  | 'state_conflict'
  | 'workspace_conflict'
  | 'auth_failed'
  | 'code_expired'

const errorMessages: Record<AgentApiErrorCode, string> = {
  invalid_input: '请求内容无效，请检查后重试。',
  unauthorized: '登录状态已失效，请重新登录。',
  forbidden: '没有权限执行此操作。',
  not_found: '未找到请求的服务。',
  payload_too_large: '请求内容过大，请精简后重试。',
  rate_limited: '请求过于频繁，请稍后再试。',
  invalid_response: '服务返回了无法识别的结果，请重试。',
  network_error: '无法连接服务，请检查网络后重试。',
  timeout: '服务请求超时，请稍后重试。',
  upstream_error: '服务暂时不可用，请稍后重试。',
  source_blocked: '来源地址不安全，请更换后重试。',
  state_conflict: '学习数据已在其他设备更新。本地内容已保留，请刷新后再处理。',
  workspace_conflict: '画布已在其他设备更新。本地内容已保留，请刷新后再处理。',
  auth_failed: '验证码无效，请检查后重试。',
  code_expired: '验证码已过期，请重新获取。'
}

export class AgentApiError extends Error {
  readonly code: AgentApiErrorCode
  readonly status?: number

  constructor(code: AgentApiErrorCode, status?: number) {
    super(errorMessages[code])
    this.name = 'AgentApiError'
    this.code = code
    this.status = status
  }
}

export interface AgentApiConfig {
  baseUrl?: string
  fetch?: typeof fetch
  getToken?: () => string | null
  timeoutMs?: number
  maxRequestBytes?: number
  credentials?: RequestCredentials
}

export interface AgentChatInput {
  message: string
  context?: AgentContext
  goals: string[]
  memories: string[]
  tasks: Array<{ title: string; dueAt: string | null }>
  workspace?: AgentWorkspace
  locale?: AppLocale
}

export interface AuthCodeRequestResult {
  expiresIn?: number
}

export interface AuthSession {
  token: string
}

export interface RemoteAgentState {
  state: AgentState | null
  revision: number
}

export interface SaveAgentStateResult {
  updatedAt: string
  revision: number
}

export interface RemoteWorkspace {
  workspace: WorkspaceState | null
  revision: number
}

export interface SaveWorkspaceResult {
  updatedAt: string
  revision: number
}

const revisionSchema = z.number().int().nonnegative()
  .refine(value => Number.isSafeInteger(value) && value < Number.MAX_SAFE_INTEGER)

const contextSchema = z.object({
  originalText: z.string().max(MAX_CONTENT_LENGTH).optional(),
  summary: z.string().max(MAX_CONTENT_LENGTH).optional(),
  translation: z.string().max(MAX_CONTENT_LENGTH).optional()
})

const canvasCardSchema = z.object({
  id: z.string().trim().min(1).max(128),
  type: z.enum(['schedule', 'clock-course', 'todo', 'note', 'link', 'image', 'github']),
  title: z.string().max(500),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().positive(),
  height: z.number().positive(),
  createdAt: z.string().max(100),
  updatedAt: z.string().max(100)
}).passthrough()

const workspaceSchema = z.object({
  cards: z.array(canvasCardSchema).max(500),
  region: z.object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().positive(),
    height: z.number().positive()
  }).nullable()
})

const githubIntegrationSchema = z.object({
  githubConnected: z.boolean(),
  githubUsername: z.string().min(1).max(100),
  githubContributionDays: z.array(z.object({
    date: z.string(),
    count: z.number().int().nonnegative()
  })).max(370),
  githubContributionCount: z.number().int().nonnegative(),
  githubPullRequestCount: z.number().int().nonnegative(),
  githubPullRequests: z.array(z.object({
    id: z.string(),
    title: z.string(),
    url: z.string().url(),
    repository: z.string(),
    state: z.enum(['open', 'closed', 'merged']),
    updatedAt: z.string()
  })).max(100),
  githubUpdatedAt: z.string().optional()
})

const taskInputSchema = z.object({
  title: z.string().trim().min(1).max(500),
  dueAt: z.string().max(100).nullable()
})

const agentChatSchema = z.object({
  message: z.string().trim().min(1).max(MAX_CONTENT_LENGTH),
  context: contextSchema.optional(),
  goals: z.array(z.string().trim().min(1).max(200)).max(50),
  memories: z.array(z.string().trim().min(1).max(1_000)).max(100),
  tasks: z.array(taskInputSchema).max(100),
  workspace: workspaceSchema.optional(),
  locale: z.enum(['en', 'zh']).optional()
})

const webPushEndpointSchema = z.string().url().max(2_048).refine(value => /^https?:\/\//i.test(value))
const webPushSubscriptionSchema = z.object({
  endpoint: webPushEndpointSchema,
  expirationTime: z.number().int().positive().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1).max(500),
    auth: z.string().min(1).max(500)
  })
})
const androidTokenSchema = z.string().trim().min(1).max(4_096)
const optionalResultResponseSchema = z.object({
  result: z.unknown().optional()
}).optional()

const emailSchema = z.string().trim().email().max(254)
const codeSchema = z.string().regex(/^\d{6}$/)
const requestCodeResponseSchema = z.object({
  result: z.object({
    expiresIn: z.number().int().positive().optional()
  })
})
const verifyCodeResponseSchema = z.object({
  result: z.object({
    token: z.string().min(1).max(8_192)
  })
})

const agentReplySchema = z.object({
  reply: z.string().max(MAX_CONTENT_LENGTH),
  memories: z.array(z.object({
    content: z.string().max(2_000),
    confidence: z.number().min(0).max(1)
  })).max(100),
  tasks: z.array(z.object({
    title: z.string().max(500),
    dueAt: z.string().max(100).nullable()
  })).max(100),
  notification: z.object({
    title: z.string().max(200),
    body: z.string().max(2_000)
  }).nullable(),
  toolEvents: z.array(z.object({
    id: z.string(),
    name: z.enum(['get_workspace_card_ids', 'read_card_content', 'read_card_image', 'monitor_link', 'create_card', 'update_card']),
    status: z.enum(['running', 'done']),
    summary: z.string().max(500),
    cardId: z.string().max(128).optional(),
    url: z.string().max(2048).optional()
  })).optional(),
  workspaceCards: z.array(canvasCardSchema).optional()
})

const agentResponseSchema = z.object({ result: agentReplySchema })
const scanResponseSchema = z.object({
  result: agentReplySchema,
  sources: z.array(z.object({
    id: z.string().min(1).max(200),
    url: z.string().url().max(2_048),
    title: z.string().max(500),
    changed: z.boolean(),
    hash: z.string().max(500)
  })).max(5)
})
const remoteStateResponseSchema = z.object({
  state: agentStateSchema.nullable(),
  revision: revisionSchema
})
const saveStateResponseSchema = z.object({
  result: z.object({
    updatedAt: z.string().min(1).max(100),
    revision: revisionSchema
  })
})
const remoteWorkspaceResponseSchema = z.object({
  workspace: z.unknown().nullable(),
  revision: revisionSchema
})
const saveWorkspaceResponseSchema = z.object({
  result: z.object({
    updatedAt: z.string().min(1).max(100),
    revision: revisionSchema
  })
})

const bookmarkPreviewSchema = z.object({
  url: z.string().url(),
  title: z.string().max(300),
  description: z.string().max(600),
  siteName: z.string().max(120),
  imageUrl: z.string().max(2_000),
  faviconUrl: z.string().max(2_000)
})

const demoWorkspaceResponseSchema = z.object({
  workspace: z.object({
    cards: z.array(z.object({}).passthrough()),
    settings: z.object({}).passthrough(),
    kuborWorkspace: z.object({
      x: z.number().finite(),
      y: z.number().finite(),
      width: z.number().positive(),
      height: z.number().positive()
    }).nullable(),
    showcaseWorkspaces: z.array(z.object({
      id: z.string().min(1).max(128),
      name: z.string().min(1).max(80),
      color: z.string().regex(/^#[0-9a-f]{6}$/i),
      region: z.object({
        x: z.number().finite(),
        y: z.number().finite(),
        width: z.number().positive(),
        height: z.number().positive()
      })
    })).max(20).optional()
  }).nullable(),
  updatedAt: z.string().nullable()
})

const knownErrorCodes = new Set<AgentApiErrorCode>([
  'invalid_input',
  'unauthorized',
  'forbidden',
  'not_found',
  'payload_too_large',
  'rate_limited',
  'invalid_response',
  'network_error',
  'timeout',
  'upstream_error',
  'source_blocked',
  'state_conflict',
  'workspace_conflict',
  'auth_failed',
  'code_expired'
])

function errorCodeFromStatus(status: number): AgentApiErrorCode {
  if (status === 400 || status === 422) return 'invalid_input'
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not_found'
  if (status === 413) return 'payload_too_large'
  if (status === 429) return 'rate_limited'
  return 'upstream_error'
}

function errorCodeFromPayload(payload: unknown): AgentApiErrorCode | undefined {
  if (!payload || typeof payload !== 'object') return undefined
  const record = payload as Record<string, unknown>
  const nested = record.error
  const code = typeof nested === 'object' && nested !== null
    ? (nested as Record<string, unknown>).code
    : nested ?? record.code

  return typeof code === 'string' && knownErrorCodes.has(code as AgentApiErrorCode)
    ? code as AgentApiErrorCode
    : undefined
}

async function requestApiJson<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  config: AgentApiConfig
): Promise<T> {
  let serialized: string | undefined
  if (body !== undefined) {
    try {
      serialized = JSON.stringify(body)
      if (serialized === undefined) throw new TypeError('Missing request body')
    } catch {
      throw new AgentApiError('invalid_input')
    }
  }

  const maxRequestBytes = config.maxRequestBytes && config.maxRequestBytes > 0
    ? config.maxRequestBytes
    : DEFAULT_MAX_REQUEST_BYTES
  if (serialized !== undefined && new TextEncoder().encode(serialized).byteLength > maxRequestBytes) {
    throw new AgentApiError('payload_too_large')
  }

  const baseUrl = (config.baseUrl ?? '').replace(/\/+$/, '')
  const controller = new AbortController()
  const timeoutMs = config.timeoutMs && config.timeoutMs > 0 ? config.timeoutMs : DEFAULT_TIMEOUT_MS
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  const token = config.getToken?.()

  try {
    const fetchImpl = config.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init))
    const response = await fetchImpl(`${baseUrl}${API_BASE_PATH}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(serialized === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      ...(serialized === undefined ? {} : { body: serialized }),
      signal: controller.signal,
      credentials: config.credentials ?? 'same-origin'
    })

    let payload: unknown
    if (response.status === 204) {
      payload = undefined
    } else {
      try {
        payload = await response.json() as unknown
      } catch {
        if (!response.ok) throw new AgentApiError(errorCodeFromStatus(response.status), response.status)
        const emptyResult = schema.safeParse(undefined)
        if (emptyResult.success) return emptyResult.data
        throw new AgentApiError('invalid_response', response.status)
      }
    }

    if (!response.ok) {
      throw new AgentApiError(errorCodeFromPayload(payload) ?? errorCodeFromStatus(response.status), response.status)
    }

    const result = schema.safeParse(payload)
    if (!result.success) throw new AgentApiError('invalid_response', response.status)
    return result.data
  } catch (error) {
    if (error instanceof AgentApiError) throw error
    if (controller.signal.aborted) throw new AgentApiError('timeout')
    if (error instanceof TypeError) throw new AgentApiError('network_error')
    throw new AgentApiError('network_error')
  } finally {
    clearTimeout(timeout)
  }
}

export function postApiJson<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  config: AgentApiConfig = {}
): Promise<T> {
  return requestApiJson('POST', path, body, schema, config)
}

export function deleteApiJson<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  config: AgentApiConfig = {}
): Promise<T> {
  return requestApiJson('DELETE', path, body, schema, config)
}

export function getApiJson<T>(
  path: string,
  schema: z.ZodType<T>,
  config: AgentApiConfig = {}
): Promise<T> {
  return requestApiJson('GET', path, undefined, schema, config)
}

export function putApiJson<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  config: AgentApiConfig = {}
): Promise<T> {
  return requestApiJson('PUT', path, body, schema, config)
}

export class AgentClient {
  private readonly config: AgentApiConfig
  private readonly authConfig: AgentApiConfig
  private remoteStateRevision = 0

  constructor(config: AgentApiConfig = {}) {
    this.config = config
    this.authConfig = {
      baseUrl: config.baseUrl,
      fetch: config.fetch,
      timeoutMs: config.timeoutMs,
      maxRequestBytes: config.maxRequestBytes,
      credentials: config.credentials
    }
  }

  async sendMessage(input: AgentChatInput): Promise<AgentReply> {
    const parsed = agentChatSchema.safeParse(input)
    if (!parsed.success) throw new AgentApiError('invalid_input')

    const response = await postApiJson('/agent', parsed.data, agentResponseSchema, this.config)
    return response.result
  }

  async refreshGitHub(): Promise<GitHubIntegrationData> {
    const response = await getApiJson('/github/data', githubIntegrationSchema, this.config)
    return response
  }

  async getDemoWorkspace(): Promise<KuboWorkspaceState | null> {
    const response = await getApiJson('/demo/workspace', demoWorkspaceResponseSchema, this.config)
    return response.workspace as KuboWorkspaceState | null
  }

  async saveDemoWorkspace(workspace: KuboWorkspaceState, baseUrl?: string): Promise<void> {
    await putApiJson('/demo/workspace', { workspace }, demoWorkspaceResponseSchema, {
      ...this.config,
      ...(baseUrl ? { baseUrl, credentials: 'include' as RequestCredentials } : {})
    })
  }

  async getBookmarkPreview(rawUrl: string): Promise<BookmarkPreview> {
    const response = await getApiJson(`/bookmark/preview?url=${encodeURIComponent(rawUrl)}`, bookmarkPreviewSchema, this.config)
    return response
  }

  async scan(): Promise<ScanResponse> {
    return postApiJson('/scan/now', undefined, scanResponseSchema, this.config)
  }

  async getRemoteStateWithRevision(): Promise<RemoteAgentState> {
    const response = await getApiJson('/state', remoteStateResponseSchema, this.config)
    this.remoteStateRevision = response.revision
    return response
  }

  async getRemoteState(): Promise<AgentState | null> {
    const remote = await this.getRemoteStateWithRevision()
    return remote.state
  }

  async saveRemoteStateWithRevision(state: AgentState, revision: number): Promise<SaveAgentStateResult> {
    const parsed = agentStateSchema.safeParse(state)
    if (!parsed.success || !revisionSchema.safeParse(revision).success) throw new AgentApiError('invalid_input')

    const configuredMax = this.config.maxRequestBytes && this.config.maxRequestBytes > 0
      ? this.config.maxRequestBytes
      : MAX_REMOTE_STATE_BYTES
    const response = await putApiJson(
      '/state',
      { state: parsed.data, revision },
      saveStateResponseSchema,
      { ...this.config, maxRequestBytes: Math.min(configuredMax, MAX_REMOTE_STATE_BYTES) }
    )
    this.remoteStateRevision = response.result.revision
    return response.result
  }

  async saveRemoteState(state: AgentState): Promise<void>
  async saveRemoteState(state: AgentState, revision: number): Promise<SaveAgentStateResult>
  async saveRemoteState(state: AgentState, revision?: number): Promise<void | SaveAgentStateResult> {
    if (revision !== undefined) return this.saveRemoteStateWithRevision(state, revision)
    await this.saveRemoteStateWithRevision(state, this.remoteStateRevision)
  }

  async getWorkspace(): Promise<RemoteWorkspace> {
    const response = await getApiJson('/workspace', remoteWorkspaceResponseSchema, this.config)
    return { workspace: (response.workspace as WorkspaceState | null) ?? null, revision: response.revision }
  }

  async saveWorkspace(workspace: WorkspaceState, revision: number): Promise<SaveWorkspaceResult> {
    if (!revisionSchema.safeParse(revision).success) throw new AgentApiError('invalid_input')
    const response = await putApiJson(
      '/workspace',
      { workspace, revision },
      saveWorkspaceResponseSchema,
      { ...this.config, maxRequestBytes: 2 * 1024 * 1024 }
    )
    return response.result
  }

  async registerWebPushSubscription(subscription: WebPushSubscriptionInput): Promise<void> {
    const parsed = webPushSubscriptionSchema.safeParse(subscription)
    if (!parsed.success) throw new AgentApiError('invalid_input')

    await postApiJson(
      '/notifications/web-push',
      { subscription: parsed.data },
      optionalResultResponseSchema,
      this.config
    )
  }

  async removeWebPushSubscription(endpoint: string): Promise<void> {
    const parsed = webPushEndpointSchema.safeParse(endpoint)
    if (!parsed.success) throw new AgentApiError('invalid_input')

    await deleteApiJson(
      '/notifications/web-push',
      { endpoint: parsed.data },
      optionalResultResponseSchema,
      this.config
    )
  }

  async registerAndroidToken(token: string): Promise<void> {
    const parsed = androidTokenSchema.safeParse(token)
    if (!parsed.success) throw new AgentApiError('invalid_input')

    await postApiJson(
      '/notifications/android',
      { token: parsed.data },
      optionalResultResponseSchema,
      this.config
    )
  }

  async removeAndroidToken(token: string): Promise<void> {
    const parsed = androidTokenSchema.safeParse(token)
    if (!parsed.success) throw new AgentApiError('invalid_input')

    await deleteApiJson(
      '/notifications/android',
      { token: parsed.data },
      optionalResultResponseSchema,
      this.config
    )
  }

  async createLocalSession(): Promise<AuthSession> {
    const response = await postApiJson(
      '/auth/local',
      undefined,
      verifyCodeResponseSchema,
      { ...this.authConfig, credentials: 'include' }
    )
    return response.result
  }

  async requestCode(email: string): Promise<AuthCodeRequestResult> {
    const parsed = emailSchema.safeParse(email)
    if (!parsed.success) throw new AgentApiError('invalid_input')

    const response = await postApiJson(
      '/auth/request-code',
      { email: parsed.data },
      requestCodeResponseSchema,
      this.authConfig
    )
    return response.result
  }

  async verifyCode(email: string, code: string): Promise<AuthSession> {
    const parsedEmail = emailSchema.safeParse(email)
    const parsedCode = codeSchema.safeParse(code)
    if (!parsedEmail.success || !parsedCode.success) throw new AgentApiError('invalid_input')

    const response = await postApiJson(
      '/auth/verify',
      { email: parsedEmail.data, code: parsedCode.data },
      verifyCodeResponseSchema,
      this.authConfig
    )
    return response.result
  }

  async refreshSession(): Promise<AuthSession> {
    const response = await postApiJson(
      '/auth/refresh',
      undefined,
      verifyCodeResponseSchema,
      { ...this.authConfig, credentials: 'include' }
    )
    return response.result
  }

  async logout(): Promise<void> {
    await postApiJson(
      '/auth/logout',
      undefined,
      optionalResultResponseSchema,
      { ...this.authConfig, credentials: 'include' }
    )
  }
}
