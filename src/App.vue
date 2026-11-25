<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Capacitor } from '@capacitor/core'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import AgentPanel from './components/AgentPanel.vue'
import CaptureOverlay from './components/CaptureOverlay.vue'
import ImageCropOverlay from './components/ImageCropOverlay.vue'
import ResultPanel from './components/ResultPanel.vue'
import ReviewList from './components/ReviewList.vue'
import { AnalysisService } from './core/analysis-service'
import { AgentClient } from './core/agent-client'
import { createSessionTokenStorage } from './core/auth-client'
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
  saveAgentState,
  setAgentTaskDone,
  updateAgentMemory as updateAgentMemoryInState
} from './core/agent-store'
import type { AgentContext, AgentState } from './core/agent-types'
import { MemoryAnalysisCache } from './core/cache'
import { filterAnalysis } from './core/filter'
import { LMStudioProvider } from './core/lm-studio-provider'
import { DeepSeekProvider } from './core/deepseek-provider'
import { HostedAnalysisProvider } from './core/hosted-analysis-provider'
import {
  getNotificationPermission,
  isWebPushSupported,
  requestNotificationPermission,
  sendNotification,
  subscribeWebPush,
  unsubscribeWebPush
} from './core/notifications'
import { NativeNotifications } from './core/native-notifications'
import {
  addWordToReview,
  createDefaultProfile,
  markWordKnown,
  parseUserProfile,
  removeReviewItem,
  setReviewMastered
} from './core/profile'
import type {
  AnalysisResult,
  CaptureRect,
  ImagePayload,
  JapaneseLevel,
  UserProfile,
  WordAnalysis
} from './core/types'

type ViewMode = 'idle' | 'selecting' | 'loading' | 'result' | 'error'

const PROFILE_KEY = 'studylens.profile'
const MODEL_KEY = 'studylens.model'
const BASE_URL_KEY = 'studylens.baseUrl'
const API_KEY_KEY = 'studylens.apiKey'
const PROVIDER_KEY = 'studylens.provider'
const LOCAL_MODEL = 'local-model'
const LOCAL_BASE_URL = 'http://127.0.0.1:1234/v1'
const DEEPSEEK_MODEL = 'deepseek-flash'
const DEEPSEEK_BASE_URL = 'https://api.deepseek.com'
const HOSTED_API_URL = import.meta.env.DEV ? 'http://127.0.0.1:8000/functions/v1/app' : '/functions/v1/app'
const AGENT_API_ORIGIN = import.meta.env.DEV ? 'http://127.0.0.1:8000' : ''
const PUSH_ENDPOINT_KEY = 'studylens.agent.pushEndpoint.v1'
const ANDROID_PUSH_TOKEN_KEY = 'studylens.agent.androidPushToken.v1'
const REMOTE_SNAPSHOT_KEY = 'studylens.agent.remoteSnapshot.v1'
const REMOTE_SAVE_DEBOUNCE_MS = 800
const VAPID_PUBLIC_KEY = String(import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim()
type ProviderChoice = 'lm-studio' | 'deepseek'

const mode = ref<ViewMode>('idle')
const result = ref<AnalysisResult | null>(null)
const selectionRect = ref<CaptureRect | null>(null)
const androidImage = ref('')
const isCropping = ref(false)
const fromCache = ref(false)
const errorMessage = ref('')
const notice = ref('')
const isPreferencesOpen = ref(false)
const isDebugOpen = ref(false)
let brandClickCount = 0
let brandClickStartedAt = 0
const DEBUG_CLICK_WINDOW_MS = 1200
const activeResultTab = ref<'concepts' | 'rules'>('concepts')
const isElectron = computed(() => Boolean(window.studyLens))
const isStandaloneAgent = computed(() => isElectron.value && window.location.hash === '#agent')
const isAgentOpen = ref(false)
const standaloneAgentContext = ref<AnalysisResult | null>(null)
const agentPanelContext = computed(() => isStandaloneAgent.value ? standaloneAgentContext.value : result.value)
const agentState = ref<AgentState>(loadAgentState())
const agentSending = ref(false)
const agentScanning = ref(false)
const agentError = ref('')
const agentUnreadCount = computed(() => getUnreadNotificationCount(agentState.value))
const agentTokenStorage = createSessionTokenStorage()
const agentClient = new AgentClient({
  baseUrl: AGENT_API_ORIGIN,
  getToken: () => agentTokenStorage.get(),
  credentials: import.meta.env.DEV ? 'include' : 'same-origin'
})
const pushEnabled = ref(false)
const pushBusy = ref(false)
const isAccountPanelOpen = ref(false)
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
const accountSyncStatus = ref<'idle' | 'syncing' | 'synced' | 'error'>('idle')
const isAuthenticated = computed(() => Boolean(accountToken.value))
const accountBusy = computed(() => accountCodeSending.value || accountSigningIn.value || accountRestoring.value || accountSyncing.value || accountSigningOut.value)
const canConfigurePush = computed(() => isAndroid.value || (isWebPushSupported() && Boolean(VAPID_PUBLIC_KEY)))
const notifiedNotificationIds = new Set(agentState.value.notifications.map((item) => item.id))
const AGENT_STATE_EVENT = 'studylens:agent-state'
const AUTO_SCAN_INTERVAL_MS = 15 * 60 * 1000
let applyingRemoteState = false
let lastRemoteSnapshot = ''
let remoteSaveTimer: number | undefined
let remoteSyncQueue: Promise<unknown> = Promise.resolve()

type AgentBridge = NonNullable<Window['studyLens']> & {
  showAgent: () => Promise<void>
  hideAgent: () => Promise<void>
  getAgentContext: () => Promise<AnalysisResult | null>
  setAgentContext: (context: AnalysisResult | null) => Promise<void>
  onAgentContext: (callback: (context: AnalysisResult | null) => void) => () => void
}

function electronBridge(): AgentBridge | undefined {
  return window.studyLens as AgentBridge | undefined
}

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const defaultProvider: ProviderChoice = import.meta.env.DEV ? 'lm-studio' : 'deepseek'
const storedProvider = readPreference(PROVIDER_KEY)
const initialProvider = storedProvider === 'deepseek' || storedProvider === 'lm-studio'
  ? storedProvider
  : defaultProvider
const defaultModel = initialProvider === 'deepseek' ? DEEPSEEK_MODEL : LOCAL_MODEL
const defaultBaseUrl = initialProvider === 'deepseek' ? DEEPSEEK_BASE_URL : LOCAL_BASE_URL
const storedModel = readPreference(MODEL_KEY)
const storedBaseUrl = readPreference(BASE_URL_KEY)
const modelId = ref(isElectron.value
  ? DEEPSEEK_MODEL
  : storedModel && !(initialProvider === 'deepseek' && storedModel === LOCAL_MODEL)
    ? storedModel
    : defaultModel)
const baseUrl = ref(isElectron.value
  ? DEEPSEEK_BASE_URL
  : storedBaseUrl && !(initialProvider === 'deepseek' && storedBaseUrl === LOCAL_BASE_URL)
    ? storedBaseUrl
    : defaultBaseUrl)
const provider = ref<ProviderChoice>(isElectron.value ? 'deepseek' : initialProvider)
let sessionApiKey = ''
try {
  sessionApiKey = sessionStorage.getItem(API_KEY_KEY) ?? ''
} catch {
  sessionApiKey = ''
}
const apiKey = ref(sessionApiKey)
const level = ref<JapaneseLevel>('N5')
const profile = ref<UserProfile>(loadProfile())
const isAndroid = computed(() => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')
const cache = new MemoryAnalysisCache()

const service = computed(() => new AnalysisService(
  provider.value === 'deepseek'
    ? apiKey.value.trim()
      ? new DeepSeekProvider({
          baseUrl: baseUrl.value.trim() || DEEPSEEK_BASE_URL,
          model: modelId.value.trim() || DEEPSEEK_MODEL,
          apiKey: apiKey.value.trim()
        })
      : new HostedAnalysisProvider({ baseUrl: HOSTED_API_URL })
    : new LMStudioProvider({
        baseUrl: baseUrl.value.trim() || LOCAL_BASE_URL,
        model: modelId.value.trim() || LOCAL_MODEL
      }),
  cache
))

const unknownWordCount = computed(() => result.value?.words.filter((word) => !word.isKnown).length ?? 0)
const reviewCount = computed(() => profile.value.reviewItems.length)

function loadProfile(): UserProfile {
  try {
    const stored = localStorage.getItem(PROFILE_KEY)
    return stored ? parseUserProfile(JSON.parse(stored)) : createDefaultProfile()
  } catch {
    return createDefaultProfile()
  }
}

watch(profile, (value) => {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(value))
  } catch {
    notice.value = '学习记录无法保存，本次使用不受影响。'
  }
}, { deep: true })

