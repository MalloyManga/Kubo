<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Capacitor } from '@capacitor/core'
import {
  ArrowUp,
  Camera as CameraIcon,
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
import type { AgentState } from '../../core/agent-types'
import { getNextRandomKuboActivityCopy, getRandomKuboActivityCopy, KUBO_ACTIVITY_ROTATE_MS } from '../../core/kubo-activity-copy'
import type { DesktopChatMode } from '../../core/kubo-canvas'
import type { KuboOrbState } from '../../core/kubo-lottie'
import { getAvatarInitials } from '../../core/kubo-username'
import KuboInlineLinkEditor from './KuboInlineLinkEditor.vue'
import KuboOrb from './KuboOrb.vue'

export interface ChatAttachment {
  id: string
  kind: 'image' | 'file' | 'link'
  name: string
  dataUrl?: string
  textPreview?: string
  url?: string
}

const props = withDefaults(defineProps<{
  open: boolean
  mode: DesktopChatMode
  state: AgentState
  cardCount: number
  sending: boolean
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
  avatarTone: '#02A3FE'
})

const emit = defineEmits<{
  close: []
  'update:mode': [mode: DesktopChatMode]
  send: [message: string]
  stop: []
  'mark-notification-read': [id: string]
}>()

const draft = ref('')
const showModeMenu = ref(false)
const listRef = ref<HTMLElement | null>(null)
const editorRef = ref<InstanceType<typeof KuboInlineLinkEditor> | null>(null)
const imageInputRef = ref<HTMLInputElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const composerWrapRef = ref<HTMLElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const showAttachMenu = ref(false)
const showLinkComposer = ref(false)
const linkDraft = ref('')
const pendingAttachments = ref<ChatAttachment[]>([])
const attachmentError = ref('')
const activityText = ref('')
let activityTimer: number | undefined
const userInitials = computed(() => getAvatarInitials(props.userName || '我'))
const linkAttachments = computed(() => pendingAttachments.value.flatMap((attachment) => (
  attachment.kind === 'link' && attachment.url
    ? [{ id: attachment.id, url: attachment.url, name: attachment.name }]
    : []
)))
const stackedAttachments = computed(() => pendingAttachments.value.filter((attachment) => attachment.kind !== 'link'))

const quickActions = [
  { label: '整理画布上的对象', icon: ListChecks },
  { label: '根据课表规划今日学习', icon: Sparkles },
  { label: '添加目标：完成本周核心复盘', icon: Plus },
  { label: '总结画布里的学习材料', icon: FileText }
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
    showAttachMenu.value = false
    showLinkComposer.value = false
    await scrollBottom()
    await nextTick()
    editorRef.value?.focus()
  }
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

function buildOutgoingMessage(rawText: string): string {
  const parts: string[] = []
  if (rawText.trim()) parts.push(rawText.trim())
  for (const attachment of pendingAttachments.value) {
    if (attachment.kind === 'link' && attachment.url) {
      parts.push(`[附件链接] ${attachment.url}`)
    } else if (attachment.kind === 'image') {
      parts.push(`[附件图片] ${attachment.name}`)
    } else if (attachment.kind === 'file') {
      const snippet = attachment.textPreview ? `：${attachment.textPreview.slice(0, 180)}` : ''
      parts.push(`[附件文件] ${attachment.name}${snippet}`)
    }
  }
  return parts.join('\n')
}

function submitMessage(text?: string) {
  const composed = buildOutgoingMessage(text ?? draft.value)
  if (!composed || props.sending) return
  emit('send', composed)
  showAttachMenu.value = false
  showLinkComposer.value = false
  pendingAttachments.value = []
  if (!text) draft.value = ''
}

async function takePhoto() {
  showAttachMenu.value = false
  attachmentError.value = ''
  if (!Capacitor.isNativePlatform()) {
    imageInputRef.value?.click()
    return
  }
  try {
    const photo = await Camera.getPhoto({
      source: CameraSource.Camera,
      resultType: CameraResultType.DataUrl,
      quality: 85,
      allowEditing: false,
      saveToGallery: false
    })
    if (!photo.dataUrl) return
    pendingAttachments.value = [
      ...pendingAttachments.value,
      {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        kind: 'image',
        name: `camera-${Date.now()}.jpg`,
        dataUrl: photo.dataUrl
      }
    ]
  } catch (error) {
    if (error instanceof Error && /cancel/i.test(error.message)) return
    attachmentError.value = '无法打开相机，请在系统设置中允许 Kubo 使用相机。'
  }
}

function handleImageSelected(files: FileList | null) {
  if (!files || files.length === 0) return
  const file = files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    const dataUrl = typeof reader.result === 'string' ? reader.result : undefined
    pendingAttachments.value = [
      ...pendingAttachments.value,
      {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        kind: 'image',
        name: file.name,
        dataUrl
      }
    ]
  }
  reader.readAsDataURL(file)
  showAttachMenu.value = false
  if (imageInputRef.value) imageInputRef.value.value = ''
}

