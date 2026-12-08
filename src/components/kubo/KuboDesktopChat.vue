<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ArrowUp,
  Check,
  FileText,
  ImagePlus,
  Link2,
  ListChecks,
  Maximize2,
  Minus,
  MoreHorizontal,
  PanelRight,
  PictureInPicture2,
  Plus,
  Sparkles,
  Square,
  X
} from 'lucide-vue-next'
import type { AgentState, AgentToolEvent } from '../../core/agent-types'
import { getNextRandomKuboActivityCopy, getRandomKuboActivityCopy, KUBO_ACTIVITY_ROTATE_MS } from '../../core/kubo-activity-copy'
import type { DesktopChatMode } from '../../core/kubo-canvas'
import type { KuboOrbState } from '../../core/kubo-lottie'
import { renderMarkdown } from '../../core/markdown'
import { getAvatarInitials } from '../../core/kubo-username'
import { useChatAttachments } from '../../composables/use-chat-attachments'
import KuboInlineLinkEditor from './KuboInlineLinkEditor.vue'
import KuboOrb from './KuboOrb.vue'
import KuboToolActivity from './KuboToolActivity.vue'
import defaultKuborAvatar from '../../assets/kubor-avatar.png'

const { t, locale } = useI18n()

const props = withDefaults(defineProps<{
  open: boolean
  mode: DesktopChatMode
  state: AgentState
  cardCount: number
  sending: boolean
  toolEvents?: AgentToolEvent[]
  error: string
  orbMood: KuboOrbState
  agentName?: string
  agentAvatarUrl?: string
  userName?: string
  userAvatarUrl?: string
  avatarTone?: string
}>(), {
  agentName: 'Kubor',
  agentAvatarUrl: undefined,
  userName: '',
  userAvatarUrl: undefined,
  avatarTone: '#02A3FE',
  toolEvents: () => []
})

const resolvedAgentAvatarUrl = computed(() => props.agentAvatarUrl || defaultKuborAvatar)

const emit = defineEmits<{
  close: []
  'update:mode': [mode: DesktopChatMode]
  send: [message: string]
  stop: []
}>()

const draft = ref('')
const showModeMenu = ref(false)
const listRef = ref<HTMLElement | null>(null)
const editorRef = ref<InstanceType<typeof KuboInlineLinkEditor> | null>(null)
const imageInputRef = ref<HTMLInputElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const showAttachMenu = ref(false)
const showLinkComposer = ref(false)
const linkDraft = ref('')
let modeAnimation: Animation | null = null
const attachments = useChatAttachments(t)
const { pendingAttachments, attachmentError } = attachments
const activityText = ref('')
let activityTimer: number | undefined
const userInitials = computed(() => getAvatarInitials(props.userName || t('common.me')))
const linkAttachments = computed(() => pendingAttachments.value.flatMap((attachment) => (
  attachment.kind === 'link' && attachment.url
    ? [{ id: attachment.id, url: attachment.url, name: attachment.name }]
    : []
)))
const stackedAttachments = computed(() => pendingAttachments.value.filter((attachment) => attachment.kind !== 'link'))

const quickActions = computed(() => [
  { label: t('chat.suggestOrganize'), icon: ListChecks },
  { label: t('chat.suggestPlan'), icon: Sparkles },
  { label: t('chat.suggestGoal'), icon: Plus },
  { label: t('chat.suggestSummarize'), icon: FileText }
])

async function scrollBottom(smooth = false) {
  await nextTick()
  const list = listRef.value
  if (!list) return
  const behavior = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto'
  list.scrollTo({ top: list.scrollHeight, behavior })
}

watch(() => [props.open, props.mode] as const, async ([isOpen]) => {
  if (isOpen) {
    showAttachMenu.value = false
    showLinkComposer.value = false
    await scrollBottom()
    await nextTick()
    editorRef.value?.focus()
  }
})

watch(() => [props.state.messages.length, props.sending, props.toolEvents.length] as const, () => {
  if (props.open) void scrollBottom(true)
})

watch(() => [props.sending, props.orbMood] as const, ([sending, mood]) => {
  if (activityTimer !== undefined) window.clearInterval(activityTimer)
  activityTimer = undefined
  if (!sending) {
    activityText.value = ''
    return
  }
  activityText.value = getRandomKuboActivityCopy(mood)
  activityTimer = window.setInterval(() => {
    activityText.value = getNextRandomKuboActivityCopy(mood, activityText.value)
  }, KUBO_ACTIVITY_ROTATE_MS)
}, { immediate: true })

