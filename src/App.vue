<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
import KuboProfileSettingsHub, { type SettingsSection } from './components/kubo/KuboProfileSettingsHub.vue'
import KuboTopLeftProfile from './components/kubo/KuboTopLeftProfile.vue'
import { useAgent } from './composables/use-agent'
import { useAnalysisPreferences } from './composables/use-analysis-preferences'
import { useCaptureAnalysis } from './composables/use-capture-analysis'
import { useLearningProfile } from './composables/use-learning-profile'
import { AgentClient, AgentApiError } from './core/agent-client'
import {
  createActivityFromReply,
  createFailedActivity,
  createRunningActivity,
  markActivityRetry,
  type ActivityGroup
} from './core/activity'
import { createSessionTokenStorage } from './core/auth-client'
import {
  syncMemoriesFromMarkdown
} from './core/agent-store'
import {
  buildWorkspaceContextSummary,
  getMatchingWidgetIds,
  KUBO_WORKSPACE_REVISION_KEY,
  loadWorkspace,
  resolveIsDarkTheme,
  saveWorkspace,
  type Widget,
  type WidgetLayout
} from './core/kubo-canvas'
import { LOCALE_STORAGE_KEY, locale, t } from './core/i18n'
import { resolveKuboOrbState, type KuboOrbState } from './core/kubo-lottie'
import {
  loadKuboIdentity,
  nextSequentialUsername,
  pickAvatarTone,
  saveKuboIdentity,
  type KuboIdentity
} from './core/kubo-username'
import type { AnalysisResult } from './core/types'

const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
const isDesktop = computed(() => viewportWidth.value >= 1024)
const workspace = ref(loadWorkspace())
if (!globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY)) workspace.value.settings.language = locale.value
locale.value = workspace.value.settings.language
const identity = ref<KuboIdentity>(loadKuboIdentity())
const isHubOpen = ref(false)
const isSupportOpen = ref(false)
const hubInitialSection = ref<SettingsSection>('persona')
const mobilePage = ref<'home' | 'inbox'>('home')
const isEditingWidgets = ref(false)
const canvasSearchQuery = ref('')
const activeMatchIndex = ref(0)
const canvasRef = ref<InstanceType<typeof KuboCanvas> | null>(null)
const effectiveLayout = computed<WidgetLayout>(() => isDesktop.value ? 'wide' : 'compact')
const matchedCardIds = computed(() => getMatchingWidgetIds(workspace.value.widgets, canvasSearchQuery.value))
const activeMatchId = computed(() => matchedCardIds.value[activeMatchIndex.value] ?? null)
const feedbackStatus = ref<'idle' | 'loading' | 'saved'>('idle')
const feedbackLabel = ref('')
const answeredFlash = ref(false)
const activityByMessageId = ref<Record<string, ActivityGroup>>({})
const liveActivity = ref<ActivityGroup | null>(null)
const failedActivity = ref<ActivityGroup | null>(null)
const isOffline = ref(typeof navigator !== 'undefined' ? !navigator.onLine : false)
let feedbackTimer: number | undefined
let answeredTimer: number | undefined
let mobileTouchStart: { x: number; y: number; ignore: boolean } | null = null

const notice = ref('')
const setNotice = (message: string) => { notice.value = message }
const result = ref<AnalysisResult | null>(null)
const preferences = useAnalysisPreferences(setNotice)
const learning = useLearningProfile(result, setNotice)
const analysis = useCaptureAnalysis(preferences.service, computed(() => learning.profile.value), result)
const agent = useAgent(
  result,
  preferences.isElectron,
  analysis.startCapture,
  setNotice,
  () => workspace.value.settings.language,
  () => buildWorkspaceContextSummary(workspace.value.widgets, identity.value.soulMd)
)

const {
  accountBusy, accountCode, accountCodeSending, accountEmail, accountError, accountNotice,
  accountRestoring, accountSigningIn, accountSigningOut, accountSyncStatus, accountSyncing,
  addAgentSource, agentError, agentSending, agentScanning, agentState,
  agentUnreadCount, canConfigurePush, closeAgent, deleteAgentMemory,
  isAgentOpen, isAuthenticated, isStandaloneAgent, markAgentNotificationRead, openAgent,
  pushBusy, pushEnabled, refreshRemoteState: refreshRemoteStateBase, removeAgentSource, scanAgentSources: scanAgentSourcesBase,
  sendAccountCode: sendAccountCodeBase, sendAgentMessage: sendAgentMessageBase, signInWithCode: signInWithCodeBase, signOut, togglePushNotifications: togglePushNotificationsBase,
  updateAgentMemory
} = agent

