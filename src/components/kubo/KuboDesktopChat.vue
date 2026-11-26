<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowUp,
  Check,
  FileText,
  ListChecks,
  Maximize2,
  Minus,
  MoreHorizontal,
  PanelRight,
  PictureInPicture2,
  Plus,
  Sparkles
} from 'lucide-vue-next'
import type { AgentState } from '../../core/agent-types'
import type { ActivityGroup } from '../../core/activity'
import { t } from '../../core/i18n'
import {
  clampSidebarWidth,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  type DesktopChatMode
} from '../../core/kubo-canvas'
import type { KuboOrbState } from '../../core/kubo-lottie'
import KuboOrb from './KuboOrb.vue'
import ActivityGroupView from './ActivityGroup.vue'

const props = withDefaults(defineProps<{
  open: boolean
  mode: DesktopChatMode
  state: AgentState
  cardCount: number
  sending: boolean
  error: string
  orbMood: KuboOrbState
  activities?: Record<string, ActivityGroup>
  liveActivity?: ActivityGroup | null
  failedActivity?: ActivityGroup | null
  sidebarWidth?: number
  agentName?: string
}>(), {
  agentName: 'Kubor',
  sidebarWidth: 390,
  activities: () => ({}),
  liveActivity: null,
  failedActivity: null
})

const emit = defineEmits<{
  close: []
  'update:mode': [mode: DesktopChatMode]
  send: [message: string]
  'mark-notification-read': [id: string]
  'retry-activity': [groupId: string]
  'update:sidebarWidth': [width: number]
}>()

const draft = ref('')
const showModeMenu = ref(false)
const listRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLTextAreaElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const resizeState = ref<{ startX: number; startWidth: number } | null>(null)
const sidebarStyle = computed(() => props.mode === 'sidebar' ? { width: `${props.sidebarWidth}px` } : undefined)

const quickActions = [
  { label: t('chat.quickOrganize'), icon: ListChecks },
  { label: t('chat.quickPlan'), icon: Sparkles },
  { label: t('chat.quickGoal'), icon: Plus },
  { label: t('chat.quickSummarize'), icon: FileText }
] as const

const unreadNotifications = computed(() => (
  props.state.notifications.filter((n) => !n.read).slice(-2)
))

async function scrollBottom() {
  await nextTick()
  if (listRef.value) {
    listRef.value.scrollTop = listRef.value.scrollHeight
  }
}

watch(() => [props.open, props.mode, props.state.messages.length, props.sending] as const, async ([isOpen]) => {
  if (isOpen) {
    await scrollBottom()
    await nextTick()
    inputRef.value?.focus()
  }
})

function submitMessage(text?: string) {
  const value = (text ?? draft.value).trim()
  if (!value || props.sending) return
  emit('send', value)
  if (!text) draft.value = ''
}

function handleInputKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    submitMessage()
  }
}

function setMode(next: DesktopChatMode) {
  emit('update:mode', next)
  showModeMenu.value = false
}

function startSidebarResize(event: PointerEvent) {
  if (props.mode !== 'sidebar') return
  event.preventDefault()
  resizeState.value = { startX: event.clientX, startWidth: props.sidebarWidth }
  window.addEventListener('pointermove', handleSidebarResize)
  window.addEventListener('pointerup', stopSidebarResize)
}

function handleSidebarResize(event: PointerEvent) {
  if (!resizeState.value) return
  const nextWidth = clampSidebarWidth(resizeState.value.startWidth - (event.clientX - resizeState.value.startX))
  emit('update:sidebarWidth', nextWidth)
}

function stopSidebarResize() {
  resizeState.value = null
  window.removeEventListener('pointermove', handleSidebarResize)
  window.removeEventListener('pointerup', stopSidebarResize)
}

function handleSidebarResizeKeydown(event: KeyboardEvent) {
  const step = event.shiftKey ? 48 : 16
  let nextWidth = props.sidebarWidth
  if (event.key === 'ArrowLeft') nextWidth += step
  else if (event.key === 'ArrowRight') nextWidth -= step
  else if (event.key === 'Home') nextWidth = MIN_SIDEBAR_WIDTH
  else if (event.key === 'End') nextWidth = MAX_SIDEBAR_WIDTH
  else return
  event.preventDefault()
  emit('update:sidebarWidth', clampSidebarWidth(nextWidth))
}

function handleDocumentClick(event: MouseEvent) {
  if (!showModeMenu.value) return
  const target = event.target as Node | null
  if (menuRef.value && target && !menuRef.value.contains(target)) {
    showModeMenu.value = false
  }
}

function handleEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open && !event.isComposing) {
    if (showModeMenu.value) {
      showModeMenu.value = false
    } else {
      emit('close')
    }
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  window.addEventListener('keydown', handleEscape)
  if (props.open) void scrollBottom()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  window.removeEventListener('keydown', handleEscape)
  stopSidebarResize()
})