function submitMessage(text?: string) {
  const composed = attachments.buildOutgoingMessage(text ?? draft.value)
  if (!composed || props.sending) return
  emit('send', composed)
  showAttachMenu.value = false
  showLinkComposer.value = false
  attachments.clearAttachments()
  if (!text) draft.value = ''
  void nextTick(() => editorRef.value?.focus())
}

function addLinkAttachment() {
  if (!editorRef.value?.insertLink(linkDraft.value)) return
  linkDraft.value = ''
  showLinkComposer.value = false
  showAttachMenu.value = false
}

function addInlineLink(attachment: { id: string; url: string; name: string }) {
  pendingAttachments.value = [...pendingAttachments.value, { id: attachment.id, kind: 'link', name: attachment.name, url: attachment.url }]
}

function applyQuickAction(label: string) {
  const editor = editorRef.value
  if (!editor) {
    draft.value = label
    return
  }
  editor.insertText(draft.value.trim() ? ` ${label}` : label)
  void nextTick(() => editor.focus())
}

function removeAttachment(id: string) {
  attachments.removeAttachment(id)
}

async function setMode(next: DesktopChatMode) {
  if (next === props.mode) {
    showModeMenu.value = false
    return
  }
  const panel = panelRef.value
  const before = panel?.getBoundingClientRect() ?? null
  modeAnimation?.cancel()
  modeAnimation = null
  emit('update:mode', next)
  showModeMenu.value = false
  await nextTick()
  if (!panel || !before || !panel.isConnected) return
  const after = panel.getBoundingClientRect()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || after.width === 0 || after.height === 0) return
  modeAnimation = panel.animate([
    {
      transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})`,
      transformOrigin: 'top left'
    },
    { transform: 'translate(0, 0) scale(1, 1)', transformOrigin: 'top left' }
  ], {
    duration: 240,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
  })
  modeAnimation.onfinish = () => {
    modeAnimation = null
  }
}

function collapseToOrb() {
  const panel = panelRef.value
  modeAnimation?.cancel()
  modeAnimation = null
  if (!panel || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    emit('close')
    return
  }
  const rect = panel.getBoundingClientRect()
  if (!rect.width || !rect.height) {
    emit('close')
    return
  }
  const size = 64
  const gap = 24
  const targetLeft = window.innerWidth - gap - size
  const targetTop = window.innerHeight - gap - size
  panel.style.setProperty('--chat-close-x', `${targetLeft - rect.left}px`)
  panel.style.setProperty('--chat-close-y', `${targetTop - rect.top}px`)
  panel.style.setProperty('--chat-close-scale-x', String(size / rect.width))
  panel.style.setProperty('--chat-close-scale-y', String(size / rect.height))
  emit('close')
}

function handleDocumentClick(event: MouseEvent) {
  if (!showModeMenu.value) return
  const target = event.target as Node | null
  if (menuRef.value && target && !menuRef.value.contains(target)) {
    showModeMenu.value = false
  }
}

function handleDocumentPointerDown(event: PointerEvent) {
  if (!showAttachMenu.value && !showLinkComposer.value) return
  const target = event.target as Node | null
  if (!target) return
  if (showAttachMenu.value && !document.querySelector('[data-testid="chat-attachment-menu"]')?.contains(target)) {
    showAttachMenu.value = false
  }
  if (showLinkComposer.value && !document.querySelector('[data-testid="chat-link-attachment-box"]')?.contains(target)) {
    showLinkComposer.value = false
  }
}

function handleEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open && !event.isComposing) {
    if (showAttachMenu.value || showLinkComposer.value) {
      showAttachMenu.value = false
      showLinkComposer.value = false
    } else if (showModeMenu.value) {
      showModeMenu.value = false
    } else {
      collapseToOrb()
    }
  }
}

onMounted(() => {
  attachments.bindInputs(imageInputRef.value, fileInputRef.value)
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  window.addEventListener('keydown', handleEscape)
  if (props.open) void scrollBottom()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  window.removeEventListener('keydown', handleEscape)
  if (activityTimer !== undefined) window.clearInterval(activityTimer)
})

function formatTime(iso: string): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  return new Date(t).toLocaleTimeString(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <Transition
    appear
    enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
    enter-from-class="opacity-0 translate-y-3 scale-95"
    enter-to-class="opacity-100 translate-y-0 scale-100"
    leave-active-class="chat-panel-leave-active"
    leave-from-class="chat-panel-leave-from"
    leave-to-class="chat-panel-leave-to"
  >
    <aside
      ref="panelRef"
      v-if="open"
      role="region"
      :aria-label="t('chat.desktopRegion')"
      data-testid="kubo-desktop-chat"
      :data-chat-mode="mode"
      class="flex flex-col overflow-hidden bg-kubo-surface text-zinc-900 transition-shadow duration-200 dark:text-zinc-100"
      :class="[
        mode === 'sidebar'
          ? 'fixed top-0 right-0 z-30 h-dvh w-[390px] shadow-[-10px_0_30px_rgba(24,24,27,0.06)] dark:shadow-[-10px_0_30px_rgba(0,0,0,0.45)]'
          : mode === 'floating'
            ? 'fixed right-6 bottom-6 z-40 h-[560px] max-h-[82dvh] w-[400px] rounded-2xl shadow-[0_24px_64px_rgba(24,24,27,0.16)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.6)]'
            : 'fixed inset-0 z-40 h-dvh w-full bg-kubo-bg'
      ]"
    >
      <!-- Clean Borderless Header -->
      <header class="flex h-12 shrink-0 items-center justify-between px-4">
        <div class="flex items-center gap-2.5 min-w-0">
          <KuboOrb
            size="sm"
            :mood="orbMood"
            :interactive="false"
            class="!h-9 !w-9 !shadow-none !ring-0"
          />
          <div class="flex items-baseline gap-2 min-w-0">
            <h2 class="truncate text-sm font-semibold text-zinc-900 dark:text-white">{{ agentName }}</h2>
            <span class="hidden sm:inline text-xs text-zinc-400">
              {{ cardCount > 0 ? t('chat.linkedCards', { count: cardCount }) : t('chat.emptyCanvas') }}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-1">
          <!-- Mode Switcher Dropdown (Sidebar / Floating / Full screen) -->
          <div ref="menuRef" class="relative border-none">
            <button
              type="button"
              data-testid="desktop-chat-mode-menu"
              :title="t('chat.changeMode')"
              :aria-label="t('chat.changeMode')"
              :aria-expanded="showModeMenu"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
              @click="showModeMenu = !showModeMenu"
            >
              <MoreHorizontal class="h-4 w-4" />
            </button>

            <Transition
              enter-active-class="transition duration-150 ease-out"
              enter-from-class="opacity-0 -translate-y-1 scale-95"
              enter-to-class="opacity-100 translate-y-0 scale-100"
              leave-active-class="transition duration-100 ease-in"
              leave-from-class="opacity-100 scale-100"
              leave-to-class="opacity-0 scale-95"
            >
              <div
                v-if="showModeMenu"
                class="kubo-glass absolute top-full right-0 z-50 mt-1.5 w-48 rounded-2xl p-1.5"
              >
                <button
                  type="button"
                  data-testid="chat-mode-sidebar"
                  class="flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition hover:bg-white/75 dark:hover:bg-white/10"
                  :class="mode === 'sidebar' ? 'text-zinc-950 bg-white/75 dark:text-white dark:bg-white/12' : 'text-zinc-700 dark:text-zinc-300'"
                  @click="setMode('sidebar')"
                >
                  <span class="inline-flex items-center gap-2"><PanelRight class="h-3.5 w-3.5" /> {{ t('chat.sidebar') }}</span>
                  <Check v-if="mode === 'sidebar'" class="h-3.5 w-3.5 text-kubo-accent-ink" />
                </button>
                <button
                  type="button"
                  data-testid="chat-mode-floating"
                  class="flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition hover:bg-white/75 dark:hover:bg-white/10"
                  :class="mode === 'floating' ? 'text-zinc-950 bg-white/75 dark:text-white dark:bg-white/12' : 'text-zinc-700 dark:text-zinc-300'"
                  @click="setMode('floating')"
                >
                  <span class="inline-flex items-center gap-2"><PictureInPicture2 class="h-3.5 w-3.5" /> {{ t('chat.floating') }}</span>
                  <Check v-if="mode === 'floating'" class="h-3.5 w-3.5 text-kubo-accent-ink" />
                </button>
                <button
                  type="button"
                  data-testid="chat-mode-fullscreen"
                  class="flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition hover:bg-white/75 dark:hover:bg-white/10"
                  :class="mode === 'fullscreen' ? 'text-zinc-950 bg-white/75 dark:text-white dark:bg-white/12' : 'text-zinc-700 dark:text-zinc-300'"
                  @click="setMode('fullscreen')"
                >
                  <span class="inline-flex items-center gap-2"><Maximize2 class="h-3.5 w-3.5" /> {{ t('chat.fullscreen') }}</span>
                  <Check v-if="mode === 'fullscreen'" class="h-3.5 w-3.5 text-kubo-accent-ink" />
                </button>
              </div>
            </Transition>
          </div>

          <button
            type="button"
            data-testid="desktop-chat-minimize"
            :title="t('chat.minimize')"
            :aria-label="t('chat.minimize')"
            class="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
            @click="collapseToOrb"
          >
            <Minus class="h-4 w-4" />
          </button>
        </div>
      </header>

    <!-- Error notice -->
    <p v-if="error" class="bg-red-50 px-4 py-2 text-xs text-red-700 dark:bg-red-500/15 dark:text-red-300" role="alert">
      {{ error }}
    </p>

    <!-- Main Body -->
    <div
      ref="listRef"
      class="flex-1 min-w-0 overflow-x-hidden overflow-y-auto px-4 py-4"
      role="log"
      :aria-label="t('chat.conversationLog')"
      aria-live="polite"
    >
      <div
        class="mx-auto flex h-full min-w-0 w-full flex-col"
        :class="mode === 'fullscreen' ? 'max-w-2xl' : ''"
      >
        <!-- Notion AI Empty State -->
        <div
          v-if="state.messages.length === 0"
          class="flex flex-1 flex-col justify-center"
          :class="mode === 'fullscreen' ? 'items-center text-center py-10' : 'items-start px-1 py-4'"
        >
          <img
            :src="resolvedAgentAvatarUrl"
            :alt="agentName"
            class="h-9 w-9 rounded-full bg-white object-cover ring-1 ring-zinc-900/6 dark:bg-kubo-surface-raised dark:ring-white/10"
          />
          <h3 class="mt-3 text-base font-semibold tracking-tight text-zinc-900 sm:text-lg dark:text-white">
            {{ t('chat.welcome') }}
          </h3>
          <p class="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {{ t('chat.welcomeDescription', { name: agentName }) }}
          </p>

          <div
            class="mt-4 w-full"
            :class="mode === 'fullscreen' ? 'grid max-w-lg grid-cols-1 gap-1.5 sm:grid-cols-2' : 'space-y-1'"
          >
            <button
              v-for="item in quickActions"
              :key="item.label"
              type="button"
              class="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-zinc-700 transition hover:bg-kubo-bg hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-kubo-inset dark:hover:text-white"
              @click="applyQuickAction(item.label)"
            >
              <component :is="item.icon" class="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
              <span class="truncate">{{ item.label }}</span>
            </button>
          </div>
        </div>

        <!-- Message Stream -->
        <div class="space-y-3 py-2">
          <TransitionGroup name="chat-message" tag="div" class="space-y-3">
            <article
              v-for="msg in state.messages"
              :key="msg.id"
              class="flex min-w-0 items-start gap-2.5"
              :class="[
                msg.role === 'user' ? 'flex-row-reverse chat-message-user' : 'chat-message-agent',
                msg.content.length > 60 ? 'chat-message-long' : ''
              ]"
            >
              <div class="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-white shadow-sm dark:bg-kubo-surface-raised">
                <img
                  v-if="msg.role === 'user' && userAvatarUrl"
                  :src="userAvatarUrl"
                  :alt="t('chat.userAvatar')"
                  class="h-full w-full object-cover"
                />
                <div
                  v-else-if="msg.role === 'user'"
                  class="flex h-full w-full items-center justify-center text-xs font-bold text-white"
                  :style="{ backgroundColor: avatarTone }"
                >
                  {{ userInitials }}
                </div>
                <img
                  v-else
                  :src="resolvedAgentAvatarUrl"
                  :alt="agentName"
                  class="h-full w-full object-cover"
                />
              </div>
              <div
                class="flex min-w-0 max-w-[78%] flex-col"
                :class="msg.role === 'user' ? 'items-end' : 'items-start'"
              >
                <div
                  v-if="msg.role === 'agent'"
                  class="chat-markdown min-w-0 max-w-full break-words rounded-2xl bg-kubo-bg px-3.5 py-2.5 text-sm leading-relaxed text-zinc-800 dark:bg-kubo-inset dark:text-zinc-100"
                  v-html="renderMarkdown(msg.content)"
                ></div>
                <div
                  v-else
                  class="whitespace-pre-wrap rounded-2xl bg-zinc-900 px-3.5 py-2.5 text-sm leading-relaxed text-white dark:bg-kubo-accent-solid"
                >
                  {{ msg.content }}
                </div>
                <time class="mt-1 px-1 text-[11px] text-zinc-400 font-mono-tabular">
                  {{ formatTime(msg.createdAt) }}
                </time>
              </div>
            </article>
          </TransitionGroup>

          <KuboToolActivity :events="toolEvents" />

          <Transition name="chat-status">
            <div v-if="sending" class="flex items-start gap-2.5">
              <div class="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-white shadow-sm dark:bg-kubo-surface-raised">
                <img
                  :src="resolvedAgentAvatarUrl"
                  :alt="agentName"
                  class="h-full w-full object-cover"
                />
              </div>
              <div class="rounded-2xl bg-kubo-bg px-3.5 py-2.5 text-xs text-zinc-500 dark:bg-kubo-inset dark:text-zinc-400">
                <span :key="activityText || 'thinking'" class="chat-status-text inline-block">
                  {{ activityText || t('chat.thinking', { name: agentName }) }}
                </span>
              </div>
            </div>
          </Transition>
        </div>
      </div>
    </div>

    <!-- Bottom Notion-Style Composer -->
    <div class="shrink-0 p-3 pt-1" :class="mode === 'fullscreen' ? 'pb-8' : ''">
      <div class="mx-auto w-full" :class="mode === 'fullscreen' ? 'max-w-2xl' : ''">
        <div
          v-if="stackedAttachments.length > 0"
          data-testid="pending-attachments"
          class="mb-2 flex flex-col items-start gap-2 px-1"
        >
          <div
            v-for="attachment in stackedAttachments"
            :key="attachment.id"
            class="kubo-glass flex items-center gap-2 rounded-2xl py-1.5 pr-2 pl-2 text-xs text-zinc-800 dark:text-zinc-100"
          >
            <img
              v-if="attachment.kind === 'image' && attachment.dataUrl"
              :src="attachment.dataUrl"
              :alt="attachment.name"
              class="h-7 w-7 rounded-lg object-cover"
            />
            <Link2 v-else-if="attachment.kind === 'link'" class="h-3.5 w-3.5 text-kubo-accent-ink" />
            <FileText v-else class="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
            <span class="max-w-[140px] truncate font-medium">{{ attachment.name }}</span>
            <button
              type="button"
              :aria-label="t('chat.removeAttachment')"
              class="flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900/10 hover:text-zinc-800 dark:hover:bg-white/10 dark:hover:text-white"
              @click="removeAttachment(attachment.id)"
            >
              <X class="h-3 w-3" />
            </button>
          </div>
        </div>

        <Transition
          enter-active-class="transition duration-150 ease-out"
          enter-from-class="opacity-0 translate-y-2 scale-95"
          enter-to-class="opacity-100 translate-y-0 scale-100"
          leave-active-class="transition duration-100 ease-in"
          leave-from-class="opacity-100 translate-y-0 scale-100"
          leave-to-class="opacity-0 translate-y-1 scale-95"
        >
          <div
            v-if="showLinkComposer"
            data-testid="chat-link-attachment-box"
            class="kubo-glass mb-2 flex items-center gap-1.5 rounded-full py-1.5 pr-1.5 pl-3.5"
          >
            <Link2 class="h-4 w-4 shrink-0 text-kubo-accent-ink" />
            <input
              v-model="linkDraft"
              type="url"
              :placeholder="t('chat.linkPlaceholder')"
              class="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
              @keydown.enter.prevent="addLinkAttachment"
            />
            <button
              type="button"
              class="rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-kubo-accent-solid"
              @click="addLinkAttachment"
            >
              {{ t('common.add') }}
            </button>
          </div>
        </Transition>

        <div class="relative">
          <p v-if="attachmentError" class="mb-2 px-1 text-xs text-red-500" role="alert">
            {{ attachmentError }}
          </p>
          <Transition
            enter-active-class="transition duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]"
            enter-from-class="opacity-0 translate-y-2 scale-95"
            enter-to-class="opacity-100 translate-y-0 scale-100"
            leave-active-class="transition duration-120 ease-in"
            leave-from-class="opacity-100 translate-y-0 scale-100"
            leave-to-class="opacity-0 translate-y-2 scale-95"
          >
            <div
              v-if="showAttachMenu"
              data-testid="chat-attachment-menu"
              class="kubo-glass absolute bottom-full left-0 z-40 mb-2 flex w-44 flex-col rounded-3xl p-1.5"
            >
              <button
                type="button"
                data-testid="attach-image-btn"
                class="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
                @click="imageInputRef?.click(); showAttachMenu = false"
              >
                <ImagePlus class="h-4 w-4 text-kubo-accent-ink" />
                <span>{{ t('chat.gallery') }}</span>
              </button>
              <button
                type="button"
                data-testid="attach-file-btn"
                class="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
                @click="fileInputRef?.click(); showAttachMenu = false"
              >
                <FileText class="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                <span>{{ t('chat.document') }}</span>
              </button>
              <button
                type="button"
                data-testid="attach-link-btn"
                class="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
                @click="showLinkComposer = true; showAttachMenu = false"
              >
                <Link2 class="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                <span>{{ t('chat.webLink') }}</span>
              </button>
            </div>
          </Transition>

          <form
            class="w-full rounded-2xl bg-kubo-bg p-2.5 transition focus-within:bg-kubo-inset-strong dark:bg-kubo-inset dark:focus-within:bg-kubo-inset-strong"
            @submit.prevent="submitMessage()"
          >
            <KuboInlineLinkEditor
              ref="editorRef"
              v-model="draft"
              :placeholder="t('chat.ask', { name: agentName })"
              :links="linkAttachments"
              @add-link="addInlineLink"
              @remove-link="removeAttachment"
              @submit="submitMessage()"
            />
            <div class="mt-1.5 flex items-center justify-between px-1">
              <div class="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  data-testid="chat-attach-button"
                  :aria-label="t('chat.attachment')"
                  :aria-expanded="showAttachMenu"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                  :class="showAttachMenu ? 'bg-white text-kubo-accent-ink dark:bg-white/15' : ''"
                  @click="showAttachMenu = !showAttachMenu; showLinkComposer = false"
                >
                  <Plus class="h-4 w-4 transition-transform duration-150" :class="showAttachMenu ? 'rotate-45' : ''" />
                </button>
                <span class="truncate text-[11px] font-medium text-zinc-400">{{ t('chat.contextSynced') }}</span>
              </div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-medium text-zinc-400">Auto</span>
                <button
                  v-if="sending"
                  type="button"
                  data-testid="desktop-chat-stop"
                  :aria-label="t('chat.stop')"
                  class="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-red-500 dark:bg-kubo-accent-solid dark:hover:bg-red-500"
                  @click="emit('stop')"
                >
                  <Square class="h-3 w-3 fill-current" />
                </button>
                <button
                  v-else
                  type="submit"
                  data-testid="desktop-chat-send"
                  :aria-label="t('chat.sendToAgent')"
                  :disabled="!draft.trim() && pendingAttachments.length === 0"
                  class="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-kubo-accent-solid disabled:bg-zinc-300 disabled:text-white dark:bg-kubo-accent-solid dark:disabled:bg-zinc-700"
                >
                  <ArrowUp class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </form>
        </div>

        <input
          ref="imageInputRef"
          type="file"
          accept="image/*"
          class="hidden"
          @change="attachments.handleImageSelected(($event.target as HTMLInputElement).files)"
        />
        <input
          ref="fileInputRef"
          type="file"
          accept=".txt,.md,.pdf,.csv,.json,.doc,.docx,image/*"
          class="hidden"
          @change="attachments.handleFileSelected(($event.target as HTMLInputElement).files)"
        />
      </div>
    </div>
    </aside>
  </Transition>
</template>

<style scoped>
.chat-markdown {
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
  word-break: break-word;
}
.chat-markdown :deep(p) {
  margin: 0 0 0.5em;
}
.chat-markdown :deep(p:last-child) {
  margin-bottom: 0;
}
.chat-markdown :deep(h1),
.chat-markdown :deep(h2),
.chat-markdown :deep(h3) {
  margin: 0.4em 0 0.25em;
  font-weight: 700;
  line-height: 1.3;
}
.chat-markdown :deep(ul),
.chat-markdown :deep(ol) {
  margin: 0.25em 0 0.5em;
  padding-left: 1.25em;
}
.chat-markdown :deep(ul) {
  list-style: disc;
}
.chat-markdown :deep(ol) {
  list-style: decimal;
}
.chat-markdown :deep(li) {
  margin: 0.15em 0;
}
.chat-markdown :deep(img) {
  max-width: 100%;
  height: auto;
}
.chat-markdown :deep(a) {
  color: #02a3fe;
  text-decoration: underline;
}
.chat-markdown :deep(code) {
  overflow-wrap: anywhere;
  word-break: break-word;
  border-radius: 0.25rem;
  background: rgb(0 0 0 / 6%);
  padding: 0.1em 0.3em;
  font-size: 0.92em;
}
.chat-markdown :deep(pre) {
  max-width: 100%;
  overflow-x: auto;
  overflow-wrap: normal;
  word-break: normal;
  white-space: pre;
  border-radius: 0.5rem;
  background: rgb(0 0 0 / 6%);
  padding: 0.6rem;
}
.chat-markdown :deep(blockquote) {
  margin: 0.4em 0;
  border-left: 2px solid rgb(2 163 254 / 45%);
  padding-left: 0.6rem;
  color: rgb(113 113 122);
}
.chat-message-user {
  --chat-message-x: 36px;
  --chat-message-y: 28px;
  --chat-message-scale: 0.96;
  transform-origin: 100% 100%;
}
.chat-message-agent {
  --chat-message-x: -40px;
  --chat-message-y: 44px;
  --chat-message-scale: 0.94;
  transform-origin: 0 100%;
}
.chat-message-long.chat-message-user {
  --chat-message-y: 44px;
  --chat-message-scale: 0.94;
}
.chat-message-long.chat-message-agent {
  --chat-message-y: 72px;
  --chat-message-scale: 0.9;
}
.chat-message-enter-active {
  animation: chat-message-in 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.chat-message-long.chat-message-enter-active {
  animation-duration: 460ms;
}
.chat-message-enter-from {
  opacity: 0;
  transform: translate3d(var(--chat-message-x, 36px), var(--chat-message-y, 24px), 0) scale(var(--chat-message-scale, 0.96));
}
@keyframes chat-message-in {
  from {
    opacity: 0;
    transform: translate3d(var(--chat-message-x, 36px), var(--chat-message-y, 24px), 0) scale(var(--chat-message-scale, 0.96));
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}
.chat-status-enter-active {
  transition: opacity 200ms ease-out, transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.chat-status-enter-from {
  opacity: 0;
  transform: translate3d(0, 16px, 0);
}
.chat-status-text {
  animation: chat-status-text-in 220ms ease-out both;
}
@keyframes chat-status-text-in {
  from {
    opacity: 0;
    transform: translate3d(0, 6px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}
.chat-panel-leave-active {
  transform-origin: top left;
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease-in;
}
.chat-panel-leave-from {
  transform: translate(0, 0) scale(1, 1);
  opacity: 1;
}
.chat-panel-leave-to {
  transform: translate(var(--chat-close-x, 0px), var(--chat-close-y, 0px)) scale(var(--chat-close-scale-x, 1), var(--chat-close-scale-y, 1));
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .chat-message-enter-active {
    animation: none;
  }
  .chat-message-enter-from {
    transform: none;
    opacity: 1;
  }
  .chat-status-enter-active {
    transition: none;
  }
  .chat-status-text {
    animation: none;
  }
}
</style>

