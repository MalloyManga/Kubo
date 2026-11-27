<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Capacitor } from '@capacitor/core'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import CaptureOverlay from './components/CaptureOverlay.vue'
import ImageCropOverlay from './components/ImageCropOverlay.vue'
import ResultPanel from './components/ResultPanel.vue'
import KuboCanvas from './components/kubo/KuboCanvas.vue'
import KuboChatDialog from './components/kubo/KuboChatDialog.vue'
import KuboDesktopChat from './components/kubo/KuboDesktopChat.vue'
import KuboDesktopInbox from './components/kubo/KuboDesktopInbox.vue'
import KuboFeedbackMotion from './components/kubo/KuboFeedbackMotion.vue'
import KuboHelpSupportPage from './components/kubo/KuboHelpSupportPage.vue'
import KuboMobileBars from './components/kubo/KuboMobileBars.vue'
import KuboMobileInboxPage from './components/kubo/KuboMobileInboxPage.vue'
import KuboOrb from './components/kubo/KuboOrb.vue'
import KuboPricingPage from './components/kubo/KuboPricingPage.vue'
import KuboProfileSettingsHub, { type SettingsSection } from './components/kubo/KuboProfileSettingsHub.vue'
import KuboTopLeftProfile from './components/kubo/KuboTopLeftProfile.vue'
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
  syncMemoriesFromMarkdown,
  updateAgentMemory as updateAgentMemoryInState
} from './core/agent-store'
import type { AgentState } from './core/agent-types'
import { MemoryAnalysisCache } from './core/cache'
import { DeepSeekProvider } from './core/deepseek-provider'
import { filterAnalysis } from './core/filter'
import { HostedAnalysisProvider } from './core/hosted-analysis-provider'
import {
  createCanvasCard,
  createDefaultCanvasSettings,
  getMatchingCardIds,
  interpretLocalCanvasCommand,
  loadKuboWorkspace,
  resolveEffectiveLayout,
  resolveIsDarkTheme,
  saveKuboWorkspace,
  type CanvasCard,
  type CanvasCardType,
  type CanvasSettings,
  type DesktopChatMode,
  type KuboWorkspaceState
} from './core/kubo-canvas'
import { resolveKuboOrbState, type KuboOrbState } from './core/kubo-lottie'
import { createKuboReplyPlan, type KuboReplyPlan } from './core/kubo-personality'
import {
  deriveUsernameFromEmail,
  loadKuboIdentity,
  nextSequentialUsername,
  pickAvatarTone,
  saveKuboIdentity,
  type KuboIdentity
} from './core/kubo-username'
import { LMStudioProvider } from './core/lm-studio-provider'
import { NativeNotifications } from './core/native-notifications'
import {
  getNotificationPermission,
  isWebPushSupported,
  sendNotification,
  subscribeWebPush,
  unsubscribeWebPush
} from './core/notifications'
import {
  addWordToReview,
  createDefaultProfile,
  markWordKnown,
  parseUserProfile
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
type ProviderChoice = 'lm-studio' | 'deepseek'

const PROFILE_KEY = 'studylens.profile'
const MODEL_KEY = 'studylens.model'
const BASE_URL_KEY = 'studylens.baseUrl'
const API_KEY_KEY = 'studylens.apiKey'
const PROVIDER_KEY = 'studylens.provider'
const LOCAL_MODEL = 'local-model'
const LOCAL_BASE_URL = 'http://127.0.0.1:1234/v1'
const DEEPSEEK_MODEL = 'deepseek-flash'
const DEEPSEEK_BASE_URL = 'https://api.deepseek.com'
const HOSTED_API_URL = '/functions/v1/app'
const AGENT_API_ORIGIN = ''
const PUSH_ENDPOINT_KEY = 'studylens.agent.pushEndpoint.v1'
const ANDROID_PUSH_TOKEN_KEY = 'studylens.agent.androidPushToken.v1'
const REMOTE_SNAPSHOT_KEY = 'studylens.agent.remoteSnapshot.v1'
const REMOTE_SAVE_DEBOUNCE_MS = 800
const AUTO_SCAN_INTERVAL_MS = 15 * 60 * 1000
const AGENT_STATE_EVENT = 'studylens:agent-state'
const VAPID_PUBLIC_KEY = String(import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim()

// Viewport & Theme tracking
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
const viewportHeight = ref(typeof window !== 'undefined' ? window.innerHeight : 800)
const isElectron = computed(() => Boolean(window.kubo || window.studyLens))
const isAndroid = computed(() => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')
const isTouchDevice = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
type DeviceKind = 'desktop' | 'tablet' | 'phone'
const deviceKind = computed<DeviceKind>(() => {
  if (isElectron.value) return 'desktop'
  const shortestSide = Math.min(viewportWidth.value, viewportHeight.value)
  if ((isAndroid.value || isTouchDevice) && shortestSide >= 600) return 'tablet'
  return viewportWidth.value >= 1024 ? 'desktop' : 'phone'
})
const isDesktop = computed(() => deviceKind.value === 'desktop')
const isTablet = computed(() => deviceKind.value === 'tablet')
const canvasGridColumns = computed(() => {
  if (!isTablet.value) return 4
  return viewportWidth.value > viewportHeight.value ? 12 : 6
})
const systemPrefersDark = ref(
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false
)
let colorSchemeQuery: MediaQueryList | null = null
function handleSystemThemeChange(e: MediaQueryListEvent) {
  systemPrefersDark.value = e.matches
}
function applyThemeClass() {
  if (typeof document === 'undefined') return
  const dark = resolveIsDarkTheme(workspace.value.settings.themeMode ?? 'light', systemPrefersDark.value)
  document.documentElement.classList.toggle('dark', dark)
}

// Workspace & Identity state
const workspace = ref<KuboWorkspaceState>(loadKuboWorkspace())
const identity = ref<KuboIdentity>(loadKuboIdentity())
const isHubOpen = ref(false)
const isSupportOpen = ref(false)
const isPricingOpen = ref(false)
const hubInitialSection = ref<SettingsSection>('persona')
const mobilePage = ref<'home' | 'inbox'>('home')
const isEditingCards = ref(false)
const canvasSearchQuery = ref('')
const activeMatchIndex = ref(0)
const canvasRef = ref<InstanceType<typeof KuboCanvas> | null>(null)
const feedbackStatus = ref<'idle' | 'loading' | 'saved'>('idle')
const feedbackLabel = ref('')
let feedbackLoadingTimer: number | undefined
let feedbackTimer: number | undefined
let mobileTouchStart: { x: number; y: number; ignore: boolean; width: number } | null = null
const mobileSwipeActive = ref(false)
const mobileSwipeOffset = ref(0)

const matchedCardIds = computed(() => getMatchingCardIds(workspace.value.cards, canvasSearchQuery.value))
const activeMatchId = computed(() => matchedCardIds.value[activeMatchIndex.value] ?? null)

watch(canvasSearchQuery, () => {
  activeMatchIndex.value = 0
})

watch(matchedCardIds, (ids) => {
  if (ids.length === 0) {
    activeMatchIndex.value = 0
  } else if (activeMatchIndex.value >= ids.length) {
    activeMatchIndex.value = 0
  }
})

const effectiveLayout = computed(() => (
  deviceKind.value === 'desktop'
    ? resolveEffectiveLayout(workspace.value.settings.layoutMode, viewportWidth.value)
    : 'grid'
))

// Preserved Electron / Android / Analysis state
const mode = ref<ViewMode>('idle')
const result = ref<AnalysisResult | null>(null)
const selectionRect = ref<CaptureRect | null>(null)
const androidImage = ref('')
const isCropping = ref(false)
const fromCache = ref(false)
const errorMessage = ref('')
const notice = ref('')
const isStandaloneAgent = computed(() => isElectron.value && window.location.hash === '#agent')
const isAgentOpen = ref(false)
const standaloneAgentContext = ref<AnalysisResult | null>(null)

// Agent state & sync
const agentState = ref<AgentState>(loadAgentState())
const agentSending = ref(false)
let sendRunId = 0
let replyTimer: number | undefined
let replyResolve: (() => void) | undefined
const agentScanning = ref(false)
const agentError = ref('')
const isOffline = ref(typeof navigator !== 'undefined' && !navigator.onLine)
const answeredFlash = ref(false)
let answeredTimer: number | undefined
const agentUnreadCount = computed(() => getUnreadNotificationCount(agentState.value))
const agentTokenStorage = createSessionTokenStorage()
const agentClient = new AgentClient({
  baseUrl: AGENT_API_ORIGIN,
  getToken: () => agentTokenStorage.get(),
  credentials: 'same-origin'
})

// Account state
const pushEnabled = ref(false)
const pushBusy = ref(false)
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
const accountBusy = computed(() => (
  accountCodeSending.value || accountSigningIn.value || accountRestoring.value || accountSyncing.value || accountSigningOut.value
))
const canConfigurePush = computed(() => isAndroid.value || (isWebPushSupported() && Boolean(VAPID_PUBLIC_KEY)))
const notifiedNotificationIds = new Set(agentState.value.notifications.map((item) => item.id))
let applyingRemoteState = false
let lastRemoteSnapshot = ''
let remoteSaveTimer: number | undefined
let remoteSyncQueue: Promise<unknown> = Promise.resolve()

// Provider & Analysis preferences
function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const defaultProvider: ProviderChoice = import.meta.env.DEV && typeof window !== 'undefined' && window.location.hostname === '127.0.0.1'
  ? 'lm-studio'
  : 'deepseek'
const storedProvider = readPreference(PROVIDER_KEY)
const initialProvider: ProviderChoice = storedProvider === 'deepseek' || storedProvider === 'lm-studio'
  ? storedProvider
  : defaultProvider
const provider = ref<ProviderChoice>(isElectron.value ? 'deepseek' : initialProvider)
const modelId = ref(readPreference(MODEL_KEY) || (provider.value === 'deepseek' ? DEEPSEEK_MODEL : LOCAL_MODEL))
const baseUrl = ref(readPreference(BASE_URL_KEY) || (provider.value === 'deepseek' ? DEEPSEEK_BASE_URL : LOCAL_BASE_URL))
let sessionApiKey = ''
try {
  sessionApiKey = sessionStorage.getItem(API_KEY_KEY) ?? ''
} catch {
  sessionApiKey = ''
}
const apiKey = ref(sessionApiKey)
const level = ref<JapaneseLevel>('N5')
const profile = ref<UserProfile>(loadProfile())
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

const reviewCount = computed(() => profile.value.reviewItems.length)

const orbMood = computed<KuboOrbState>(() => resolveKuboOrbState({
  offline: isOffline.value,
  toolCalling: agentScanning.value,
  thinking: agentSending.value || mode.value === 'loading',
  answered: answeredFlash.value,
  alert: agentUnreadCount.value > 0,
  hover: false
}))

function handleOnline() {
  isOffline.value = false
}

function handleOffline() {
  isOffline.value = true
}

function flashAnswered() {
  answeredFlash.value = true
  if (answeredTimer !== undefined) window.clearTimeout(answeredTimer)
  answeredTimer = window.setTimeout(() => {
    answeredFlash.value = false
    answeredTimer = undefined
  }, 1200)
}

function showSavedFeedback(label = '已保存', withLoading = true) {
  if (feedbackLoadingTimer !== undefined) window.clearTimeout(feedbackLoadingTimer)
  if (feedbackTimer !== undefined) window.clearTimeout(feedbackTimer)
  if (withLoading) {
    feedbackStatus.value = 'loading'
    feedbackLabel.value = 'Kubor 正在处理…'
    feedbackLoadingTimer = window.setTimeout(() => {
      feedbackLoadingTimer = undefined
      feedbackStatus.value = 'saved'
      feedbackLabel.value = label
      feedbackTimer = window.setTimeout(() => {
        feedbackStatus.value = 'idle'
      }, 1500)
    }, 650)
    return
  }
  feedbackStatus.value = 'saved'
  feedbackLabel.value = label
  feedbackTimer = window.setTimeout(() => {
    feedbackStatus.value = 'idle'
  }, 1500)
}

function updateCards(cards: CanvasCard[]) {
  workspace.value = { ...workspace.value, cards }
}

function updateCanvasSettings(settings: CanvasSettings) {
  workspace.value = { ...workspace.value, settings }
}

function updateDesktopChatMode(modeValue: DesktopChatMode) {
  workspace.value = {
    ...workspace.value,
    settings: { ...workspace.value.settings, desktopChatMode: modeValue }
  }
}

function resetCanvasView() {
  const defaults = createDefaultCanvasSettings()
  workspace.value = {
    ...workspace.value,
    settings: {
      ...workspace.value.settings,
      zoom: defaults.zoom,
      panX: defaults.panX,
      panY: defaults.panY
    }
  }
  showSavedFeedback('已回到默认视图')
}

function clearCanvas() {
  isEditingCards.value = false
  workspace.value = {
    ...workspace.value,
    cards: []
  }
}

function handleMobileAddCard(payload: { type: CanvasCardType; overrides?: Record<string, unknown> }) {
  canvasRef.value?.addCard(payload.type, payload.overrides as Partial<CanvasCard> | undefined)
}

function updateIdentity(next: KuboIdentity) {
  identity.value = next
}

function updateAgentProfile(payload: { agentName: string; instructions: string }) {
  identity.value = {
    ...identity.value,
    agentName: payload.agentName.trim() || 'Kubor',
    soulMd: payload.instructions
  }
  showSavedFeedback('已更新助手设定')
}

function stepSearchMatch(delta: -1 | 1) {
  const total = matchedCardIds.value.length
  if (total <= 1) return
  activeMatchIndex.value = (activeMatchIndex.value + delta + total) % total
}

function regenerateUsername() {
  let nextName = nextSequentialUsername()
  if (nextName === identity.value.displayName) {
    nextName = nextSequentialUsername()
  }
  identity.value = {
    ...identity.value,
    displayName: nextName,
    avatarTone: pickAvatarTone(nextName)
  }
  showSavedFeedback(`已切换为 ${nextName}`)
}

watch(workspace, (next) => {
  saveKuboWorkspace(next)
}, { deep: true })

watch(identity, (next) => {
  saveKuboIdentity(next)
}, { deep: true })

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
    return
  }
}, { deep: true })

