<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  Brain,
  Check,
  Fingerprint,
  LayoutGrid,
  Pencil,
  RefreshCw,
  RotateCcw,
  Share,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-vue-next'
import type { AgentMemory, AgentState } from '../../core/agent-types'
import {
  clampZoom,
  KUBO_MAX_ZOOM,
  KUBO_MIN_ZOOM,
  type CanvasLayoutPreference,
  type CanvasSettings,
  type ThemeMode
} from '../../core/kubo-canvas'
import type { KuboOrbState } from '../../core/kubo-lottie'
import { KUBO_PERSONALITY_TRAIT, type KuboPersonalityTrait } from '../../core/kubo-personality'
import type { JapaneseLevel } from '../../core/types'
import {
  DEFAULT_IDENTITY_MD,
  DEFAULT_SOUL_MD,
  formatIdentityDate,
  getAvatarInitials,
  type KuboIdentity
} from '../../core/kubo-username'
import { memoriesToMarkdown } from '../../core/agent-store'
import DiscreteSlider from './DiscreteSlider.vue'
import KuboOrb from './KuboOrb.vue'

export type SettingsSection = 'persona' | 'memory' | 'canvas' | 'account'

const props = withDefaults(defineProps<{
  open: boolean
  initialSection?: SettingsSection
  identity: KuboIdentity
  canvasSettings: CanvasSettings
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
  accountSyncStatus: 'idle' | 'syncing' | 'synced' | 'error'
  accountError: string
  accountNotice: string
  provider: 'lm-studio' | 'deepseek'
  modelId: string
  baseUrl: string
  apiKey: string
  scanning: boolean
}>(), {
  initialSection: 'persona',
  orbMood: 'idle'
})

const emit = defineEmits<{
  close: []
  'update:identity': [KuboIdentity]
  'regenerate-username': []
  'update:canvasSettings': [CanvasSettings]
  'reset-view': []
  'clear-canvas': []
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
  'update:provider': ['lm-studio' | 'deepseek']
  'update:modelId': [string]
  'update:baseUrl': [string]
  'update:apiKey': [string]
  'save-memory-md': [string]
  'saved-feedback': [string]
}>()

const hubSectionRef = ref<HTMLElement | null>(null)
const activeSection = ref<SettingsSection>(props.initialSection ?? 'persona')
const activeDocEditor = ref<'identity' | 'soul' | 'memory' | null>(null)
const editorTransformOrigin = ref('50% 50%')
const tabSlideTransitionName = ref<'kubo-tab-next' | 'kubo-tab-prev'>('kubo-tab-next')
const confirmClear = ref(false)
const shareCopied = ref(false)
const avatarInputRef = ref<HTMLInputElement | null>(null)
const userAvatarInputRef = ref<HTMLInputElement | null>(null)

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

const tabs = [
  { id: 'persona' as const, label: '身份与人格', icon: Fingerprint },
  { id: 'memory' as const, label: '记忆与关注', icon: Brain },
  { id: 'canvas' as const, label: '画布与视图', icon: LayoutGrid },
  { id: 'account' as const, label: '账号与模型', icon: ShieldCheck }
]

const activeTabIndex = computed(() => Math.max(0, tabs.findIndex((t) => t.id === activeSection.value)))

function selectSection(nextSection: SettingsSection) {
  if (nextSection === activeSection.value) return
  const prevIdx = tabs.findIndex((t) => t.id === activeSection.value)
  const nextIdx = tabs.findIndex((t) => t.id === nextSection)
  tabSlideTransitionName.value = nextIdx >= prevIdx ? 'kubo-tab-next' : 'kubo-tab-prev'
  activeSection.value = nextSection
}

function openDocEditor(kind: 'identity' | 'soul' | 'memory', event?: MouseEvent) {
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
  userNameDraft.value = props.identity.userName || props.identity.displayName
  nameDraft.value = props.identity.displayName
  agentNameDraft.value = props.identity.agentName || 'Kubor'
  agentEmojiDraft.value = props.identity.agentEmoji || '🫧'
  identityMdDraft.value = props.identity.identityMd || DEFAULT_IDENTITY_MD
  soulMdDraft.value = props.identity.soulMd || DEFAULT_SOUL_MD
  memoryMdDraft.value = memoriesToMarkdown(props.agentState.memories)
}

watch(() => props.open, (isOpen) => {
  if (isOpen) {
    activeSection.value = props.initialSection ?? 'persona'
    activeDocEditor.value = null
    confirmClear.value = false
    syncDraftsFromProps()
  }
})

watch(() => props.initialSection, (nextSection) => {
  if (props.open && nextSection) {
    activeSection.value = nextSection
    activeDocEditor.value = null
  }
})

watch(() => props.identity, () => {
  syncDraftsFromProps()
}, { deep: true })

watch(() => props.agentState.memories, () => {
  if (activeDocEditor.value !== 'memory') {
    memoryMdDraft.value = memoriesToMarkdown(props.agentState.memories)
  }
}, { deep: true })

const initials = computed(() => getAvatarInitials(props.identity.displayName))
const zoomPercent = computed(() => Math.round((props.canvasSettings.zoom || 1) * 100))