watch(modelId, () => {
  try {
    localStorage.setItem(MODEL_KEY, modelId.value)
  } catch {
    notice.value = '设置无法保存，但不影响本次使用。'
  }
  void cache.clear()
})

watch(baseUrl, () => {
  try {
    localStorage.setItem(BASE_URL_KEY, baseUrl.value)
  } catch {
    notice.value = '设置无法保存，但不影响本次使用。'
  }
  void cache.clear()
})

watch(provider, (value) => {
  try {
    localStorage.setItem(PROVIDER_KEY, value)
  } catch {
    notice.value = '设置无法保存，但不影响本次使用。'
  }
})

watch(apiKey, (value) => {
  try {
    if (value) {
      sessionStorage.setItem(API_KEY_KEY, value)
    } else {
      sessionStorage.removeItem(API_KEY_KEY)
    }
  } catch {
    notice.value = 'API Key 无法在当前标签页保存。'
  }
  void cache.clear()
})

function selectProvider(event: Event) {
  const value = (event.target as HTMLSelectElement).value as ProviderChoice
  provider.value = value
  modelId.value = value === 'deepseek' ? DEEPSEEK_MODEL : LOCAL_MODEL
  baseUrl.value = value === 'deepseek' ? DEEPSEEK_BASE_URL : LOCAL_BASE_URL
  void cache.clear()
}

watch(level, (value) => {
  profile.value = { ...profile.value, level: value }
})

function handleBrandClick() {
  const now = Date.now()
  if (!brandClickStartedAt || now - brandClickStartedAt > DEBUG_CLICK_WINDOW_MS) {
    brandClickStartedAt = now
    brandClickCount = 1
    return
  }

  brandClickCount += 1
  if (brandClickCount === 7) {
    brandClickCount = 0
    brandClickStartedAt = 0
    isPreferencesOpen.value = false
    isDebugOpen.value = true
  }
}

function currentAgentContext(): AgentContext | undefined {
  const context = agentPanelContext.value
  if (!context) return undefined
  return {
    originalText: context.originalText,
    summary: context.summary,
    translation: context.translation
  }
}

function commitAgentState(next: AgentState) {
  agentState.value = next
  saveAgentState(next)
  window.dispatchEvent(new CustomEvent(AGENT_STATE_EVENT, { detail: next }))
}

function serializeAgentState(state: AgentState) {
  return JSON.stringify(state)
}

function rememberRemoteSnapshot(snapshot: string) {
  lastRemoteSnapshot = snapshot
  try {
    localStorage.setItem(REMOTE_SNAPSHOT_KEY, snapshot)
  } catch {
    return
  }
}

async function replaceAgentState(next: AgentState, fromRemote = false) {
  const snapshot = serializeAgentState(next)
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
  if (!accountToken.value || applyingRemoteState) return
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
      const snapshot = agentState.value
      await agentClient.saveRemoteState(snapshot)
      if (accountToken.value === token) lastRemoteSnapshot = serializeAgentState(snapshot)
    })
    if (accountToken.value !== token) return false
    accountSyncStatus.value = 'synced'
    return true
  } catch (error) {
    if (accountToken.value === token) {
      accountSyncStatus.value = 'error'
      accountError.value = error instanceof Error ? error.message : '数据同步失败，请稍后重试。'
    }
    return false
  }
}