watch(modelId, () => {
  try { localStorage.setItem(MODEL_KEY, modelId.value) } catch { return }
  void cache.clear()
})

watch(baseUrl, () => {
  try { localStorage.setItem(BASE_URL_KEY, baseUrl.value) } catch { return }
  void cache.clear()
})

watch(provider, (value) => {
  try { localStorage.setItem(PROVIDER_KEY, value) } catch { return }
})

watch(apiKey, (value) => {
  try {
    if (value) sessionStorage.setItem(API_KEY_KEY, value)
    else sessionStorage.removeItem(API_KEY_KEY)
  } catch {
    return
  }
  void cache.clear()
})

watch(level, (value) => {
  profile.value = { ...profile.value, level: value }
})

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
  try { localStorage.setItem(REMOTE_SNAPSHOT_KEY, snapshot) } catch { return }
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
  const res = remoteSyncQueue.then(task, task)
  remoteSyncQueue = res.then(() => undefined, () => undefined)
  return res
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

const SESSION_HINT_KEY = 'kubo.auth.sessionHint.v1'

async function restoreSession() {
  if (accountToken.value) {
    try { localStorage.setItem(SESSION_HINT_KEY, '1') } catch { /* noop */ }
    void refreshRemoteState()
    return
  }
  if (!readPreference(SESSION_HINT_KEY)) {
    return
  }
  accountRestoring.value = true
  try {
    const session = await agentClient.refreshSession()
    agentTokenStorage.set(session.token)
    accountToken.value = session.token
    await refreshRemoteState()
  } catch {
    try { localStorage.removeItem(SESSION_HINT_KEY) } catch { /* noop */ }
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
    try { localStorage.setItem(SESSION_HINT_KEY, '1') } catch { /* noop */ }
    accountToken.value = session.token
    accountCode.value = ''
    if (identity.value.displayName === 'Kuber123') {
      const derived = deriveUsernameFromEmail(accountEmail.value.trim())
      identity.value = {
        ...identity.value,
        displayName: derived,
        avatarTone: pickAvatarTone(derived)
      }
    }
    cancelRemoteSave()
    const synced = await refreshRemoteState()
    accountNotice.value = synced ? '登录成功，学习数据已同步。' : '登录成功，本地使用不受影响。'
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
  try {
    await agentClient.logout()
  } catch {
    // ignore remote failure on signout
  } finally {
    try { localStorage.removeItem(SESSION_HINT_KEY) } catch { /* noop */ }
    agentTokenStorage.clear()
    accountToken.value = ''
    accountCode.value = ''
    accountSyncStatus.value = 'idle'
    accountSigningOut.value = false
    accountNotice.value = '已退出登录，本地画布与记忆仍保留。'
  }
}

watch(agentState, () => scheduleRemoteSave(), { deep: true })

function openHubAtSection(section: SettingsSection = 'persona') {
  hubInitialSection.value = section
  isHubOpen.value = true
}

function openPricing() {
  isPricingOpen.value = true
}

function handleMobileOpenHub(section?: 'persona' | 'support') {
  if (section === 'support') {
    isSupportOpen.value = true
    return
  }
  openHubAtSection(section ?? 'persona')
}

function onMobileTouchStart(event: TouchEvent) {
  mobileSwipeActive.value = false
  mobileSwipeOffset.value = 0
  if (isDesktop.value || isEditingCards.value || isAgentOpen.value || isHubOpen.value || isSupportOpen.value) {
    mobileTouchStart = null
    return
  }
  const touch = event.touches[0]
  if (!touch) return
  const target = event.target as HTMLElement | null
  const ignore = Boolean(target?.closest('[data-card-id], button, input, textarea, select'))
  const width = (event.currentTarget as HTMLElement | null)?.clientWidth ?? window.innerWidth
  mobileTouchStart = { x: touch.clientX, y: touch.clientY, ignore, width }
}

function onMobileTouchMove(event: TouchEvent) {
  if (!mobileTouchStart || mobileTouchStart.ignore) return
  const touch = event.touches[0]
  if (!touch) return
  const dx = touch.clientX - mobileTouchStart.x
  const dy = touch.clientY - mobileTouchStart.y
  if (!mobileSwipeActive.value) {
    if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy) * 1.2) return
    mobileSwipeActive.value = true
  }
  event.preventDefault()
  const base = mobilePage.value === 'inbox' ? -mobileTouchStart.width : 0
  const raw = base + dx
  mobileSwipeOffset.value = raw > 0
    ? raw * 0.22
    : raw < -mobileTouchStart.width
      ? -mobileTouchStart.width + (raw + mobileTouchStart.width) * 0.22
      : raw
}

