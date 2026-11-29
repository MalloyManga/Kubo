<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { useI18n } from 'vue-i18n'
import {
  ArrowLeft,
  Brain,
  Check,
  Fingerprint,
  Globe,
  Image,
  LayoutGrid,
  Orbit,
  Pencil,
  RefreshCw,
  Share,
  ShieldCheck,
  X
} from 'lucide-vue-next'
import type { AccountSyncStatus, AgentMemory, AgentState } from '../../core/agent-types'
import {
  getKuboAgentPresetDefinition,
  KUBO_AGENT_PRESET_IDS,
  mapKuboAgentPresetToIdentity,
  type KuboAgentPresetId,
  type KuboAgentPresetsState
} from '../../core/kubo-agent-presets'
import { snapCompassIndex } from '../../core/kubo-agent-compass'
import {
  type CanvasSettings,
} from '../../core/kubo-canvas'
import type { KuboOrbState } from '../../core/kubo-lottie'
import type { KuboPersonalityTrait } from '../../core/kubo-personality'
import type { JapaneseLevel } from '../../core/types'
import {
  DEFAULT_IDENTITY_MD,
  DEFAULT_SOUL_MD,
  formatIdentityDate,
  getAvatarInitials,
  type KuboIdentity
} from '../../core/kubo-username'
import { memoriesToMarkdown } from '../../core/agent-store'
import type { LanguagePreference } from '../../core/locale'
import type { ProviderChoice } from '../../core/provider-types'
import KuboAgentCompass from './KuboAgentCompass.vue'
import DiscreteSlider from './DiscreteSlider.vue'
import KuboCanvasSettings from './KuboCanvasSettings.vue'
import KuboGeneralSettings from './KuboGeneralSettings.vue'
import KuboMemoryCrestIcon from './icons/KuboMemoryCrestIcon.vue'
import KuboSoulCrestIcon from './icons/KuboSoulCrestIcon.vue'
import KuboOrb from './KuboOrb.vue'

export type SettingsSection = 'persona' | 'memory' | 'canvas' | 'general' | 'account'
const { t } = useI18n()

const props = withDefaults(defineProps<{
  open: boolean
  initialSection?: SettingsSection
  identity: KuboIdentity
  agentPresets: KuboAgentPresetsState
  isMobile: boolean
  isDesktop?: boolean
  canvasSettings: CanvasSettings
  language: LanguagePreference
  cardCount: number
  agentState: AgentState
  orbMood?: KuboOrbState
  level: JapaneseLevel
  canConfigurePush: boolean
  pushEnabled: boolean
  pushBusy: boolean
  isAuthenticated: boolean
  accountEmail: string
  accountCode: string
  accountBusy: boolean
  accountCodeSending: boolean
  accountSigningIn: boolean
  accountRestoring: boolean
  accountSyncing: boolean
  accountSigningOut: boolean
  accountSyncStatus: AccountSyncStatus
  accountError: string
  accountNotice: string
  provider: ProviderChoice
  modelId: string
  baseUrl: string
  apiKey: string
  scanning: boolean
  savingDemoLayout?: boolean
}>(), {
  initialSection: 'persona',
  isDesktop: false,
  orbMood: 'idle',
  savingDemoLayout: false
})

const emit = defineEmits<{
  close: []
  'update:identity': [KuboIdentity]
  'focus-agent-preset': [KuboAgentPresetId]
  'unlock-agent-preset': [KuboAgentPresetId]
  'regenerate-username': []
  'update:canvasSettings': [CanvasSettings]
  'update:language': [LanguagePreference]
  'reset-view': []
  'clear-canvas': []
  'save-demo-layout': []
  'update:level': [JapaneseLevel]
  'toggle-push': []
  'update:accountEmail': [string]
  'update:accountCode': [string]
  'send-code': []
  'sign-in': []
  'sign-out': []
  'sync-now': []
  'add-memory': [string]
  'update-memory': [payload: { id: string; content: string }]
  'delete-memory': [string]
  'add-source': [payload: { url: string; keywords: string[] }]
  'remove-source': [string]
  'scan-sources': []
  'update:provider': [ProviderChoice]
  'update:modelId': [string]
  'update:baseUrl': [string]
  'update:apiKey': [string]
  'save-memory-md': [string]
  'saved-feedback': [string]
}>()

const hubSectionRef = ref<HTMLElement | null>(null)
const profileBodyRef = ref<HTMLElement | null>(null)
const activeSection = ref<SettingsSection>(props.initialSection ?? 'persona')
const activeDocEditor = ref<'identity' | 'soul' | 'memory' | null>(null)
const editorTransformOrigin = ref('50% 50%')
const tabSlideTransitionName = ref<'kubo-tab-next' | 'kubo-tab-prev'>('kubo-tab-next')
const shareCopied = ref(false)
const avatarInputRef = ref<HTMLInputElement | null>(null)
const userAvatarInputRef = ref<HTMLInputElement | null>(null)
const avatarMenuOpen = ref(false)
const avatarMenuTriggerRef = ref<HTMLButtonElement | null>(null)
const avatarMenuRef = ref<HTMLElement | null>(null)

// Persona & Docs drafts
const userNameDraft = ref(props.identity.userName || props.identity.displayName)
const nameDraft = ref(props.identity.displayName)
const agentNameDraft = ref(props.identity.agentName || 'Kubor')
const agentEmojiDraft = ref(props.identity.agentEmoji || '🫧')
const identityMdDraft = ref(props.identity.identityMd || DEFAULT_IDENTITY_MD)
const soulMdDraft = ref(props.identity.soulMd || DEFAULT_SOUL_MD)
const memoryMdDraft = ref(memoriesToMarkdown(props.agentState.memories))

// Memory drafts
const newMemoryDraft = ref('')
const editingMemoryId = ref<string | null>(null)
const editingMemoryContent = ref('')

// Source drafts
const sourceUrlDraft = ref('')
const sourceKeywordsDraft = ref('')
const sourceError = ref('')

const tabs = computed(() => [
  { id: 'persona' as const, label: t('settings.tabs.persona'), icon: Fingerprint },
  { id: 'memory' as const, label: t('settings.tabs.memory'), icon: Brain },
  { id: 'canvas' as const, label: t('settings.tabs.canvas'), icon: LayoutGrid },
  { id: 'general' as const, label: t('settings.tabs.general'), icon: Globe },
  { id: 'account' as const, label: t('settings.tabs.account'), icon: ShieldCheck }
])