function handleFileSelected(files: FileList | null) {
  if (!files || files.length === 0) return
  const file = files[0]
  if (!file) return
  const isTextLike = file.type.startsWith('text/') || /\.(md|txt|csv|json)$/i.test(file.name)
  if (isTextLike) {
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      pendingAttachments.value = [
        ...pendingAttachments.value,
        {
          id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
          kind: 'file',
          name: file.name,
          textPreview: text
        }
      ]
    }
    reader.readAsText(file)
  } else {
    pendingAttachments.value = [
      ...pendingAttachments.value,
      {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        kind: 'file',
        name: file.name
      }
    ]
  }
  showAttachMenu.value = false
  if (fileInputRef.value) fileInputRef.value.value = ''
}

function addLinkAttachment() {
  const raw = linkDraft.value.trim()
  if (!raw) return
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  linkDraft.value = ''
  showLinkComposer.value = false
  showAttachMenu.value = false
  editorRef.value?.insertLink(url)
}

function addInlineLink(attachment: { id: string; url: string; name: string }) {
  pendingAttachments.value = [
    ...pendingAttachments.value,
    {
      id: attachment.id,
      kind: 'link',
      name: attachment.name,
      url: attachment.url
    }
  ]
}

function removeAttachment(id: string) {
  pendingAttachments.value = pendingAttachments.value.filter((attachment) => attachment.id !== id)
}

function setMode(next: DesktopChatMode) {
  emit('update:mode', next)
  showModeMenu.value = false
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
  if (composerWrapRef.value && target && !composerWrapRef.value.contains(target)) {
    showAttachMenu.value = false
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
      emit('close')
    }
  }
}

