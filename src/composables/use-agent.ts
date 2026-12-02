import { computed, onBeforeUnmount, onMounted, ref, watch, type ComputedRef, type Ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { AgentClient } from '../core/agent-client'
import { createKuboApiFetch } from '../core/native-http'
import type { AppLocale } from '../core/locale'
import {
  addAgentSource as addAgentSourceToState,
  appendAgentMessage,
  AGENT_STORAGE_KEY,
  deleteAgentMemory as deleteAgentMemoryFromState,
  getUnreadNotificationCount,
  loadAgentState,
  markAgentNotificationRead as markAgentNotificationReadInState,
  mergeAgentReply,
  removeAgentSource as removeAgentSourceFromState,
  setAgentTaskDone,
  updateAgentMemory as updateAgentMemoryInState
} from '../core/agent-store'
import type { AgentContext, AgentReply, AgentState } from '../core/agent-types'
import { createSessionTokenStorage } from '../core/auth-client'
import type { AnalysisResult } from '../core/types'
import { REMOTE_SNAPSHOT_STORAGE_KEY } from '../core/storage-keys'
import { useAgentAccount } from './use-agent-account'
import { usePushNotifications } from './use-push-notifications'

const AGENT_API_ORIGIN = String(import.meta.env.VITE_API_ORIGIN ?? '').trim()
const AGENT_STATE_EVENT = 'kubo:agent-state'
const AUTO_SCAN_INTERVAL_MS = 2 * 60 * 60 * 1000

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function useAgent(
  result: Ref<AnalysisResult | null>,
  isElectron: ComputedRef<boolean>,
  startCapture: () => Promise<void>,
  onNotice: (message: string) => void,
  getLocale: () => AppLocale = () => 'en',
  getCanvasContext: () => string | undefined = () => undefined
) {
  const isAndroid = computed(() => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')
  const isStandaloneAgent = computed(() => isElectron.value && window.location.hash === '#agent')
  const isAgentOpen = ref(false)
  const standaloneAgentContext = ref<AnalysisResult | null>(null)
  const agentPanelContext = computed(() => isStandaloneAgent.value ? standaloneAgentContext.value : result.value)
  const agentState = ref<AgentState>(loadAgentState())
  const agentSending = ref(false)
  const agentScanning = ref(false)
  const agentError = ref('')
  const agentUnreadCount = computed(() => getUnreadNotificationCount(agentState.value))
  const notifiedNotificationIds = new Set(agentState.value.notifications.map((item) => item.id))
  const agentTokenStorage = createSessionTokenStorage()
  const agentClient = new AgentClient({
    baseUrl: AGENT_API_ORIGIN,
    fetch: createKuboApiFetch(AGENT_API_ORIGIN),
    getToken: () => agentTokenStorage.get(),
    credentials: 'same-origin'
  })
  const account = useAgentAccount(agentState, agentClient, agentTokenStorage, (state) => {
    for (const notification of state.notifications) notifiedNotificationIds.add(notification.id)
  })
  const push = usePushNotifications(agentClient, isAndroid, () => Boolean(agentTokenStorage.get()), onNotice)

  let unsubscribeCapture: (() => void) | undefined
  let unsubscribeAgentContext: (() => void) | undefined

  function currentAgentContext(): AgentContext | undefined {
    const context = agentPanelContext.value
    const canvasContext = getCanvasContext()
    if (!context && !canvasContext) return undefined
    return {
      originalText: context?.originalText,
      summary: [context?.summary, canvasContext].filter(Boolean).join('\n\n') || undefined,
      translation: context?.translation
    }
  }

  function commitAgentState(next: AgentState) {
    void account.replaceAgentState(next)
    window.dispatchEvent(new CustomEvent(AGENT_STATE_EVENT, { detail: next }))
  }

  function agentRequestState() {
    return {
      goals: agentState.value.goals.filter((goal) => goal.status === 'active').map((goal) => goal.title),
      memories: agentState.value.memories.map((memory) => memory.content),
      tasks: agentState.value.tasks.filter((task) => task.status === 'open').map((task) => ({
        title: task.title,
        dueAt: task.dueAt
      }))
    }
  }

  async function openAgent() {
    agentError.value = ''
    if (isElectron.value) {
      await window.kubo?.showAgent?.()
      return
    }
    isAgentOpen.value = true
    await push.requestAgentNotifications()
  }

  function closeAgent() {
    isAgentOpen.value = false
    agentError.value = ''
    if (isStandaloneAgent.value) void window.kubo?.hideAgent?.()
  }

  async function sendAgentMessage(message: string, appendUser = true): Promise<AgentReply | null> {
    const content = message.trim()
    if (!content || agentSending.value) return null
    agentSending.value = true
    agentError.value = ''
    try {
      if (appendUser) commitAgentState(appendAgentMessage(loadAgentState(), 'user', content))
      const reply = await agentClient.sendMessage({
        message: content,
        context: currentAgentContext(),
        ...agentRequestState(),
        locale: getLocale()
      })
      commitAgentState(mergeAgentReply(loadAgentState(), reply))
      return reply
    } catch (error) {
      agentError.value = error instanceof Error ? error.message : 'Agent 暂时无法回复，请重试。'
      return null
    } finally {
      agentSending.value = false
    }
  }

  function addAgentSource(payload: { url: string; keywords: string[] }) {
    try {
      commitAgentState(addAgentSourceToState(loadAgentState(), payload))
      agentError.value = ''
    } catch (error) {
      agentError.value = error instanceof Error ? error.message : '无法添加来源。'
    }
  }

  function removeAgentSource(id: string) {
    try {
      commitAgentState(removeAgentSourceFromState(loadAgentState(), id))
      agentError.value = ''
    } catch (error) {
      agentError.value = error instanceof Error ? error.message : '无法删除来源。'
    }
  }

  function needsAutomaticScan() {
    const enabledSources = agentState.value.sources.filter((source) => source.enabled)
    return enabledSources.length > 0 && enabledSources.some((source) => {
      if (!source.lastCheckedAt) return true
      const elapsed = Date.now() - Date.parse(source.lastCheckedAt)
      return !Number.isFinite(elapsed) || elapsed >= AUTO_SCAN_INTERVAL_MS
    })
  }

  async function scanAgentSources(automatic = false) {
    if (agentScanning.value || (automatic && !needsAutomaticScan())) return
    agentScanning.value = true
    agentError.value = ''
    try {
      const response = await agentClient.scan()
      const checkedAt = new Date().toISOString()
      const current = loadAgentState()
      const updatedSources = current.sources.map((source) => {
        const scanned = response.sources.find((item) => item.id === source.id)
        return scanned
          ? { ...source, title: scanned.title || source.title, lastCheckedAt: checkedAt, contentHash: scanned.hash }
          : source
      })
      commitAgentState(mergeAgentReply({ ...current, sources: updatedSources }, response.result))
    } catch (error) {
      if (!automatic) agentError.value = error instanceof Error ? error.message : '来源检查失败，请稍后重试。'
    } finally {
      agentScanning.value = false
    }
  }

  function toggleAgentTask(payload: { id: string; done: boolean }) {
    try {
      commitAgentState(setAgentTaskDone(loadAgentState(), payload.id, payload.done))
      agentError.value = ''
    } catch (error) {
      agentError.value = error instanceof Error ? error.message : '无法更新任务。'
    }
  }

  function updateAgentMemory(payload: { id: string; content: string }) {
    try {
      commitAgentState(updateAgentMemoryInState(loadAgentState(), payload.id, payload.content))
      agentError.value = ''
    } catch (error) {
      agentError.value = error instanceof Error ? error.message : '无法修改记忆。'
    }
  }

  function deleteAgentMemory(id: string) {
    try {
      commitAgentState(deleteAgentMemoryFromState(loadAgentState(), id))
      agentError.value = ''
    } catch (error) {
      agentError.value = error instanceof Error ? error.message : '无法删除记忆。'
    }
  }

  function markAgentNotificationRead(id: string) {
    commitAgentState(markAgentNotificationReadInState(loadAgentState(), id))
  }

  function syncAgentState(event: Event) {
    if (event instanceof CustomEvent) return
    if (!(event instanceof StorageEvent) || event.key !== AGENT_STORAGE_KEY) return
    const next = loadAgentState()
    const fromRemote = readPreference(REMOTE_SNAPSHOT_STORAGE_KEY) === JSON.stringify(next)
    void account.replaceAgentState(next, fromRemote)
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      void scanAgentSources(true)
      void push.syncPushRegistration()
    }
  }

  watch(() => agentState.value.notifications.map((item) => item.id), (ids) => {
    for (const id of ids) {
      if (notifiedNotificationIds.has(id)) continue
      notifiedNotificationIds.add(id)
      const notification = agentState.value.notifications.find((item) => item.id === id)
      if (notification && !notification.read) void push.deliverAgentNotification(notification)
    }
  })

  watch(result, (value) => {
    if (!isStandaloneAgent.value) void window.kubo?.setAgentContext?.(value)
  }, { deep: true })

  onMounted(() => {
    document.body.classList.toggle('is-electron', isElectron.value && !isStandaloneAgent.value)
    unsubscribeCapture = window.kubo?.onCaptureTriggered(() => {
      isAgentOpen.value = false
      void startCapture()
    })
    if (isStandaloneAgent.value) {
      unsubscribeAgentContext = window.kubo?.onAgentContext?.((context) => {
        standaloneAgentContext.value = context
      })
      void window.kubo?.getAgentContext?.().then((context) => {
        standaloneAgentContext.value = context
      }).catch(() => {
        agentError.value = '暂时无法读取当前分析内容。'
      })
      void push.requestAgentNotifications()
    } else {
      void window.kubo?.setAgentContext?.(result.value)
    }
    window.addEventListener('storage', syncAgentState)
    window.addEventListener(AGENT_STATE_EVENT, syncAgentState)
    window.addEventListener('focus', account.handleWindowFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    void push.syncPushRegistration()
    void scanAgentSources(true)
    void account.restoreSession()
  })

  onBeforeUnmount(() => {
    unsubscribeCapture?.()
    unsubscribeAgentContext?.()
    window.removeEventListener('storage', syncAgentState)
    window.removeEventListener(AGENT_STATE_EVENT, syncAgentState)
    window.removeEventListener('focus', account.handleWindowFocus)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })

  return {
    ...account,
    ...push,
    addAgentSource,
    agentError,
    agentPanelContext,
    agentSending,
    agentScanning,
    agentState,
    agentUnreadCount,
    closeAgent,
    deleteAgentMemory,
    isAgentOpen,
    isAndroid,
    isStandaloneAgent,
    markAgentNotificationRead,
    openAgent,
    removeAgentSource,
    scanAgentSources,
    sendAgentMessage,
    toggleAgentTask,
    updateAgentMemory
  }
}