const { apiKey, baseUrl, isElectron, modelId, provider } = preferences
const { level, reviewCount } = learning
const {
  androidImage, cancelAndroidCrop, closeResult: closeAnalysisResult,
  fromCache, handleAndroidCrop, handleCancel, handleCapture, isAndroid, isCropping,
  mode, selectionRect, startCapture: startAnalysisCapture
} = analysis
const { addReview, markKnown } = learning

function networkBlocked(): boolean {
  if (!isOffline.value) return false
  agentError.value = t('error.offline')
  return true
}
function refreshRemoteState() { return networkBlocked() ? Promise.resolve(false) : refreshRemoteStateBase() }
function scanAgentSources(automatic = false) { return networkBlocked() ? Promise.resolve() : scanAgentSourcesBase(automatic) }
function sendAccountCode() { return networkBlocked() ? Promise.resolve() : sendAccountCodeBase() }
function currentActivityContext() {
  return {
    contextChars: buildWorkspaceContextSummary(workspace.value.widgets, identity.value.soulMd).length,
    goals: agentState.value.goals.length,
    memories: agentState.value.memories.length,
    tasks: agentState.value.tasks.length
  }
}
function attachActivity(group: ActivityGroup) {
  const message = [...agentState.value.messages].reverse().find((item) => item.role === 'agent')
  if (message) activityByMessageId.value = { ...activityByMessageId.value, [message.id]: group }
  else failedActivity.value = group
}
async function sendAgentMessage(message: string) {
  if (networkBlocked()) return
  failedActivity.value = null
  const group = createRunningActivity(message, workspace.value.settings.language, currentActivityContext())
  liveActivity.value = group
  const startedAt = performance.now()
  const reply = await sendAgentMessageBase(message)
  const durationMs = performance.now() - startedAt
  if (reply) attachActivity(createActivityFromReply(group, reply, durationMs, currentActivityContext()))
  else if (agentError.value) failedActivity.value = createFailedActivity(group, agentError.value, durationMs)
  liveActivity.value = null
}
async function retryActivity(groupId: string) {
  if (networkBlocked()) return
  const group = failedActivity.value?.id === groupId
    ? failedActivity.value
    : Object.values(activityByMessageId.value).find((item) => item.id === groupId)
  if (!group?.request) return
  const retryGroup = markActivityRetry(group)
  failedActivity.value = null
  liveActivity.value = retryGroup
  const startedAt = performance.now()
  const reply = await sendAgentMessageBase(group.request.message, false)
  const durationMs = performance.now() - startedAt
  if (reply) attachActivity(createActivityFromReply(retryGroup, reply, durationMs, currentActivityContext()))
  else if (agentError.value) failedActivity.value = createFailedActivity(retryGroup, agentError.value, durationMs)
  liveActivity.value = null
}
function signInWithCode() { return networkBlocked() ? Promise.resolve() : signInWithCodeBase() }
function togglePushNotifications() { return networkBlocked() ? Promise.resolve() : togglePushNotificationsBase() }

const orbMood = computed<KuboOrbState>(() => resolveKuboOrbState({
  offline: isOffline.value,
  toolCalling: agentScanning.value,
  thinking: agentSending.value,
  answered: answeredFlash.value,
  alert: agentUnreadCount.value > 0,
  hover: false
}))

const workspaceRevision = ref(readWorkspaceRevision())
const workspaceSyncStatus = ref<'idle' | 'syncing' | 'synced' | 'error'>('idle')
const workspaceConflict = ref(false)
const workspaceError = ref('')
const tokenStorage = createSessionTokenStorage()
const workspaceClient = new AgentClient({
  baseUrl: import.meta.env.DEV ? 'http://127.0.0.1:8000' : '',
  getToken: () => tokenStorage.get(),
  credentials: import.meta.env.DEV ? 'include' : 'same-origin'
})
let workspaceSaveTimer: number | undefined
let workspaceSyncQueue: Promise<unknown> = Promise.resolve()

