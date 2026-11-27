<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Capacitor } from '@capacitor/core'
import { ArrowUp, Camera as CameraIcon, FileText, ImagePlus, Link2, Plus, Square, X } from 'lucide-vue-next'
import type { AgentState } from '../../core/agent-types'
import { getNextRandomKuboActivityCopy, getRandomKuboActivityCopy, KUBO_ACTIVITY_ROTATE_MS } from '../../core/kubo-activity-copy'
import type { KuboOrbState } from '../../core/kubo-lottie'
import { getAvatarInitials } from '../../core/kubo-username'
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
  instructions?: string
  standalone?: boolean
}>(), {
  agentName: 'Kubor',
  agentAvatarUrl: undefined,
  userName: '',
  userAvatarUrl: undefined,
  avatarTone: '#02A3FE',
  instructions: '',
  standalone: false
})

const emit = defineEmits<{
  close: []
  send: [message: string]
  stop: []
  'mark-notification-read': [id: string]
  'update:agentProfile': [payload: { agentName: string; instructions: string }]
}>()

const draft = ref('')
const listRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const imageInputRef = ref<HTMLInputElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const composerWrapRef = ref<HTMLElement | null>(null)
const showAttachMenu = ref(false)
const showLinkComposer = ref(false)
const linkDraft = ref('')
const pendingAttachments = ref<ChatAttachment[]>([])
const attachmentError = ref('')
const activityText = ref('')
let activityTimer: number | undefined
const userInitials = computed(() => getAvatarInitials(props.userName || '我'))

const starterPrompts = [
  '帮我建一份本周课表',
  '添加目标：完成本周核心阅读',
  '整理一下我现在的画布'
]

const unreadNotifications = computed(() => (
  props.state.notifications.filter((n) => !n.read).slice(-2)
))

async function scrollBottom() {
  await nextTick()
  if (listRef.value) {
    listRef.value.scrollTop = listRef.value.scrollHeight
  }
}

watch(() => props.open, async (isOpen) => {
  if (isOpen) {
    showAttachMenu.value = false
    showLinkComposer.value = false
    await scrollBottom()
    await nextTick()
    inputRef.value?.focus()
  }
})

