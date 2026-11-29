import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { AgentApiError, type AgentClient } from '../core/agent-client'
import type { AccountSyncStatus, AgentState } from '../core/agent-types'
import type { AuthTokenStorage } from '../core/auth-client'
import { saveAgentState } from '../core/agent-store'
import { REMOTE_SNAPSHOT_STORAGE_KEY } from '../core/storage-keys'

const REMOTE_SAVE_DEBOUNCE_MS = 800

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function serializeAgentState(state: AgentState): string {
  return JSON.stringify(state)
}

export function useAgentAccount(
  agentState: Ref<AgentState>,
  agentClient: AgentClient,
  tokenStorage: AuthTokenStorage,
  onRemoteState: (state: AgentState) => void
) {
  const accountEmail = ref('')
  const accountCode = ref('')
  const accountToken = ref(tokenStorage.get() ?? '')
  const accountCodeSending = ref(false)
  const accountSigningIn = ref(false)
  const accountRestoring = ref(false)
  const accountSyncing = ref(false)
  const accountSigningOut = ref(false)
  const accountError = ref('')
  const accountNotice = ref('')
  const accountSyncStatus = ref<AccountSyncStatus>('idle')
  const remoteRevision = ref(0)
  const hasRemoteConflict = ref(false)
  const isAuthenticated = computed(() => Boolean(accountToken.value))
  const accountBusy = computed(() => accountCodeSending.value || accountSigningIn.value || accountRestoring.value || accountSyncing.value || accountSigningOut.value)

  let applyingRemoteState = false
  let lastRemoteSnapshot = readPreference(REMOTE_SNAPSHOT_STORAGE_KEY) ?? ''
  let remoteSaveTimer: number | undefined
  let remoteSyncQueue: Promise<unknown> = Promise.resolve()

  function rememberRemoteSnapshot(snapshot: string) {
    lastRemoteSnapshot = snapshot
    try {
      localStorage.setItem(REMOTE_SNAPSHOT_STORAGE_KEY, snapshot)
    } catch {
      return
    }
  }

  async function replaceAgentState(next: AgentState, fromRemote = false) {
    const snapshot = serializeAgentState(next)
    if (fromRemote) {
      rememberRemoteSnapshot(snapshot)
      onRemoteState(next)
    }
    applyingRemoteState = true
    agentState.value = next
    saveAgentState(next)
    await nextTick()
    applyingRemoteState = false
    if (!fromRemote) scheduleRemoteSave()
  }

  function enqueueRemoteSync<T>(task: () => Promise<T>): Promise<T> {
    const result = remoteSyncQueue.then(task, task)
    remoteSyncQueue = result.then(() => undefined, () => undefined)
    return result
  }

  function cancelRemoteSave() {
    if (remoteSaveTimer !== undefined) window.clearTimeout(remoteSaveTimer)
    remoteSaveTimer = undefined
  }

  function scheduleRemoteSave() {
    if (!accountToken.value || applyingRemoteState || hasRemoteConflict.value) return
    if (serializeAgentState(agentState.value) === lastRemoteSnapshot) return
    cancelRemoteSave()
    remoteSaveTimer = window.setTimeout(() => {
      remoteSaveTimer = undefined
      void saveRemoteStateNow()
    }, REMOTE_SAVE_DEBOUNCE_MS)
  }

  async function saveRemoteStateNow(): Promise<boolean> {
    const token = accountToken.value
    if (!token) return false
    accountSyncStatus.value = 'syncing'
    try {
      await enqueueRemoteSync(async () => {
        if (accountToken.value !== token) return
        const snapshot = JSON.parse(serializeAgentState(agentState.value)) as AgentState
        const revision = remoteRevision.value
        const result = await agentClient.saveRemoteStateWithRevision(snapshot, revision)
        if (accountToken.value === token) {
          remoteRevision.value = result.revision
          rememberRemoteSnapshot(serializeAgentState(snapshot))
        }
      })
      if (accountToken.value !== token) return false
      hasRemoteConflict.value = false
      accountSyncStatus.value = 'synced'
      return true
    } catch (error) {
      if (accountToken.value === token) {
        hasRemoteConflict.value = error instanceof AgentApiError && error.code === 'state_conflict'
        accountSyncStatus.value = 'error'
        accountError.value = error instanceof Error ? error.message : '数据同步失败，请稍后重试。'
      }
      return false
    }
  }

  async function refreshRemoteState(): Promise<boolean> {
    const token = accountToken.value
    if (!token) return false
    hasRemoteConflict.value = false
    accountSyncing.value = true
    accountSyncStatus.value = 'syncing'
    accountError.value = ''
    try {
      const remote = await enqueueRemoteSync(() => agentClient.getRemoteStateWithRevision())
      if (accountToken.value !== token) return false
      remoteRevision.value = remote.revision
      if (remote.state) {
        if (serializeAgentState(remote.state) !== serializeAgentState(agentState.value)) {
          await replaceAgentState(remote.state, true)
        } else {
          rememberRemoteSnapshot(serializeAgentState(remote.state))
        }
      } else {
        const saved = await saveRemoteStateNow()
        if (!saved) return false
      }
      if (accountToken.value !== token) return false
      accountSyncStatus.value = 'synced'
      return true
    } catch (error) {
      if (accountToken.value === token) {
        accountSyncStatus.value = 'error'
        accountError.value = error instanceof Error ? error.message : '无法同步账号数据，本地使用不受影响。'
      }
      return false
    } finally {
      if (accountToken.value === token) accountSyncing.value = false
    }
  }

  async function sendAccountCode() {
    if (accountCodeSending.value) return
    accountCodeSending.value = true
    accountError.value = ''
    accountNotice.value = ''
    try {
      await agentClient.requestCode(accountEmail.value.trim())
      accountNotice.value = '验证码已发送，请查看邮箱。'
    } catch (error) {
      accountError.value = error instanceof Error ? error.message : '验证码发送失败，请稍后重试。'
    } finally {
      accountCodeSending.value = false
    }
  }

  async function restoreSession() {
    if (accountToken.value) {
      void refreshRemoteState()
      return
    }

    accountRestoring.value = true
    try {
      const session = await agentClient.refreshSession()
      tokenStorage.set(session.token)
      accountToken.value = session.token
      remoteRevision.value = 0
      await refreshRemoteState()
    } catch {
      tokenStorage.clear()
      accountToken.value = ''
      accountError.value = ''
    } finally {
      accountRestoring.value = false
    }
  }

  async function signInWithCode() {
    if (accountSigningIn.value) return
    accountSigningIn.value = true
    accountError.value = ''
    accountNotice.value = ''
    try {
      const session = await agentClient.verifyCode(accountEmail.value.trim(), accountCode.value.trim())
      tokenStorage.set(session.token)
      accountToken.value = session.token
      remoteRevision.value = 0
      accountCode.value = ''
      cancelRemoteSave()
      const synced = await refreshRemoteState()
      accountNotice.value = synced ? '登录成功，学习数据已同步。' : '登录成功，但暂时无法同步；本地使用不受影响。'
    } catch (error) {
      accountError.value = error instanceof Error ? error.message : '登录失败，请检查验证码后重试。'
    } finally {
      accountSigningIn.value = false
    }
  }

  async function signOut() {
    if (accountSigningOut.value) return
    accountSigningOut.value = true
    accountError.value = ''
    accountNotice.value = ''
    cancelRemoteSave()
    await saveRemoteStateNow()
    accountError.value = ''

    let logoutFailed = false
    try {
      await agentClient.logout()
    } catch {
      logoutFailed = true
    } finally {
      tokenStorage.clear()
      accountToken.value = ''
      accountCode.value = ''
      accountSyncStatus.value = 'idle'
      remoteRevision.value = 0
      hasRemoteConflict.value = false
      accountSigningOut.value = false
    }

    accountError.value = logoutFailed ? '本地登录已退出，但服务端注销失败，请稍后重试。' : ''
    accountNotice.value = logoutFailed ? '' : '已退出登录，本地学习数据仍保留。'
  }

  function handleWindowFocus() {
    if (accountToken.value && !hasRemoteConflict.value) void refreshRemoteState()
  }

  watch(agentState, () => scheduleRemoteSave(), { deep: true })
  onBeforeUnmount(cancelRemoteSave)

  return {
    accountBusy,
    accountCode,
    accountCodeSending,
    accountEmail,
    accountError,
    accountNotice,
    accountRestoring,
    accountSigningIn,
    accountSigningOut,
    accountSyncStatus,
    accountSyncing,
    accountToken,
    handleWindowFocus,
    hasRemoteConflict,
    isAuthenticated,
    refreshRemoteState,
    remoteRevision,
    replaceAgentState,
    restoreSession,
    sendAccountCode,
    signInWithCode,
    signOut
  }
}