async function refreshRemoteState(): Promise<boolean> {
  const token = accountToken.value
  if (!token) return false
  accountSyncing.value = true
  accountSyncStatus.value = 'syncing'
  accountError.value = ''
  try {
    const remote = await enqueueRemoteSync(() => agentClient.getRemoteState())
    if (accountToken.value !== token) return false
    if (remote) {
      if (serializeAgentState(remote) !== serializeAgentState(agentState.value)) {
        await replaceAgentState(remote, true)
      } else {
        rememberRemoteSnapshot(serializeAgentState(remote))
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
    agentTokenStorage.set(session.token)
    accountToken.value = session.token
    await refreshRemoteState()
  } catch {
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
    accountToken.value = session.token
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
    agentTokenStorage.clear()
    accountToken.value = ''
    accountCode.value = ''
    accountSyncStatus.value = 'idle'
    accountSigningOut.value = false
  }

  if (logoutFailed) {
    accountError.value = '本地登录已退出，但服务端注销失败，请稍后重试。'
  } else {
    accountNotice.value = '已退出登录，本地学习数据仍保留。'
  }
}

function handleWindowFocus() {
  if (accountToken.value) void refreshRemoteState()
}

watch(agentState, () => scheduleRemoteSave(), { deep: true })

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

async function requestAgentNotifications() {
  try {
    if (isAndroid.value) {
      await NativeNotifications.requestPermission()
    } else {
      await requestNotificationPermission()
    }
  } catch {
    notice.value = '通知权限未开启，主动动态仍会显示在 Agent 中。'
  }
}

function savePushPreference(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    notice.value = '通知设置无法保存，本次使用不受影响。'
  }
}

async function enablePushNotifications() {
  if (pushBusy.value || pushEnabled.value) return
  if (!canConfigurePush.value) {
    notice.value = '当前环境暂不支持后台通知。'
    return
  }
  if (!agentTokenStorage.get()) {
    notice.value = '请先登录后再开启后台通知。'
    return
  }

  pushBusy.value = true
  try {
    if (isAndroid.value) {
      const permission = await NativeNotifications.requestPermission()
      if (!permission.granted) {
        notice.value = '通知权限未开启，请在系统设置中允许通知。'
        return
      }
      const result = await NativeNotifications.getToken()
      if (!result.supported || !result.token) {
        notice.value = '当前设备暂不支持 FCM 后台通知。'
        return
      }
      await agentClient.registerAndroidToken(result.token)
      savePushPreference(ANDROID_PUSH_TOKEN_KEY, result.token)
    } else {
      const subscription = await subscribeWebPush(VAPID_PUBLIC_KEY)
      if (!subscription) {
        notice.value = !VAPID_PUBLIC_KEY
          ? '当前站点暂未配置后台通知。'
          : getNotificationPermission() === 'denied'
            ? '通知权限被拒绝，请在浏览器设置中允许通知。'
            : '后台通知订阅失败，请稍后重试。'
        return
      }
      const subscriptionJson = subscription.toJSON()
      const endpoint = subscriptionJson.endpoint
      const p256dh = subscriptionJson.keys?.p256dh
      const auth = subscriptionJson.keys?.auth
      if (!endpoint || !p256dh || !auth) {
        await unsubscribeWebPush()
        notice.value = '后台通知订阅信息不完整，请重试。'
        return
      }
      await agentClient.registerWebPushSubscription({
        endpoint,
        expirationTime: subscriptionJson.expirationTime ?? null,
        keys: { p256dh, auth }
      })
      savePushPreference(PUSH_ENDPOINT_KEY, endpoint)
    }
    pushEnabled.value = true
    notice.value = '后台通知已开启，重要动态会及时送达。'
  } catch (error) {
    if (!isAndroid.value) await unsubscribeWebPush()
    notice.value = error instanceof Error ? error.message : '后台通知开启失败，请稍后重试。'
  } finally {
    pushBusy.value = false
  }
}

async function disablePushNotifications() {
  if (pushBusy.value) return
  if (!agentTokenStorage.get()) {
    notice.value = '请先登录后再管理后台通知。'
    return
  }

  pushBusy.value = true
  let localSubscriptionRemoved = true
  try {
    if (isAndroid.value) {
      const token = readPreference(ANDROID_PUSH_TOKEN_KEY)
      if (token) await agentClient.removeAndroidToken(token)
      savePushPreference(ANDROID_PUSH_TOKEN_KEY, null)
    } else {
      const endpoint = readPreference(PUSH_ENDPOINT_KEY)
      if (endpoint) await agentClient.removeWebPushSubscription(endpoint)
      localSubscriptionRemoved = await unsubscribeWebPush()
      savePushPreference(PUSH_ENDPOINT_KEY, null)
    }
    pushEnabled.value = false
    notice.value = localSubscriptionRemoved
      ? '后台通知已关闭，站内主动动态仍会保留。'
      : '账号后台订阅已关闭，本机浏览器订阅可能仍保留。'
  } catch (error) {
    notice.value = error instanceof Error ? error.message : '后台通知关闭失败，请稍后重试。'
  } finally {
    pushBusy.value = false
  }
}

function togglePushNotifications() {
  if (pushEnabled.value) void disablePushNotifications()
  else void enablePushNotifications()
}

async function syncPushRegistration() {
  pushEnabled.value = Boolean(readPreference(isAndroid.value ? ANDROID_PUSH_TOKEN_KEY : PUSH_ENDPOINT_KEY))
  if (!isAndroid.value || !agentTokenStorage.get()) return
  if (!(await NativeNotifications.areEnabled())) {
    pushEnabled.value = false
    return
  }

  try {
    const result = await NativeNotifications.getToken()
    if (!result.supported || !result.token) return
    const previousToken = readPreference(ANDROID_PUSH_TOKEN_KEY)
    if (previousToken && previousToken !== result.token) {
      await agentClient.removeAndroidToken(previousToken)
    }
    if (previousToken !== result.token) await agentClient.registerAndroidToken(result.token)
    savePushPreference(ANDROID_PUSH_TOKEN_KEY, result.token)
    pushEnabled.value = true
  } catch {
    pushEnabled.value = false
  }
}

async function deliverAgentNotification(notification: AgentState['notifications'][number]) {
  try {
    if (isAndroid.value) {
      if (!(await NativeNotifications.areEnabled())) await NativeNotifications.requestPermission()
      await NativeNotifications.show(notification.title, notification.body)
    } else {
      await requestNotificationPermission()
      await sendNotification(notification.title, notification.body)
    }
  } catch {
    notice.value = '主动动态已保存，但系统通知暂时无法显示。'
  }
}

watch(() => agentState.value.notifications.map((item) => item.id), (ids) => {
  for (const id of ids) {
    if (notifiedNotificationIds.has(id)) continue
    notifiedNotificationIds.add(id)
    const notification = agentState.value.notifications.find((item) => item.id === id)
    if (notification && !notification.read) void deliverAgentNotification(notification)
  }
})

function syncAgentState(event: Event) {
  if (event instanceof CustomEvent) return
  if (!(event instanceof StorageEvent) || event.key !== AGENT_STORAGE_KEY) return
  const next = loadAgentState()
  const snapshot = serializeAgentState(next)
  const fromRemote = readPreference(REMOTE_SNAPSHOT_KEY) === snapshot
  void replaceAgentState(next, fromRemote)
}

async function openAgent() {
  agentError.value = ''
  if (isElectron.value) {
    await electronBridge()?.showAgent()
    return
  }
  isAgentOpen.value = true
  await requestAgentNotifications()
}

function closeAgent() {
  isAgentOpen.value = false
  agentError.value = ''
  if (isStandaloneAgent.value) void electronBridge()?.hideAgent()
}

async function sendAgentMessage(message: string) {
  const content = message.trim()
  if (!content || agentSending.value) return
  agentSending.value = true
  agentError.value = ''
  try {
    commitAgentState(appendAgentMessage(loadAgentState(), 'user', content))
    const reply = await agentClient.sendMessage({
      message: content,
      context: currentAgentContext(),
      ...agentRequestState()
    })
    commitAgentState(mergeAgentReply(loadAgentState(), reply))
  } catch (error) {
    agentError.value = error instanceof Error ? error.message : 'Agent 暂时无法回复，请重试。'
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

let unsubscribeCapture: (() => void) | undefined
let unsubscribeAgentContext: (() => void) | undefined

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void scanAgentSources(true)
    void syncPushRegistration()
  }
}

onMounted(() => {
  document.body.classList.toggle('is-electron', isElectron.value && !isStandaloneAgent.value)
  unsubscribeCapture = window.studyLens?.onCaptureTriggered(() => void startCapture())
  if (isStandaloneAgent.value) {
    unsubscribeAgentContext = electronBridge()?.onAgentContext((context) => {
      standaloneAgentContext.value = context
    })
    void electronBridge()?.getAgentContext().then((context) => {
      standaloneAgentContext.value = context
    }).catch(() => {
      agentError.value = '暂时无法读取当前分析内容。'
    })
    void requestAgentNotifications()
  } else {
    void electronBridge()?.setAgentContext(result.value)
  }
  window.addEventListener('storage', syncAgentState)
  window.addEventListener(AGENT_STATE_EVENT, syncAgentState)
  window.addEventListener('focus', handleWindowFocus)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  void syncPushRegistration()
  void scanAgentSources(true)
  void restoreSession()
})

watch(result, (value) => {
  if (!isStandaloneAgent.value) void electronBridge()?.setAgentContext(value)
}, { deep: true })

onBeforeUnmount(() => {
  cancelRemoteSave()
  unsubscribeCapture?.()
  unsubscribeAgentContext?.()
  window.removeEventListener('storage', syncAgentState)
  window.removeEventListener(AGENT_STATE_EVENT, syncAgentState)
  window.removeEventListener('focus', handleWindowFocus)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})

async function startCapture() {
  if (mode.value === 'loading') return
  isAgentOpen.value = false
  if (isAndroid.value) {
    await pickAndroidPhoto()
    return
  }

  errorMessage.value = ''
  notice.value = ''
  result.value = null
  selectionRect.value = null
  mode.value = 'selecting'

  if (window.studyLens) {
    try {
      await window.studyLens.setInteractive(true)
      await window.studyLens.showCapture()
    } catch {
      mode.value = 'error'
      errorMessage.value = '无法启动屏幕截取，请重启 StudyLens 后重试。'
    }
  }
}

async function pickAndroidPhoto() {
  try {
    const photo = await Camera.getPhoto({
      source: CameraSource.Photos,
      resultType: CameraResultType.DataUrl,
      quality: 85
    })
    if (!photo.dataUrl) return

    androidImage.value = photo.dataUrl
    isCropping.value = true
    errorMessage.value = ''
  } catch (error) {
    if (error instanceof Error && /cancel/i.test(error.message)) return
    errorMessage.value = error instanceof Error ? error.message : '无法读取图片。'
    mode.value = 'error'
  }
}

async function handleCapture(rect: CaptureRect) {
  if (!window.studyLens) {
    errorMessage.value = '浏览器预览不支持真实截屏，请使用 Electron 桌面端。'
    mode.value = 'error'
    return
  }

  selectionRect.value = rect
  mode.value = 'loading'
  errorMessage.value = ''

  try {
    await analyzeImage(await window.studyLens.captureScreen(rect))
  } catch {
    errorMessage.value = '屏幕截取失败，请检查系统屏幕录制权限后重试。'
    mode.value = 'error'
  }
}

async function handleAndroidCrop(payload: { dataUrl: string; rect: CaptureRect }) {
  isCropping.value = false
  androidImage.value = ''
  await analyzeImage({
    dataUrl: payload.dataUrl,
    mimeType: 'image/png',
    width: payload.rect.width,
    height: payload.rect.height
  })
}

function cancelAndroidCrop() {
  isCropping.value = false
  androidImage.value = ''
}

async function analyzeImage(image: ImagePayload) {
  mode.value = 'loading'
  errorMessage.value = ''

  try {
    const outcome = await service.value.analyze(image, profile.value)
    result.value = outcome.result
    fromCache.value = outcome.fromCache
    activeResultTab.value = 'concepts'
    mode.value = 'result'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '分析失败，请重试。'
    mode.value = 'error'
  }
}

function handleCancel() {
  mode.value = 'idle'
  if (window.studyLens) {
    void window.studyLens.hideCapture()
  }
}

function markKnown(word: WordAnalysis) {
  profile.value = markWordKnown(profile.value, word)
  if (result.value) {
    result.value = filterAnalysis(result.value, profile.value)
  }
  notice.value = `已掌握：${word.surface}`
}

function addReview(word: WordAnalysis) {
  if (!result.value) return
  profile.value = addWordToReview(profile.value, word, result.value.originalText)
  notice.value = `已加入复习：${word.surface}`
}

function handleMasteryChange(payload: { id: string; mastered: boolean }) {
  profile.value = setReviewMastered(profile.value, payload.id, payload.mastered)
}

function handleRemoveReview(id: string) {
  profile.value = removeReviewItem(profile.value, id)
}

function handleOpenSource(item: UserProfile['reviewItems'][number]) {
  notice.value = `来源：${item.originalText}`
}

function closeResult() {
  isAgentOpen.value = false
  result.value = null
  selectionRect.value = null
  mode.value = 'idle'
  if (window.studyLens) {
    void window.studyLens.hideCapture()
  }
}
</script>

<template>
  <main v-if="isStandaloneAgent" class="electron-agent-window">
    <AgentPanel
      id="learning-agent"
      :level="level"
      :context="agentPanelContext"
      :state="agentState"
      :sending="agentSending"
      :scanning="agentScanning"
      :error="agentError"
      @close="closeAgent"
      @send="sendAgentMessage"
      @add-source="addAgentSource"
      @remove-source="removeAgentSource"
      @scan="scanAgentSources()"
      @toggle-task="toggleAgentTask"
      @update-memory="updateAgentMemory"
      @delete-memory="deleteAgentMemory"
      @mark-notification-read="markAgentNotificationRead"
    />
  </main>

  <template v-else>
  <CaptureOverlay v-if="mode === 'selecting'" @capture-complete="handleCapture" @cancel="handleCancel" />
  <ImageCropOverlay
    v-if="isCropping && androidImage"
    :src="androidImage"
    @confirm="handleAndroidCrop"
    @cancel="cancelAndroidCrop"
  />

  <main v-if="!isElectron" class="app-shell">
    <header class="app-header">
      <button class="brand" type="button" aria-label="StudyLens" @click="handleBrandClick">
        <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span>StudyLens</span>
      </button>

      <span class="language-status"><i aria-hidden="true"></i>自动识别语言</span>

      <div class="header-actions">
        <button
          class="secondary-button"
          type="button"
          :aria-expanded="isAccountPanelOpen"
          aria-controls="account"
          @click="isAccountPanelOpen = !isAccountPanelOpen"
        >
          {{ isAuthenticated ? '已登录' : '登录' }}
        </button>
        <button class="agent-entry-button secondary-button" type="button" aria-controls="learning-agent" @click="openAgent">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3v3M5 7h14v12H5zM9 12h.01M15 12h.01M9 16h6" />
          </svg>
          Agent
          <span v-if="agentUnreadCount" class="agent-unread-badge">{{ agentUnreadCount }}</span>
        </button>
        <button
          class="secondary-button"
          type="button"
          :aria-expanded="isPreferencesOpen"
          aria-controls="preferences"
          @click="isPreferencesOpen = !isPreferencesOpen; isDebugOpen = false"
        >
          偏好
        </button>
        <button class="primary-button" type="button" :disabled="mode === 'loading'" @click="startCapture">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 6 9.5 4h5L16 6h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3Z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          {{ isAndroid ? '选择内容' : '截取内容' }}
        </button>
      </div>
    </header>

    <section v-if="isPreferencesOpen" id="preferences" class="settings-panel preferences-panel" aria-label="偏好">
      <div class="settings-heading">
        <h2>偏好</h2>
        <button class="icon-button" type="button" aria-label="关闭偏好" @click="isPreferencesOpen = false">×</button>
      </div>
      <div class="settings-grid">
        <label class="field">
          <span>分析深度</span>
          <select v-model="level">
            <option value="N5">基础</option>
            <option value="N4">标准</option>
            <option value="N3">进阶</option>
          </select>
        </label>
        <div class="field">
          <span>后台通知</span>
          <button
            class="secondary-button"
            type="button"
            :disabled="pushBusy || !canConfigurePush"
            @click="togglePushNotifications"
          >
            {{ pushBusy ? '处理中…' : pushEnabled ? '关闭后台通知' : '开启后台通知' }}
          </button>
          <small class="field-note">
            {{ canConfigurePush ? '用于页面关闭后接收重要学习动态。' : '当前环境暂未配置后台通知。' }}
          </small>
        </div>
      </div>
    </section>

    <section v-if="isAccountPanelOpen" id="account" class="settings-panel account-panel" aria-label="账号与同步">
      <div class="settings-heading">
        <div>
          <h2>账号与同步</h2>
          <p>登录后可在电脑与 Android 设备之间同步学习数据。</p>
        </div>
        <button class="icon-button" type="button" aria-label="关闭账号面板" @click="isAccountPanelOpen = false">×</button>
      </div>

      <form v-if="!isAuthenticated" class="account-form" @submit.prevent="signInWithCode">
        <p v-if="accountRestoring" class="account-sync-status" role="status">正在恢复登录状态…</p>
        <label class="field">
          <span>邮箱</span>
          <input v-model="accountEmail" type="email" autocomplete="email" :disabled="accountBusy" placeholder="name@example.com" />
        </label>
        <div class="account-code-row">
          <label class="field">
            <span>验证码</span>
            <input v-model="accountCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" :disabled="accountBusy" placeholder="6 位验证码" />
          </label>
          <button class="secondary-button" type="button" :disabled="accountBusy || !accountEmail.trim()" @click="sendAccountCode">
            {{ accountCodeSending ? '发送中…' : '发送验证码' }}
          </button>
        </div>
        <div class="account-actions">
          <button class="primary-button" type="submit" :disabled="accountBusy || !accountEmail.trim() || accountCode.length !== 6">
            {{ accountSigningIn ? '登录中…' : '登录' }}
          </button>
        </div>
      </form>

      <div v-else class="account-signed-in">
        <p class="account-status">已登录{{ accountEmail ? ` · ${accountEmail}` : '' }}</p>
        <p class="account-sync-status" role="status">
          {{ accountSyncing ? '正在同步…' : accountSyncStatus === 'synced' ? '学习数据已同步' : accountSyncStatus === 'error' ? '同步失败，本地使用不受影响' : '本地数据已保留' }}
        </p>
        <div class="account-actions">
          <button class="secondary-button" type="button" :disabled="accountBusy" @click="refreshRemoteState">立即同步</button>
          <button class="secondary-button" type="button" :disabled="accountBusy" @click="signOut">{{ accountSigningOut ? '退出中…' : '退出登录' }}</button>
        </div>
      </div>

      <p v-if="accountError" class="account-feedback is-error" role="alert">{{ accountError }}</p>
      <p v-if="accountNotice" class="account-feedback" role="status">{{ accountNotice }}</p>
    </section>

    <section v-if="isDebugOpen" id="developer-debug" class="settings-panel" aria-label="开发者调试">
      <div class="settings-heading">
        <div>
          <h2>开发者调试</h2>
          <p>模型与服务地址保存在本机，API Key 仅保存在当前标签页。</p>
        </div>
        <button class="icon-button" type="button" aria-label="关闭开发者调试" @click="isDebugOpen = false">×</button>
      </div>
      <div class="settings-grid debug-grid">
        <label class="field">
          <span>推理 Provider</span>
          <select :value="provider" @change="selectProvider">
            <option value="lm-studio">LM Studio（本地调试）</option>
            <option value="deepseek">DeepSeek（云端）</option>
          </select>
        </label>
        <label class="field">
          <span>模型 ID</span>
          <input v-model="modelId" autocomplete="off" placeholder="local-model" />
        </label>
        <label class="field">
          <span>服务地址</span>
          <input v-model="baseUrl" autocomplete="off" spellcheck="false" placeholder="http://127.0.0.1:1234/v1" />
        </label>
        <label class="field">
          <span>API Key（DeepSeek，可选）</span>
          <input v-model="apiKey" type="password" autocomplete="off" spellcheck="false" placeholder="仅当前标签页保存" />
        </label>
      </div>
    </section>

    <section class="workspace" :aria-busy="mode === 'loading'">
      <template v-if="mode === 'idle'">
        <div class="idle-state">
          <span class="state-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 12h8M12 8v8" /></svg>
          </span>
          <div>
            <h1>开始分析</h1>
            <p>截取或选择一段内容，开始分析。</p>
          </div>
        </div>
      </template>

      <template v-else-if="mode === 'loading'">
        <div class="loading-state" role="status">
          <span class="spinner" aria-hidden="true"></span>
          <div>
            <h1>正在分析</h1>
            <p>识别语言并提取原文、翻译、关键概念与规则解释。</p>
          </div>
        </div>
      </template>

      <template v-else-if="mode === 'error'">
        <div class="error-state" role="alert">
          <h1>分析未完成</h1>
          <p class="error-text">{{ errorMessage }}</p>
          <button class="secondary-button retry-button" type="button" @click="startCapture">重试</button>
        </div>
      </template>

      <template v-else-if="mode === 'result' && result">
        <div class="result-heading">
          <div>
            <p class="section-kicker">{{ result.sourceLanguage }} · 分析结果</p>
            <h1>{{ fromCache ? '缓存结果' : '分析完成' }}</h1>
          </div>
          <div class="result-metrics">
            <span><strong>{{ unknownWordCount }}</strong> 待学习</span>
            <span><strong>{{ reviewCount }}</strong> 已收藏</span>
          </div>
        </div>

        <section class="text-section" aria-label="原文与翻译">
          <div class="text-block source-block">
            <h2>原文</h2>
            <p class="original-text">{{ result.originalText }}</p>
          </div>
          <div class="text-block translation-block">
            <h2>摘要</h2>
            <p class="translation summary">{{ result.summary }}</p>
            <h2>翻译</h2>
            <p class="translation">{{ result.translation }}</p>
          </div>
        </section>

        <section class="detail-section" aria-label="分析详情">
          <div class="result-tabs" role="tablist" aria-label="分析详情">
            <button
              id="concepts-tab"
              type="button"
              role="tab"
              :aria-selected="activeResultTab === 'concepts'"
              aria-controls="concepts-panel"
              @click="activeResultTab = 'concepts'"
            >
              关键概念 <span>{{ result.words.length }}</span>
            </button>
            <button
              id="rules-tab"
              type="button"
              role="tab"
              :aria-selected="activeResultTab === 'rules'"
              aria-controls="rules-panel"
              @click="activeResultTab = 'rules'"
            >
              规则解释 <span>{{ result.grammarPoints.length }}</span>
            </button>
          </div>

          <div
            v-if="activeResultTab === 'concepts'"
            id="concepts-panel"
            role="tabpanel"
            aria-labelledby="concepts-tab"
            class="word-list"
          >
            <p v-if="result.words.length === 0" class="empty-state">未识别到关键概念。</p>
            <article v-for="(word, index) in result.words" :key="`${word.surface}-${index}`" :class="{ known: word.isKnown }">
              <div class="word-copy">
                <div class="word-heading">
                  <strong>{{ word.surface }}</strong>
                  <span v-if="word.reading" class="reading">{{ word.reading }}</span>
                </div>
                <p>{{ word.meaning }}</p>
              </div>
              <div class="word-actions">
                <button type="button" :disabled="word.isKnown" @click="markKnown(word)">{{ word.isKnown ? '已掌握' : '标为已掌握' }}</button>
                <button type="button" @click="addReview(word)">收藏</button>
              </div>
            </article>
          </div>

          <div
            v-else
            id="rules-panel"
            role="tabpanel"
            aria-labelledby="rules-tab"
            class="rule-list"
          >
            <p v-if="result.grammarPoints.length === 0" class="empty-state">未识别到规则。</p>
            <article v-for="(point, index) in result.grammarPoints" :key="`${point.pattern}-${index}`" :class="{ known: point.isKnown }">
              <div class="rule-heading">
                <strong>{{ point.pattern }}</strong>
                <span v-if="point.isKnown" class="known-badge">已掌握</span>
              </div>
              <p class="rule-explanation">{{ point.explanation }}</p>
              <p v-if="point.evidence" class="rule-evidence"><span>依据</span>{{ point.evidence }}</p>
            </article>
          </div>
        </section>
      </template>

      <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    </section>

    <AgentPanel
      v-if="isAgentOpen"
      id="learning-agent"
      :level="level"
      :context="agentPanelContext"
      :state="agentState"
      :sending="agentSending"
      :scanning="agentScanning"
      :error="agentError"
      @close="closeAgent"
      @send="sendAgentMessage"
      @add-source="addAgentSource"
      @remove-source="removeAgentSource"
      @scan="scanAgentSources()"
      @toggle-task="toggleAgentTask"
      @update-memory="updateAgentMemory"
      @delete-memory="deleteAgentMemory"
      @mark-notification-read="markAgentNotificationRead"
    />

    <section class="review-card">
      <div class="result-heading">
        <div>
          <p class="section-kicker">个人知识库</p>
          <h2>收藏与复习</h2>
        </div>
        <span class="count-badge">{{ reviewCount }} 项</span>
      </div>
      <ReviewList
        :items="profile.reviewItems"
        @mastery-change="handleMasteryChange"
        @remove="handleRemoveReview"
        @open-source="handleOpenSource"
      />
    </section>
  </main>

  <ResultPanel
    v-else-if="mode === 'result' && result && selectionRect"
    :result="result"
    :rect="selectionRect"
    :from-cache="fromCache"
    :review-count="reviewCount"
    :notice="notice"
    @close="closeResult"
    @mark-known="markKnown"
    @add-review="addReview"
  />

  <aside v-else-if="mode === 'loading' || mode === 'error'" class="result-panel">
    <div class="panel-header">
      <div>
        <p class="eyebrow">STUDYLENS</p>
        <h2 v-if="mode === 'loading'">正在分析</h2>
        <h2 v-else>分析失败</h2>
      </div>
      <button class="icon-button" type="button" aria-label="关闭" @click="closeResult">×</button>
    </div>

    <p v-if="mode === 'error'" class="error-text">{{ errorMessage }}</p>
    <p v-else class="muted">正在识别语言并提取内容结构…</p>
  </aside>

  <button
    v-if="isElectron && mode === 'result'"
    class="electron-agent-fab"
    type="button"
    aria-haspopup="dialog"
    @click="openAgent"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v3M5 7h14v12H5zM9 12h.01M15 12h.01M9 16h6" />
    </svg>
    Agent
    <span v-if="agentUnreadCount" class="agent-unread-badge">{{ agentUnreadCount }}</span>
  </button>

  </template>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  padding: 0 calc(24px * var(--site-space, 1)) calc(40px * var(--site-space, 1));
  background: var(--bg);
  color: var(--text);
}