function settleMobileSwipe() {
  if (!mobileTouchStart) return
  const width = mobileTouchStart.width
  if (mobileSwipeActive.value) {
    mobilePage.value = mobileSwipeOffset.value < -width * 0.5 ? 'inbox' : 'home'
  }
  mobileTouchStart = null
  mobileSwipeActive.value = false
  mobileSwipeOffset.value = 0
}

function onMobileTouchEnd() {
  settleMobileSwipe()
}

async function openAgent() {
  agentError.value = ''
  if (isElectron.value) {
    await electronBridge()?.showAgent()
    return
  }
  isAgentOpen.value = true
}

function closeAgent() {
  isAgentOpen.value = false
  agentError.value = ''
  if (isStandaloneAgent.value) void electronBridge()?.hideAgent()
}

function waitForReplyDelay(delayMs: number): Promise<void> {
  return new Promise((resolve) => {
    replyResolve = resolve
    replyTimer = window.setTimeout(() => {
      replyTimer = undefined
      replyResolve = undefined
      resolve()
    }, delayMs)
  })
}

function stopAgentMessage() {
  if (!agentSending.value) return
  sendRunId += 1
  if (replyTimer !== undefined) window.clearTimeout(replyTimer)
  replyTimer = undefined
  replyResolve?.()
  replyResolve = undefined
  agentSending.value = false
}

