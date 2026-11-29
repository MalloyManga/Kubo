import { HttpError } from '../functions/agent-handler.mjs'

const CODE_TTL_MS = 10 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000
const SESSION_TTL_MS = 24 * 60 * 60 * 1000
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000
const SCAN_INTERVAL_MS = 2 * 60 * 60 * 1000

function clone(value) {
  return value == null ? value : structuredClone(value)
}

function date(value) {
  return value instanceof Date ? value : new Date(value)
}

function iso(value) {
  return date(value).toISOString()
}

export function createLocalAuthRepository() {
  const codes = new Map()
  const users = new Map()
  const usersByEmail = new Map()
  const sessions = new Map()
  const refreshTokens = new Map()

  function revokeAllRefreshTokens(userId, now) {
    for (const token of refreshTokens.values()) {
      if (token.userId === userId && token.revokedAt === null) token.revokedAt = iso(now)
    }
  }

  return {
    async issueCode(input) {
      const now = date(input.now)
      const current = codes.get(input.email)
      if (current) {
        const retryAt = new Date(date(current.lastSentAt).getTime() + RESEND_COOLDOWN_MS)
        if (retryAt > now) return { issued: false, retryAt: retryAt.toISOString() }
      }
      codes.set(input.email, {
        id: input.challengeId,
        email: input.email,
        codeHash: input.codeHash,
        expiresAt: new Date(now.getTime() + CODE_TTL_MS).toISOString(),
        attempts: 0,
        consumedAt: null,
        lastSentAt: now.toISOString()
      })
      return { issued: true, retryAt: null }
    },

    async consumeCode(input) {
      const now = date(input.now)
      const challenge = codes.get(input.email)
      if (!challenge || challenge.consumedAt !== null) return 'invalid'
      if (date(challenge.expiresAt) <= now) return 'expired'
      if (challenge.attempts >= 5) return 'locked'
      if (challenge.codeHash !== input.codeHash) {
        challenge.attempts += 1
        return 'invalid'
      }
      challenge.consumedAt = now.toISOString()
      return 'valid'
    },

    async findOrCreateUser(input) {
      const existing = usersByEmail.get(input.email)
      if (existing) return { id: existing.id, email: existing.email }
      const user = { id: input.userId, email: input.email, createdAt: iso(input.now) }
      users.set(user.id, user)
      usersByEmail.set(user.email, user)
      return { id: user.id, email: user.email }
    },

    async authenticate(input) {
      const session = sessions.get(input.tokenHash)
      if (!session || session.revokedAt !== null || date(session.expiresAt) <= date(input.now)) return null
      const user = users.get(session.userId)
      return user ? { id: user.id, email: user.email } : null
    },

    async createSession(input) {
      sessions.set(input.tokenHash, {
        id: input.sessionId,
        userId: input.userId,
        expiresAt: iso(input.expiresAt),
        createdAt: iso(input.createdAt),
        revokedAt: null
      })
      return { id: input.sessionId }
    },

    async revokeSession(input) {
      const session = sessions.get(input.tokenHash)
      if (!session) return false
      session.revokedAt = iso(input.now)
      return true
    },

    async createRefreshToken(input) {
      refreshTokens.set(input.tokenHash, {
        id: input.refreshTokenId,
        userId: input.userId,
        expiresAt: iso(input.expiresAt),
        createdAt: iso(input.createdAt),
        revokedAt: null
      })
      return { id: input.refreshTokenId }
    },

    async rotateRefreshToken(input) {
      const now = date(input.now)
      const token = refreshTokens.get(input.tokenHash)
      if (!token) return { status: 'invalid', userId: null }
      if (token.revokedAt !== null) {
        revokeAllRefreshTokens(token.userId, now)
        return { status: 'reused', userId: token.userId }
      }
      if (date(token.expiresAt) <= now) return { status: 'expired', userId: token.userId }
      token.revokedAt = now.toISOString()
      token.expiresAt = now.toISOString()
      return { status: 'valid', userId: token.userId }
    },

    async revokeRefreshToken(input) {
      const token = refreshTokens.get(input.tokenHash)
      if (!token) return false
      token.revokedAt = iso(input.now)
      return true
    }
  }
}

function createDocumentRepository(conflictCode) {
  const documents = new Map()
  return {
    documents,
    async get(ownerId) {
      const document = documents.get(ownerId)
      return document
        ? { state: clone(document.state), revision: document.revision, updatedAt: document.updatedAt }
        : { state: null, revision: 0 }
    },
    async put(ownerId, state, baseRevision, now) {
      const current = documents.get(ownerId)
      if (!Number.isSafeInteger(baseRevision) || baseRevision < 0) throw new HttpError('invalid_payload', 400)
      if ((baseRevision === 0 && current) || (baseRevision > 0 && current?.revision !== baseRevision)) {
        throw new HttpError(conflictCode, 409)
      }
      const updatedAt = iso(now)
      const revision = baseRevision + 1
      documents.set(ownerId, { state: clone(state), revision, updatedAt })
      return { updatedAt, revision }
    }
  }
}

export function createLocalStateRepository() {
  const repository = createDocumentRepository('state_conflict')
  return {
    documents: repository.documents,
    get: repository.get,
    put: repository.put
  }
}