.app-header,
.settings-panel,
.workspace,
.review-card {
  width: min(1080px, 100%);
  margin-inline: auto;
}

.app-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  min-height: 66px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
  background: rgb(13 17 23 / 92%);
  backdrop-filter: blur(16px);
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: calc(17px * var(--site-type, 1));
  font-weight: 750;
  letter-spacing: -0.02em;
  text-align: left;
  cursor: pointer;
}

.brand:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 5px;
  border-radius: 4px;
}

.brand-mark {
  display: grid;
  grid-template-columns: repeat(2, 8px);
  grid-template-rows: repeat(2, 8px);
  gap: 3px;
  padding: 5px;
  border: 1px solid rgb(114 167 255 / 28%);
  border-radius: 7px;
  background: var(--accent-soft);
}

.brand-mark i {
  border-radius: 2px;
  background: var(--accent);
}

.brand-mark i:last-child {
  opacity: 0.35;
}

.language-status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-left: 20px;
  color: var(--muted);
  font-size: 12px;
}

.language-status i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--success);
  box-shadow: 0 0 0 3px rgb(114 211 172 / 10%);
}

.header-actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

.primary-button,
.secondary-button,
.icon-button,
.word-actions button,
.retry-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  border-radius: var(--site-radius, 12px);
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  transition: border-color calc(180ms * var(--site-motion, 1)) ease, background calc(180ms * var(--site-motion, 1)) ease, color calc(180ms * var(--site-motion, 1)) ease;
}

