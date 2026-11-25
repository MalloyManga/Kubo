<script setup lang="ts">
import { computed, ref, toRefs } from 'vue'
import AccountPanel from './components/AccountPanel.vue'
import AgentPanel from './components/AgentPanel.vue'
import AppHeader from './components/AppHeader.vue'
import AppButton from './components/ui/AppButton.vue'
import CaptureOverlay from './components/CaptureOverlay.vue'
import DebugPanel from './components/DebugPanel.vue'
import DesktopStatusPanel from './components/DesktopStatusPanel.vue'
import Icon from './components/icons/Icon.vue'
import ImageCropOverlay from './components/ImageCropOverlay.vue'
import PreferencesPanel from './components/PreferencesPanel.vue'
import ResultPanel from './components/ResultPanel.vue'
import ReviewCard from './components/ReviewCard.vue'
import WorkspacePanel from './components/WorkspacePanel.vue'
import { useAgent } from './composables/use-agent'
import { useAnalysisPreferences } from './composables/use-analysis-preferences'
import { useCaptureAnalysis } from './composables/use-capture-analysis'
import { useLearningProfile } from './composables/use-learning-profile'
import type { AnalysisResult } from './core/types'

const notice = ref('')
const setNotice = (message: string) => { notice.value = message }
const result = ref<AnalysisResult | null>(null)
const preferences = useAnalysisPreferences(setNotice)
const learning = useLearningProfile(result, setNotice)
const analysis = useCaptureAnalysis(preferences.service, computed(() => learning.profile.value), result)
const agent = useAgent(result, preferences.isElectron, analysis.startCapture, setNotice)
const isAccountPanelOpen = ref(false)

const {
  apiKey,
  baseUrl,
  isDebugOpen,
  isElectron,
  isPreferencesOpen,
  modelId,
  provider
} = toRefs(preferences)
const { handleBrandClick, selectProvider } = preferences
const {
  level,
  profile,
  reviewCount,
  unknownWordCount
} = toRefs(learning)
const {
  addReview,
  handleMasteryChange,
  handleOpenSource,
  handleRemoveReview,
  markKnown
} = learning
const {
  androidImage,
  errorMessage,
  fromCache,
  isAndroid,
  isCropping,
  mode,
  selectionRect
} = toRefs(analysis)
const {
  cancelAndroidCrop,
  closeResult: closeAnalysisResult,
  handleAndroidCrop,
  handleCancel,
  handleCapture,
  startCapture: startAnalysisCapture
} = analysis
const {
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
  agentError,
  agentPanelContext,
  agentSending,
  agentScanning,
  agentState,
  agentUnreadCount,
  canConfigurePush,
  isAgentOpen,
  isAuthenticated,
  isStandaloneAgent,
  pushBusy,
  pushEnabled
} = toRefs(agent)
const {
  addAgentSource,
  closeAgent,
  deleteAgentMemory,
  markAgentNotificationRead,
  openAgent,
  refreshRemoteState,
  removeAgentSource,
  scanAgentSources,
  sendAccountCode,
  sendAgentMessage,
  signInWithCode,
  signOut,
  toggleAgentTask,
  togglePushNotifications,
  updateAgentMemory
} = agent

function startCapture() {
  closeAgent()
  void startAnalysisCapture()
}

function closeResult() {
  closeAgent()
  closeAnalysisResult()
}

function togglePreferences() {
  isPreferencesOpen.value = !isPreferencesOpen.value
  isDebugOpen.value = false
}
</script>

<template>
  <main v-if="isStandaloneAgent" class="min-h-screen bg-canvas">
    <AgentPanel
      id="learning-agent"
      standalone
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
    <ImageCropOverlay v-if="isCropping && androidImage" :src="androidImage" @confirm="handleAndroidCrop" @cancel="cancelAndroidCrop" />

    <main v-if="!isElectron" class="app-shell min-h-screen bg-canvas px-3 pb-7 text-content sm:px-6">
      <AppHeader
        :authenticated="isAuthenticated"
        :android="isAndroid"
        :loading="mode === 'loading'"
        :unread-count="agentUnreadCount"
        :account-open="isAccountPanelOpen"
        :preferences-open="isPreferencesOpen"
        @brand="handleBrandClick"
        @toggle-account="isAccountPanelOpen = !isAccountPanelOpen"
        @toggle-preferences="togglePreferences"
        @capture="startCapture"
        @agent="openAgent"
      />

      <PreferencesPanel
        v-if="isPreferencesOpen"
        v-model:level="level"
        :push-busy="pushBusy"
        :push-enabled="pushEnabled"
        :can-configure-push="canConfigurePush"
        @close="isPreferencesOpen = false"
        @toggle-push="togglePushNotifications"
      />

      <AccountPanel
        v-if="isAccountPanelOpen"
        :authenticated="isAuthenticated"
        :email="accountEmail"
        :code="accountCode"
        :busy="accountBusy"
        :restoring="accountRestoring"
        :sending-code="accountCodeSending"
        :signing-in="accountSigningIn"
        :syncing="accountSyncing"
        :signing-out="accountSigningOut"
        :sync-status="accountSyncStatus"
        :error="accountError"
        :notice="accountNotice"
        @close="isAccountPanelOpen = false"
        @update:email="accountEmail = $event"
        @update:code="accountCode = $event"
        @send-code="sendAccountCode"
        @sign-in="signInWithCode"
        @sync="refreshRemoteState"
        @sign-out="signOut"
      />

      <DebugPanel
        v-if="isDebugOpen"
        v-model:model-id="modelId"
        v-model:base-url="baseUrl"
        v-model:api-key="apiKey"
        :provider="provider"
        @close="isDebugOpen = false"
        @provider-change="selectProvider"
      />

      <WorkspacePanel
        :mode="mode"
        :result="result"
        :error-message="errorMessage"
        :from-cache="fromCache"
        :unknown-word-count="unknownWordCount"
        :review-count="reviewCount"
        :notice="notice"
        @retry="startCapture"
        @mark-known="markKnown"
        @add-review="addReview"
      />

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

      <ReviewCard
        :items="profile.reviewItems"
        :count="reviewCount"
        @mastery-change="handleMasteryChange"
        @remove="handleRemoveReview"
        @open-source="handleOpenSource"
      />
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

    <DesktopStatusPanel v-else-if="mode === 'loading' || mode === 'error'" :mode="mode" :error-message="errorMessage" @close="closeResult" />

    <AppButton
      v-if="isElectron && mode === 'result'"
      class="electron-agent-fab fixed bottom-6 left-6 z-[110] h-[46px] rounded-full border-accent/45 bg-[#141a22]/95 px-4 text-[13px] font-bold shadow-2xl backdrop-blur-xl max-[540px]:bottom-4 max-[540px]:left-4"
      aria-haspopup="dialog"
      @click="openAgent"
    >
      <Icon name="agent" />
      Agent
      <span v-if="agentUnreadCount" class="inline-grid min-w-[18px] place-items-center rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-extrabold text-on-accent">{{ agentUnreadCount }}</span>
    </AppButton>
  </template>
</template>