onMounted(() => {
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
      aria-label="Kubor 学习对话"
      data-testid="kubo-desktop-chat"
      :data-chat-mode="mode"
      class="flex flex-col overflow-hidden bg-white text-zinc-900 transition-all duration-200 dark:bg-[#1b1c20] dark:text-zinc-100"
      :class="[
        mode === 'sidebar'
          ? 'relative z-30 h-dvh w-[390px] shrink-0 shadow-[-10px_0_30px_rgba(24,24,27,0.06)] dark:shadow-[-10px_0_30px_rgba(0,0,0,0.45)]'
          : mode === 'floating'
            ? 'fixed right-6 bottom-6 z-40 h-[560px] max-h-[82dvh] w-[400px] rounded-2xl shadow-[0_24px_64px_rgba(24,24,27,0.16)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.6)]'
            : 'fixed inset-0 z-40 h-dvh w-full bg-[#f9f9f7] dark:bg-[#111214]'
      ]"
    >
      <!-- Clean Borderless Header -->
      <header class="flex h-12 shrink-0 items-center justify-between px-4">
        <div class="flex items-center gap-2.5 min-w-0">
          <KuboOrb size="sm" :interactive="false" :mood="orbMood" />
          <div class="flex items-baseline gap-2 min-w-0">
            <h2 class="truncate text-sm font-semibold text-zinc-900 dark:text-white">{{ agentName }}</h2>
            <span class="hidden sm:inline text-xs text-zinc-400">
              {{ cardCount > 0 ? `已关联 ${cardCount} 张卡片` : '画布空白' }}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-1">
          <!-- Mode Switcher Dropdown (Sidebar / Floating / Full screen) -->
          <div ref="menuRef" class="relative border-none">
            <button
              type="button"
              data-testid="desktop-chat-mode-menu"
              title="切换窗口模式"
              aria-label="切换对话显示模式"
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
                  <span class="inline-flex items-center gap-2"><PanelRight class="h-3.5 w-3.5" /> Sidebar · 侧边栏</span>
                  <Check v-if="mode === 'sidebar'" class="h-3.5 w-3.5 text-[#02A3FE]" />
                </button>
                <button
                  type="button"
                  data-testid="chat-mode-floating"
                  class="flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition hover:bg-white/75 dark:hover:bg-white/10"
                  :class="mode === 'floating' ? 'text-zinc-950 bg-white/75 dark:text-white dark:bg-white/12' : 'text-zinc-700 dark:text-zinc-300'"
                  @click="setMode('floating')"
                >
                  <span class="inline-flex items-center gap-2"><PictureInPicture2 class="h-3.5 w-3.5" /> Floating · 悬浮窗</span>
                  <Check v-if="mode === 'floating'" class="h-3.5 w-3.5 text-[#02A3FE]" />
                </button>
                <button
                  type="button"
                  data-testid="chat-mode-fullscreen"
                  class="flex min-h-[36px] w-full items-center justify-between rounded-xl px-2.5 text-xs font-medium transition hover:bg-white/75 dark:hover:bg-white/10"
                  :class="mode === 'fullscreen' ? 'text-zinc-950 bg-white/75 dark:text-white dark:bg-white/12' : 'text-zinc-700 dark:text-zinc-300'"
                  @click="setMode('fullscreen')"
                >
                  <span class="inline-flex items-center gap-2"><Maximize2 class="h-3.5 w-3.5" /> Full screen · 全屏</span>
                  <Check v-if="mode === 'fullscreen'" class="h-3.5 w-3.5 text-[#02A3FE]" />
                </button>
              </div>
            </Transition>
          </div>

          <button
            type="button"
            data-testid="desktop-chat-minimize"
            title="收起为右下角 Kubor 球"
            aria-label="收起对话"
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
            Kubor 能直接读取画布上的课表、目标与材料，帮你整理节奏。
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
            v-for="msg in state.messages"
            :key="msg.id"
            class="flex items-start gap-2.5"
            :class="msg.role === 'user' ? 'flex-row-reverse' : ''"
          >
            <div class="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-white shadow-sm dark:bg-[#23252b]">
              <img
                v-if="msg.role === 'user' && userAvatarUrl"
                :src="userAvatarUrl"
                alt="用户头像"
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
                v-else-if="agentAvatarUrl"
                :src="agentAvatarUrl"
                :alt="agentName"
                class="h-full w-full object-cover"
              />
              <KuboOrb v-else size="sm" :interactive="false" :mood="orbMood" />
            </div>
            <div
              class="flex max-w-[78%] flex-col"
              :class="msg.role === 'user' ? 'items-end' : 'items-start'"
            >
              <div
                class="rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap"
                :class="msg.role === 'user'
                  ? 'bg-zinc-900 text-white dark:bg-[#02A3FE]'
                  : 'bg-[#f5f5f2] text-zinc-800 dark:bg-[#27282e] dark:text-zinc-100'"
              >
                {{ msg.content }}
              </div>
              <time class="mt-1 px-1 text-[11px] text-zinc-400 font-mono-tabular">
                {{ formatTime(msg.createdAt) }}
              </time>
            </div>
          </article>

          <div v-if="sending" class="flex items-start gap-2.5">
            <div class="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-white shadow-sm dark:bg-[#23252b]">
              <img
                v-if="agentAvatarUrl"
                :src="agentAvatarUrl"
                :alt="agentName"
                class="h-full w-full object-cover"
              />
              <KuboOrb v-else size="sm" :interactive="false" :mood="orbMood" />
            </div>
            <div class="rounded-2xl bg-[#f5f5f2] px-3.5 py-2.5 text-xs text-zinc-500 dark:bg-[#27282e] dark:text-zinc-400">
              {{ activityText || `${agentName} 正在思考…` }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom Notion-Style Composer -->
    <div ref="composerWrapRef" class="shrink-0 p-3 pt-1" :class="mode === 'fullscreen' ? 'pb-8' : ''">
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
            <Link2 v-else-if="attachment.kind === 'link'" class="h-3.5 w-3.5 text-[#02A3FE]" />
            <FileText v-else class="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
            <span class="max-w-[140px] truncate font-medium">{{ attachment.name }}</span>
            <button
              type="button"
              aria-label="移除附件"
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
            <Link2 class="h-4 w-4 shrink-0 text-[#02A3FE]" />
            <input
              v-model="linkDraft"
              type="url"
              placeholder="输入网页链接 https://..."
              class="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
              @keydown.enter.prevent="addLinkAttachment"
            />
            <button
              type="button"
              class="rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-[#02A3FE]"
              @click="addLinkAttachment"
            >
              添加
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
                data-testid="attach-camera-btn"
                class="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
                @click="takePhoto"
              >
                <CameraIcon class="h-4 w-4 text-[#02A3FE]" />
                <span>拍照</span>
              </button>
              <button
                type="button"
                data-testid="attach-image-btn"
                class="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
                @click="imageInputRef?.click()"
              >
                <ImagePlus class="h-4 w-4 text-[#02A3FE]" />
                <span>相册图片</span>
              </button>
              <button
                type="button"
                data-testid="attach-file-btn"
                class="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
                @click="fileInputRef?.click()"
              >
                <FileText class="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                <span>文档文件</span>
              </button>
              <button
                type="button"
                data-testid="attach-link-btn"
                class="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
                @click="showLinkComposer = true; showAttachMenu = false"
              >
                <Link2 class="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                <span>网页链接</span>
              </button>
            </div>
          </Transition>

          <form
            class="w-full rounded-2xl bg-[#f5f5f2] p-2.5 transition focus-within:bg-[#efefeb] dark:bg-[#27282e] dark:focus-within:bg-[#2e3038]"
            @submit.prevent="submitMessage()"
          >
            <KuboInlineLinkEditor
              ref="editorRef"
              v-model="draft"
              :placeholder="`Ask ${agentName}...`"
              :disabled="sending"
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
                  aria-label="添加附件"
                  :aria-expanded="showAttachMenu"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                  :class="showAttachMenu ? 'bg-white text-[#02A3FE] dark:bg-white/15' : ''"
                  @click="showAttachMenu = !showAttachMenu; showLinkComposer = false"
                >
                  <Plus class="h-4 w-4 transition-transform duration-150" :class="showAttachMenu ? 'rotate-45' : ''" />
                </button>
                <span class="truncate text-[11px] font-medium text-zinc-400">画布上下文已自动同步</span>
              </div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-medium text-zinc-400">Auto</span>
                <button
                  v-if="sending"
                  type="button"
                  data-testid="desktop-chat-stop"
                  aria-label="停止"
                  class="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-red-500 dark:bg-[#02A3FE] dark:hover:bg-red-500"
                  @click="emit('stop')"
                >
                  <Square class="h-3 w-3 fill-current" />
                </button>
                <button
                  v-else
                  type="submit"
                  data-testid="desktop-chat-send"
                  aria-label="发送给 Kubor"
                  :disabled="!draft.trim() && pendingAttachments.length === 0"
                  class="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-[#02A3FE] disabled:bg-zinc-300 disabled:text-white dark:bg-[#02A3FE] dark:disabled:bg-zinc-700"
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
          @change="handleImageSelected(($event.target as HTMLInputElement).files)"
        />
        <input
          ref="fileInputRef"
          type="file"
          accept=".txt,.md,.pdf,.csv,.json,.doc,.docx,image/*"
          class="hidden"
          @change="handleFileSelected(($event.target as HTMLInputElement).files)"
        />
      </div>
    </div>
    </aside>
  </Transition>
</template>