watch(() => [props.state.messages.length, props.sending], async () => {
  if (props.open) await scrollBottom()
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

function handleDocumentPointerDown(event: PointerEvent) {
  if (!showAttachMenu.value && !showLinkComposer.value) return
  const target = event.target as Node | null
  if (composerWrapRef.value && target && !composerWrapRef.value.contains(target)) {
    showAttachMenu.value = false
    showLinkComposer.value = false
  }
}

onMounted(() => {
  if (props.open) void scrollBottom()
  document.addEventListener('pointerdown', handleDocumentPointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  if (activityTimer !== undefined) window.clearInterval(activityTimer)
})

function buildOutgoingMessage(rawText: string): string {
  const parts: string[] = []
  if (rawText.trim()) parts.push(rawText.trim())
  for (const att of pendingAttachments.value) {
    if (att.kind === 'link' && att.url) {
      parts.push(`[附件链接] ${att.url}`)
    } else if (att.kind === 'image') {
      parts.push(`[附件图片] ${att.name}`)
    } else if (att.kind === 'file') {
      const snippet = att.textPreview ? `：${att.textPreview.slice(0, 180)}` : ''
      parts.push(`[附件文件] ${att.name}${snippet}`)
    }
  }
  return parts.join('\n')
}

function submitMessage(text?: string) {
  const raw = text ?? draft.value
  const composed = buildOutgoingMessage(raw)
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
  pendingAttachments.value = [
    ...pendingAttachments.value,
    {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      kind: 'link',
      name: url.replace(/^https?:\/\//i, ''),
      url
    }
  ]
  linkDraft.value = ''
  showLinkComposer.value = false
  showAttachMenu.value = false
}

function removeAttachment(id: string) {
  pendingAttachments.value = pendingAttachments.value.filter((a) => a.id !== id)
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault()
    if (showAttachMenu.value || showLinkComposer.value) {
      showAttachMenu.value = false
      showLinkComposer.value = false
    } else {
      emit('close')
    }
  }
}

function formatTime(iso: string): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  return new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <Teleport to="body" :disabled="standalone">
    <Transition
      enter-active-class="transition duration-280 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 translate-y-6"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 translate-y-6"
    >
      <section
        v-if="open"
        role="region"
        aria-label="Kubor 全屏对话"
        data-testid="kubo-chat-dialog"
        class="fixed inset-0 z-50 flex flex-col bg-[#f5f5f2] text-zinc-900 dark:bg-[#111214] dark:text-zinc-100"
        @keydown="handleKeydown"
      >
        <!-- Notion Mobile Fullscreen AI Header -->
        <header class="relative shrink-0 px-4 pt-3 pb-2">
          <div class="flex items-start justify-between">
            <button
              type="button"
              data-testid="chat-close-button"
              aria-label="返回画布"
              class="kubo-glass flex h-11 w-11 items-center justify-center rounded-full text-zinc-700 transition active:scale-95 dark:text-zinc-200"
              @click="emit('close')"
            >
              <X class="h-5 w-5" />
            </button>

            <div class="flex flex-col items-center pt-1">
              <div
                v-if="agentAvatarUrl"
                class="h-14 w-14 overflow-hidden rounded-full bg-white shadow-[0_10px_28px_rgba(24,24,27,0.12)] dark:bg-[#23252b]"
              >
                <img :src="agentAvatarUrl" :alt="agentName" class="h-full w-full object-cover" />
              </div>
              <KuboOrb v-else size="fab" :interactive="false" :mood="orbMood" />

              <div
                data-testid="agent-persona-pill"
                class="kubo-glass relative z-10 -mt-2 inline-flex items-center rounded-full px-3.5 py-1 text-xs font-semibold text-zinc-900 dark:text-white"
              >
                <span>{{ agentName }}</span>
              </div>
            </div>

            <div class="w-11" aria-hidden="true"></div>
          </div>
        </header>

        <p v-if="error" class="bg-red-50 px-5 py-2 text-xs text-red-700 dark:bg-red-500/15 dark:text-red-300" role="alert">
          {{ error }}
        </p>

        <!-- Messages Stream -->
        <div ref="listRef" class="flex-1 overflow-y-auto px-5 py-4 space-y-3" role="log" aria-live="polite">
          <div
            v-for="note in unreadNotifications"
            :key="note.id"
            class="rounded-2xl bg-[#02A3FE]/[0.08] px-4 py-3 text-xs text-zinc-700 dark:bg-[#02A3FE]/15 dark:text-zinc-300"
            @click="emit('mark-notification-read', note.id)"
          >
            <p class="font-semibold text-zinc-900 dark:text-white">{{ note.title }}</p>
            <p class="mt-0.5 leading-relaxed">{{ note.body }}</p>
          </div>

          <div v-if="state.messages.length === 0" class="flex h-full flex-col items-center justify-center py-8 text-center">
            <p class="text-sm text-zinc-400">
              {{ cardCount > 0 ? `已关联画布上的 ${cardCount} 张卡片` : '随时和我聊聊学习安排、附件或想法' }}
            </p>
            <div class="mt-4 flex flex-wrap justify-center gap-2">
              <button
                v-for="prompt in starterPrompts"
                :key="prompt"
                type="button"
                class="kubo-glass rounded-full px-3.5 py-2 text-xs font-medium text-zinc-700 transition active:scale-95 dark:text-zinc-200"
                @click="submitMessage(prompt)"
              >
                {{ prompt }}
              </button>
            </div>
          </div>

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
                  : 'bg-white text-zinc-800 shadow-[0_2px_10px_rgba(24,24,27,0.05)] dark:bg-[#1b1c20] dark:text-zinc-100'"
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
            <div class="rounded-2xl bg-white px-3.5 py-2.5 text-xs text-zinc-500 shadow-xs dark:bg-[#1b1c20] dark:text-zinc-400">
              {{ activityText || `${agentName} 正在思考…` }}
            </div>
          </div>
        </div>

        <!-- Bottom Attachment Previews + Menu + Long Rounded Capsule Composer -->
        <div ref="composerWrapRef" class="shrink-0 px-4 pt-2 pb-5">
          <!-- Pending Attachment Chips -->
          <div
            v-if="pendingAttachments.length > 0"
            data-testid="pending-attachments"
            class="mx-auto mb-2 flex max-w-md flex-col items-start gap-2 px-1"
          >
            <div
              v-for="att in pendingAttachments"
              :key="att.id"
              class="kubo-glass flex max-w-full items-center gap-2 rounded-2xl py-1.5 pr-2 pl-2 text-xs text-zinc-800 dark:text-zinc-100"
            >
              <img
                v-if="att.kind === 'image' && att.dataUrl"
                :src="att.dataUrl"
                :alt="att.name"
                class="h-7 w-7 rounded-lg object-cover"
              />
              <Link2 v-else-if="att.kind === 'link'" class="h-3.5 w-3.5 text-[#02A3FE]" />
              <FileText v-else class="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
              <span class="max-w-[140px] truncate font-medium">{{ att.name }}</span>
              <button
                type="button"
                aria-label="移除附件"
                class="flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900/10 hover:text-zinc-800 dark:hover:bg-white/10 dark:hover:text-white"
                @click="removeAttachment(att.id)"
              >
                <X class="h-3 w-3" />
              </button>
            </div>
          </div>

          <!-- Inline Link Attachment Input -->
          <Transition
            enter-active-class="transition duration-150 ease-out"
            enter-from-class="opacity-0 translate-y-2 scale-95"
            enter-to-class="opacity-100 translate-y-0 scale-100"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100 translate-y-0"
            leave-to-class="opacity-0 translate-y-1 scale-95"
          >
            <div
              v-if="showLinkComposer"
              data-testid="chat-link-attachment-box"
              class="kubo-glass mx-auto mb-2 flex max-w-md items-center gap-1.5 rounded-full py-1.5 pr-1.5 pl-3.5"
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

          <div class="relative mx-auto max-w-md">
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
              class="kubo-glass flex h-12 items-center gap-2 rounded-full pr-1.5 pl-2"
              @submit.prevent="submitMessage()"
            >
              <button
                type="button"
                data-testid="chat-attach-button"
                aria-label="添加附件"
                :aria-expanded="showAttachMenu"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/70 dark:text-zinc-400 dark:hover:bg-white/10"
                :class="showAttachMenu ? 'text-[#02A3FE] bg-white/75 dark:bg-white/15' : ''"
                @click="showAttachMenu = !showAttachMenu; showLinkComposer = false"
              >
                <Plus class="h-4.5 w-4.5 transition-transform duration-150" :class="showAttachMenu ? 'rotate-45' : ''" />
              </button>
              <input
                ref="inputRef"
                v-model="draft"
                type="text"
                :placeholder="`Ask ${agentName}...`"
                :disabled="sending"
                class="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
              <button
                v-if="sending"
                type="button"
                data-testid="chat-stop-button"
                aria-label="停止"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-red-500 dark:bg-[#02A3FE] dark:hover:bg-red-500"
                @click="emit('stop')"
              >
                <Square class="h-3.5 w-3.5 fill-current" />
              </button>
              <button
                v-else
                type="submit"
                data-testid="chat-send-button"
                aria-label="发送"
                :disabled="!draft.trim() && pendingAttachments.length === 0"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-[#02A3FE] disabled:bg-zinc-300 dark:bg-[#02A3FE] dark:disabled:bg-zinc-700"
              >
                <ArrowUp class="h-4 w-4" />
              </button>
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
      </section>
    </Transition>
  </Teleport>
</template>