export function createLocalWorkspaceRepository() {
  const repository = createDocumentRepository('workspace_conflict')
  return {
    async get(ownerId) {
      const document = await repository.get(ownerId)
      return { workspace: document.state, revision: document.revision }
    },
    put: repository.put
  }
}

export function createLocalNotificationRepository() {
  const subscriptions = new Map()
  const keyFor = (ownerId, channel, deviceKey) => `${ownerId}:${channel}:${deviceKey}`
  return {
    async saveWebPush(ownerId, subscription) {
      subscriptions.set(keyFor(ownerId, 'web_push', subscription.endpoint), clone(subscription))
    },
    async deleteWebPush(ownerId, endpoint) {
      return subscriptions.delete(keyFor(ownerId, 'web_push', endpoint))
    },
    async saveFcm(ownerId, token) {
      subscriptions.set(keyFor(ownerId, 'fcm', token), { token })
    },
    async deleteFcm(ownerId, token) {
      return subscriptions.delete(keyFor(ownerId, 'fcm', token))
    },
    async listSubscriptions(ownerId, channel) {
      return [...subscriptions.entries()]
        .filter(([key]) => key.startsWith(`${ownerId}:${channel}:`))
        .map(([key, subscription]) => ({ id: key, subscription: clone(subscription) }))
    }
  }
}

export function createLocalScanRepository(stateRepository) {
  const runs = new Map()
  const sourceFromState = (source, ownerId) => ({
    id: source.id,
    ownerId,
    url: source.url,
    title: source.title,
    keywords: source.keywords,
    previousHash: source.contentHash,
    lastCheckedAt: source.lastCheckedAt,
    enabled: source.enabled
  })

  return {
    async listUserSources(ownerId) {
      const snapshot = await stateRepository.get(ownerId)
      return (snapshot.state?.sources ?? []).filter((source) => source.enabled).slice(0, 5)
        .map((source) => sourceFromState(source, ownerId))
    },

    async listDueSourcesForCron(now, limit) {
      const due = []
      for (const [ownerId, document] of stateRepository.documents) {
        for (const source of document.state?.sources ?? []) {
          const normalized = sourceFromState(source, ownerId)
          if (source.enabled && (!source.lastCheckedAt
            || date(source.lastCheckedAt).getTime() <= date(now).getTime() - SCAN_INTERVAL_MS)) {
            due.push(normalized)
          }
        }
      }
      return due.slice(0, limit)
    },

    async getLearningContext(ownerId) {
      const snapshot = await stateRepository.get(ownerId)
      return {
        goals: (snapshot.state?.goals ?? []).filter((goal) => goal.status === 'active').map((goal) => goal.title),
        memories: (snapshot.state?.memories ?? []).map((memory) => memory.content)
      }
    },

    async startScanRun(input) {
      const runId = crypto.randomUUID()
      runs.set(runId, {
        id: runId,
        ownerId: input.ownerId,
        sourceId: input.sourceId,
        status: 'running',
        startedAt: iso(input.now),
        finishedAt: null,
        contentHash: null,
        errorCode: null
      })
      return runId
    },

    async updateSourceResult(input) {
      const snapshot = await stateRepository.get(input.ownerId)
      if (!snapshot.state || !snapshot.state.sources.some((source) => source.id === input.sourceId)) {
        throw new HttpError('write_conflict', 409)
      }
      const state = clone(snapshot.state)
      state.sources = state.sources.map((source) => source.id === input.sourceId
        ? { ...source, title: input.title, contentHash: input.hash, lastCheckedAt: iso(input.now) }
        : source)
      await stateRepository.put(input.ownerId, state, snapshot.revision, input.now)
    },

    async finishScanRun(input) {
      const run = runs.get(input.runId)
      if (!run || run.ownerId !== input.ownerId) throw new HttpError('database_unavailable', 503)
      run.status = input.status
      run.finishedAt = iso(input.now)
      run.contentHash = input.hash ?? null
      run.errorCode = input.errorCode ?? null
    },

    async saveAgentReply(ownerId, result, changedSources, now = new Date()) {
      const snapshot = await stateRepository.get(ownerId)
      const state = clone(snapshot.state) ?? {
        messages: [],
        memories: [],
        goals: [],
        tasks: [],
        sources: [],
        notifications: [],
        emailNotificationsEnabled: false
      }
      const timestamp = iso(now)
      for (const task of result.tasks) {
        state.tasks.push({
          id: crypto.randomUUID(),
          title: task.title,
          dueAt: task.dueAt,
          status: 'open',
          ...(changedSources[0] ? { sourceId: changedSources[0].id } : {}),
          createdAt: timestamp
        })
      }
      if (result.notification) {
        state.notifications.push({
          id: crypto.randomUUID(),
          title: result.notification.title,
          body: result.notification.body,
          ...(changedSources[0] ? { sourceUrl: changedSources[0].url } : {}),
          createdAt: timestamp,
          read: false
        })
      }
      await stateRepository.put(ownerId, state, snapshot.revision, now)
    }
  }
}

export function createDemoRepositories() {
  const authRepository = createLocalAuthRepository()
  const stateRepository = createLocalStateRepository()
  return {
    authRepository,
    stateRepository,
    workspaceRepository: createLocalWorkspaceRepository(),
    scanRepository: createLocalScanRepository(stateRepository),
    notificationRepository: createLocalNotificationRepository()
  }
}