const statusSummary = computed(() => {
  if (props.isAuthenticated) {
    return props.accountSyncStatus === 'synced' ? '已同步云端' : '账号已连接'
  }
  return `本地空间 · ${props.cardCount} 张卡片`
})

const identityPreviewText = computed(() => {
  const lines = (props.identity.identityMd || DEFAULT_IDENTITY_MD)
    .split('\n')
    .map((line) => line.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '').replace(/\*\*/g, '').trim())
    .filter(Boolean)
  return lines.slice(1, 4).join(' · ') || 'Personal Learning Agent · 住在画布里的个人学习伙伴'
})

const soulPreviewText = computed(() => {
  const lines = (props.identity.soulMd || DEFAULT_SOUL_MD)
    .split('\n')
    .map((line) => line.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '').replace(/\*\*/g, '').trim())
    .filter(Boolean)
  return lines.slice(1, 3).join(' ') || '直接、克制、像朋友一样自然沟通，尊重你的画布留白。'
})

const latestMemoryDate = computed(() => {
  const latest = props.agentState.memories[0]?.createdAt
  return formatIdentityDate(latest)
})
const soulFormattedDate = computed(() => formatIdentityDate(props.identity.soulUpdatedAt))

function triggerAvatarUpload() {
  avatarInputRef.value?.click()
}

function handleAvatarFileChange(event: Event) {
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
    emit('saved-feedback', '助手头像已更新')
  }
  reader.readAsDataURL(file)
  input.value = ''
}

function resetAvatarToOrb() {
  emit('update:identity', {
    ...props.identity,
    agentAvatarUrl: undefined
  })
  emit('saved-feedback', '已恢复 Kubor 形象')
}

async function copyShareConfig() {
  const payload = [
    `# ${props.identity.agentName || 'Kubor'} ${props.identity.agentEmoji || '🫧'}`,
    '',
    props.identity.identityMd || DEFAULT_IDENTITY_MD,
    '',
    props.identity.soulMd || DEFAULT_SOUL_MD,
    '',
    memoriesToMarkdown(props.agentState.memories)
  ].join('\n')
  try {
    await navigator.clipboard?.writeText(payload)
    shareCopied.value = true
    emit('saved-feedback', '已复制设定 Markdown')
    window.setTimeout(() => {
      shareCopied.value = false
    }, 1600)
  } catch {
    return
  }
}

function saveIdentityDoc() {
  const nextAgentName = agentNameDraft.value.trim() || 'Kubor'
  const nextEmoji = agentEmojiDraft.value.trim() || '🫧'
  emit('update:identity', {
    ...props.identity,
    agentName: nextAgentName,
    agentEmoji: nextEmoji,
    identityMd: identityMdDraft.value,
    identityUpdatedAt: new Date().toISOString()
  })
  activeDocEditor.value = null
  emit('saved-feedback', 'IDENTITY.md 已保存')
}

function saveSoulDoc() {
  emit('update:identity', {
    ...props.identity,
    soulMd: soulMdDraft.value,
    soulUpdatedAt: new Date().toISOString()
  })
  activeDocEditor.value = null
  emit('saved-feedback', 'SOUL.md 已保存')
}

function saveMemoryDoc() {
  emit('save-memory-md', memoryMdDraft.value)
  activeDocEditor.value = null
  emit('saved-feedback', 'MEMORY.md 已保存')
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
    emit('saved-feedback', '用户头像已更新')
  }
  reader.readAsDataURL(file)
  input.value = ''
}

function resetUserAvatar() {
  emit('update:identity', { ...props.identity, userAvatarUrl: undefined })
  emit('saved-feedback', '已重置用户头像')
}

function saveUserName() {
  const clean = userNameDraft.value.trim()
  if (!clean) return
  emit('update:identity', { ...props.identity, userName: clean })
  emit('saved-feedback', '用户名称已更新')
}

function saveWorkspaceName() {
  const clean = nameDraft.value.trim()
  if (!clean) return
  emit('update:identity', { ...props.identity, displayName: clean })
  emit('saved-feedback', '工作区名称已更新')
}

function toggleGridSnap() {
  emit('update:canvasSettings', {
    ...props.canvasSettings,
    gridSnap: !props.canvasSettings.gridSnap
  })
}

function toggleSwapMobileActions() {
  emit('update:canvasSettings', {
    ...props.canvasSettings,
    swapMobileActions: !props.canvasSettings.swapMobileActions
  })
}

function setLayoutMode(layoutMode: CanvasLayoutPreference) {
  emit('update:canvasSettings', { ...props.canvasSettings, layoutMode })
}

function setThemeMode(themeMode: ThemeMode) {
  emit('update:canvasSettings', { ...props.canvasSettings, themeMode })
  emit('saved-feedback', themeMode === 'dark' ? '已切换深色外观' : themeMode === 'light' ? '已切换浅色外观' : '已设为跟随系统')
}

function setPersonalityTrait(trait: KuboPersonalityTrait, value: number) {
  emit('update:canvasSettings', {
    ...props.canvasSettings,
    personality: {
      ...props.canvasSettings.personality,
      [trait]: value
    }
  })
}

