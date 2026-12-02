import { HttpError } from './agent-handler.mjs'
import {
  createLocalNotificationRepository
} from './demo-repositories.mjs'
import { createStorageAuthRepository } from './storage-auth-repository.mjs'

const DEMO_OWNER_ID = 'public-demo-user'
const SCAN_INTERVAL_MS = 2 * 60 * 60 * 1000

function clone(value) {
  return value == null ? value : structuredClone(value)
}

function iso(value) {
  return (value instanceof Date ? value : new Date(value)).toISOString()
}

function objectPath(ownerId) {
  const safeOwner = ownerId.replace(/[^a-zA-Z0-9_-]/g, '_')
  return `agent-state/${safeOwner}.json`
}

function workspacePath(ownerId) {
  const safeOwner = ownerId.replace(/[^a-zA-Z0-9_-]/g, '_')
  return `workspace/${safeOwner}.json`
}

async function readPath(storage, path) {
  try {
    const response = await storage.download(path)
    const value = JSON.parse(await response.text())
    return value && typeof value === 'object' ? value : null
  } catch (error) {
    if (error?.status === 404 || error?.response?.status === 404) return null
    throw error
  }
}

async function readDocument(storage, ownerId) {
  return readPath(storage, objectPath(ownerId))
}

export function createStorageStateRepository(storage) {
  return {
    async get(ownerId) {
      const document = await readDocument(storage, ownerId)
      return document
        ? { state: clone(document.state), revision: document.revision, updatedAt: document.updatedAt }
        : { state: null, revision: 0 }
    },

    async put(ownerId, state, baseRevision, now) {
      const current = await readDocument(storage, ownerId)
      const currentRevision = current?.revision ?? 0
      if (!Number.isSafeInteger(baseRevision) || baseRevision < 0) throw new HttpError('invalid_payload', 400)
      if ((baseRevision === 0 && current) || (baseRevision > 0 && currentRevision !== baseRevision)) {
        throw new HttpError('state_conflict', 409)
      }
      const updatedAt = iso(now)
      const revision = baseRevision + 1
      await storage.upload(objectPath(ownerId), new TextEncoder().encode(JSON.stringify({
        state,
        revision,
        updatedAt
      })), {
        contentType: 'application/json; charset=utf-8',
        upsert: true
      })
      return { updatedAt, revision }
    }
  }
}

function sourceFromState(source, ownerId) {
  return {
    id: source.id,
    ownerId,
    url: source.url,
    title: source.title,
    keywords: source.keywords,
    previousHash: source.contentHash,
    lastCheckedAt: source.lastCheckedAt,
    enabled: source.enabled
  }
}

export function createStorageScanRepository(storage, stateRepository) {
  const runs = new Map()

  async function updateState(ownerId, mutate, now) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const snapshot = await stateRepository.get(ownerId)
      if (!snapshot.state) throw new HttpError('write_conflict', 409)
      const state = clone(snapshot.state)
      mutate(state)
      try {
        await stateRepository.put(ownerId, state, snapshot.revision, now)
        return
      } catch (error) {
        if (!(error instanceof HttpError) || error.code !== 'state_conflict' || attempt === 2) throw error
      }
    }
  }

  return {
    async listUserSources(ownerId) {
      const snapshot = await stateRepository.get(ownerId)
      return (snapshot.state?.sources ?? []).filter((source) => source.enabled).slice(0, 5)
        .map((source) => sourceFromState(source, ownerId))
    },

    async listDueSourcesForCron(now, limit) {
      const snapshot = await stateRepository.get(DEMO_OWNER_ID)
      const due = (snapshot.state?.sources ?? [])
        .filter((source) => source.enabled && (!source.lastCheckedAt
          || new Date(source.lastCheckedAt).getTime() <= new Date(now).getTime() - SCAN_INTERVAL_MS))
        .slice(0, limit)
        .map((source) => sourceFromState(source, DEMO_OWNER_ID))
      return due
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
      await updateState(input.ownerId, (state) => {
        if (!state.sources.some((source) => source.id === input.sourceId)) {
          throw new HttpError('write_conflict', 409)
        }
        state.sources = state.sources.map((source) => source.id === input.sourceId
          ? { ...source, title: input.title, contentHash: input.hash, lastCheckedAt: iso(input.now) }
          : source)
      }, input.now)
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
      await updateState(ownerId, (state) => {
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
      }, now)
    }
  }
}

export function createStorageWorkspaceRepository(storage) {
  return {
    async get(ownerId) {
      const document = await readPath(storage, workspacePath(ownerId))
      return document
        ? { workspace: clone(document.workspace), revision: document.revision }
        : { workspace: null, revision: 0 }
    },

    async put(ownerId, workspace, baseRevision, now) {
      const current = await readPath(storage, workspacePath(ownerId))
      const currentRevision = current?.revision ?? 0
      if (!Number.isSafeInteger(baseRevision) || baseRevision < 0) throw new HttpError('invalid_payload', 400)
      if ((baseRevision === 0 && current) || (baseRevision > 0 && currentRevision !== baseRevision)) {
        throw new HttpError('workspace_conflict', 409)
      }
      const updatedAt = iso(now)
      const revision = baseRevision + 1
      try {
        await storage.upload(workspacePath(ownerId), new TextEncoder().encode(JSON.stringify({
          workspace,
          revision,
          updatedAt
        })), {
          contentType: 'application/json; charset=utf-8',
          upsert: true
        })
      } catch {
        throw new HttpError('storage_unavailable', 503)
      }
      return { updatedAt, revision }
    }
  }
}

export function createStorageDemoRepositories(storage) {
  const stateRepository = createStorageStateRepository(storage)
  return {
    authRepository: createStorageAuthRepository(storage),
    stateRepository,
    workspaceRepository: createStorageWorkspaceRepository(storage),
    scanRepository: createStorageScanRepository(storage, stateRepository),
    notificationRepository: createLocalNotificationRepository()
  }
}