function formatTime(iso: string): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  return new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <Transition
    appear
    enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
    enter-from-class="opacity-0 translate-y-3 scale-95"
    enter-to-class="opacity-100 translate-y-0 scale-100"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="opacity-100 translate-y-0 scale-100"
    leave-to-class="opacity-0 translate-y-2 scale-95"
  >
    <aside
      v-if="open"
      role="region"
      :aria-label="t('chat.title')"
      data-testid="kubo-desktop-chat"
      :data-chat-mode="mode"
      :style="sidebarStyle"
      class="flex flex-col overflow-hidden bg-white text-zinc-900 transition-all duration-200 dark:bg-[#1b1c20] dark:text-zinc-100"
      :class="[
        mode === 'sidebar'
          ? 'relative z-30 h-dvh shrink-0 shadow-[-10px_0_30px_rgba(24,24,27,0.06)] dark:shadow-[-10px_0_30px_rgba(0,0,0,0.45)]'
          : mode === 'floating'
            ? 'fixed right-6 bottom-6 z-40 h-[560px] max-h-[82dvh] w-[400px] rounded-2xl shadow-[0_24px_64px_rgba(24,24,27,0.16)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.6)]'
            : 'fixed inset-0 z-40 h-dvh w-full bg-[#f9f9f7] dark:bg-[#111214]'
      ]"
    >
      <button
        v-if="mode === 'sidebar'"
        type="button"
        role="separator"
        data-testid="desktop-chat-resize-handle"
        aria-label="Resize chat sidebar"
        aria-orientation="vertical"
        aria-valuemin="320"
        aria-valuemax="560"
        :aria-valuenow="sidebarWidth"
        class="absolute inset-y-0 left-0 z-50 w-2 cursor-col-resize bg-transparent transition-colors hover:bg-[#02A3FE]/25 focus-visible:bg-[#02A3FE]/35 focus-visible:outline-none"
        @pointerdown.stop.prevent="startSidebarResize"
        @keydown="handleSidebarResizeKeydown"
      ></button>
      <!-- Clean Borderless Header -->
      <header class="flex h-12 shrink-0 items-center justify-between px-4">
        <div class="flex items-center gap-2.5 min-w-0">
          <KuboOrb size="sm" :interactive="false" :mood="orbMood" />
          <div class="flex items-baseline gap-2 min-w-0">
            <h2 class="truncate text-sm font-semibold text-zinc-900 dark:text-white">{{ agentName }}</h2>
            <span class="hidden sm:inline text-xs text-zinc-400">
              {{ cardCount > 0 ? t('chat.linkedCards', { count: cardCount }) : t('chat.canvasEmpty') }}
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
                  <span class="inline-flex items-center gap-2"><PanelRight class="h-3.5 w-3.5" /> {{ t('chat.sidebarLabel') }}</span>
                  <Check v-if="mode === 'sidebar'" class="h-3.5 w-3.5 text-[#02A3FE]" />
                </button>
                <button
                  type="button"
                  data-testid="chat-mode-floating"
                  class="flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition hover:bg-white/75 dark:hover:bg-white/10"
                  :class="mode === 'floating' ? 'text-zinc-950 bg-white/75 dark:text-white dark:bg-white/12' : 'text-zinc-700 dark:text-zinc-300'"
                  @click="setMode('floating')"
                >
                  <span class="inline-flex items-center gap-2"><PictureInPicture2 class="h-3.5 w-3.5" /> {{ t('chat.floatingLabel') }}</span>
                  <Check v-if="mode === 'floating'" class="h-3.5 w-3.5 text-[#02A3FE]" />
                </button>
                <button
                  type="button"
                  data-testid="chat-mode-fullscreen"
                  class="flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition hover:bg-white/75 dark:hover:bg-white/10"
                  :class="mode === 'fullscreen' ? 'text-zinc-950 bg-white/75 dark:text-white dark:bg-white/12' : 'text-zinc-700 dark:text-zinc-300'"
                  @click="setMode('fullscreen')"
                >
                  <span class="inline-flex items-center gap-2"><Maximize2 class="h-3.5 w-3.5" /> {{ t('chat.fullscreenLabelShort') }}</span>
                  <Check v-if="mode === 'fullscreen'" class="h-3.5 w-3.5 text-[#02A3FE]" />
                </button>
              </div>
            </Transition>
          </div>

          <button
            type="button"
            data-testid="desktop-chat-minimize"
            :title="t('chat.minimizeTitle')"
            :aria-label="t('chat.minimize')"
            class="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
            @click="emit('close')"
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
      class="flex-1 overflow-y-auto px-4 py-4"
      role="log"
      aria-live="polite"
    >
      <div
        class="mx-auto flex h-full w-full flex-col"
        :class="mode === 'fullscreen' ? 'max-w-2xl' : ''"
      >
        <!-- Unread gentle reminders -->
        <div
          v-for="note in unreadNotifications"
          :key="note.id"
          class="mb-3 cursor-pointer rounded-2xl bg-[#02A3FE]/[0.07] px-3.5 py-2.5 text-xs text-zinc-700 dark:bg-[#02A3FE]/15 dark:text-zinc-300"
          @click="emit('mark-notification-read', note.id)"
        >
          <p class="font-semibold text-zinc-900 dark:text-white">{{ note.title }}</p>
          <p class="mt-0.5 leading-relaxed">{{ note.body }}</p>
        </div>

        <!-- Notion AI Empty State -->
        <div
          v-if="state.messages.length === 0"
          class="flex flex-1 flex-col justify-center"
          :class="mode === 'fullscreen' ? 'items-center text-center py-10' : 'items-start px-1 py-4'"
        >
          <KuboOrb size="sm" :interactive="false" :mood="orbMood" />
          <h3 class="mt-3 text-base font-semibold tracking-tight text-zinc-900 sm:text-lg dark:text-white">
            How can I help you today?
          </h3>
          <p class="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {{ t('chat.contextBody') }}
          </p>

          <div
            class="mt-4 w-full"
            :class="mode === 'fullscreen' ? 'grid max-w-lg grid-cols-1 gap-1.5 sm:grid-cols-2' : 'space-y-1'"
          >
            <button
              v-for="item in quickActions"
              :key="item.label"
              type="button"
              class="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-zinc-700 transition hover:bg-[#f5f5f2] hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-[#27282e] dark:hover:text-white"
              @click="submitMessage(item.label)"
            >
              <component :is="item.icon" class="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
              <span class="truncate">{{ item.label }}</span>
            </button>
          </div>
        </div>

        <!-- Message Stream -->
        <div v-else class="space-y-3 py-2">
          <article
            v-for="(msg, index) in state.messages"
            :key="msg.id"
            class="flex flex-col"
            :class="msg.role === 'user' ? 'items-end' : 'items-start'"
          >
            <div
              class="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap"
              :class="msg.role === 'user'
                ? 'bg-zinc-900 text-white dark:bg-[#02A3FE]'
                : 'bg-[#f5f5f2] text-zinc-800 dark:bg-[#27282e] dark:text-zinc-100'"
            >
              {{ msg.content }}
            </div>
            <time class="mt-1 px-1 text-[11px] text-zinc-400 font-mono-tabular">
              {{ formatTime(msg.createdAt) }}
            </time>
            <ActivityGroupView
              v-if="msg.role === 'agent' && activities[msg.id]"
              :group="activities[msg.id]"
              class="self-start"
              @retry="emit('retry-activity', $event)"
            />
            <ActivityGroupView
              v-else-if="msg.role === 'user' && index === state.messages.length - 1 && (liveActivity || failedActivity)"
              :group="liveActivity ?? failedActivity!"
              class="self-start"
              @retry="emit('retry-activity', $event)"
            />
          </article>

        </div>
      </div>
    </div>

    <!-- Bottom Notion-Style Composer -->
    <div class="shrink-0 p-3 pt-1" :class="mode === 'fullscreen' ? 'pb-8' : ''">
      <form
        class="mx-auto w-full rounded-2xl bg-[#f5f5f2] p-2.5 transition focus-within:bg-[#efefeb] dark:bg-[#27282e] dark:focus-within:bg-[#2e3038]"
        :class="mode === 'fullscreen' ? 'max-w-2xl' : ''"
        @submit.prevent="submitMessage()"
      >
        <textarea
          ref="inputRef"
          v-model="draft"
          rows="2"
          :placeholder="`Ask ${agentName}...`"
          :disabled="sending"
          class="max-h-28 min-h-[40px] w-full resize-none bg-transparent px-1.5 py-1 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
          @keydown="handleInputKeydown"
        ></textarea>
        <div class="mt-1.5 flex items-center justify-between px-1">
          <span class="text-[11px] font-medium text-zinc-400">{{ t('chat.contextSynced') }}</span>
          <div class="flex items-center gap-2">
            <span class="text-xs font-medium text-zinc-400">Auto</span>
            <button
              type="submit"
              data-testid="desktop-chat-send"
              :aria-label="t('chat.send')"
              :disabled="sending || !draft.trim()"
              class="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-[#02A3FE] disabled:bg-zinc-300 disabled:text-white dark:bg-[#02A3FE] dark:disabled:bg-zinc-700"
            >
              <ArrowUp class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </form>
    </div>
    </aside>
  </Transition>
</template>