.primary-button,
.secondary-button {
  gap: 8px;
  padding: 0 16px;
}

.primary-button {
  border: 1px solid var(--accent);
  background: var(--accent);
  color: #08111e;
}

.primary-button:hover:not(:disabled) {
  border-color: #91b8ff;
  background: #91b8ff;
}

.primary-button:disabled {
  cursor: default;
  opacity: 0.55;
}

.secondary-button {
  border: 1px solid var(--line-strong);
  background: var(--surface-raised);
  color: var(--text);
}

.secondary-button:hover {
  border-color: #4a5a6d;
  background: #1d2733;
}

.primary-button svg,
.agent-entry-button svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.agent-entry-button {
  position: relative;
}

.agent-entry-button svg,
.electron-agent-fab svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.agent-unread-badge {
  display: inline-grid;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  place-items: center;
  border-radius: 9px;
  background: var(--accent);
  color: var(--site-on-accent);
  font-size: 10px;
  font-weight: 800;
}

.electron-agent-window {
  min-height: 100vh;
  background: var(--bg);
}

.electron-agent-window :deep(.agent-panel-backdrop) {
  display: none;
}

.electron-agent-window :deep(.agent-panel) {
  width: 100%;
  border-left: 0;
}

.electron-agent-fab {
  position: fixed;
  bottom: 24px;
  left: 24px;
  z-index: 110;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 46px;
  padding: 0 16px;
  border: 1px solid rgb(114 167 255 / 48%);
  border-radius: 23px;
  background: rgb(20 26 34 / 96%);
  box-shadow: 0 10px 30px rgb(0 0 0 / 35%);
  color: var(--text);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  backdrop-filter: blur(16px);
}

