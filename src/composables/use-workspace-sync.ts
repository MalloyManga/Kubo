import { getCurrentInstance, nextTick, onBeforeUnmount, watch, type Ref } from 'vue'
import { AgentApiError, type AgentClient } from '../core/agent-client'
import type { KuboWorkspaceState } from '../core/kubo-canvas-types'
import {
  createWorkspaceSyncSnapshot,
  hashKuboWorkspace,
  hashWorkspaceSyncSnapshot,
  mergeWorkspaceSnapshot,
  type WorkspaceSyncSnapshot
} from '../core/kubo-workspace-sync'

const WORKSPACE_SYNC_META_KEY = 'kubo.workspace.sync.v1'
const SAVE_DEBOUNCE_MS = 800

interface WorkspaceSyncMeta {
  revision: number
  hash: string
}

export interface WorkspaceSyncOptions {
  workspace: Ref<KuboWorkspaceState>
  agentClient: AgentClient
  accountToken: Ref<string | null>
  localWorkspaceExisted?: boolean
  enabled?: boolean
  onError?: (error: unknown) => void
  onConflict?: () => void
}

function readMeta(): WorkspaceSyncMeta | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_SYNC_META_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<WorkspaceSyncMeta>
    if (!Number.isSafeInteger(value.revision) || (value.revision ?? -1) < 0 || typeof value.hash !== 'string') return null
    return { revision: value.revision as number, hash: value.hash }
  } catch {
    return null
  }
}

function writeMeta(meta: WorkspaceSyncMeta) {
  try {
    localStorage.setItem(WORKSPACE_SYNC_META_KEY, JSON.stringify(meta))
  } catch {
    return
  }
}

function hasWorkspaceContent(state: KuboWorkspaceState): boolean {
  return state.cards.length > 0 || state.kuborWorkspace !== null
}

export function useWorkspaceSync(options: WorkspaceSyncOptions) {
  const { workspace, agentClient, accountToken } = options
  const enabled = options.enabled ?? true
  let revision = 0
  let loaded = false
  let applyingRemote = false
  let lastSyncedHash = ''
  let saveTimer: number | undefined
  let syncQueue: Promise<void> = Promise.resolve()

  function cancelSave() {
    if (saveTimer !== undefined) window.clearTimeout(saveTimer)
    saveTimer = undefined
  }

  async function applyRemote(snapshot: WorkspaceSyncSnapshot) {
    applyingRemote = true
    try {
      workspace.value = {
        ...workspace.value,
        cards: snapshot.cards,
        kuborWorkspace: snapshot.kuborWorkspace
      }
      await nextTick()
    } finally {
      applyingRemote = false
    }
  }

  function rememberRemote(remoteRevision: number, snapshot: WorkspaceSyncSnapshot) {
    revision = remoteRevision
    lastSyncedHash = hashWorkspaceSyncSnapshot(snapshot)
    writeMeta({ revision, hash: lastSyncedHash })
  }

  function reportError(error: unknown) {
    if (enabled) options.onError?.(error)
  }

  async function pushWorkspace(token: string) {
    cancelSave()
    const run = async () => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (token !== accountToken.value) return
        const snapshot = createWorkspaceSyncSnapshot(workspace.value)
        const hash = hashWorkspaceSyncSnapshot(snapshot)
        if (hash === lastSyncedHash) return
        try {
          const result = await agentClient.saveWorkspace(workspace.value, revision)
          if (token !== accountToken.value) return
          revision = result.revision
          lastSyncedHash = hash
          writeMeta({ revision, hash })
          return
        } catch (error) {
          if (error instanceof AgentApiError && error.code === 'workspace_conflict') {
            if (enabled) options.onConflict?.()
            if (attempt > 0) return
            const remote = await agentClient.getWorkspace()
            if (token !== accountToken.value) return
            revision = remote.revision
            if (remote.workspace) {
              const merged = mergeWorkspaceSnapshot(
                createWorkspaceSyncSnapshot(workspace.value),
                createWorkspaceSyncSnapshot(remote.workspace)
              )
              await applyRemote(merged)
            }
            continue
          }
          reportError(error)
          return
        }
      }
    }
    const queued = syncQueue.then(run, run)
    syncQueue = queued.then(() => undefined, () => undefined)
    await queued
  }

  async function pullWorkspace(token: string) {
    cancelSave()
    loaded = false
    try {
      const remote = await agentClient.getWorkspace()
      if (token !== accountToken.value) return
      revision = remote.revision
      const meta = readMeta()
      if (!remote.workspace) {
        if (hasWorkspaceContent(workspace.value)) {
          lastSyncedHash = ''
          loaded = true
          await pushWorkspace(token)
        } else {
          loaded = true
          rememberRemote(revision, createWorkspaceSyncSnapshot(workspace.value))
        }
        return
      }

      const remoteSnapshot = createWorkspaceSyncSnapshot(remote.workspace)
      const localSnapshot = createWorkspaceSyncSnapshot(workspace.value)
      const localHash = hashWorkspaceSyncSnapshot(localSnapshot)
      const localDirty = meta
        ? meta.hash !== localHash
        : Boolean(options.localWorkspaceExisted) && hasWorkspaceContent(workspace.value)
      const remoteChanged = meta ? meta.revision !== remote.revision : true

      if (!localDirty) {
        await applyRemote(remoteSnapshot)
        loaded = true
        rememberRemote(revision, remoteSnapshot)
        return
      }

      if (!remoteChanged) {
        lastSyncedHash = meta?.hash ?? ''
        loaded = true
        await pushWorkspace(token)
        return
      }

      const merged = mergeWorkspaceSnapshot(localSnapshot, remoteSnapshot)
      await applyRemote(merged)
      loaded = true
      lastSyncedHash = meta?.hash ?? ''
      await pushWorkspace(token)
      if (enabled) options.onConflict?.()
    } catch (error) {
      loaded = false
      reportError(error)
    }
  }

  function scheduleSave() {
    if (!enabled || !loaded || applyingRemote || !accountToken.value) return
    if (hashKuboWorkspace(workspace.value) === lastSyncedHash) return
    cancelSave()
    saveTimer = window.setTimeout(() => {
      saveTimer = undefined
      const token = accountToken.value
      if (token) void pushWorkspace(token)
    }, SAVE_DEBOUNCE_MS)
  }

  async function refreshWorkspace() {
    if (!enabled) return
    const token = accountToken.value
    if (!token) return
    await pullWorkspace(token)
  }

  watch(accountToken, (token) => {
    cancelSave()
    loaded = false
    revision = 0
    lastSyncedHash = ''
    if (token) void pullWorkspace(token)
  }, { immediate: true })

  watch(workspace, scheduleSave, { deep: true })

  if (getCurrentInstance()) onBeforeUnmount(cancelSave)

  return { refreshWorkspace }
}