function readWorkspaceRevision(): number {
  try { return Number.parseInt(localStorage.getItem(KUBO_WORKSPACE_REVISION_KEY) ?? '0', 10) || 0 } catch { return 0 }
}
function rememberWorkspaceRevision(revision: number) {
  workspaceRevision.value = revision
  try { localStorage.setItem(KUBO_WORKSPACE_REVISION_KEY, String(revision)) } catch { /* local-only fallback */ }
}
function showSavedFeedback(label = t('common.saved')) {
  if (feedbackTimer !== undefined) window.clearTimeout(feedbackTimer)
  feedbackStatus.value = 'saved'
  feedbackLabel.value = label
  feedbackTimer = window.setTimeout(() => { feedbackStatus.value = 'idle' }, 1400)
}
function updateWidgets(widgets: Widget[]) { workspace.value = { ...workspace.value, widgets } }
function updateCards(widgets: Widget[]) { updateWidgets(widgets) }
function updateWorkspaceSettings(settings: Partial<typeof workspace.value.settings>) {
  workspace.value = { ...workspace.value, settings: { ...workspace.value.settings, ...settings } }
}
function updateCanvasSettings(settings: typeof workspace.value.settings) { workspace.value = { ...workspace.value, settings } }
function updateDesktopChatMode(desktopChatMode: typeof workspace.value.settings.desktopChatMode) { updateWorkspaceSettings({ desktopChatMode }) }
function updateIdentity(next: KuboIdentity) { identity.value = next }
function stepSearchMatch(delta: -1 | 1) {
  const total = matchedCardIds.value.length
  if (total <= 1) return
  activeMatchIndex.value = (activeMatchIndex.value + delta + total) % total
}
function handleMobileAddCard(payload: { type: Widget['type']; overrides?: Record<string, unknown> }) {
  canvasRef.value?.addCard(payload.type, payload.overrides)
}
function resetCanvasView() { showSavedFeedback(t('settings.resetView')) }
function clearCanvas() { updateWidgets([]); showSavedFeedback(t('common.saved')) }
function regenerateUsername() {
  let nextName = nextSequentialUsername()
  if (nextName === identity.value.displayName) nextName = nextSequentialUsername()
  identity.value = { ...identity.value, displayName: nextName, avatarTone: pickAvatarTone(nextName) }
  showSavedFeedback(nextName)
}
function updateAgentProfile(payload: { agentName: string; instructions: string }) {
  identity.value = { ...identity.value, agentName: payload.agentName.trim() || 'Kubor', soulMd: payload.instructions }
  showSavedFeedback(t('common.saved'))
}
function openHubAtSection(section: SettingsSection = 'persona') { hubInitialSection.value = section; isHubOpen.value = true }
function handleMobileOpenHub(section?: 'persona' | 'support') {
  if (section === 'support') isSupportOpen.value = true
  else openHubAtSection(section ?? 'persona')
}
function onMobileTouchStart(event: TouchEvent) {
  const touch = event.touches[0]
  if (!touch) return
  const target = event.target as HTMLElement | null
  mobileTouchStart = { x: touch.clientX, y: touch.clientY, ignore: Boolean(target?.closest('[data-card-id], button, input, textarea, select')) }
}
function onMobileTouchEnd(event: TouchEvent) {
  const touch = event.changedTouches[0]
  if (!mobileTouchStart || !touch || mobileTouchStart.ignore) { mobileTouchStart = null; return }
  const dx = touch.clientX - mobileTouchStart.x
  const dy = touch.clientY - mobileTouchStart.y
  mobileTouchStart = null
  if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.4) mobilePage.value = dx < 0 ? 'inbox' : 'home'
}
function startCapture() { closeAgent(); void startAnalysisCapture() }
function closeResult() { closeAgent(); closeAnalysisResult() }
function handleCardAskKubo(prompt: string) { isAgentOpen.value = true; void sendAgentMessage(prompt) }
function handleFollowLink(payload: { url: string; title: string }) {
  addAgentSource({ url: payload.url, keywords: [] })
  updateWidgets(workspace.value.widgets.map((widget) => widget.type === 'link_material' && widget.content.url === payload.url ? { ...widget, content: { ...widget.content, monitoringRequested: true } } : widget))
  showSavedFeedback(payload.title)
}
function addManualMemory(content: string) {
  const current = agentState.value
  agentState.value = { ...current, memories: [{ id: crypto.randomUUID(), content: content.trim(), source: 'user', confirmed: true, createdAt: new Date().toISOString() }, ...current.memories] }
}
function markAllAgentNotificationsRead() {
  agentState.value = { ...agentState.value, notifications: agentState.value.notifications.map((item) => ({ ...item, read: true })) }
  showSavedFeedback(t('common.saved'))
}
function saveMemoryMarkdown(markdown: string) { agentState.value = syncMemoriesFromMarkdown(agentState.value, markdown) }