function stepZoom(delta: number) {
  const next = clampZoom((props.canvasSettings.zoom || 1) + delta)
  emit('update:canvasSettings', { ...props.canvasSettings, zoom: next })
}

function submitNewMemory() {
  const content = newMemoryDraft.value.trim()
  if (!content) return
  emit('add-memory', content)
  newMemoryDraft.value = ''
  emit('saved-feedback', '已加入长期记忆')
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
  emit('saved-feedback', '记忆已更新')
}

function submitSource() {
  sourceError.value = ''
  const raw = sourceUrlDraft.value.trim()
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('bad protocol')
  } catch {
    sourceError.value = '请输入以 http:// 或 https:// 开头的有效地址。'
    return
  }
  const keywords = [...new Set(sourceKeywordsDraft.value.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean))]
  emit('add-source', { url: raw, keywords })
  sourceUrlDraft.value = ''
  sourceKeywordsDraft.value = ''
  emit('saved-feedback', '已添加关注来源')
}

function handleConfirmClear() {
  if (!confirmClear.value) {
    confirmClear.value = true
    return
  }
  emit('clear-canvas')
  confirmClear.value = false
  emit('saved-feedback', '画布已清空')
}

function handleHubEscape(event: KeyboardEvent) {
  if (!props.open || event.key !== 'Escape' || event.isComposing) return
  if (activeDocEditor.value) {
    activeDocEditor.value = null
    return
  }
  emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', handleHubEscape)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleHubEscape)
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
        class="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#f5f5f2] text-zinc-900 sm:items-center sm:justify-center sm:bg-zinc-950/20 sm:p-6 sm:backdrop-blur-xs dark:bg-[#111214] dark:text-zinc-100 dark:sm:bg-black/60"
        @click.self="emit('close')"
      >
        <section
          ref="hubSectionRef"
          role="dialog"
          aria-modal="true"
          aria-label="助手与工作台设置"
          data-testid="kubo-settings-hub"
          class="relative flex min-h-dvh w-full flex-col bg-[#f5f5f2] text-zinc-900 sm:min-h-0 sm:h-[88dvh] sm:max-h-[760px] sm:max-w-[540px] sm:overflow-y-auto sm:rounded-[34px] sm:bg-[#f8f8f6] sm:[--kubo-scrim-rgb:248,248,246] sm:shadow-[0_28px_72px_rgba(24,24,27,0.16)] dark:bg-[#111214] dark:text-zinc-100 dark:sm:bg-[#18191d] dark:sm:[--kubo-scrim-rgb:24,25,29] dark:sm:shadow-[0_28px_72px_rgba(0,0,0,0.65)]"
        >
          <!-- Hidden Avatar Upload Inputs -->
          <input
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
                aria-label="返回设定概览"
                class="kubo-glass inline-flex h-10 items-center gap-1.5 rounded-full pr-3.5 pl-2.5 text-xs font-semibold text-zinc-800 transition hover:scale-[1.03] active:scale-95 dark:text-zinc-100"
                @click="activeDocEditor = null"
              >
                <ArrowLeft class="h-4 w-4" />
                <span>返回</span>
              </button>
              <button
                v-else
                type="button"
                data-testid="settings-close-button"
                aria-label="关闭设置"
                class="kubo-glass flex h-10 w-10 items-center justify-center rounded-full text-zinc-700 transition hover:scale-105 hover:text-zinc-950 active:scale-95 dark:text-zinc-200 dark:hover:text-white"
                @click="emit('close')"
              >
                <X class="h-4.5 w-4.5" />
              </button>

              <button
                type="button"
                data-testid="settings-share-config"
                aria-label="复制助手配置 Markdown"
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
                      ? '名字、角色、形象、气质与 Emoji'
                      : activeDocEditor === 'soul'
                        ? '人格、价值观、行为准则与说话风格'
                        : '长期记忆：用户信息、重要经历与持续上下文'
                  }}
                </h2>
              </div>

              <div v-if="activeDocEditor === 'identity'" class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label class="space-y-1 text-xs sm:col-span-2">
                  <span class="font-medium text-zinc-500 dark:text-zinc-400">助手名字</span>
                  <input
                    v-model="agentNameDraft"
                    type="text"
                    data-testid="identity-agent-name-input"
                    placeholder="Kubor"
                    class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-medium text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                  />
                </label>
                <label class="space-y-1 text-xs">
                  <span class="font-medium text-zinc-500 dark:text-zinc-400">专属 Emoji</span>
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
                      ? 'IDENTITY.md 内容'
                      : activeDocEditor === 'soul'
                        ? 'SOUL.md 内容'
                        : 'MEMORY.md 内容（每行 - 开头即一条长期记忆，保存后自动同步）'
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
                  取消
                </button>
                <button
                  type="button"
                  :data-testid="activeDocEditor === 'identity' ? 'save-identity-md' : activeDocEditor === 'soul' ? 'save-soul-md' : 'save-memory-md'"
                  class="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold text-white shadow-sm transition"
                  :class="activeDocEditor === 'memory' ? 'bg-violet-600 hover:bg-violet-700' : 'bg-[#02A3FE] hover:bg-[#0093e6]'"
                  @click="activeDocEditor === 'identity' ? saveIdentityDoc() : activeDocEditor === 'soul' ? saveSoulDoc() : saveMemoryDoc()"
                >
                  <Check class="h-3.5 w-3.5" />
                  保存修改
                </button>
              </div>
            </div>
          </Transition>

          <!-- Main Profile-First Settings Body -->
          <div v-show="!activeDocEditor" class="flex flex-1 flex-col px-6 pt-1 pb-10">
              <!-- Hero Avatar & Agent Title -->
              <div class="flex flex-col items-center text-center">
                <div class="relative">
                  <div
                    class="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-[#f8f8f6] ring-1 ring-zinc-900/6 shadow-[0_12px_32px_rgba(24,24,27,0.08)] dark:bg-[#23252b] dark:ring-white/10 dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
                  >
                    <img
                      v-if="identity.agentAvatarUrl"
                      :src="identity.agentAvatarUrl"
                      :alt="identity.agentName || 'Kubor'"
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
                  <button
                    type="button"
                    data-testid="upload-agent-avatar"
                    aria-label="上传自定义助手头像"
                    class="kubo-glass absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full text-zinc-700 transition hover:scale-105 hover:text-[#02A3FE] dark:text-zinc-200"
                    @click="triggerAvatarUpload"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  v-if="identity.agentAvatarUrl"
                  type="button"
                  class="mt-2 text-[11px] font-medium text-[#02A3FE] hover:underline"
                  @click="resetAvatarToOrb"
                >
                  恢复默认 Kubor 动态形象
                </button>

                <h1 class="mt-3 text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
                  {{ identity.agentName || 'Kubor' }}
                </h1>
                <p class="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {{ statusSummary }}
                </p>

                <!-- Horizontal Liquid Glass Icon Switcher with Sliding Pill -->
                <nav
                  aria-label="设置视图切换"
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
                    <component :is="tab.icon" class="h-4 w-4" />
                  </button>
                </nav>
              </div>

              <!-- Directional Horizontal Sliding Tab Body -->
              <Transition :name="tabSlideTransitionName" mode="out-in">
                <!-- TAB 1: PERSONA -->
                <div v-if="activeSection === 'persona'" key="persona" class="mt-7 flex flex-1 flex-col">
                  <div class="space-y-4">
                    <div>
                      <h2 class="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
                        {{ identity.agentName || 'Kubor' }}
                        <span class="ml-1 text-base">{{ identity.agentEmoji || '🫧' }}</span>
                      </h2>
                      <p class="mt-1 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {{ identityPreviewText }}
                      </p>
                    </div>

                    <div>
                      <p class="text-[11px] font-semibold tracking-wider text-zinc-400">VIBE</p>
                      <p class="mt-1 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {{ soulPreviewText }}
                      </p>
                    </div>

                    <button
                      type="button"
                      data-testid="toggle-quick-persona-edit"
                      class="kubo-glass flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full text-xs font-semibold text-zinc-800 transition hover:bg-white active:scale-[0.98] dark:text-zinc-100 dark:hover:bg-white/15"
                      @click="openDocEditor('identity', $event)"
                    >
                      <Pencil class="h-3.5 w-3.5" />
                      <span>编辑</span>
                    </button>
                  </div>

                  <!-- Two Artistic Gradient Cards Side-by-Side: SOUL.md & MEMORY.md -->
                  <div class="mt-6 grid grid-cols-2 gap-3">
                    <!-- Left Card: SOUL.md -->
                    <button
                      type="button"
                      data-testid="open-soul-md-card"
                      class="group relative flex min-h-[156px] sm:min-h-[172px] flex-col justify-between overflow-hidden rounded-[24px] p-4 sm:p-5 text-left text-white shadow-[0_14px_30px_rgba(29,78,216,0.24)] transition duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
                      style="background: linear-gradient(145deg, #2563eb 0%, #1d4ed8 52%, #1e3a8a 100%)"
                      @click="openDocEditor('soul', $event)"
                    >
                      <div
                        aria-hidden="true"
                        class="pointer-events-none absolute -top-10 -right-8 h-32 w-32 rounded-full bg-sky-300/20 blur-xl transition duration-300 group-hover:scale-110"
                      ></div>
                      <div class="relative z-10">
                        <h3 class="text-[15px] sm:text-base font-bold tracking-tight">SOUL.md</h3>
                        <p class="mt-1.5 text-[11px] leading-snug text-white/85">
                          设置人格、价值观、行为准则和说话风格
                        </p>
                      </div>
                      <div class="relative z-10 flex items-end justify-between">
                        <span class="font-mono-tabular text-[11px] font-medium text-white/80">
                          {{ soulFormattedDate }}
                        </span>
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 36 36"
                          class="h-7 w-7 sm:h-8 sm:w-8 text-white/90 transition-transform duration-300 group-hover:scale-105"
                          fill="none"
                        >
                          <circle cx="18" cy="18" r="12" stroke="currentColor" stroke-width="1.6" stroke-opacity="0.38" stroke-dasharray="5 3" />
                          <circle cx="18" cy="18" r="7.5" stroke="currentColor" stroke-width="1.8" stroke-opacity="0.7" />
                          <circle cx="18" cy="18" r="3" fill="currentColor" />
                          <circle cx="27.5" cy="11" r="1.8" fill="currentColor" />
                        </svg>
                      </div>
                    </button>

                    <!-- Right Card: MEMORY.md (Purple-Indigo Gradient Crest) -->
                    <button
                      type="button"
                      data-testid="open-memory-md-card"
                      class="group relative flex min-h-[156px] sm:min-h-[172px] flex-col justify-between overflow-hidden rounded-[24px] p-4 sm:p-5 text-left text-white shadow-[0_14px_30px_rgba(109,40,217,0.28)] transition duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
                      style="background: linear-gradient(145deg, #8b5cf6 0%, #6d28d9 50%, #3b0764 100%)"
                      @click="openDocEditor('memory', $event)"
                    >
                      <div
                        aria-hidden="true"
                        class="pointer-events-none absolute -bottom-10 -left-8 h-32 w-32 rounded-full bg-fuchsia-300/20 blur-xl transition duration-300 group-hover:scale-110"
                      ></div>
                      <div class="relative z-10">
                        <h3 class="text-[15px] sm:text-base font-bold tracking-tight">MEMORY.md</h3>
                        <p class="mt-1.5 text-[11px] leading-snug text-white/85">
                          长期记忆：保存用户信息、重要经历和持续性的上下文。
                        </p>
                      </div>
                      <div class="relative z-10 flex items-end justify-between">
                        <span class="font-mono-tabular text-[11px] font-medium text-white/80">
                          {{ latestMemoryDate }}
                        </span>
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 36 36"
                          class="h-7 w-7 sm:h-8 sm:w-8 text-white/90 transition-transform duration-300 group-hover:rotate-6"
                          fill="none"
                        >
                          <rect x="7" y="9" width="22" height="16" rx="5.5" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.6" stroke-opacity="0.7" />
                          <path d="M13 25 L10 30 L17 25" fill="currentColor" fill-opacity="0.45" />
                          <circle cx="14" cy="17" r="1.6" fill="currentColor" />
                          <circle cx="18.5" cy="17" r="1.6" fill="currentColor" />
                          <circle cx="23" cy="17" r="1.6" fill="currentColor" />
                        </svg>
                      </div>
                    </button>
                  </div>
                </div>

            <!-- TAB 2: MEMORY & SOURCES -->
            <div v-else-if="activeSection === 'memory'" key="memory" class="mt-6 space-y-6">
              <div>
                <h2 class="border-b border-zinc-900/8 pb-2 text-xs font-semibold text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                  长期记忆（{{ agentState.memories.length }}）
                </h2>
                <form class="mt-3 flex gap-2" @submit.prevent="submitNewMemory">
                  <input
                    v-model="newMemoryDraft"
                    type="text"
                    placeholder="补充一条希望助手记住的习惯、专业或目标…"
                    class="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    :disabled="!newMemoryDraft.trim()"
                    class="rounded-2xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 dark:bg-[#02A3FE]"
                  >
                    记住
                  </button>
                </form>

                <ul v-if="agentState.memories.length > 0" class="mt-2 divide-y divide-zinc-900/6 dark:divide-white/8">
                  <li v-for="memory in agentState.memories" :key="memory.id" class="py-3 text-xs">
                    <template v-if="editingMemoryId === memory.id">
                      <textarea v-model="editingMemoryContent" rows="2" class="w-full rounded-xl bg-white p-2.5 text-xs focus:outline-none dark:bg-[#23252b] dark:text-zinc-100"></textarea>
                      <div class="mt-2 flex justify-end gap-2">
                        <button type="button" class="px-2 py-1 text-zinc-500" @click="editingMemoryId = null">取消</button>
                        <button type="button" class="rounded-lg bg-[#02A3FE] px-3 py-1 text-white" @click="saveEditMemory(memory.id)">保存</button>
                      </div>
                    </template>
                    <template v-else>
                      <p class="text-[13px] text-zinc-800 dark:text-zinc-200">{{ memory.content }}</p>
                      <div class="mt-1 flex items-center justify-between text-[11px] text-zinc-400">
                        <span>{{ memory.source === 'user' ? '手动补充' : '助手整理' }}</span>
                        <div class="flex gap-3">
                          <button type="button" class="hover:text-zinc-800 dark:hover:text-white" @click="startEditMemory(memory)">编辑</button>
                          <button type="button" class="hover:text-red-500" @click="emit('delete-memory', memory.id)">删除</button>
                        </div>
                      </div>
                    </template>
                  </li>
                </ul>
                <p v-else class="py-4 text-xs text-zinc-400">暂无长期记忆。</p>
              </div>

              <div>
                <div class="flex items-center justify-between border-b border-zinc-900/8 pb-2 dark:border-white/10">
                  <h2 class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    持续关注的网页（{{ agentState.sources.length }}/5）
                  </h2>
                  <button
                    type="button"
                    :disabled="scanning || agentState.sources.length === 0"
                    class="text-xs font-medium text-[#02A3FE] hover:underline disabled:opacity-40"
                    @click="emit('scan-sources')"
                  >
                    {{ scanning ? '检查中…' : '立即检查' }}
                  </button>
                </div>

                <form class="mt-3 space-y-2" @submit.prevent="submitSource">
                  <input
                    v-model="sourceUrlDraft"
                    type="url"
                    placeholder="https://example.com/course-updates"
                    class="w-full rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                    required
                  />
                  <div class="flex gap-2">
                    <input
                      v-model="sourceKeywordsDraft"
                      type="text"
                      placeholder="关注关键词（可选，用逗号分隔）"
                      class="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                    />
                    <button type="submit" class="rounded-2xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-[#02A3FE]">添加</button>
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
                    <button type="button" class="shrink-0 text-zinc-400 hover:text-red-500" @click="emit('remove-source', source.id)">移除</button>
                  </li>
                </ul>
                <p v-else class="py-3 text-xs text-zinc-400">暂无关注链接。</p>
              </div>
            </div>

            <!-- TAB 3: CANVAS & APPEARANCE SETTINGS -->
            <div v-else-if="activeSection === 'canvas'" key="canvas" class="mt-6 divide-y divide-zinc-900/8 dark:divide-white/10">
              <div class="py-2">
                <div class="pt-3">
                  <p class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Kubor Personality · 性格</p>
                  <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">决定回复长度、表情包频率和主动追问倾向</p>
                </div>
                <DiscreteSlider
                  :model-value="canvasSettings.personality.energy"
                  :label="KUBO_PERSONALITY_TRAIT.label"
                  :description="KUBO_PERSONALITY_TRAIT.description"
                  :options="KUBO_PERSONALITY_TRAIT.options"
                  test-id="personality-energy"
                  @update:model-value="setPersonalityTrait('energy', $event)"
                />
              </div>

              <!-- Appearance (Light / Dark / System) -->
              <div class="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">Appearance · 外观模式</p>
                  <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">自由切换浅色、深色或跟随系统主题</p>
                </div>
                <div class="inline-flex rounded-full bg-white p-1 shadow-2xs dark:bg-[#23252b]">
                  <button
                    v-for="opt in ([{ id: 'light', label: '浅色' }, { id: 'dark', label: '深色' }, { id: 'system', label: '系统' }] as const)"
                    :key="opt.id"
                    type="button"
                    :data-testid="`theme-mode-${opt.id}`"
                    class="rounded-full px-3 py-1 text-xs font-medium transition"
                    :class="(canvasSettings.themeMode ?? 'light') === opt.id ? 'bg-zinc-900 text-white dark:bg-[#02A3FE] dark:text-white' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
                    @click="setThemeMode(opt.id)"
                  >
                    {{ opt.label }}
                  </button>
                </div>
              </div>

              <div class="flex items-center justify-between gap-4 py-4">
                <div>
                  <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">网格吸附</p>
                  <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">拖动桌面端卡片时自动对齐 24px 网格点阵</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  data-testid="setting-grid-snap"
                  :aria-checked="canvasSettings.gridSnap"
                  class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                  :class="canvasSettings.gridSnap ? 'bg-[#02A3FE]' : 'bg-zinc-300 dark:bg-zinc-700'"
                  @click="toggleGridSnap"
                >
                  <span
                    class="inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform"
                    :class="canvasSettings.gridSnap ? 'translate-x-5.5' : 'translate-x-1'"
                  ></span>
                </button>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">画布缩放与视图</p>
                  <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">调整画布比例或回到默认中心</p>
                </div>
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="缩小画布"
                    :disabled="canvasSettings.zoom <= KUBO_MIN_ZOOM"
                    class="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-semibold text-zinc-700 shadow-2xs hover:bg-zinc-100 disabled:opacity-40 dark:bg-[#23252b] dark:text-zinc-200 dark:hover:bg-white/10"
                    @click="stepZoom(-0.1)"
                  >−</button>
                  <span class="min-w-[44px] text-center font-mono-tabular text-xs font-semibold text-zinc-800 dark:text-zinc-200">{{ zoomPercent }}%</span>
                  <button
                    type="button"
                    aria-label="放大画布"
                    :disabled="canvasSettings.zoom >= KUBO_MAX_ZOOM"
                    class="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-semibold text-zinc-700 shadow-2xs hover:bg-zinc-100 disabled:opacity-40 dark:bg-[#23252b] dark:text-zinc-200 dark:hover:bg-white/10"
                    @click="stepZoom(0.1)"
                  >+</button>
                  <button
                    type="button"
                    data-testid="setting-reset-view"
                    class="ml-1 inline-flex h-8 items-center gap-1 rounded-full bg-white px-3 text-xs font-medium text-zinc-700 shadow-2xs hover:bg-zinc-100 dark:bg-[#23252b] dark:text-zinc-200 dark:hover:bg-white/10"
                    @click="emit('reset-view')"
                  >
                    <RotateCcw class="h-3.5 w-3.5" /> 复位
                  </button>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">排列模式</p>
                  <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">桌面自由布置，手机端四格子网格</p>
                </div>
                <div class="inline-flex rounded-full bg-white p-1 shadow-2xs dark:bg-[#23252b]">
                  <button
                    v-for="opt in ([{ id: 'auto', label: '自动' }, { id: 'freeform', label: '自由' }, { id: 'grid', label: '网格' }] as const)"
                    :key="opt.id"
                    type="button"
                    class="rounded-full px-3 py-1 text-xs font-medium transition"
                    :class="canvasSettings.layoutMode === opt.id ? 'bg-zinc-900 text-white dark:bg-[#02A3FE]' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
                    @click="setLayoutMode(opt.id)"
                  >
                    {{ opt.label }}
                  </button>
                </div>
              </div>

              <div class="flex items-center justify-between gap-4 py-4">
                <div>
                  <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">移动端底部按钮左右互换</p>
                  <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">切换底部「搜索」和「+ 添加」按钮位置</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  data-testid="setting-swap-mobile"
                  :aria-checked="canvasSettings.swapMobileActions"
                  class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                  :class="canvasSettings.swapMobileActions ? 'bg-[#02A3FE]' : 'bg-zinc-300 dark:bg-zinc-700'"
                  @click="toggleSwapMobileActions"
                >
                  <span
                    class="inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform"
                    :class="canvasSettings.swapMobileActions ? 'translate-x-5.5' : 'translate-x-1'"
                  ></span>
                </button>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">清空画布</p>
                  <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">当前共有 {{ cardCount }} 张卡片，可随时一键回到空白</p>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    v-if="confirmClear"
                    type="button"
                    class="h-8 rounded-full px-3 text-xs font-medium text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-white/10"
                    @click="confirmClear = false"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    data-testid="setting-clear-canvas"
                    :disabled="cardCount === 0"
                    class="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition disabled:opacity-40"
                    :class="confirmClear ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/25'"
                    @click="handleConfirmClear"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                    {{ confirmClear ? '确认清空全部' : '清空画布' }}
                  </button>
                </div>
              </div>
            </div>

            <!-- TAB 4: ACCOUNT, SYNC & MODEL CONNECTION -->
            <div v-else key="account" class="mt-6 divide-y divide-zinc-900/8 dark:divide-white/10">
              <!-- User Profile & Avatar -->
              <div class="py-4 space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">用户头像与名称</p>
                    <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">自定义您的个人显示名称和头像图片</p>
                  </div>
                  <div class="relative flex items-center gap-2">
                    <div
                      class="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white shadow-sm"
                      :style="identity.userAvatarUrl ? {} : { backgroundColor: identity.avatarTone }"
                    >
                      <img v-if="identity.userAvatarUrl" :src="identity.userAvatarUrl" alt="用户头像" class="h-full w-full object-cover" />
                      <template v-else>{{ getAvatarInitials(identity.userName || identity.displayName) }}</template>
                    </div>
                    <button
                      type="button"
                      class="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs hover:bg-zinc-100 dark:bg-[#23252b] dark:text-zinc-200"
                      @click="userAvatarInputRef?.click()"
                    >
                      上传头像
                    </button>
                    <button
                      v-if="identity.userAvatarUrl"
                      type="button"
                      class="text-xs text-red-500 hover:underline"
                      @click="resetUserAvatar"
                    >
                      恢复
                    </button>
                  </div>
                </div>
                <form class="flex gap-2 pt-1" @submit.prevent="saveUserName">
                  <input
                    v-model="userNameDraft"
                    type="text"
                    placeholder="您的昵称或名字"
                    class="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                  />
                  <button type="submit" class="rounded-2xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-[#02A3FE]">
                    保存名字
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
                    <span class="text-sm font-medium text-zinc-900 dark:text-zinc-100">工作区昵称</span>
                  </div>
                  <button
                    type="button"
                    data-testid="regenerate-kuber-name"
                    class="inline-flex items-center gap-1 text-xs font-medium text-[#02A3FE] hover:underline"
                    @click="emit('regenerate-username')"
                  >
                    <RefreshCw class="h-3 w-3" /> 递增 Kuber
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
                    保存
                  </button>
                </form>
              </div>

              <!-- Account Sync -->
              <div class="py-4 space-y-3">
                <div>
                  <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">账号登录与云端同步</p>
                  <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">使用邮箱验证码在桌面端与移动端同步记忆与动态</p>
                </div>

                <form v-if="!isAuthenticated" class="space-y-2.5" @submit.prevent="emit('sign-in')">
                  <p v-if="accountRestoring" class="text-xs text-zinc-500">正在恢复登录状态…</p>
                  <input
                    :value="accountEmail"
                    type="email"
                    placeholder="name@example.com"
                    :disabled="accountBusy"
                    class="w-full rounded-2xl bg-white px-3.5 py-2 text-xs text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                    @input="emit('update:accountEmail', ($event.target as HTMLInputElement).value)"
                  />
                  <div class="flex gap-2">
                    <input
                      :value="accountCode"
                      type="text"
                      inputmode="numeric"
                      maxlength="6"
                      placeholder="6 位验证码"
                      :disabled="accountBusy"
                      class="min-w-0 flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs font-mono-tabular text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                      @input="emit('update:accountCode', ($event.target as HTMLInputElement).value)"
                    />
                    <button
                      type="button"
                      :disabled="accountBusy || !accountEmail.trim()"
                      class="shrink-0 rounded-2xl bg-white px-3.5 text-xs font-medium text-zinc-800 shadow-2xs hover:bg-zinc-100 disabled:opacity-45 dark:bg-[#23252b] dark:text-zinc-200 dark:hover:bg-white/10"
                      @click="emit('send-code')"
                    >
                      {{ accountCodeSending ? '发送中…' : '发送验证码' }}
                    </button>
                  </div>
                  <button
                    type="submit"
                    :disabled="accountBusy || !accountEmail.trim() || accountCode.length !== 6"
                    class="min-h-[38px] w-full rounded-2xl bg-zinc-900 text-xs font-semibold text-white disabled:opacity-45 dark:bg-[#02A3FE]"
                  >
                    {{ accountSigningIn ? '登录中…' : '登录并同步' }}
                  </button>
                </form>

                <div v-else class="flex items-center justify-between gap-2 text-xs">
                  <span class="truncate text-zinc-700 dark:text-zinc-300">已登录{{ accountEmail ? ` · ${accountEmail}` : '' }}</span>
                  <div class="flex shrink-0 gap-2">
                    <button
                      type="button"
                      :disabled="accountBusy"
                      class="rounded-full bg-white px-3 py-1.5 font-medium text-zinc-800 shadow-2xs dark:bg-[#23252b] dark:text-zinc-200"
                      @click="emit('sync-now')"
                    >同步</button>
                    <button
                      type="button"
                      :disabled="accountBusy"
                      class="rounded-full bg-red-50 px-3 py-1.5 font-medium text-red-700 dark:bg-red-500/15 dark:text-red-400"
                      @click="emit('sign-out')"
                    >{{ accountSigningOut ? '退出中…' : '退出' }}</button>
                  </div>
                </div>

                <p v-if="accountError" class="text-xs text-red-500" role="alert">{{ accountError }}</p>
                <p v-if="accountNotice" class="text-xs text-emerald-600 dark:text-emerald-400" role="status">{{ accountNotice }}</p>
              </div>

              <!-- Notifications & Image Understanding -->
              <div class="py-4 space-y-3">
                <div class="flex items-center justify-between gap-3">
                  <span class="text-xs font-medium text-zinc-700 dark:text-zinc-300">截图与图片理解深度</span>
                  <select
                    :value="level"
                    class="rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs focus:outline-none dark:bg-[#23252b] dark:text-zinc-200"
                    @change="emit('update:level', ($event.target as HTMLSelectElement).value as JapaneseLevel)"
                  >
                    <option value="N5">基础</option>
                    <option value="N4">标准</option>
                    <option value="N3">进阶</option>
                  </select>
                </div>

                <div class="flex items-center justify-between gap-3">
                  <span class="text-xs font-medium text-zinc-700 dark:text-zinc-300">后台推送通知</span>
                  <button
                    type="button"
                    :disabled="pushBusy || !canConfigurePush"
                    class="rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs disabled:opacity-45 dark:bg-[#23252b] dark:text-zinc-200"
                    @click="emit('toggle-push')"
                  >
                    {{ pushBusy ? '处理中…' : pushEnabled ? '已开启' : canConfigurePush ? '开启通知' : '预览未启用' }}
                  </button>
                </div>
              </div>

               <!-- Model Connection -->
                <div class="py-5 space-y-4">
                  <div>
                    <p class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">大模型服务连接</p>
                    <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">配置本地 LM Studio 或云端 DeepSeek 模型参数</p>
                  </div>
                  <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <label class="space-y-1.5 text-xs">
                      <span class="font-medium text-zinc-600 dark:text-zinc-300">模型来源</span>
                      <div class="relative">
                        <select
                          :value="provider"
                          class="w-full appearance-none rounded-2xl bg-white px-3.5 py-2.5 pr-9 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                          @change="emit('update:provider', ($event.target as HTMLSelectElement).value as 'lm-studio' | 'deepseek')"
                        >
                          <option value="deepseek">DeepSeek（云端）</option>
                          <option value="lm-studio">LM Studio（本地）</option>
                        </select>
                        <ChevronDown class="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      </div>
                    </label>
                    <label class="space-y-1.5 text-xs">
                      <span class="font-medium text-zinc-600 dark:text-zinc-300">模型 ID</span>
                      <input
                        :value="modelId"
                        type="text"
                        class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                        @input="emit('update:modelId', ($event.target as HTMLInputElement).value)"
                      />
                    </label>
                    <label class="space-y-1.5 text-xs sm:col-span-2">
                      <span class="font-medium text-zinc-600 dark:text-zinc-300">服务地址</span>
                      <input
                        :value="baseUrl"
                        type="text"
                        class="w-full rounded-2xl bg-white px-3.5 py-2.5 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#02A3FE]/30 dark:bg-[#23252b] dark:text-zinc-100"
                        @input="emit('update:baseUrl', ($event.target as HTMLInputElement).value)"
                      />
                    </label>
                    <label class="space-y-1.5 text-xs sm:col-span-2">
                      <span class="font-medium text-zinc-600 dark:text-zinc-300">API Key（当前会话）</span>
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
