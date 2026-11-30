import { computed, nextTick, ref, watch, type Ref } from 'vue'
import type { AgentClient } from '../core/agent-client'
import type { AuthTokenStorage } from '../core/auth-client'
import { AGENT_STORAGE_KEY, loadAgentState, saveAgentState } from '../core/agent-store'
import type { AccountSyncStatus, AgentState } from '../core/agent-types'
import { deriveUsernameFromEmail, pickAvatarTone, type KuboIdentity } from '../core/kubo-username'
import type { Composer } from 'vue-i18n'
import { REMOTE_SNAPSHOT_STORAGE_KEY } from '../core/storage-keys'

const REMOTE_SAVE_DEBOUNCE_MS = 800
const SESSION_HINT_KEY = 'kubo.auth.sessionHint.v1'

function readPreference(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

export function useAccountController(
  agentState: Ref<AgentState>,
  agentClient: AgentClient,
  agentTokenStorage: AuthTokenStorage,
  identity: Ref<KuboIdentity>,
  t: Composer['t'],
  localBackend = false,
  remoteSyncEnabled = true
) {
  const accountEmail = ref('')
  const accountCode = ref('')
  const accountToken = ref(agentTokenStorage.get())
  const accountCodeSending = ref(false)
  const accountSigningIn = ref(false)
  const accountRestoring = ref(false)
  const accountSyncing = ref(false)
  const accountSigningOut = ref(false)
  const accountError = ref('')
  const accountNotice = ref('')
  const accountSyncStatus = ref<AccountSyncStatus>('idle')
  const isAuthenticated = computed(() => Boolean(accountToken.value))
  const accountBusy = computed(() => accountCodeSending.value || accountSigningIn.value || accountRestoring.value || accountSyncing.value || accountSigningOut.value)
  const notifiedNotificationIds = new Set(agentState.value.notifications.map((item) => item.id))
  let applyingRemoteState = false
  let lastRemoteSnapshot = ''
  let remoteSaveTimer: number | undefined
  let remoteSyncQueue: Promise<unknown> = Promise.resolve()

  function rememberRemoteSnapshot(snapshot: string) {
    lastRemoteSnapshot = snapshot
    try { localStorage.setItem(REMOTE_SNAPSHOT_STORAGE_KEY, snapshot) } catch { return }
  }

  async function replaceAgentState(next: AgentState, fromRemote = false) {
    const snapshot = JSON.stringify(next)
    if (fromRemote) {
      rememberRemoteSnapshot(snapshot)
      for (const notification of next.notifications) notifiedNotificationIds.add(notification.id)
    }
    applyingRemoteState = true
    agentState.value = next
    saveAgentState(next)
    await nextTick()
    applyingRemoteState = false
    if (!fromRemote) scheduleRemoteSave()
  }

  // Serializing reads and writes prevents an older response from overwriting a newer local edit.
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
    if (!remoteSyncEnabled || !accountToken.value || applyingRemoteState) return
    if (JSON.stringify(agentState.value) === lastRemoteSnapshot) return
    cancelRemoteSave()
    remoteSaveTimer = window.setTimeout(() => {
      remoteSaveTimer = undefined
      void saveRemoteStateNow()
    }, REMOTE_SAVE_DEBOUNCE_MS)
  }

  async function saveRemoteStateNow(): Promise<boolean> {
    if (!remoteSyncEnabled) return false
    const token = accountToken.value
    if (!token) return false
    accountSyncStatus.value = 'syncing'
    try {
      await enqueueRemoteSync(async () => {
        if (accountToken.value !== token) return
        const snapshot = agentState.value
        await agentClient.saveRemoteState(snapshot)
        if (accountToken.value === token) lastRemoteSnapshot = JSON.stringify(snapshot)
      })
      if (accountToken.value !== token) return false
      accountSyncStatus.value = 'synced'
      return true
    } catch (error) {
      if (accountToken.value === token) {
        accountSyncStatus.value = 'error'
        accountError.value = error instanceof Error ? error.message : t('errors.syncFailed')
      }
      return false
    }
  }

  async function refreshRemoteState(): Promise<boolean> {
    if (!remoteSyncEnabled) return true
    const token = accountToken.value
    if (!token) return false
    accountSyncing.value = true
    accountSyncStatus.value = 'syncing'
    accountError.value = ''
    try {
      const localSnapshot = JSON.stringify(agentState.value)
      const remote = await enqueueRemoteSync(() => agentClient.getRemoteState())
      if (accountToken.value !== token) return false
      if (JSON.stringify(agentState.value) !== localSnapshot) {
        scheduleRemoteSave()
        return true
      }
      if (remote) {
        if (JSON.stringify(remote) !== JSON.stringify(agentState.value)) await replaceAgentState(remote, true)
        else rememberRemoteSnapshot(JSON.stringify(remote))
      } else if (!await saveRemoteStateNow()) return false
      if (accountToken.value !== token) return false
      accountSyncStatus.value = 'synced'
      return true
    } catch (error) {
      if (accountToken.value === token) {
        accountSyncStatus.value = 'error'
        accountError.value = error instanceof Error ? error.message : t('errors.refreshFailed')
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
      accountNotice.value = t('errors.codeSent')
    } catch (error) {
      accountError.value = error instanceof Error ? error.message : t('errors.codeFailed')
    } finally {
      accountCodeSending.value = false
    }
  }

  async function restoreSession() {
    if (accountToken.value) {
      try { localStorage.setItem(SESSION_HINT_KEY, '1') } catch { /* storage is optional */ }
      const restored = await refreshRemoteState()
      if (restored) return
      agentTokenStorage.clear()
      accountToken.value = ''
    }
    if (!localBackend && !readPreference(SESSION_HINT_KEY)) return
    accountRestoring.value = true
    try {
      const session = accountToken.value ? null : localBackend
        ? await agentClient.createLocalSession()
        : await agentClient.refreshSession()
      if (session) {
        agentTokenStorage.set(session.token)
        accountToken.value = session.token
      }
      await refreshRemoteState()
    } catch {
      try { localStorage.removeItem(SESSION_HINT_KEY) } catch { /* storage is optional */ }
      agentTokenStorage.clear()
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
      agentTokenStorage.set(session.token)
      try { localStorage.setItem(SESSION_HINT_KEY, '1') } catch { /* storage is optional */ }
      accountToken.value = session.token
      accountCode.value = ''
      if (identity.value.displayName === 'Kuber123') {
        const derived = deriveUsernameFromEmail(accountEmail.value.trim())
        identity.value = { ...identity.value, displayName: derived, avatarTone: pickAvatarTone(derived) }
      }
      cancelRemoteSave()
      const synced = await refreshRemoteState()
      accountNotice.value = synced ? t('errors.signInSynced') : t('errors.signInLocal')
    } catch (error) {
      accountError.value = error instanceof Error ? error.message : t('errors.signInFailed')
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
    try {
      await agentClient.logout()
    } catch {
      // Local sign-out must remain available when the network is unavailable.
    } finally {
      try { localStorage.removeItem(SESSION_HINT_KEY) } catch { /* storage is optional */ }
      agentTokenStorage.clear()
      accountToken.value = ''
      accountCode.value = ''
      accountSyncStatus.value = 'idle'
      accountSigningOut.value = false
      accountNotice.value = t('errors.signedOut')
    }
  }

  function syncAgentState(event: Event) {
    if (event instanceof CustomEvent) return
    if (!(event instanceof StorageEvent) || event.key !== AGENT_STORAGE_KEY) return
    const next = loadAgentState()
    void replaceAgentState(next, readPreference(REMOTE_SNAPSHOT_STORAGE_KEY) === JSON.stringify(next))
  }

  function handleWindowFocus() {
    if (remoteSyncEnabled && accountToken.value) void refreshRemoteState()
  }

  watch(agentState, () => scheduleRemoteSave(), { deep: true })

  return {
    accountBusy, accountCode, accountCodeSending, accountEmail, accountError, accountNotice,
    accountRestoring, accountSigningIn, accountSigningOut, accountSyncStatus, accountSyncing,
    accountToken, cancelRemoteSave, handleWindowFocus, isAuthenticated, refreshRemoteState,
    replaceAgentState, restoreSession, sendAccountCode, signInWithCode, signOut, syncAgentState
  }
}
