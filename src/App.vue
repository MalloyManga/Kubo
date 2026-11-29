<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppLanguage } from './composables/use-app-language'
import { useAccountController } from './composables/use-account-controller'
import { useCaptureController } from './composables/use-capture-controller'
import { Capacitor } from '@capacitor/core'
import CaptureOverlay from './components/CaptureOverlay.vue'
import ImageCropOverlay from './components/ImageCropOverlay.vue'
import ResultPanel from './components/ResultPanel.vue'
import KuboAuthGate from './components/kubo/KuboAuthGate.vue'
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
import KuboSnakeEasterEgg from './components/kubo/KuboSnakeEasterEgg.vue'
import KuboTopLeftProfile from './components/kubo/KuboTopLeftProfile.vue'
import KuboWindowsSearch from './components/kubo/KuboWindowsSearch.vue'
import KuboWindowControls from './components/kubo/KuboWindowControls.vue'
import { getKuboWorkspaceCardIds } from './core/kubo-workspace'
import { loadKuboLocalSession, type KuboLocalSession } from './core/kubo-demo-auth'
import { AnalysisService } from './core/analysis-service'
import { AgentClient } from './core/agent-client'
import { createSessionTokenStorage } from './core/auth-client'
import {
  addAgentSource as addAgentSourceToState,
  appendAgentMessage,
  deleteAgentMemory as deleteAgentMemoryFromState,
  getUnreadNotificationCount,
  loadAgentState,
  markAgentNotificationRead as markAgentNotificationReadInState,
  mergeAgentReply,
  removeAgentSource as removeAgentSourceFromState,
  syncMemoriesFromMarkdown,
  saveAgentState,
  updateAgentMemory as updateAgentMemoryInState
} from './core/agent-store'
import type { AgentState } from './core/agent-types'
import { MemoryAnalysisCache } from './core/cache'
import { DeepSeekProvider } from './core/deepseek-provider'
import { HostedAnalysisProvider } from './core/hosted-analysis-provider'
import {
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
  type LocalCanvasActionResult,
  type KuboWorkspaceRegion,
  type KuboWorkspaceState
} from './core/kubo-canvas'
import { getCardSizePreset, getGitHubWidgetVariant } from './core/kubo-card-presets'
import { resolveCardSizePresetId } from './core/kubo-canvas-types'
import { resolveKuboOrbState, type KuboOrbState } from './core/kubo-lottie'
import {
  focusKuboAgentPreset,
  getActiveKuboAgentPreset,
  getKuboAgentPresetDefinition,
  loadKuboAgentPresets,
  mapKuboAgentPresetToIdentity,
  saveKuboAgentPresets,
  updateKuboAgentPreset,
  type KuboAgentPresetId,
  type KuboAgentPresetsState
} from './core/kubo-agent-presets'
import { createKuboReplyPlan, type KuboReplyPlan } from './core/kubo-personality'
import {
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
import { createDefaultProfile, parseUserProfile } from './core/profile'
import type {
  AnalysisResult,
  JapaneseLevel,
  UserProfile,
} from './core/types'

type ProviderChoice = 'lm-studio' | 'deepseek'
const { t } = useI18n()

const PROFILE_KEY = 'studylens.profile'
const MODEL_KEY = 'studylens.model'
const BASE_URL_KEY = 'studylens.baseUrl'
const API_KEY_KEY = 'studylens.apiKey'
const PROVIDER_KEY = 'studylens.provider'
const LOCAL_MODEL = 'qwen/qwen3-vl-8b'
const LOCAL_BASE_URL = 'http://127.0.0.1:1234/v1'
const DEEPSEEK_MODEL = 'deepseek-flash'
const DEEPSEEK_BASE_URL = 'https://api.deepseek.com'
const LOCAL_FUNCTION_URL = 'http://127.0.0.1:8000/functions/v1/app'
const HOSTED_API_URL = import.meta.env.DEV ? LOCAL_FUNCTION_URL : '/functions/v1/app'
const AGENT_API_ORIGIN = import.meta.env.DEV ? 'http://127.0.0.1:8000' : ''
const PUSH_ENDPOINT_KEY = 'studylens.agent.pushEndpoint.v1'
const ANDROID_PUSH_TOKEN_KEY = 'studylens.agent.androidPushToken.v1'
const AUTO_SCAN_INTERVAL_MS = 15 * 60 * 1000
const AGENT_STATE_EVENT = 'studylens:agent-state'
const VAPID_PUBLIC_KEY = String(import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim()

// Viewport & Theme tracking
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
const viewportHeight = ref(typeof window !== 'undefined' ? window.innerHeight : 800)
const isElectron = computed(() => Boolean(window.kubo || window.studyLens))
const isAndroid = computed(() => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')
const isWindowsElectron = computed(() => (
  isElectron.value && (window.kubo?.os ?? window.studyLens?.os) === 'win32'
))
const showWorkspaceToggle = computed(() => (
  !isAndroid.value && (!isElectron.value || isWindowsElectron.value)
))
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
function handleAuthenticated(session: KuboLocalSession) {
  authLeaving.value = true
  if (authLeaveTimer !== undefined) window.clearTimeout(authLeaveTimer)
  authLeaveTimer = window.setTimeout(() => {
    authLeaveTimer = undefined
    localSession.value = session
  }, 320)
}

function applyThemeClass() {
  if (typeof document === 'undefined') return
  const dark = resolveIsDarkTheme(workspace.value.settings.themeMode ?? 'light', systemPrefersDark.value)
  document.documentElement.classList.toggle('dark', dark)
}

// Workspace & Identity state
const workspace = ref<KuboWorkspaceState>(loadKuboWorkspace())
const localSession = ref<KuboLocalSession | null>(loadKuboLocalSession())
const authLeaving = ref(false)
let authLeaveTimer: number | undefined
const sharedIdentity = ref<KuboIdentity>(loadKuboIdentity())
const agentPresets = ref<KuboAgentPresetsState>(loadKuboAgentPresets(
  sharedIdentity.value,
  workspace.value.settings.personality
))
workspace.value = {
  ...workspace.value,
  settings: {
    ...workspace.value.settings,
    personality: getActiveKuboAgentPreset(agentPresets.value).personality
  }
}
const identity = computed<KuboIdentity>({
  get: () => mapKuboAgentPresetToIdentity(
    sharedIdentity.value,
    getActiveKuboAgentPreset(agentPresets.value)
  ),
  set: (next) => {
    sharedIdentity.value = {
      ...sharedIdentity.value,
      displayName: next.displayName,
      userName: next.userName,
      userAvatarUrl: next.userAvatarUrl,
      avatarTone: next.avatarTone,
      userId: next.userId,
      spaceId: next.spaceId
    }
    agentPresets.value = updateKuboAgentPreset(agentPresets.value, agentPresets.value.activePresetId, {
      agentName: next.agentName,
      agentEmoji: next.agentEmoji,
      agentAvatarUrl: next.agentAvatarUrl,
      avatarMode: next.agentAvatarUrl ? 'image' : 'orb',
      identityMd: next.identityMd,
      soulMd: next.soulMd,
      identityUpdatedAt: next.identityUpdatedAt,
      soulUpdatedAt: next.soulUpdatedAt
    })
  }
})
const customAgentAvatarUrl = computed(() => {
  const avatarUrl = getActiveKuboAgentPreset(agentPresets.value).agentAvatarUrl ?? ''
  return avatarUrl.startsWith('data:image/') ? avatarUrl : ''
})
const chatAgentAvatarUrl = computed(() => (
  customAgentAvatarUrl.value || getKuboAgentPresetDefinition('kubor').avatarUrl
))
const { languagePreference } = useAppLanguage(computed({
  get: () => workspace.value.settings,
  set: (settings) => { workspace.value = { ...workspace.value, settings } }
}))
const isHubOpen = ref(false)
const isSupportOpen = ref(false)
const isPricingOpen = ref(false)
const hubInitialSection = ref<SettingsSection>('persona')
const mobilePage = ref<'home' | 'inbox'>('home')
const isEditingCards = ref(false)
const canvasDirty = ref(false)
const operatePaletteCloseSignal = ref(0)
const resizeDockOpen = ref(false)
function handleCardOperation() {
  operatePaletteCloseSignal.value += 1
}
function setResizeDockOpen(open: boolean) {
  resizeDockOpen.value = open
}
watch(isEditingCards, (editing, previous) => {
  if (editing !== previous) canvasDirty.value = false
})
const canvasSearchQuery = ref('')
const activeMatchIndex = ref(0)
const readingCardIds = ref<ReadonlySet<string>>(new Set())
const canvasRef = ref<InstanceType<typeof KuboCanvas> | null>(null)
const isCanvasPanning = ref(false)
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
  credentials: import.meta.env.DEV ? 'include' : 'same-origin',
  timeoutMs: import.meta.env.DEV ? 90_000 : undefined
})
const account = useAccountController(
  agentState,
  agentClient,
  agentTokenStorage,
  identity,
  t,
  import.meta.env.DEV || import.meta.env.VITE_DEMO_AUTH === 'true',
  import.meta.env.VITE_DEMO_AUTH !== 'true'
)
const {
  accountBusy, accountCode, accountCodeSending, accountEmail, accountError, accountNotice,
  accountRestoring, accountSigningIn, accountSigningOut, accountSyncStatus, accountSyncing,
  cancelRemoteSave, handleWindowFocus, isAuthenticated, refreshRemoteState,
  restoreSession, sendAccountCode, signInWithCode, signOut, syncAgentState
} = account
const pushEnabled = ref(false)
const pushBusy = ref(false)
const canConfigurePush = computed(() => isAndroid.value || (isWebPushSupported() && Boolean(VAPID_PUBLIC_KEY)))
const notifiedNotificationIds = new Set(agentState.value.notifications.map((item) => item.id))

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
const useLocalBackend = import.meta.env.DEV && typeof window !== 'undefined' && window.location.hostname === '127.0.0.1'
const provider = ref<ProviderChoice>(useLocalBackend ? 'lm-studio' : initialProvider)
const storedModel = readPreference(MODEL_KEY)
const modelId = ref(storedModel && storedModel !== 'local-model'
  ? storedModel
  : provider.value === 'deepseek' ? DEEPSEEK_MODEL : LOCAL_MODEL)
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
const isAgentOpen = ref(false)
const isStandaloneAgent = computed(() => isElectron.value && window.location.hash === '#agent')
const standaloneAgentContext = ref<AnalysisResult | null>(null)

const service = computed(() => new AnalysisService(
  provider.value === 'deepseek'
    ? apiKey.value.trim()
      ? new DeepSeekProvider({
          baseUrl: baseUrl.value.trim() || DEEPSEEK_BASE_URL,
          model: modelId.value.trim() || DEEPSEEK_MODEL,
          apiKey: apiKey.value.trim()
        })
      : new HostedAnalysisProvider({ baseUrl: HOSTED_API_URL, timeoutMs: import.meta.env.DEV ? 90_000 : undefined })
    : new LMStudioProvider({
        baseUrl: baseUrl.value.trim() || LOCAL_BASE_URL,
        model: modelId.value.trim() || LOCAL_MODEL
      }),
  cache
))

const capture = useCaptureController(
  service,
  profile,
  workspace,
  isElectron,
  isAndroid,
  updateCards,
  showSavedFeedback,
  () => { feedbackStatus.value = 'idle' },
  closeAgent,
  t
)
const {
  addReview, androidImage, cancelAndroidCrop, closeResult, fromCache,
  handleAndroidCrop, handleCancel, handleCapture, isCropping, markKnown, mode, result,
  selectionRect, startCapture
} = capture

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

function showSavedFeedback(label = t('common.saved'), withLoading = true) {
  if (feedbackLoadingTimer !== undefined) window.clearTimeout(feedbackLoadingTimer)
  if (feedbackTimer !== undefined) window.clearTimeout(feedbackTimer)
  if (withLoading) {
    feedbackStatus.value = 'loading'
    feedbackLabel.value = t('feedback.processing')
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
  if (isEditingCards.value) canvasDirty.value = true
  workspace.value = { ...workspace.value, cards }
}

function updateKuboWorkspaceRegion(region: KuboWorkspaceRegion | null) {
  if (isEditingCards.value) canvasDirty.value = true
  workspace.value = { ...workspace.value, kuborWorkspace: region }
}

function updateCanvasSettings(settings: CanvasSettings) {
  agentPresets.value = updateKuboAgentPreset(agentPresets.value, agentPresets.value.activePresetId, {
    personality: settings.personality
  })
  workspace.value = {
    ...workspace.value,
    settings: {
      ...settings,
      personality: getActiveKuboAgentPreset(agentPresets.value).personality
    }
  }
}

function focusAgentPreset(id: KuboAgentPresetId) {
  agentPresets.value = focusKuboAgentPreset(agentPresets.value, id)
}

function openAgentPricing() {
  isHubOpen.value = false
  isPricingOpen.value = true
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
  showSavedFeedback(t('canvas.resetView'))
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

function connectGitHub() {
  window.location.assign(`${AGENT_API_ORIGIN}/functions/v1/app/github/oauth/start`)
}

async function refreshGitHub() {
  try {
    const data = await agentClient.refreshGitHub()
    workspace.value = {
      ...workspace.value,
      cards: workspace.value.cards.map((card) => card.type === 'github' ? { ...card, ...data } : card)
    }
  } catch (error) {
    agentError.value = error instanceof Error ? error.message : t('errors.agentUnavailable')
  }
}

function updateIdentity(next: KuboIdentity) {
  identity.value = next
}

function updateAgentProfile(payload: { agentName: string; instructions: string }) {
  identity.value = {
    ...identity.value,
    agentName: payload.agentName.trim() || getActiveKuboAgentPreset(agentPresets.value).agentName,
    soulMd: payload.instructions
  }
  showSavedFeedback(t('settings.profileUpdated'))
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
  showSavedFeedback(t('settings.switchedName', { name: nextName }))
}

watch(workspace, (next) => {
  saveKuboWorkspace(next)
}, { deep: true })

watch(
  () => workspace.value.cards.some((card) => card.type === 'github'),
  (hasGitHubCard, hadGitHubCard) => {
    if (hasGitHubCard && !hadGitHubCard) void refreshGitHub()
  }
)

watch(agentPresets, (next) => {
  saveKuboAgentPresets(next)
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

async function callWorkspaceCardIdsTool(): Promise<string[]> {
  const ids = getKuboWorkspaceCardIds(workspace.value.cards, workspace.value.kuborWorkspace)
  readingCardIds.value = new Set(ids)
  await Promise.resolve()
  return ids
}

async function sendAgentMessage(message: string) {
  const content = message.trim()
  if (!content || agentSending.value) return
  const runId = ++sendRunId
  agentSending.value = true
  agentError.value = ''

  try {
    commitAgentState(appendAgentMessage(loadAgentState(), 'user', content))

    const scopedIds = await callWorkspaceCardIdsTool()
    const scopedIdSet = new Set(scopedIds)
    const scopedCards = workspace.value.cards.filter((card) => scopedIdSet.has(card.id))
    let localAction: LocalCanvasActionResult
    try {
      localAction = scopedCards.length > 0
        ? interpretLocalCanvasCommand(content, scopedCards)
        : { handledLocally: false, cards: scopedCards }
    } finally {
      readingCardIds.value = new Set()
    }
    let primaryReply: string
    if (localAction.handledLocally && localAction.reply) {
      const outsideCards = workspace.value.cards.filter((card) => !scopedIdSet.has(card.id))
      workspace.value = {
        ...workspace.value,
        cards: [...outsideCards, ...localAction.cards],
        settings: { ...workspace.value.settings, onboardingDismissed: true }
      }
      primaryReply = localAction.reply
      showSavedFeedback(t('canvas.updated'))
    } else {
      const reply = await agentClient.sendMessage({
        message: content,
        context: {
          summary: scopedCards.map((card) => `${card.title} (${card.type})`).join('\n') || undefined
        },
        goals: agentState.value.goals.filter((goal) => goal.status === 'active').map((goal) => goal.title),
        memories: agentState.value.memories.map((memory) => memory.content),
        tasks: agentState.value.tasks.filter((task) => task.status === 'open').map((task) => ({
          title: task.title,
          dueAt: task.dueAt
        })),
        workspace: {
          cards: workspace.value.cards.map((card) => {
            const size = card.type === 'github'
              ? getGitHubWidgetVariant(card.githubVariant)
              : getCardSizePreset(resolveCardSizePresetId(card))
            return {
              id: card.id,
              type: card.type,
              x: card.x,
              y: card.y,
              width: size.width,
              height: size.height
            }
          }),
          region: workspace.value.kuborWorkspace
        },
        locale: languagePreference.value === 'en' ? 'en' : 'zh'
      })
      commitAgentState(mergeAgentReply(loadAgentState(), reply))
      primaryReply = reply.reply
    }

    const plan = createKuboReplyPlan({
      personality: getActiveKuboAgentPreset(agentPresets.value).personality,
      primaryReply,
      cardCount: workspace.value.cards.length
    })
    const completed = await playReplyPlan(plan, runId)
    if (completed && runId === sendRunId) flashAnswered()
  } catch (error) {
    agentError.value = error instanceof Error ? error.message : t('errors.agentUnavailable')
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
      card.type === 'link' && card.linkUrl === payload.url
        ? { ...card, monitoringActive: true }
        : card
    ))
  }
  showSavedFeedback(t('canvas.followTitle', { title: payload.title }))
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
    agentError.value = error instanceof Error ? error.message : t('errors.addSourceFailed')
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
  } catch (error) {
    if (!automatic) agentError.value = error instanceof Error ? error.message : t('errors.scanFailed')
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
  showSavedFeedback(t('errors.allRead'))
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

function handleResize() {
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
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
  const githubStatus = new URLSearchParams(window.location.search).get('github')
  if (workspace.value.cards.some((card) => card.type === 'github') && githubStatus !== 'denied') {
    void refreshGitHub()
  } else if (githubStatus === 'denied') {
    agentError.value = 'Only MalloyManga can connect GitHub in this demo.'
  }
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
  if (authLeaveTimer !== undefined) window.clearTimeout(authLeaveTimer)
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
  <KuboWindowControls />

  <KuboAuthGate
    v-if="!localSession"
    :leaving="authLeaving"
    @authenticated="handleAuthenticated"
  />

  <template v-else>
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
      :agent-avatar-url="chatAgentAvatarUrl"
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
    <main class="relative flex min-h-dvh w-full bg-[#f5f5f2] text-zinc-900 overflow-hidden dark:bg-[#111214] dark:text-zinc-100">
      <!-- Desktop Top-Left Profile Entry + Windows Search + Compact Inbox -->
      <div v-if="isDesktop" class="hidden lg:flex fixed top-5 left-6 z-30 items-start gap-2.5" style="-webkit-app-region: no-drag">
        <div class="relative min-w-0">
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
          <KuboWindowsSearch
            v-if="isDesktop && workspace.settings.showWindowsSearch"
            class="absolute top-full left-0 mt-2.5 w-auto"
            :query="canvasSearchQuery"
            :match-count="matchedCardIds.length"
            :active-match-index="activeMatchIndex"
            @update:query="canvasSearchQuery = $event"
            @step-match="stepSearchMatch"
          />
        </div>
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
        :agent-avatar-url="customAgentAvatarUrl"
        :avatar-tone="identity.avatarTone"
        :user-avatar-url="identity.userAvatarUrl"
        :is-authenticated="isAuthenticated"
        :orb-mood="orbMood"
        :unread-count="agentUnreadCount"
        :search-query="canvasSearchQuery"
        :match-count="matchedCardIds.length"
        :active-match-index="activeMatchIndex"
        :is-editing="isEditingCards"
        :operate-dirty="canvasDirty"
        :palette-close-signal="operatePaletteCloseSignal"
        :resize-dock-open="resizeDockOpen"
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
          :kubor-workspace="workspace.kuborWorkspace"
          :is-desktop="isDesktop"
          :show-workspace-toggle="showWorkspaceToggle"
          :read-locked-card-ids="readingCardIds"
          :search-query="canvasSearchQuery"
          :active-match-id="activeMatchId"
          :show-bottom-add-button="true"
          :show-finish-button="isDesktop"
          :resize-dock-open="resizeDockOpen"
          :on-card-operation="handleCardOperation"
          :on-resize-dock-open-change="setResizeDockOpen"
          @pan-change="isCanvasPanning = $event"
          @update:cards="updateCards"
          @update:kubor-workspace="updateKuboWorkspaceRegion"
          @update:settings="updateCanvasSettings"
          @update:is-editing="isEditingCards = $event"
          @clear-search="canvasSearchQuery = ''"
          @ask-kubo="handleCardAskKubo"
          @follow-link="handleFollowLink"
          @trigger-capture="startCapture"
          @github-connect="connectGitHub"
          @github-refresh="refreshGitHub"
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
              :kubor-workspace="workspace.kuborWorkspace"
              :show-workspace-toggle="showWorkspaceToggle"
              :search-query="canvasSearchQuery"
              :active-match-id="activeMatchId"
              :show-bottom-add-button="false"
              :show-finish-button="isDesktop"
              :resize-dock-open="resizeDockOpen"
              :on-card-operation="handleCardOperation"
              :on-resize-dock-open-change="setResizeDockOpen"
              @update:cards="updateCards"
              @update:kubor-workspace="updateKuboWorkspaceRegion"
              @update:settings="updateCanvasSettings"
              @update:is-editing="isEditingCards = $event"
              @clear-search="canvasSearchQuery = ''"
              @ask-kubo="handleCardAskKubo"
              @follow-link="handleFollowLink"
              @trigger-capture="startCapture"
              @github-connect="connectGitHub"
              @github-refresh="refreshGitHub"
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
        :agent-avatar-url="chatAgentAvatarUrl"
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
        <button
          v-if="customAgentAvatarUrl"
          type="button"
          data-testid="kubo-agent-avatar-button"
          :aria-label="t('nav.openAgent', { name: identity.agentName })"
          class="relative inline-flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-[#f8f8f6] ring-1 ring-zinc-900/6 transition-transform duration-200 hover:scale-[1.05] active:scale-[0.95] focus-visible:ring-4 focus-visible:ring-[#02A3FE]/35 sm:h-16 sm:w-16 dark:bg-[#23252b] dark:ring-white/10"
          @click="openAgent"
        >
          <img :src="customAgentAvatarUrl" :alt="identity.agentName" class="h-full w-full object-cover" />
          <span
            v-if="agentUnreadCount > 0"
            class="absolute -top-0.5 -right-0.5 flex min-w-5 h-5 items-center justify-center rounded-full bg-zinc-900 px-1.5 text-[11px] font-semibold text-white ring-2 ring-[#f5f5f2] dark:bg-white dark:text-zinc-900 dark:ring-[#111214] tabular-nums"
          >
            {{ agentUnreadCount > 9 ? '9+' : agentUnreadCount }}
          </span>
        </button>
        <KuboOrb
          v-else
          :mood="orbMood"
          :unread-count="agentUnreadCount"
          :open="isAgentOpen"
          @click="openAgent"
        />
      </div>

      <!-- Custom Rounded-Cube Loading / Save Feedback -->
      <KuboFeedbackMotion :status="feedbackStatus" :label="feedbackLabel" />
      <KuboSnakeEasterEgg :is-panning="isCanvasPanning" />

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
        :agent-avatar-url="chatAgentAvatarUrl"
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
        :agent-presets="agentPresets"
        :is-mobile="!isDesktop"
        :is-desktop="isDesktop"
        :canvas-settings="workspace.settings"
        :language="languagePreference"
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
        @focus-agent-preset="focusAgentPreset"
        @unlock-agent-preset="openAgentPricing"
        @regenerate-username="regenerateUsername"
        @update:canvas-settings="updateCanvasSettings"
        @update:language="languagePreference = $event"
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
      v-if="mode === 'result' && result && selectionRect"
      :result="result!"
      :rect="selectionRect!"
      :from-cache="fromCache"
      :review-count="reviewCount"
      notice=""
      @close="closeResult"
      @mark-known="markKnown"
      @add-review="addReview"
    />

    <div
      v-if="isElectron && mode === 'result'"
      class="fixed bottom-6 right-6 z-50"
    >
      <button
        v-if="customAgentAvatarUrl"
        type="button"
        :aria-label="t('nav.openAgent', { name: identity.agentName })"
        class="relative inline-flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-[#f8f8f6] ring-1 ring-zinc-900/6 transition-transform duration-200 hover:scale-[1.05] active:scale-[0.95] focus-visible:ring-4 focus-visible:ring-[#02A3FE]/35 sm:h-16 sm:w-16 dark:bg-[#23252b] dark:ring-white/10"
        @click="openAgent"
      >
        <img :src="customAgentAvatarUrl" :alt="identity.agentName" class="h-full w-full object-cover" />
        <span
          v-if="agentUnreadCount > 0"
          class="absolute -top-0.5 -right-0.5 flex min-w-5 h-5 items-center justify-center rounded-full bg-zinc-900 px-1.5 text-[11px] font-semibold text-white ring-2 ring-[#f5f5f2] dark:bg-white dark:text-zinc-900 dark:ring-[#111214] tabular-nums"
        >
          {{ agentUnreadCount > 9 ? '9+' : agentUnreadCount }}
        </span>
      </button>
      <KuboOrb
        v-else
        :mood="orbMood"
        :unread-count="agentUnreadCount"
        @click="openAgent"
      />
    </div>
  </template>
  </template>
</template>