.electron-agent-fab:hover {
  border-color: var(--accent);
  background: var(--surface-raised);
}

.settings-panel {
  margin-top: 16px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}

.settings-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
}

.settings-heading h2 {
  margin: 0;
  font-size: 15px;
}

.settings-heading p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 12px;
}

.settings-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  padding: 16px;
}

.preferences-panel .settings-grid {
  grid-template-columns: minmax(0, 280px);
}

.debug-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.field {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 7px;
}

.field > span {
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}

.field-note {
  color: var(--muted);
  font-size: 11px;
  line-height: 1.5;
}

.account-form,
.account-signed-in {
  display: grid;
  gap: 14px;
  padding: 16px;
}

.account-code-row {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}

.account-code-row .field {
  flex: 1;
}

.account-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.account-status {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.account-sync-status {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}

.account-feedback {
  margin: 0;
  padding: 0 16px 16px;
  color: var(--success);
  font-size: 12px;
  line-height: 1.5;
}

.account-feedback.is-error {
  color: var(--danger);
}

.field select,
.field input {
  width: 100%;
  min-height: 44px;
  padding: 0 11px;
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  background: var(--bg);
  color: var(--text);
  font-size: 13px;
}

.workspace,
.review-card {
  margin-top: 18px;
  padding: 22px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
}

.workspace {
  min-height: 296px;
}

.idle-state,
.loading-state {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 250px;
  gap: 16px;
}

.idle-state h1,
.loading-state h1,
.error-state h1,
.result-heading h1 {
  margin: 0;
  font-size: 20px;
  line-height: 1.3;
  letter-spacing: -0.02em;
}

.idle-state p,
.loading-state p {
  margin: 7px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}

.state-icon {
  display: grid;
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  place-items: center;
  border: 1px solid rgb(114 167 255 / 22%);
  border-radius: 12px;
  background: var(--accent-soft);
  color: var(--accent);
}

.state-icon svg {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
}

.spinner {
  width: 26px;
  height: 26px;
  border: 2px solid var(--line-strong);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.error-state {
  padding: 32px 4px;
}

.error-text {
  color: var(--danger);
}

.error-state .error-text {
  margin: 10px 0 18px;
  font-size: 13px;
  line-height: 1.6;
}

.result-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.section-kicker {
  margin: 0 0 5px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.08em;
}

.result-metrics {
  display: flex;
  gap: 8px;
}

.result-metrics span,
.count-badge {
  padding: 6px 9px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--surface-raised);
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}

.result-metrics strong {
  color: var(--text);
  font-size: 12px;
}

.text-section {
  display: grid;
  grid-template-columns: 1.08fr 1fr;
  gap: 12px;
  margin-top: 20px;
}

.text-block {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
}

.source-block {
  border-color: rgb(114 167 255 / 28%);
  background: linear-gradient(135deg, rgb(114 167 255 / 9%), var(--bg) 72%);
}

.text-block h2 {
  margin: 0 0 9px;
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.original-text,
.translation {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.original-text {
  color: var(--text);
  font-size: 18px;
  font-weight: 650;
  line-height: 1.7;
}

.translation {
  color: #c1cad7;
  font-size: 14px;
  line-height: 1.75;
}

.summary {
  margin-bottom: 14px;
  color: var(--text);
}

.detail-section {
  margin-top: 20px;
}

.result-tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--line);
}

.result-tabs button {
  position: relative;
  min-height: 44px;
  padding: 0 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
}

.result-tabs button[aria-selected="true"] {
  border-bottom-color: var(--accent);
  color: var(--text);
}

.result-tabs button span {
  margin-left: 5px;
  color: var(--subtle);
  font-size: 11px;
}

.word-list,
.rule-list {
  display: grid;
  gap: 8px;
  padding-top: 12px;
}

.word-list article,
.rule-list article {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--surface-raised);
}