const focusedDefinition = computed(() => getKuboAgentPresetDefinition(props.agentPresets.focusedPresetId))
const focusedPreset = computed(() => props.agentPresets.presets[props.agentPresets.focusedPresetId])
const previewIdentity = computed(() => mapKuboAgentPresetToIdentity(props.identity, focusedPreset.value))
const isLockedPreview = computed(() => focusedDefinition.value.locked)
const agentThemeStyle = computed(() => ({
  '--agent-color': focusedDefinition.value.color,
  '--agent-soft': `${focusedDefinition.value.color}18`,
  '--agent-deep': `color-mix(in srgb, ${focusedDefinition.value.color} 76%, #111827)`
}))
const energyOptions = computed(() => focusedDefinition.value.energyKeys.map((key) => t(key)))
let swipeStart: { x: number; y: number; index: number } | null = null
const swipeOffset = ref(0)
const swiping = ref(false)

const activeTabIndex = computed(() => Math.max(0, tabs.value.findIndex((t) => t.id === activeSection.value)))

function selectSection(nextSection: SettingsSection) {
  if (nextSection === activeSection.value) return
  avatarMenuOpen.value = false
  const prevIdx = tabs.value.findIndex((t) => t.id === activeSection.value)
  const nextIdx = tabs.value.findIndex((t) => t.id === nextSection)
  tabSlideTransitionName.value = nextIdx >= prevIdx ? 'kubo-tab-next' : 'kubo-tab-prev'
  activeSection.value = nextSection
}

function openDocEditor(kind: 'identity' | 'soul' | 'memory', event?: MouseEvent) {
  if (isLockedPreview.value) return
  const trigger = event?.currentTarget as HTMLElement | null
  const hubEl = hubSectionRef.value
  if (trigger && hubEl) {
    const btnRect = trigger.getBoundingClientRect()
    const hubRect = hubEl.getBoundingClientRect()
    const cx = Math.round(btnRect.left + btnRect.width / 2 - hubRect.left)
    const cy = Math.round(btnRect.top + btnRect.height / 2 - hubRect.top)
    editorTransformOrigin.value = `${cx}px ${cy}px`
  } else {
    editorTransformOrigin.value = '50% 50%'
  }
  if (kind === 'memory') {
    memoryMdDraft.value = memoriesToMarkdown(props.agentState.memories)
  }
  activeDocEditor.value = kind
}

function syncDraftsFromProps() {
  const preview = mapKuboAgentPresetToIdentity(props.identity, props.agentPresets.presets[props.agentPresets.focusedPresetId])
  userNameDraft.value = preview.userName || preview.displayName
  nameDraft.value = preview.displayName
  agentNameDraft.value = preview.agentName || 'Kubor'
  agentEmojiDraft.value = preview.agentEmoji || '🫧'
  identityMdDraft.value = preview.identityMd || DEFAULT_IDENTITY_MD
  soulMdDraft.value = preview.soulMd || DEFAULT_SOUL_MD
  memoryMdDraft.value = memoriesToMarkdown(props.agentState.memories)
}

watch(() => props.open, (isOpen) => {
  avatarMenuOpen.value = false
  if (isOpen) {
    activeSection.value = props.initialSection ?? 'persona'
    activeDocEditor.value = null
    syncDraftsFromProps()
  }
})

watch(() => props.initialSection, (nextSection) => {
  avatarMenuOpen.value = false
  if (props.open && nextSection) {
    activeSection.value = nextSection
    activeDocEditor.value = null
  }
})

watch(() => props.identity, () => {
  syncDraftsFromProps()
}, { deep: true })

watch(() => props.agentPresets.focusedPresetId, () => {
  activeDocEditor.value = null
  avatarMenuOpen.value = false
  swipeOffset.value = 0
  syncDraftsFromProps()
})

watch(() => props.agentState.memories, () => {
  if (activeDocEditor.value !== 'memory') {
    memoryMdDraft.value = memoriesToMarkdown(props.agentState.memories)
  }
}, { deep: true })

const initials = computed(() => getAvatarInitials(props.identity.displayName))

const statusSummary = computed(() => {
  if (isLockedPreview.value) return t(focusedDefinition.value.statusKey)
  if (props.isAuthenticated) {
    return props.accountSyncStatus === 'synced' ? t('settings.cloudSynced') : t('settings.accountConnected')
  }
  return t('settings.localSpace', { count: props.cardCount })
})

const identityPreviewText = computed(() => {
  const lines = (previewIdentity.value.identityMd || DEFAULT_IDENTITY_MD)
    .split('\n')
    .map((line) => line.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '').replace(/\*\*/g, '').trim())
    .filter(Boolean)
  return lines.slice(1, 4).join(' · ') || t('settings.identityFallback')
})

const latestMemoryDate = computed(() => {
  const latest = props.agentState.memories[0]?.createdAt
  return formatIdentityDate(latest)
})
const soulFormattedDate = computed(() => formatIdentityDate(previewIdentity.value.soulUpdatedAt))

function toggleAvatarMenu() {
  if (isLockedPreview.value) return
  avatarMenuOpen.value = !avatarMenuOpen.value
}

function handleAvatarMenuPointerDown(event: PointerEvent) {
  if (!avatarMenuOpen.value) return
  const target = event.target as Node | null
  if (!target) return
  if (avatarMenuTriggerRef.value?.contains(target) || avatarMenuRef.value?.contains(target)) return
  avatarMenuOpen.value = false
}

function triggerAvatarUpload() {
  if (isLockedPreview.value) return
  avatarMenuOpen.value = false
  avatarInputRef.value?.click()
}

function handleAvatarFileChange(event: Event) {
  if (isLockedPreview.value) return
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !file.type.startsWith('image/')) return
  const reader = new FileReader()
  reader.onload = () => {
    const dataUrl = typeof reader.result === 'string' ? reader.result : ''
    if (!dataUrl) return
    emit('update:identity', {
      ...props.identity,
      agentAvatarUrl: dataUrl
    })
    emit('saved-feedback', t('settings.agentAvatarUpdated'))
  }
  reader.readAsDataURL(file)
  input.value = ''
}

function showKuborStaticAvatar() {
  if (isLockedPreview.value) return
  avatarMenuOpen.value = false
  emit('update:identity', {
    ...previewIdentity.value,
    agentAvatarUrl: props.agentPresets.presets.kubor.agentAvatarUrl || focusedDefinition.value.avatarUrl
  })
}

function showKuborOrbAvatar() {
  if (isLockedPreview.value) return
  avatarMenuOpen.value = false
  emit('update:identity', {
    ...previewIdentity.value,
    agentAvatarUrl: ''
  })
}

async function focusPreset(id: KuboAgentPresetId) {
  if (id === props.agentPresets.focusedPresetId) return
  emit('focus-agent-preset', id)
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      await Haptics.impact({ style: ImpactStyle.Light })
    } catch {
      return
    }
  }
}