async function playReplyPlan(plan: KuboReplyPlan, runId: number): Promise<boolean> {
  for (const message of plan.messages) {
    if (message.delayMs > 0) await waitForReplyDelay(message.delayMs)
    if (runId !== sendRunId) return false
    commitAgentState(appendAgentMessage(loadAgentState(), 'agent', message.content))
  }
  return true
}

async function sendAgentMessage(message: string) {
  const content = message.trim()
  if (!content || agentSending.value) return
  const runId = ++sendRunId
  agentSending.value = true
  agentError.value = ''

  try {
    commitAgentState(appendAgentMessage(loadAgentState(), 'user', content))

    const localAction = interpretLocalCanvasCommand(content, workspace.value.cards)
    let primaryReply: string
    if (localAction.handledLocally && localAction.reply) {
      workspace.value = {
        ...workspace.value,
        cards: localAction.cards,
        settings: { ...workspace.value.settings, onboardingDismissed: true }
      }
      primaryReply = localAction.reply
      showSavedFeedback('画布已更新')
    } else {
      const preview = content.length > 60 ? `${content.slice(0, 60)}…` : content
      primaryReply = `本地演示：我收到「${preview}」。当前对话尚未连接 Agent API。`
    }

    const plan = createKuboReplyPlan({
      personality: workspace.value.settings.personality,
      primaryReply,
      cardCount: workspace.value.cards.length
    })
    const completed = await playReplyPlan(plan, runId)
    if (completed && runId === sendRunId) flashAnswered()
  } finally {
    if (runId === sendRunId) agentSending.value = false
  }
}