.word-list article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.word-list article.known,
.rule-list article.known {
  opacity: 0.48;
  border-style: dashed;
  background: transparent;
}

.word-copy {
  min-width: 0;
}

.word-heading,
.rule-heading {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.word-heading strong,
.rule-heading strong {
  overflow-wrap: anywhere;
  font-size: 14px;
  font-weight: 700;
}

.reading {
  color: var(--accent);
  font-size: 11px;
}

.word-copy p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.word-actions {
  display: flex;
  flex-shrink: 0;
  gap: 6px;
}

.word-actions button {
  min-width: 78px;
  min-height: 44px;
  padding: 0 10px;
  border: 1px solid var(--line-strong);
  background: transparent;
  color: var(--text);
  font-size: 12px;
}

.word-actions button:hover:not(:disabled) {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.word-actions button:disabled {
  cursor: default;
  opacity: 0.65;
}

.rule-heading {
  justify-content: space-between;
}

.known-badge {
  flex-shrink: 0;
  color: var(--muted);
  font-size: 11px;
}

.rule-explanation {
  margin: 7px 0 0;
  color: #c1cad7;
  font-size: 13px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.rule-evidence {
  display: flex;
  gap: 8px;
  margin: 9px 0 0;
  padding-top: 9px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.rule-evidence span {
  flex-shrink: 0;
  color: var(--subtle);
}

.empty-state {
  margin: 0;
  padding: 28px 12px;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}

.notice {
  margin: 16px 0 0;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  color: var(--success);
  font-size: 12px;
}

.review-card h2 {
  margin: 0;
  font-size: 18px;
  letter-spacing: -0.01em;
}

.result-panel {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 90;
  width: min(380px, calc(100vw - 40px));
  max-height: calc(100vh - 40px);
  overflow: auto;
  padding: 18px;
  border: 1px solid var(--line-strong);
  border-radius: 14px;
  background: rgb(20 26 34 / 97%);
  box-shadow: 0 16px 44px rgb(0 0 0 / 38%);
  color: var(--text);
  backdrop-filter: blur(18px);
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.panel-header h2 {
  margin: 0;
  font-size: 17px;
}

.eyebrow {
  margin: 0 0 4px;
  color: var(--accent);
  font-size: 10px;
  font-weight: 750;
  letter-spacing: 0.12em;
}

.muted {
  margin: 18px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}

.icon-button {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid var(--line-strong);
  background: transparent;
  color: var(--muted);
  font-size: 22px;
  line-height: 1;
}

.icon-button:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--text);
}

@media (max-width: 760px) {
  .app-shell {
    padding: 0 16px 28px;
  }

  .workspace,
  .review-card {
    padding: 16px;
  }

  .text-section {
    grid-template-columns: 1fr;
  }

  .settings-grid {
    grid-template-columns: 1fr 1fr;
  }

  .field:last-child {
    grid-column: 1 / -1;
  }

  .word-list article {
    align-items: stretch;
    flex-direction: column;
    gap: 10px;
  }

  .word-actions button {
    flex: 1;
  }

  .result-panel {
    top: 12px;
    right: 12px;
    width: calc(100vw - 24px);
    max-height: calc(100vh - 24px);
  }
}

@media (max-width: 540px) {
  .app-shell {
    padding-inline: 12px;
  }

  .app-header {
    flex-wrap: wrap;
    gap: 8px;
  }

  .header-actions {
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .electron-agent-fab {
    bottom: 16px;
    left: 16px;
  }

  .language-status {
    order: 3;
    width: 100%;
    margin: 0;
    padding: 1px 0 2px;
  }

  .settings-grid {
    grid-template-columns: 1fr;
  }

  .account-code-row {
    align-items: stretch;
    flex-direction: column;
  }

  .field:last-child {
    grid-column: auto;
  }

  .result-heading {
    align-items: flex-start;
    flex-direction: column;
    gap: 12px;
  }

  .idle-state,
  .loading-state {
    justify-content: flex-start;
    min-height: 220px;
  }

  .original-text {
    font-size: 17px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation: none;
  }

  .primary-button,
  .secondary-button,
  .agent-entry-button,
  .electron-agent-fab,
  .icon-button,
  .word-actions button,
  .retry-button {
    transition: none;
  }
}
</style>