async function copyShareConfig() {
  const payload = [
    `# ${previewIdentity.value.agentName || 'Kubor'} ${previewIdentity.value.agentEmoji || '🫧'}`,
    '',
    previewIdentity.value.identityMd || DEFAULT_IDENTITY_MD,
    '',
    previewIdentity.value.soulMd || DEFAULT_SOUL_MD,
    '',
    memoriesToMarkdown(props.agentState.memories)
  ].join('\n')
  try {
    await navigator.clipboard?.writeText(payload)
    shareCopied.value = true
    emit('saved-feedback', t('settings.copied'))
    window.setTimeout(() => {
      shareCopied.value = false
    }, 1600)
  } catch {
    return
  }
}

function saveIdentityDoc() {
  const activePreset = props.agentPresets.presets[props.agentPresets.activePresetId]
  const nextAgentName = agentNameDraft.value.trim() || activePreset.agentName
  const nextEmoji = agentEmojiDraft.value.trim() || activePreset.agentEmoji
  emit('update:identity', {
    ...props.identity,
    agentName: nextAgentName,
    agentEmoji: nextEmoji,
    identityMd: identityMdDraft.value,
    identityUpdatedAt: new Date().toISOString()
  })
  activeDocEditor.value = null
  emit('saved-feedback', t('settings.identitySaved'))
}

function saveSoulDoc() {
  emit('update:identity', {
    ...props.identity,
    soulMd: soulMdDraft.value,
    soulUpdatedAt: new Date().toISOString()
  })
  activeDocEditor.value = null
  emit('saved-feedback', t('settings.soulSaved'))
}

function saveMemoryDoc() {
  emit('save-memory-md', memoryMdDraft.value)
  activeDocEditor.value = null
  emit('saved-feedback', t('settings.memorySaved'))
}





function handleUserAvatarFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !file.type.startsWith('image/')) return
  const reader = new FileReader()
  reader.onload = () => {
    const dataUrl = typeof reader.result === 'string' ? reader.result : ''
    if (!dataUrl) return
    emit('update:identity', { ...props.identity, userAvatarUrl: dataUrl })
    emit('saved-feedback', t('settings.userAvatarUpdated'))
  }
  reader.readAsDataURL(file)
  input.value = ''
}

function resetUserAvatar() {
  emit('update:identity', { ...props.identity, userAvatarUrl: undefined })
  emit('saved-feedback', t('settings.userAvatarReset'))
}

function saveUserName() {
  const clean = userNameDraft.value.trim()
  if (!clean) return
  emit('update:identity', { ...props.identity, userName: clean })
  emit('saved-feedback', t('settings.userNameUpdated'))
}

function saveWorkspaceName() {
  const clean = nameDraft.value.trim()
  if (!clean) return
  emit('update:identity', { ...props.identity, displayName: clean })
  emit('saved-feedback', t('settings.workspaceNameUpdated'))
}

function setPersonalityTrait(trait: KuboPersonalityTrait, value: number) {
  if (isLockedPreview.value) return
  emit('update:canvasSettings', {
    ...props.canvasSettings,
    personality: {
      ...props.canvasSettings.personality,
      [trait]: value
    }
  })
}

function submitNewMemory() {
  const content = newMemoryDraft.value.trim()
  if (!content) return
  emit('add-memory', content)
  newMemoryDraft.value = ''
  emit('saved-feedback', t('settings.memoryAdded'))
}

function startEditMemory(memory: AgentMemory) {
  editingMemoryId.value = memory.id
  editingMemoryContent.value = memory.content
}

function saveEditMemory(id: string) {
  const content = editingMemoryContent.value.trim()
  if (!content) return
  emit('update-memory', { id, content })
  editingMemoryId.value = null
  editingMemoryContent.value = ''
  emit('saved-feedback', t('settings.memoryUpdated'))
}

function submitSource() {
  sourceError.value = ''
  const raw = sourceUrlDraft.value.trim()
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('bad protocol')
  } catch {
    sourceError.value = t('settings.invalidSource')
    return
  }
  const keywords = [...new Set(sourceKeywordsDraft.value.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean))]
  emit('add-source', { url: raw, keywords })
  sourceUrlDraft.value = ''
  sourceKeywordsDraft.value = ''
  emit('saved-feedback', t('settings.sourceAdded'))
}