function handleCardAskKubo(prompt: string) {
  isAgentOpen.value = true
  void sendAgentMessage(prompt)
}

function handleFollowLink(payload: { url: string; title: string }) {
  addAgentSource({ url: payload.url, keywords: [] })
  workspace.value = {
    ...workspace.value,
    cards: workspace.value.cards.map((card) => (
      card.type === 'material' && card.material?.url === payload.url
        ? { ...card, material: { ...card.material, monitoringActive: true } }
        : card
    ))
  }
  showSavedFeedback(`已持续关注 ${payload.title}`)
}

function addManualMemory(content: string) {
  const trimmed = content.trim()
  if (!trimmed) return
  const current = loadAgentState()
  commitAgentState({
    ...current,
    memories: [
      {
        id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`,
        content: trimmed,
        source: 'user',
        confirmed: true,
        createdAt: new Date().toISOString()
      },
      ...current.memories
    ]
  })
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
  commitAgentState(removeAgentSourceFromState(loadAgentState(), id))
}

function needsAutomaticScan() {
  const enabledSources = agentState.value.sources.filter((s) => s.enabled)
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
    if (response.result.notification) {
      const updateCard = createCanvasCard('agent-update', {
        title: response.result.notification.title,
        agentBody: response.result.notification.body
      })
      updateCards([...workspace.value.cards, updateCard])
    }
  } catch (error) {
    if (!automatic) agentError.value = error instanceof Error ? error.message : '来源检查失败，请稍后重试。'
  } finally {
    agentScanning.value = false
  }
}

function updateAgentMemory(payload: { id: string; content: string }) {
  commitAgentState(updateAgentMemoryInState(loadAgentState(), payload.id, payload.content))
}

function deleteAgentMemory(id: string) {
  commitAgentState(deleteAgentMemoryFromState(loadAgentState(), id))
}

function saveMemoryMarkdown(markdown: string) {
  commitAgentState(syncMemoriesFromMarkdown(loadAgentState(), markdown))
}

function markAgentNotificationRead(id: string) {
  commitAgentState(markAgentNotificationReadInState(loadAgentState(), id))
}

function markAllAgentNotificationsRead() {
  const current = loadAgentState()
  if (!current.notifications.some((n) => !n.read)) return
  commitAgentState({
    ...current,
    notifications: current.notifications.map((n) => ({ ...n, read: true }))
  })
  showSavedFeedback('已全部标为已读')
}

// Push notifications
function savePushPreference(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    return
  }
}

async function togglePushNotifications() {
  if (pushBusy.value || !canConfigurePush.value || !agentTokenStorage.get()) return
  pushBusy.value = true
  try {
    if (pushEnabled.value) {
      if (isAndroid.value) {
        const token = readPreference(ANDROID_PUSH_TOKEN_KEY)
        if (token) await agentClient.removeAndroidToken(token)
        savePushPreference(ANDROID_PUSH_TOKEN_KEY, null)
      } else {
        const endpoint = readPreference(PUSH_ENDPOINT_KEY)
        if (endpoint) await agentClient.removeWebPushSubscription(endpoint)
        await unsubscribeWebPush()
        savePushPreference(PUSH_ENDPOINT_KEY, null)
      }
      pushEnabled.value = false
    } else if (isAndroid.value) {
      const permission = await NativeNotifications.requestPermission()
      if (!permission.granted) return
      const res = await NativeNotifications.getToken()
      if (!res.supported || !res.token) return
      await agentClient.registerAndroidToken(res.token)
      savePushPreference(ANDROID_PUSH_TOKEN_KEY, res.token)
      pushEnabled.value = true
    } else {
      const subscription = await subscribeWebPush(VAPID_PUBLIC_KEY)
      if (!subscription) return
      const json = subscription.toJSON()
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        await unsubscribeWebPush()
        return
      }
      await agentClient.registerWebPushSubscription({
        endpoint: json.endpoint,
        expirationTime: json.expirationTime ?? null,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth }
      })
      savePushPreference(PUSH_ENDPOINT_KEY, json.endpoint)
      pushEnabled.value = true
    }
  } finally {
    pushBusy.value = false
  }
}

async function syncPushRegistration() {
  pushEnabled.value = Boolean(readPreference(isAndroid.value ? ANDROID_PUSH_TOKEN_KEY : PUSH_ENDPOINT_KEY))
  if (!isAndroid.value || !agentTokenStorage.get()) return
  if (!(await NativeNotifications.areEnabled())) {
    pushEnabled.value = false
    return
  }
  try {
    const res = await NativeNotifications.getToken()
    if (res.supported && res.token) {
      await agentClient.registerAndroidToken(res.token)
      savePushPreference(ANDROID_PUSH_TOKEN_KEY, res.token)
      pushEnabled.value = true
    }
  } catch {
    pushEnabled.value = false
  }
}

async function deliverAgentNotification(notification: AgentState['notifications'][number]) {
  try {
    if (isAndroid.value) {
      if (!(await NativeNotifications.areEnabled())) await NativeNotifications.requestPermission()
      await NativeNotifications.show(notification.title, notification.body)
    } else if (getNotificationPermission() === 'granted') {
      await sendNotification(notification.title, notification.body)
    }
  } catch {
    return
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

// Preserved Electron/Android capture & analysis handlers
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
      errorMessage.value = '无法启动屏幕截取。'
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
  } catch {
    return
  }
}

async function handleCapture(rect: CaptureRect) {
  if (!window.studyLens) {
    mode.value = 'idle'
    return
  }
  selectionRect.value = rect
  mode.value = 'loading'
  try {
    await analyzeImage(await window.studyLens.captureScreen(rect))
  } catch {
    mode.value = 'error'
    errorMessage.value = '屏幕截取失败。'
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
  feedbackStatus.value = 'loading'
  feedbackLabel.value = 'Kubor 正在理解图片…'
  try {
    const outcome = await service.value.analyze(image, profile.value)
    result.value = outcome.result
    fromCache.value = outcome.fromCache
    mode.value = 'result'
    if (!isElectron.value) {
      const card = createCanvasCard('material', {
        title: `${outcome.result.sourceLanguage}材料`,
        material: {
          kind: 'image',
          imageDataUrl: image.dataUrl,
          summary: `${outcome.result.summary}\n${outcome.result.translation}`
        }
      })
      updateCards([...workspace.value.cards, card])
      mode.value = 'idle'
      showSavedFeedback('已解析并加入画布')
    } else {
      feedbackStatus.value = 'idle'
    }
  } catch (error) {
    feedbackStatus.value = 'idle'
    errorMessage.value = error instanceof Error ? error.message : '分析失败。'
    mode.value = 'error'
  }
}

function handleCancel() {
  mode.value = 'idle'
  if (window.studyLens) void window.studyLens.hideCapture()
}

function markKnown(word: WordAnalysis) {
  profile.value = markWordKnown(profile.value, word)
  if (result.value) result.value = filterAnalysis(result.value, profile.value)
}

function addReview(word: WordAnalysis) {
  if (!result.value) return
  profile.value = addWordToReview(profile.value, word, result.value.originalText)
}

function closeResult() {
  isAgentOpen.value = false
  result.value = null
  selectionRect.value = null
  mode.value = 'idle'
  if (window.studyLens) void window.studyLens.hideCapture()
}

function syncAgentState(event: Event) {
  if (event instanceof CustomEvent) return
  if (!(event instanceof StorageEvent) || event.key !== AGENT_STORAGE_KEY) return
  const next = loadAgentState()
  const snapshot = serializeAgentState(next)
  const fromRemote = readPreference(REMOTE_SNAPSHOT_KEY) === snapshot
  void replaceAgentState(next, fromRemote)
}

function handleResize() {
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
}

function handleWindowFocus() {
  if (accountToken.value) void refreshRemoteState()
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void scanAgentSources(true)
    void syncPushRegistration()
  }
}

let unsubscribeCapture: (() => void) | undefined
let unsubscribeAgentContext: (() => void) | undefined

onMounted(() => {
  applyThemeClass()
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)')
    colorSchemeQuery.addEventListener?.('change', handleSystemThemeChange)
  }
  document.body.classList.toggle('is-electron', isElectron.value && !isStandaloneAgent.value)
  unsubscribeCapture = window.studyLens?.onCaptureTriggered(() => void startCapture())
  if (isStandaloneAgent.value) {
    unsubscribeAgentContext = electronBridge()?.onAgentContext((context) => {
      standaloneAgentContext.value = context
    })
    void electronBridge()?.getAgentContext().then((context) => {
      standaloneAgentContext.value = context
    }).catch(() => undefined)
  } else {
    void electronBridge()?.setAgentContext(result.value)
  }
  window.addEventListener('resize', handleResize)
  window.addEventListener('storage', syncAgentState)
  window.addEventListener(AGENT_STATE_EVENT, syncAgentState)
  window.addEventListener('focus', handleWindowFocus)
  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  void syncPushRegistration()
  void scanAgentSources(true)
  void restoreSession()
})

watch(() => [workspace.value.settings.themeMode, systemPrefersDark.value], () => {
  applyThemeClass()
}, { immediate: true })

watch(result, (value) => {
  if (!isStandaloneAgent.value) void electronBridge()?.setAgentContext(value)
}, { deep: true })

onBeforeUnmount(() => {
  cancelRemoteSave()
  if (feedbackLoadingTimer !== undefined) window.clearTimeout(feedbackLoadingTimer)
  if (feedbackTimer !== undefined) window.clearTimeout(feedbackTimer)
  if (answeredTimer !== undefined) window.clearTimeout(answeredTimer)
  colorSchemeQuery?.removeEventListener?.('change', handleSystemThemeChange)
  unsubscribeCapture?.()
  unsubscribeAgentContext?.()
  window.removeEventListener('resize', handleResize)
  window.removeEventListener('storage', syncAgentState)
  window.removeEventListener(AGENT_STATE_EVENT, syncAgentState)
  window.removeEventListener('focus', handleWindowFocus)
  window.removeEventListener('online', handleOnline)
  window.removeEventListener('offline', handleOffline)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<template>
  <!-- Electron Standalone Agent Window -->
  <main v-if="isStandaloneAgent" class="min-h-dvh bg-[#f5f5f2] dark:bg-[#111214]">
    <KuboChatDialog
      :open="true"
      :standalone="true"
      :state="agentState"
      :card-count="workspace.cards.length"
      :sending="agentSending"
      :error="agentError"
      :orb-mood="orbMood"
      :agent-name="identity.agentName"
      :agent-avatar-url="identity.agentAvatarUrl"
      :user-name="identity.userName"
      :user-avatar-url="identity.userAvatarUrl"
      :avatar-tone="identity.avatarTone"
      :instructions="identity.soulMd"
      @close="closeAgent"
      @send="sendAgentMessage"
      @stop="stopAgentMessage"
      @mark-notification-read="markAgentNotificationRead"
      @update:agent-profile="updateAgentProfile"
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

    <!-- Main Kubo Canvas Shell -->
    <main v-if="!isElectron" class="relative flex min-h-dvh w-full bg-[#f5f5f2] text-zinc-900 overflow-hidden dark:bg-[#111214] dark:text-zinc-100">
      <!-- Desktop Top-Left Profile Entry + Compact Inbox -->
      <div v-if="isDesktop" class="hidden lg:flex fixed top-5 left-6 z-30 items-center gap-2.5">
        <KuboTopLeftProfile
          :display-name="identity.displayName"
          :user-name="identity.userName"
          :avatar-tone="identity.avatarTone"
          :user-avatar-url="identity.userAvatarUrl"
          :is-authenticated="isAuthenticated"
          @open-settings="openHubAtSection('persona')"
          @open-pricing="openPricing"
          @open-support="isSupportOpen = true"
        />
        <KuboDesktopInbox
          :notifications="agentState.notifications"
          :unread-count="agentUnreadCount"
          @mark-read="markAgentNotificationRead"
          @mark-all-read="markAllAgentNotificationsRead"
        />
      </div>

      <!-- Mobile & Tablet Liquid Glass Top + Bottom Bars -->
      <KuboMobileBars
        v-if="!isDesktop"
        :display-name="identity.displayName"
        :user-name="identity.userName"
        :agent-name="identity.agentName"
        :avatar-tone="identity.avatarTone"
        :user-avatar-url="identity.userAvatarUrl"
        :is-authenticated="isAuthenticated"
        :orb-mood="orbMood"
        :unread-count="agentUnreadCount"
        :search-query="canvasSearchQuery"
        :match-count="matchedCardIds.length"
        :active-match-index="activeMatchIndex"
        :is-editing="isEditingCards"
        :swap-actions="workspace.settings.swapMobileActions"
        :active-page="mobilePage"
        :can-screen-capture="isAndroid"
        @open-hub="handleMobileOpenHub"
        @open-pricing="openPricing"
        @open-chat="openAgent"
        @update:search-query="canvasSearchQuery = $event"
        @step-match="stepSearchMatch"
        @update:is-editing="isEditingCards = $event"
        @update:active-page="mobilePage = $event"
        @add-card="handleMobileAddCard"
        @add-link="canvasRef?.triggerLinkInput()"
        @add-image="canvasRef?.triggerImagePicker()"
        @trigger-capture="startCapture"
      />

      <!-- Infinite Canvas / Swipeable Mobile Home ↔ Inbox Pages -->
      <div
        v-if="isDesktop"
        class="min-w-0 flex-1"
      >
        <KuboCanvas
          ref="canvasRef"
          :cards="workspace.cards"
          :settings="workspace.settings"
          :layout="effectiveLayout"
          :grid-columns="canvasGridColumns"
          :can-screen-capture="isAndroid"
          :is-editing="isEditingCards"
          :search-query="canvasSearchQuery"
          :active-match-id="activeMatchId"
          :show-bottom-add-button="true"
          @update:cards="updateCards"
          @update:settings="updateCanvasSettings"
          @update:is-editing="isEditingCards = $event"
          @clear-search="canvasSearchQuery = ''"
          @ask-kubo="handleCardAskKubo"
          @follow-link="handleFollowLink"
          @trigger-capture="startCapture"
          @saved-feedback="showSavedFeedback"
        />
      </div>

      <div
        v-else
        class="min-w-0 flex-1 overflow-hidden"
        @touchstart.passive="onMobileTouchStart"
        @touchmove="onMobileTouchMove"
        @touchend.passive="onMobileTouchEnd"
        @touchcancel.passive="settleMobileSwipe"
      >
        <div
          data-testid="mobile-swipe-track"
          class="flex h-full w-[200%] ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="mobileSwipeActive ? 'transition-none' : 'transition-transform duration-300'"
          :style="{ transform: mobileSwipeActive ? `translate3d(calc(-50% + ${mobileSwipeOffset}px), 0, 0)` : mobilePage === 'inbox' ? 'translateX(-50%)' : 'translateX(0%)' }"
        >
          <div class="w-1/2 shrink-0 min-w-0">
            <KuboCanvas
              ref="canvasRef"
              :cards="workspace.cards"
              :settings="workspace.settings"
              :layout="effectiveLayout"
              :grid-columns="canvasGridColumns"
              :can-screen-capture="isAndroid"
              :is-editing="isEditingCards"
              :search-query="canvasSearchQuery"
              :active-match-id="activeMatchId"
              :show-bottom-add-button="false"
              @update:cards="updateCards"
              @update:settings="updateCanvasSettings"
              @update:is-editing="isEditingCards = $event"
              @clear-search="canvasSearchQuery = ''"
              @ask-kubo="handleCardAskKubo"
              @follow-link="handleFollowLink"
              @trigger-capture="startCapture"
              @saved-feedback="showSavedFeedback"
            />
          </div>
          <div class="w-1/2 shrink-0 min-w-0">
            <KuboMobileInboxPage
              :notifications="agentState.notifications"
              @mark-read="markAgentNotificationRead"
              @mark-all-read="markAllAgentNotificationsRead"
            />
          </div>
        </div>
      </div>

      <!-- Desktop Notion AI Panel (Sidebar docked right / Floating / Full screen, Single Continuous Thread) -->
      <KuboDesktopChat
        v-if="isDesktop"
        :open="isAgentOpen"
        :mode="workspace.settings.desktopChatMode"
        :state="agentState"
        :card-count="workspace.cards.length"
        :sending="agentSending"
        :error="agentError"
        :orb-mood="orbMood"
        :agent-name="identity.agentName"
        :agent-avatar-url="identity.agentAvatarUrl"
        :user-name="identity.userName"
        :user-avatar-url="identity.userAvatarUrl"
        :avatar-tone="identity.avatarTone"
        @close="closeAgent"
        @update:mode="updateDesktopChatMode"
        @send="sendAgentMessage"
        @stop="stopAgentMessage"
        @mark-notification-read="markAgentNotificationRead"
      />

      <!-- Desktop Bottom-Right Circular Kubor Mascot Orb (hidden when desktop chat panel is open) -->
      <div
        v-if="isDesktop && !isAgentOpen"
        class="fixed right-6 bottom-6 z-30"
      >
        <KuboOrb
          :mood="orbMood"
          :unread-count="agentUnreadCount"
          :open="isAgentOpen"
          @click="openAgent"
        />
      </div>

      <!-- Custom Rounded-Cube Loading / Save Feedback -->
      <KuboFeedbackMotion :status="feedbackStatus" :label="feedbackLabel" />

      <!-- Mobile / Tablet Fullscreen Kubor Chat View -->
      <KuboChatDialog
        v-if="!isDesktop"
        :open="isAgentOpen"
        :state="agentState"
        :card-count="workspace.cards.length"
        :sending="agentSending"
        :error="agentError"
        :orb-mood="orbMood"
        :agent-name="identity.agentName"
        :agent-avatar-url="identity.agentAvatarUrl"
        :user-name="identity.userName"
        :user-avatar-url="identity.userAvatarUrl"
        :avatar-tone="identity.avatarTone"
        :instructions="identity.soulMd"
        @close="closeAgent"
        @send="sendAgentMessage"
        @stop="stopAgentMessage"
        @mark-notification-read="markAgentNotificationRead"
        @update:agent-profile="updateAgentProfile"
      />

      <!-- Profile-First Light Mode Settings Page -->
      <KuboProfileSettingsHub
        :open="isHubOpen"
        :initial-section="hubInitialSection"
        :identity="identity"
        :canvas-settings="workspace.settings"
        :card-count="workspace.cards.length"
        :agent-state="agentState"
        :orb-mood="orbMood"
        :level="level"
        :can-configure-push="canConfigurePush"
        :push-enabled="pushEnabled"
        :push-busy="pushBusy"
        :is-authenticated="isAuthenticated"
        :account-email="accountEmail"
        :account-code="accountCode"
        :account-busy="accountBusy"
        :account-code-sending="accountCodeSending"
        :account-signing-in="accountSigningIn"
        :account-restoring="accountRestoring"
        :account-syncing="accountSyncing"
        :account-signing-out="accountSigningOut"
        :account-sync-status="accountSyncStatus"
        :account-error="accountError"
        :account-notice="accountNotice"
        :provider="provider"
        :model-id="modelId"
        :base-url="baseUrl"
        :api-key="apiKey"
        :scanning="agentScanning"
        @close="isHubOpen = false"
        @update:identity="updateIdentity"
        @regenerate-username="regenerateUsername"
        @update:canvas-settings="updateCanvasSettings"
        @reset-view="resetCanvasView"
        @clear-canvas="clearCanvas"
        @update:level="level = $event"
        @toggle-push="togglePushNotifications"
        @update:account-email="accountEmail = $event"
        @update:account-code="accountCode = $event"
        @send-code="sendAccountCode"
        @sign-in="signInWithCode"
        @sign-out="signOut"
        @sync-now="refreshRemoteState"
        @add-memory="addManualMemory"
        @update-memory="updateAgentMemory"
        @delete-memory="deleteAgentMemory"
        @add-source="addAgentSource"
        @remove-source="removeAgentSource"
        @scan-sources="scanAgentSources()"
        @update:provider="provider = $event"
        @update:model-id="modelId = $event"
        @update:base-url="baseUrl = $event"
        @update:api-key="apiKey = $event"
        @save-memory-md="saveMemoryMarkdown"
        @saved-feedback="showSavedFeedback"
      />

      <KuboPricingPage
        :open="isPricingOpen"
        @close="isPricingOpen = false"
      />

      <!-- Dedicated Help & Support Page -->
      <KuboHelpSupportPage
        :open="isSupportOpen"
        :user-id="identity.userId"
        :space-id="identity.spaceId"
        @close="isSupportOpen = false"
      />
    </main>

    <!-- Electron Floating Result Overlay (Preserved) -->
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

    <div
      v-if="isElectron && mode === 'result'"
      class="fixed bottom-6 right-6 z-50"
    >
      <KuboOrb
        :mood="orbMood"
        :unread-count="agentUnreadCount"
        @click="openAgent"
      />
    </div>
  </template>
</template>