watch(workspace, (next) => {
  saveWorkspace(next)
  scheduleWorkspaceSave()
}, { deep: true })
watch(identity, (next) => saveKuboIdentity(next), { deep: true })
watch(isAuthenticated, (authenticated) => { if (authenticated) void refreshWorkspace() })
watch(agentSending, (sending, previous) => {
  if (previous && !sending) {
    answeredFlash.value = true
    if (answeredTimer !== undefined) window.clearTimeout(answeredTimer)
    answeredTimer = window.setTimeout(() => { answeredFlash.value = false }, 1200)
  }
})

function scheduleWorkspaceSave() {
  if (!isAuthenticated.value || workspaceConflict.value) return
  if (workspaceSaveTimer !== undefined) window.clearTimeout(workspaceSaveTimer)
  workspaceSaveTimer = window.setTimeout(() => { workspaceSaveTimer = undefined; void saveWorkspaceNow() }, 800)
}
async function saveWorkspaceNow(): Promise<boolean> {
  if (isOffline.value || !isAuthenticated.value || workspaceConflict.value) return false
  const token = tokenStorage.get()
  if (!token) return false
  workspaceSyncStatus.value = 'syncing'
  try {
    await workspaceSyncQueue.then(async () => {
      const snapshot = JSON.parse(JSON.stringify(workspace.value))
      const result = await workspaceClient.saveWorkspace(snapshot, workspaceRevision.value)
      if (tokenStorage.get() === token) rememberWorkspaceRevision(result.revision)
    })
    workspaceSyncStatus.value = 'synced'
    workspaceError.value = ''
    return true
  } catch (error) {
    workspaceConflict.value = error instanceof AgentApiError && error.code === 'workspace_conflict'
    workspaceSyncStatus.value = 'error'
    workspaceError.value = error instanceof Error ? error.message : t('error.workspaceConflict')
    return false
  } finally {
    workspaceSyncQueue = workspaceSyncQueue.catch(() => undefined)
  }
}
async function refreshWorkspace(): Promise<boolean> {
  if (isOffline.value || !isAuthenticated.value) return false
  workspaceSyncStatus.value = 'syncing'
  try {
    const remote = await workspaceClient.getWorkspace()
    workspaceRevision.value = remote.revision
    rememberWorkspaceRevision(remote.revision)
    if (remote.workspace) {
      workspace.value = remote.workspace
      locale.value = remote.workspace.settings.language
    } else {
      await saveWorkspaceNow()
    }
    workspaceConflict.value = false
    workspaceSyncStatus.value = 'synced'
    return true
  } catch (error) {
    workspaceSyncStatus.value = 'error'
    workspaceError.value = error instanceof Error ? error.message : t('error.workspaceConflict')
    return false
  }
}
function handleOnline() { isOffline.value = false; if (isAuthenticated.value) void refreshWorkspace() }
function handleOffline() { isOffline.value = true }
function handleResize() { viewportWidth.value = window.innerWidth }
function applyTheme() {
  document.documentElement.lang = locale.value === 'zh' ? 'zh-CN' : 'en'
  const dark = resolveIsDarkTheme(workspace.value.settings.themeMode, window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  document.documentElement.classList.toggle('dark', dark)
}
watch(() => [workspace.value.settings.themeMode, workspace.value.settings.language], applyTheme, { immediate: true })
onMounted(() => {
  applyTheme()
  document.body.classList.toggle('is-electron', isElectron.value && !isStandaloneAgent.value)
  window.addEventListener('resize', handleResize)
  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
})
onBeforeUnmount(() => {
  if (workspaceSaveTimer !== undefined) window.clearTimeout(workspaceSaveTimer)
  if (feedbackTimer !== undefined) window.clearTimeout(feedbackTimer)
  if (answeredTimer !== undefined) window.clearTimeout(answeredTimer)
  window.removeEventListener('resize', handleResize)
  window.removeEventListener('online', handleOnline)
  window.removeEventListener('offline', handleOffline)
})
</script>

<template>
  <!-- Electron Standalone Agent Window -->
  <main v-if="isStandaloneAgent" class="min-h-dvh bg-[#f5f5f2] dark:bg-[#111214]">
    <KuboChatDialog
      :open="true"
      :standalone="true"
      :state="agentState"
      :card-count="workspace.widgets.length"
      :sending="agentSending"
      :error="agentError"
      :activities="activityByMessageId"
      :live-activity="liveActivity"
      :failed-activity="failedActivity"
      :orb-mood="orbMood"
      :agent-name="identity.agentName"
      :agent-avatar-url="identity.agentAvatarUrl"
      :instructions="identity.soulMd"
      @close="closeAgent"
      @send="sendAgentMessage"
      @retry-activity="retryActivity"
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
      <div class="hidden lg:flex fixed top-5 left-6 z-30 items-center gap-2.5">
        <KuboTopLeftProfile
          :display-name="identity.displayName"
          :user-name="identity.userName"
          :avatar-tone="identity.avatarTone"
          :user-avatar-url="identity.userAvatarUrl"
          :is-authenticated="isAuthenticated"
          @open-settings="openHubAtSection('persona')"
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
        :is-editing="isEditingWidgets"
        :swap-actions="workspace.settings.swapMobileActions"
        :active-page="mobilePage"
        :can-screen-capture="isAndroid"
        @open-hub="handleMobileOpenHub"
        @open-chat="openAgent"
        @update:search-query="canvasSearchQuery = $event"
        @step-match="stepSearchMatch"
        @update:is-editing="isEditingWidgets = $event"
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
          :widgets="workspace.widgets"
          :settings="workspace.settings"
          :layout="effectiveLayout"
          :can-screen-capture="isAndroid"
          :is-editing="isEditingWidgets"
          :search-query="canvasSearchQuery"
          :active-match-id="activeMatchId"
          :show-bottom-add-button="true"
          @update:widgets="updateCards"
          @update:settings="updateCanvasSettings"
          @update:is-editing="isEditingWidgets = $event"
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
        @touchend.passive="onMobileTouchEnd"
      >
        <div
          data-testid="mobile-swipe-track"
          class="flex h-full w-[200%] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :style="{ transform: mobilePage === 'inbox' ? 'translateX(-50%)' : 'translateX(0%)' }"
        >
          <div class="w-1/2 shrink-0 min-w-0">
            <KuboCanvas
              ref="canvasRef"
              :widgets="workspace.widgets"
              :settings="workspace.settings"
              :layout="effectiveLayout"
              :can-screen-capture="isAndroid"
              :is-editing="isEditingWidgets"
              :search-query="canvasSearchQuery"
              :active-match-id="activeMatchId"
              :show-bottom-add-button="false"
              @update:widgets="updateCards"
              @update:settings="updateCanvasSettings"
              @update:is-editing="isEditingWidgets = $event"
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
        :card-count="workspace.widgets.length"
        :sending="agentSending"
        :error="agentError"
      :activities="activityByMessageId"
      :live-activity="liveActivity"
      :failed-activity="failedActivity"
        :orb-mood="orbMood"
        :sidebar-width="workspace.settings.sidebarWidth"
        :agent-name="identity.agentName"
        @close="closeAgent"
        @update:mode="updateDesktopChatMode"
        @update:sidebar-width="updateWorkspaceSettings({ sidebarWidth: $event })"
        @send="sendAgentMessage"
      @retry-activity="retryActivity"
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
        :card-count="workspace.widgets.length"
        :sending="agentSending"
        :error="agentError"
      :activities="activityByMessageId"
      :live-activity="liveActivity"
      :failed-activity="failedActivity"
        :orb-mood="orbMood"
        :agent-name="identity.agentName"
        :agent-avatar-url="identity.agentAvatarUrl"
        :instructions="identity.soulMd"
        @close="closeAgent"
        @send="sendAgentMessage"
      @retry-activity="retryActivity"
        @mark-notification-read="markAgentNotificationRead"
        @update:agent-profile="updateAgentProfile"
      />

      <!-- Profile-First Light Mode Settings Page -->
      <KuboProfileSettingsHub
        :open="isHubOpen"
        :initial-section="hubInitialSection"
        :identity="identity"
        :canvas-settings="workspace.settings"
        :card-count="workspace.widgets.length"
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
        :workspace-sync-status="workspaceSyncStatus"
        :workspace-conflict="workspaceConflict"
        :workspace-error="workspaceError"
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
      @sync-workspace="refreshWorkspace"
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

      <!-- Dedicated Help & Support Page -->
      <KuboHelpSupportPage
        :open="isSupportOpen"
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