function startPersonaSwipe(event: PointerEvent) {
  if (!props.isMobile || activeSection.value !== 'persona' || event.button !== 0 || activeDocEditor.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, textarea, select, a, [role="slider"], [data-kubo-swipe-lock]')) return
  swipeStart = {
    x: event.clientX,
    y: event.clientY,
    index: KUBO_AGENT_PRESET_IDS.indexOf(props.agentPresets.focusedPresetId)
  }
  swipeOffset.value = 0
  swiping.value = false
  profileBodyRef.value?.setPointerCapture(event.pointerId)
}

function movePersonaSwipe(event: PointerEvent) {
  if (!swipeStart) return
  const dx = event.clientX - swipeStart.x
  const dy = event.clientY - swipeStart.y
  if (!swiping.value && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) swiping.value = true
  if (swiping.value) swipeOffset.value = dx * 0.42
}

function endPersonaSwipe(event: PointerEvent) {
  if (!swipeStart) return
  profileBodyRef.value?.releasePointerCapture(event.pointerId)
  const dx = event.clientX - swipeStart.x
  const dy = event.clientY - swipeStart.y
  const shouldSwitch = swiping.value && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2
  const start = swipeStart
  swipeStart = null
  swiping.value = false
  swipeOffset.value = 0
  if (!shouldSwitch) return
  const nextIndex = snapCompassIndex(start.index, dx < 0 ? 1 : -1, KUBO_AGENT_PRESET_IDS.length)
  void focusPreset(KUBO_AGENT_PRESET_IDS[nextIndex])
}

function cancelPersonaSwipe() {
  swipeStart = null
  swiping.value = false
  swipeOffset.value = 0
}

function handleHubEscape(event: KeyboardEvent) {
  if (!props.open || event.key !== 'Escape' || event.isComposing) return
  if (avatarMenuOpen.value) {
    avatarMenuOpen.value = false
    return
  }
  if (activeDocEditor.value) {
    activeDocEditor.value = null
    return
  }
  emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', handleHubEscape)
  document.addEventListener('pointerdown', handleAvatarMenuPointerDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleHubEscape)
  document.removeEventListener('pointerdown', handleAvatarMenuPointerDown)
})
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-260 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 scale-[0.97]"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-180 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-[0.97]"
    >
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#f5f5f2] text-zinc-900 sm:items-center sm:justify-center sm:bg-zinc-950/20 sm:p-6 sm:backdrop-blur-sm dark:bg-[#111214] dark:text-zinc-100 dark:sm:bg-black/60"
        @click.self="emit('close')"
      >
        <section
          ref="hubSectionRef"
          role="dialog"
          aria-modal="true"
          :aria-label="t('settings.title')"
          data-testid="kubo-settings-hub"
          class="relative flex min-h-dvh w-full flex-col bg-[#f5f5f2] text-zinc-900 sm:min-h-0 sm:h-[88dvh] sm:max-h-[760px] sm:max-w-[540px] sm:overflow-y-auto sm:rounded-[34px] sm:bg-[#f8f8f6] sm:[--kubo-scrim-rgb:248,248,246] sm:shadow-[0_28px_72px_rgba(24,24,27,0.16)] dark:bg-[#111214] dark:text-zinc-100 dark:sm:bg-[#18191d] dark:sm:[--kubo-scrim-rgb:24,25,29] dark:sm:shadow-[0_28px_72px_rgba(0,0,0,0.65)]"
        >
          <!-- Hidden Avatar Upload Inputs -->
          <input
            v-if="!isLockedPreview"
            ref="avatarInputRef"
            type="file"
            accept="image/*"
            class="hidden"
            @change="handleAvatarFileChange"
          />
          <input
            ref="userAvatarInputRef"
            type="file"
            accept="image/*"
            class="hidden"
            @change="handleUserAvatarFileChange"
          />


          <!-- Top Action Bar with Seamless Progressive Edge Blur -->
          <header class="sticky top-0 z-20 px-5 pt-4 pb-2 sm:px-6 sm:pt-5">
            <div
              aria-hidden="true"
              class="kubo-progressive-blur-top pointer-events-none absolute inset-x-0 top-0 h-24 sm:rounded-t-[34px]"
            ></div>
            <div class="relative z-10 flex items-center justify-between">
              <button
                v-if="activeDocEditor"
                type="button"
                data-testid="settings-doc-back"
                :aria-label="t('settings.docBack')"
                class="kubo-glass inline-flex h-10 items-center gap-1.5 rounded-full pr-3.5 pl-2.5 text-xs font-semibold text-zinc-800 transition hover:scale-[1.03] active:scale-95 dark:text-zinc-100"
                @click="activeDocEditor = null"
              >
                <ArrowLeft class="h-4 w-4" />
                <span>{{ t('common.back') }}</span>
              </button>
              <button
                v-else
                type="button"
                data-testid="settings-close-button"
                :aria-label="t('settings.close')"
                class="kubo-glass flex h-10 w-10 items-center justify-center rounded-full text-zinc-700 transition hover:scale-105 hover:text-zinc-950 active:scale-95 dark:text-zinc-200 dark:hover:text-white"
                @click="emit('close')"
              >
                <X class="h-4.5 w-4.5" />
              </button>

              <button
                type="button"
                data-testid="settings-share-config"
                :aria-label="t('settings.copyConfig')"
                class="kubo-glass flex h-10 w-10 items-center justify-center rounded-full text-zinc-700 transition hover:scale-105 hover:text-[#02A3FE] active:scale-95 dark:text-zinc-200"
                @click="copyShareConfig"
              >
                <Check v-if="shareCopied" class="h-4.5 w-4.5 text-[#02A3FE]" />
                <Share v-else class="h-4 w-4" />
              </button>
            </div>
          </header>

          <!-- Sub-View: IDENTITY.md / SOUL.md / MEMORY.md Dedicated Editor with Zoom Transition -->
          <Transition
            enter-active-class="transition duration-260 ease-[cubic-bezier(0.22,1,0.36,1)]"
            enter-from-class="opacity-0 scale-[0.6]"
            enter-to-class="opacity-100 scale-100"
            leave-active-class="pointer-events-none absolute inset-x-0 top-16 z-10 transition duration-150 ease-in"
            leave-from-class="opacity-100 scale-100"
            leave-to-class="opacity-0 scale-[0.94]"
          >
            <div
              v-if="activeDocEditor"
              key="doc-editor"
              data-testid="settings-doc-editor"
              :style="{ transformOrigin: editorTransformOrigin }"
              class="flex flex-1 flex-col bg-[#f5f5f2] px-6 pt-2 pb-8 sm:bg-[#f8f8f6] dark:bg-[#111214] dark:sm:bg-[#18191d]"
            >
              <div class="border-b border-zinc-900/8 pb-4 dark:border-white/10">
                <p
                  class="text-[11px] font-semibold tracking-wider"
                  :class="activeDocEditor === 'memory' ? 'text-violet-600 dark:text-violet-400' : 'text-[#02A3FE]'"
                >
                  {{ activeDocEditor === 'identity' ? 'IDENTITY.md' : activeDocEditor === 'soul' ? 'SOUL.md' : 'MEMORY.md' }}
                </p>
                <h2 class="mt-1 text-xl font-bold tracking-tight text-zinc-950 dark:text-white">
                  {{
                    activeDocEditor === 'identity'
                      ? t('settings.identityTitle')
                      : activeDocEditor === 'soul'
                        ? t('settings.soulTitle')
                        : t('settings.memoryTitle')
                  }}
                </h2>
              </div>

              <div v-if="activeDocEditor === 'identity'" class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label class="space-y-1 text-xs sm:col-span-2">
                  <span class="font-medium text-zinc-500 dark:text-zinc-400">{{ t('settings.agentName') }}</span>
                  <input
                    v-model="agentNameDraft"
                    type="text"
                    data-testid="identity-agent-name-input"
                    placeholder="Kubor"
                    class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-medium text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                  />
                </label>
                <label class="space-y-1 text-xs">
                  <span class="font-medium text-zinc-500 dark:text-zinc-400">{{ t('settings.agentEmoji') }}</span>
                  <input
                    v-model="agentEmojiDraft"
                    type="text"
                    data-testid="identity-emoji-input"
                    maxlength="6"
                    placeholder="🫧"
                    class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-center text-base text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                  />
                </label>
              </div>

              <div class="mt-4 flex flex-1 flex-col">
                <label class="mb-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {{
                    activeDocEditor === 'identity'
                      ? t('settings.identityContent')
                      : activeDocEditor === 'soul'
                        ? t('settings.soulContent')
                        : t('settings.memoryContent')
                  }}
                </label>
                <textarea
                  v-if="activeDocEditor === 'identity'"
                  v-model="identityMdDraft"
                  data-testid="identity-md-textarea"
                  rows="11"
                  class="w-full flex-1 rounded-2xl bg-white p-4 font-mono-tabular text-xs leading-relaxed text-zinc-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-200"
                ></textarea>
                <textarea
                  v-else-if="activeDocEditor === 'soul'"
                  v-model="soulMdDraft"
                  data-testid="soul-md-textarea"
                  rows="12"
                  class="w-full flex-1 rounded-2xl bg-white p-4 font-mono-tabular text-xs leading-relaxed text-zinc-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-200"
                ></textarea>
                <textarea
                  v-else
                  v-model="memoryMdDraft"
                  data-testid="memory-md-textarea"
                  rows="12"
                  class="w-full flex-1 rounded-2xl bg-white p-4 font-mono-tabular text-xs leading-relaxed text-zinc-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-violet-500/35 dark:bg-[#23252b] dark:text-zinc-200"
                ></textarea>
              </div>

              <div class="mt-5 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  class="rounded-full bg-zinc-200/75 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/15"
                  @click="activeDocEditor = null"
                >
                  {{ t('common.cancel') }}
                </button>
                <button
                  type="button"
                  :data-testid="activeDocEditor === 'identity' ? 'save-identity-md' : activeDocEditor === 'soul' ? 'save-soul-md' : 'save-memory-md'"
                  class="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold text-white shadow-sm transition"
                  :class="activeDocEditor === 'memory' ? 'bg-violet-600 hover:bg-violet-700' : 'bg-[#02A3FE] hover:bg-[#0093e6]'"
                  @click="activeDocEditor === 'identity' ? saveIdentityDoc() : activeDocEditor === 'soul' ? saveSoulDoc() : saveMemoryDoc()"
                >
                  <Check class="h-3.5 w-3.5" />
                  {{ t('common.saveChanges') }}
                </button>
              </div>
            </div>
          </Transition>

          <!-- Main Profile-First Settings Body -->
          <div
            ref="profileBodyRef"
            v-show="!activeDocEditor"
            class="flex flex-1 flex-col px-6 pt-1 pb-10"
            :class="isMobile && activeSection === 'persona' ? 'touch-pan-y' : ''"
            :style="swipeOffset ? { transform: `translateX(${swipeOffset}px)`, opacity: String(1 - Math.abs(swipeOffset) / 700) } : undefined"
            @pointerdown="startPersonaSwipe"
            @pointermove="movePersonaSwipe"
            @pointerup="endPersonaSwipe"
            @pointercancel="cancelPersonaSwipe"
          >
              <!-- Hero Avatar & Agent Title -->
              <div class="flex flex-col items-center text-center" :style="agentThemeStyle">
                <div class="relative">
                  <div
                    class="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-[#f8f8f6] ring-1 ring-zinc-900/6 shadow-[0_12px_32px_rgba(24,24,27,0.08)] dark:bg-[#23252b] dark:ring-white/10 dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
                  >
                    <img
                      v-if="previewIdentity.agentAvatarUrl"
                      :src="previewIdentity.agentAvatarUrl"
                      :alt="previewIdentity.agentName || 'Kubor'"
                      class="h-full w-full object-cover"
                    />
                    <KuboOrb
                      v-else
                      size="fab"
                      :mood="orbMood"
                      :interactive="false"
                      class="!h-24 !w-24 !shadow-none !ring-0"
                    />
                  </div>
                  <template v-if="!isLockedPreview">
                    <button
                      ref="avatarMenuTriggerRef"
                      type="button"
                      data-testid="open-agent-avatar-menu"
                      :aria-label="t('settings.agentAvatarMenu')"
                      aria-haspopup="menu"
                      :aria-expanded="avatarMenuOpen"
                      aria-controls="agent-avatar-menu"
                      class="kubo-glass absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full text-zinc-700 transition hover:scale-105 active:scale-95 dark:text-zinc-200"
                      @click="toggleAvatarMenu"
                    >
                      <Pencil class="h-3.5 w-3.5" />
                    </button>
                    <Transition
                      enter-active-class="transition duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      enter-from-class="opacity-0 translate-y-2 scale-[0.97]"
                      enter-to-class="opacity-100 translate-y-0 scale-100"
                      leave-active-class="transition duration-140 ease-in"
                      leave-from-class="opacity-100 translate-y-0 scale-100"
                      leave-to-class="opacity-0 translate-y-1 scale-[0.98]"
                    >
                      <div
                        v-if="avatarMenuOpen"
                        id="agent-avatar-menu"
                        ref="avatarMenuRef"
                        role="menu"
                        :aria-label="t('settings.agentAvatarMenu')"
                        data-testid="agent-avatar-menu"
                        class="kubo-glass p-1.5 text-zinc-900 dark:text-zinc-100"
                        :class="isMobile
                          ? 'fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[60] rounded-[24px]'
                          : 'absolute top-[calc(100%+0.75rem)] right-0 z-30 w-44 rounded-[22px]'"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="use-static-avatar"
                          class="flex min-h-10 w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 transition hover:bg-white/75 active:scale-[0.98] dark:text-zinc-200 dark:hover:bg-white/10"
                          @click="showKuborStaticAvatar"
                        >
                          <Image class="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                          <span>{{ t('settings.showStaticAvatar') }}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="use-orb-avatar"
                          class="flex min-h-10 w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 transition hover:bg-white/75 active:scale-[0.98] dark:text-zinc-200 dark:hover:bg-white/10"
                          @click="showKuborOrbAvatar"
                        >
                          <Orbit class="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                          <span>{{ t('settings.showOrbAvatar') }}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="upload-agent-avatar"
                          class="flex min-h-10 w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 transition hover:bg-white/75 active:scale-[0.98] dark:text-zinc-200 dark:hover:bg-white/10"
                          @click="triggerAvatarUpload"
                        >
                          <Image class="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                          <span>{{ t('settings.uploadAgentAvatar') }}</span>
                        </button>
                      </div>
                    </Transition>
                  </template>
                </div>

                <h1 class="mt-3 text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                  {{ previewIdentity.agentName || 'Kubor' }}
                </h1>
                <p class="mt-1 text-xs font-medium" :class="isLockedPreview ? '' : 'text-zinc-500 dark:text-zinc-400'" :style="isLockedPreview ? { color: focusedDefinition.color } : undefined">
                  {{ statusSummary }}
                </p>

                <!-- Horizontal Liquid Glass Icon Switcher with Sliding Pill -->
                <nav
                  :aria-label="t('settings.switchView')"
                  class="kubo-glass relative mt-5 inline-flex items-center gap-1 rounded-full p-1.5"
                >
                  <span
                    aria-hidden="true"
                    data-testid="settings-tab-slider"
                    class="pointer-events-none absolute top-1.5 left-1.5 h-9 w-12 rounded-full bg-zinc-900 shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-white"
                    :style="{ transform: `translateX(${activeTabIndex * 52}px)` }"
                  ></span>
                  <button
                    v-for="tab in tabs"
                    :key="tab.id"
                    type="button"
                    :data-testid="`settings-tab-${tab.id}`"
                    :aria-label="tab.label"
                    :title="tab.label"
                    class="relative z-10 flex h-9 w-12 items-center justify-center rounded-full transition-colors duration-200"
                    :class="activeSection === tab.id ? 'text-white dark:text-zinc-950' : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
                    @click="selectSection(tab.id)"
                  >
                    <component :is="tab.icon" class="h-4 w-4" :style="tab.id === 'persona' ? { color: focusedDefinition.color } : undefined" />
                  </button>
                </nav>
              </div>

              <!-- Directional Horizontal Sliding Tab Body -->
              <Transition :name="tabSlideTransitionName" mode="out-in">
                <!-- TAB 1: PERSONA -->
                <div v-if="activeSection === 'persona'" key="persona" class="mt-7 flex flex-1 flex-col" :style="agentThemeStyle">
                  <div class="mt-1 space-y-4">
                    <div>
                      <h2 class="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
                        {{ previewIdentity.agentName || 'Kubor' }}
                        <span class="ml-1 text-base">{{ previewIdentity.agentEmoji || '🫧' }}</span>
                      </h2>
                      <p class="mt-1 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {{ identityPreviewText }}
                      </p>
                    </div>

                    <div>
                      <p class="text-[11px] font-semibold tracking-wider" :style="{ color: focusedDefinition.color }">VIBE</p>
                      <p class="mt-1 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {{ t(focusedDefinition.vibeKey) }}
                      </p>
                    </div>

                    <div class="rounded-[24px] border border-zinc-900/8 bg-white/70 px-4 shadow-[0_2px_12px_rgba(24,24,27,0.04)] dark:border-white/10 dark:bg-[#23252b]/70">
                      <DiscreteSlider
                        :model-value="focusedPreset.personality.energy"
                        :label="t('settings.energy')"
                        :options="energyOptions"
                        :color="focusedDefinition.color"
                        :avatar-url="previewIdentity.agentAvatarUrl || focusedDefinition.avatarUrl"
                        :disabled="isLockedPreview"
                        test-id="personality-energy"
                        @update:model-value="setPersonalityTrait('energy', $event)"
                      />
                    </div>

                    <button
                      v-if="!isLockedPreview"
                      type="button"
                      data-testid="toggle-quick-persona-edit"
                      class="kubo-glass flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full text-xs font-semibold text-zinc-800 transition hover:bg-white active:scale-[0.98] dark:text-zinc-100 dark:hover:bg-white/15"
                      @click="openDocEditor('identity', $event)"
                    >
                      <Pencil class="h-3.5 w-3.5" />
                      <span>{{ t('settings.edit') }}</span>
                    </button>
                  </div>

                  <div class="mt-6 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      data-testid="open-soul-md-card"
                      :disabled="isLockedPreview"
                      class="group relative flex min-h-[156px] sm:min-h-[172px] flex-col justify-between overflow-hidden rounded-[24px] p-4 sm:p-5 text-left text-white transition duration-200"
                      :class="isLockedPreview ? 'cursor-default opacity-90' : 'shadow-[0_14px_30px_rgba(29,78,216,0.24)] hover:-translate-y-0.5 active:scale-[0.98]'"
                      :style="{ background: `linear-gradient(145deg, ${focusedDefinition.color} 0%, var(--agent-deep) 58%, color-mix(in srgb, ${focusedDefinition.color} 35%, #111827) 100%)` }"
                      @click="openDocEditor('soul', $event)"
                    >
                      <div
                        aria-hidden="true"
                        class="pointer-events-none absolute -top-10 -right-8 h-32 w-32 rounded-full bg-white/20 blur-xl transition duration-300 group-hover:scale-110"
                      ></div>
                      <div class="relative z-10">
                        <h3 class="text-[15px] sm:text-base font-bold tracking-tight">SOUL.md</h3>
                        <p class="mt-1.5 text-[11px] leading-snug text-white/85">
                          {{ t('settings.soulCardDescription') }}
                        </p>
                      </div>
                      <div class="relative z-10 flex items-end justify-between">
                        <span class="font-mono-tabular text-[11px] font-medium text-white/80">
                          {{ soulFormattedDate }}
                        </span>
                        <KuboSoulCrestIcon />
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid="open-memory-md-card"
                      :disabled="isLockedPreview"
                      class="group relative flex min-h-[156px] sm:min-h-[172px] flex-col justify-between overflow-hidden rounded-[24px] p-4 sm:p-5 text-left text-white transition duration-200"
                      :class="isLockedPreview ? 'cursor-default opacity-90' : 'shadow-[0_14px_30px_rgba(109,40,217,0.28)] hover:-translate-y-0.5 active:scale-[0.98]'"
                      :style="{ background: `linear-gradient(145deg, color-mix(in srgb, ${focusedDefinition.color} 62%, #7c3aed) 0%, color-mix(in srgb, ${focusedDefinition.color} 55%, #4c1d95) 55%, color-mix(in srgb, ${focusedDefinition.color} 25%, #111827) 100%)` }"
                      @click="openDocEditor('memory', $event)"
                    >
                      <div
                        aria-hidden="true"
                        class="pointer-events-none absolute -bottom-10 -left-8 h-32 w-32 rounded-full bg-white/20 blur-xl transition duration-300 group-hover:scale-110"
                      ></div>
                      <div class="relative z-10">
                        <h3 class="text-[15px] sm:text-base font-bold tracking-tight">MEMORY.md</h3>
                        <p class="mt-1.5 text-[11px] leading-snug text-white/85">
                          {{ t('settings.memoryCardDescription') }}
                        </p>
                      </div>
                      <div class="relative z-10 flex items-end justify-between">
                        <span class="font-mono-tabular text-[11px] font-medium text-white/80">
                          {{ latestMemoryDate }}
                        </span>
                        <KuboMemoryCrestIcon />
                      </div>
                    </button>
                  </div>

                  <div class="mt-5" data-kubo-swipe-lock>
                    <KuboAgentCompass
                      :agent-presets="agentPresets"
                      @focus="focusPreset"
                      @unlock="emit('unlock-agent-preset', $event)"
                    />
                  </div>
                </div>

            <!-- TAB 2: MEMORY & SOURCES -->
            <div v-else-if="activeSection === 'memory'" key="memory" class="mt-6 space-y-6">
              <div>
                <h2 class="border-b border-zinc-900/8 pb-2 text-xs font-semibold text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                  {{ t('settings.memories', { count: agentState.memories.length }) }}
                </h2>
                <form class="mt-3 flex gap-2" @submit.prevent="submitNewMemory">
                  <input
                    v-model="newMemoryDraft"
                    type="text"
                    :placeholder="t('settings.memoryPlaceholder')"
                    class="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    :disabled="!newMemoryDraft.trim()"
                    class="rounded-2xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 dark:bg-[#02A3FE]"
                  >
                    {{ t('settings.remember') }}
                  </button>
                </form>

                <ul v-if="agentState.memories.length > 0" class="mt-2 divide-y divide-zinc-900/6 dark:divide-white/8">
                  <li v-for="memory in agentState.memories" :key="memory.id" class="py-3 text-xs">
                    <template v-if="editingMemoryId === memory.id">
                      <textarea v-model="editingMemoryContent" rows="2" class="w-full rounded-xl bg-white p-2.5 text-xs focus:outline-none dark:bg-[#23252b] dark:text-zinc-100"></textarea>
                      <div class="mt-2 flex justify-end gap-2">
                        <button type="button" class="px-2 py-1 text-zinc-500" @click="editingMemoryId = null">取消</button>
                        <button type="button" class="rounded-lg bg-[#02A3FE] px-3 py-1 text-white" @click="saveEditMemory(memory.id)">{{ t('common.save') }}</button>
                      </div>
                    </template>
                    <template v-else>
                      <p class="text-[13px] text-zinc-800 dark:text-zinc-200">{{ memory.content }}</p>
                      <div class="mt-1 flex items-center justify-between text-[11px] text-zinc-400">
                        <span>{{ memory.source === 'user' ? t('settings.manual') : t('settings.assistant') }}</span>
                        <div class="flex gap-3">
                          <button type="button" class="hover:text-zinc-800 dark:hover:text-white" @click="startEditMemory(memory)">{{ t('common.edit') }}</button>
                          <button type="button" class="hover:text-red-500" @click="emit('delete-memory', memory.id)">{{ t('common.delete') }}</button>
                        </div>
                      </div>
                    </template>
                  </li>
                </ul>
                <p v-else class="py-4 text-xs text-zinc-400">{{ t('settings.noMemories') }}</p>
              </div>

              <div>
                <div class="flex items-center justify-between border-b border-zinc-900/8 pb-2 dark:border-white/10">
                  <h2 class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {{ t('settings.sources', { count: agentState.sources.length }) }}
                  </h2>
                  <button
                    type="button"
                    :disabled="scanning || agentState.sources.length === 0"
                    class="text-xs font-medium text-[#02A3FE] hover:underline disabled:opacity-40"
                    @click="emit('scan-sources')"
                  >
                    {{ scanning ? t('settings.checking') : t('settings.checkNow') }}
                  </button>
                </div>

                <form class="mt-3 space-y-2" @submit.prevent="submitSource">
                  <input
                    v-model="sourceUrlDraft"
                    type="url"
                    :placeholder="t('settings.sourceUrlPlaceholder')"
                    class="w-full rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                    required
                  />
                  <div class="flex gap-2">
                    <input
                      v-model="sourceKeywordsDraft"
                      type="text"
                      :placeholder="t('settings.sourceKeywordsPlaceholder')"
                      class="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                    />
                    <button type="submit" class="rounded-2xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-[#02A3FE]">{{ t('common.add') }}</button>
                  </div>
                  <p v-if="sourceError" class="text-xs text-red-500">{{ sourceError }}</p>
                </form>

                <ul v-if="agentState.sources.length > 0" class="mt-2 divide-y divide-zinc-900/6 dark:divide-white/8">
                  <li
                    v-for="source in agentState.sources"
                    :key="source.id"
                    class="flex items-start justify-between gap-3 py-3 text-xs"
                  >
                    <div class="min-w-0">
                      <p class="truncate font-semibold text-zinc-900 dark:text-zinc-100">{{ source.title || source.url }}</p>
                      <p class="mt-0.5 truncate text-zinc-500 dark:text-zinc-400">{{ source.url }}</p>
                    </div>
                    <button type="button" class="shrink-0 text-zinc-400 hover:text-red-500" @click="emit('remove-source', source.id)">{{ t('common.remove') }}</button>
                  </li>
                </ul>
                <p v-else class="py-3 text-xs text-zinc-400">{{ t('settings.noSources') }}</p>
              </div>
            </div>

            <!-- TAB 3: CANVAS & APPEARANCE SETTINGS -->
            <div v-else-if="activeSection === 'canvas'" key="canvas" class="mt-6">
              <KuboCanvasSettings
                :canvas-settings="canvasSettings"
                :card-count="cardCount"
                :is-desktop="isDesktop"
                :saving-demo-layout="savingDemoLayout"
                @update:canvas-settings="emit('update:canvasSettings', $event)"
                @reset-view="emit('reset-view')"
                @clear-canvas="emit('clear-canvas')"
                @save-demo-layout="emit('save-demo-layout')"
              />
            </div>

            <!-- TAB 4: GENERAL -->
            <div v-else-if="activeSection === 'general'" key="general" class="mt-6 divide-y divide-zinc-900/8 dark:divide-white/10">
              <KuboGeneralSettings :language="language" @update:language="emit('update:language', $event)" />
            </div>

            <!-- TAB 5: ACCOUNT, SYNC & MODEL CONNECTION -->
            <div v-else key="account" class="mt-6 divide-y divide-zinc-900/8 dark:divide-white/10">
              <!-- User Profile & Avatar -->
              <div class="py-4 space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.userProfile') }}</p>
                    <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.userProfileDescription') }}</p>
                  </div>
                  <div class="relative flex items-center gap-2">
                    <div
                      class="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white shadow-sm"
                      :style="identity.userAvatarUrl ? {} : { backgroundColor: identity.avatarTone }"
                    >
                      <img v-if="identity.userAvatarUrl" :src="identity.userAvatarUrl" :alt="t('settings.userAvatar')" class="h-full w-full object-cover" />
                      <template v-else>{{ getAvatarInitials(identity.userName || identity.displayName) }}</template>
                    </div>
                    <button
                      type="button"
                      class="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs hover:bg-zinc-100 dark:bg-[#23252b] dark:text-zinc-200"
                      @click="userAvatarInputRef?.click()"
                    >
                      {{ t('settings.uploadAvatar') }}
                    </button>
                    <button
                      v-if="identity.userAvatarUrl"
                      type="button"
                      class="text-xs text-red-500 hover:underline"
                      @click="resetUserAvatar"
                    >
                      {{ t('common.restore') }}
                    </button>
                  </div>
                </div>
                <form class="flex gap-2 pt-1" @submit.prevent="saveUserName">
                  <input
                    v-model="userNameDraft"
                    type="text"
                    :placeholder="t('settings.nicknamePlaceholder')"
                    class="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                  />
                  <button type="submit" class="rounded-2xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-[#02A3FE]">
                    {{ t('settings.saveName') }}
                  </button>
                </form>
              </div>

              <!-- Workspace Display Name -->
              <div class="py-4 space-y-2.5">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2.5">
                    <span
                      class="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white"
                      :style="{ backgroundColor: identity.avatarTone }"
                    >
                      {{ initials }}
                    </span>
                    <span class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.workspaceName') }}</span>
                  </div>
                  <button
                    type="button"
                    data-testid="regenerate-kuber-name"
                    class="inline-flex items-center gap-1 text-xs font-medium text-[#02A3FE] hover:underline"
                    @click="emit('regenerate-username')"
                  >
                    <RefreshCw class="h-3 w-3" /> {{ t('settings.incrementKuber') }}
                  </button>
                </div>
                <form class="flex gap-2" @submit.prevent="saveWorkspaceName">
                  <input
                    v-model="nameDraft"
                    type="text"
                    placeholder="Kuber123"
                    class="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                  />
                  <button type="submit" class="rounded-2xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-[#02A3FE]">
                    {{ t('common.save') }}
                  </button>
                </form>
              </div>

              <!-- Account Sync -->
              <div class="py-4 space-y-3" data-testid="account-cloud-sync">
                <div>
                  <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.account') }}</p>
                  <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.accountDescription') }}</p>
                </div>

                <form v-if="!isAuthenticated" class="space-y-2.5" @submit.prevent>
                  <input
                    :value="accountEmail"
                    type="email"
                    placeholder="name@example.com"
                    disabled
                    class="w-full rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#23252b] dark:text-zinc-100"
                    @input="emit('update:accountEmail', ($event.target as HTMLInputElement).value)"
                  />
                  <div class="flex gap-2">
                    <input
                      :value="accountCode"
                      type="text"
                      inputmode="numeric"
                      maxlength="6"
                      :placeholder="t('settings.codePlaceholder')"
                      disabled
                      class="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs font-mono-tabular text-zinc-900 shadow-2xs focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#23252b] dark:text-zinc-100"
                      @input="emit('update:accountCode', ($event.target as HTMLInputElement).value)"
                    />
                    <button
                      type="button"
                      disabled
                      class="shrink-0 rounded-2xl bg-white px-3.5 text-xs font-medium text-zinc-800 shadow-2xs hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#23252b] dark:text-zinc-200 dark:hover:bg-white/10"
                      @click="emit('send-code')"
                    >
                      {{ t('settings.sendCode') }}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled
                    class="min-h-[38px] w-full rounded-2xl bg-zinc-900 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#02A3FE]"
                  >
                    {{ t('settings.signInSync') }}
                  </button>
                </form>

                <div v-else class="flex items-center justify-between gap-2 text-xs">
                  <span class="truncate text-zinc-700 dark:text-zinc-300">{{ t('settings.signedIn', { email: accountEmail ? ` · ${accountEmail}` : '' }) }}</span>
                  <div class="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled
                      class="rounded-full bg-white px-3 py-1.5 font-medium text-zinc-800 shadow-2xs disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#23252b] dark:text-zinc-200"
                      @click="emit('sync-now')"
                    >{{ t('settings.sync') }}</button>
                    <button
                      type="button"
                      disabled
                      class="rounded-full bg-red-50 px-3 py-1.5 font-medium text-red-700 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-red-500/15 dark:text-red-400"
                      @click="emit('sign-out')"
                    >{{ t('settings.signOut') }}</button>
                  </div>
                </div>

                <p class="text-[11px] text-zinc-400 dark:text-zinc-500">{{ t('settings.cloudSyncUnavailable') }}</p>
              </div>

              <!-- Notifications & Image Understanding -->
              <div class="py-4 space-y-3">
                <div class="flex items-center justify-between gap-3">
                  <span class="text-xs font-medium text-zinc-700 dark:text-zinc-300">{{ t('settings.analysisDepth') }}</span>
                  <select
                    :value="level"
                    class="rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs focus:outline-none dark:bg-[#23252b] dark:text-zinc-200"
                    @change="emit('update:level', ($event.target as HTMLSelectElement).value as JapaneseLevel)"
                  >
                    <option value="N5">{{ t('settings.basic') }}</option>
                    <option value="N4">{{ t('settings.standard') }}</option>
                    <option value="N3">{{ t('settings.advanced') }}</option>
                  </select>
                </div>

                <div class="flex items-center justify-between gap-3">
                  <span class="text-xs font-medium text-zinc-700 dark:text-zinc-300">{{ t('settings.notifications') }}</span>
                  <button
                    type="button"
                    :disabled="pushBusy || !canConfigurePush"
                    class="rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs disabled:opacity-45 dark:bg-[#23252b] dark:text-zinc-200"
                    @click="emit('toggle-push')"
                  >
                    {{ pushBusy ? t('common.loading') : pushEnabled ? t('common.enabled') : canConfigurePush ? t('settings.enableNotifications') : t('settings.previewDisabled') }}
                  </button>
                </div>
              </div>

               <!-- Model Connection -->
                <div class="py-5 space-y-4">
                  <div>
                    <p class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{{ t('settings.modelConnection') }}</p>
                    <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.modelDescription') }}</p>
                  </div>
                  <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <label class="space-y-1.5 text-xs">
                      <span class="font-medium text-zinc-600 dark:text-zinc-300">{{ t('settings.modelSource') }}</span>
                      <div class="relative">
                        <select
                          :value="provider"
                          class="w-full appearance-none rounded-2xl bg-white px-3.5 py-2.5 pr-9 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                          @change="emit('update:provider', ($event.target as HTMLSelectElement).value as ProviderChoice)"
                        >
                          <option value="deepseek">{{ t('settings.deepseekCloud') }}</option>
                          <option value="lm-studio">{{ t('settings.lmstudioLocal') }}</option>
                        </select>
                        <ChevronDown class="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      </div>
                    </label>
                    <label class="space-y-1.5 text-xs">
                      <span class="font-medium text-zinc-600 dark:text-zinc-300">{{ t('settings.modelId') }}</span>
                      <input
                        :value="modelId"
                        type="text"
                        class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                        @input="emit('update:modelId', ($event.target as HTMLInputElement).value)"
                      />
                    </label>
                    <label class="space-y-1.5 text-xs sm:col-span-2">
                      <span class="font-medium text-zinc-600 dark:text-zinc-300">{{ t('settings.baseUrl') }}</span>
                      <input
                        :value="baseUrl"
                        type="text"
                        class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                        @input="emit('update:baseUrl', ($event.target as HTMLInputElement).value)"
                      />
                    </label>
                    <label class="space-y-1.5 text-xs sm:col-span-2">
                      <span class="font-medium text-zinc-600 dark:text-zinc-300">{{ t('settings.apiKey') }}</span>
                      <input
                        :value="apiKey"
                        type="password"
                        placeholder="sk-..."
                        class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                        @input="emit('update:apiKey', ($event.target as HTMLInputElement).value)"
                      />
                    </label>
                  </div>
                </div>
            </div>
              </Transition>
            </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
