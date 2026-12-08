<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowUp, Camera as CameraIcon, FileText, ImagePlus, Link2, Mic, MicOff, Plus, Square, X } from 'lucide-vue-next'
import type { AgentState, AgentToolEvent } from '../../core/agent-types'
import { getNextRandomKuboActivityCopy, getRandomKuboActivityCopy, KUBO_ACTIVITY_ROTATE_MS } from '../../core/kubo-activity-copy'
import type { KuboOrbState } from '../../core/kubo-lottie'
import { renderMarkdown } from '../../core/markdown'
import { getAvatarInitials } from '../../core/kubo-username'
import { mergeTranscriptIntoDraft } from '../../core/voice-input'
import { useChatAttachments } from '../../composables/use-chat-attachments'
import { usePlatform } from '../../composables/use-platform'
import { useVoiceInput } from '../../composables/use-voice-input'
import KuboToolActivity from './KuboToolActivity.vue'
import defaultKuborAvatar from '../../assets/kubor-avatar.png'

const { t, locale } = useI18n()

const props = withDefaults(defineProps<{
  open: boolean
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
  instructions?: string
  standalone?: boolean
}>(), {
  agentName: 'Kubor',
  agentAvatarUrl: undefined,
  userName: '',
  userAvatarUrl: undefined,
  avatarTone: '#02A3FE',
  instructions: '',
  standalone: false,
  toolEvents: () => []
})

const emit = defineEmits<{
  close: []
  send: [message: string]
  stop: []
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
const attachments = useChatAttachments(t)
const { pendingAttachments, attachmentError } = attachments
const activityText = ref('')
let activityTimer: number | undefined
const userInitials = computed(() => getAvatarInitials(props.userName || t('common.me')))
const resolvedAgentAvatarUrl = computed(() => props.agentAvatarUrl || defaultKuborAvatar)
const { isDesktop } = usePlatform()
const voiceEntryEnabled = computed(() => !props.standalone && !isDesktop.value)
const voiceInput = useVoiceInput({
  enabled: voiceEntryEnabled,
  locale,
  onTranscript: (text) => {
    draft.value = mergeTranscriptIntoDraft(draft.value, text)
  },
  onFocusInput: () => {
    void nextTick(() => inputRef.value?.focus())
  }
})
const voiceEnabled = computed(() => voiceEntryEnabled.value && voiceInput.isSupported.value)

const voiceNoticeMessage = computed(() => {
  switch (voiceInput.statusNotice.value) {
    case 'permission':
      return t('chat.voice.permissionBody')
    case 'noMatch':
      return t('chat.voice.noMatchBody')
    case 'unavailable':
      return t('chat.voice.unavailableBody')
    default:
      return ''
  }
})

const voiceWaveBars = [0.42, 0.72, 1, 0.85, 0.64, 0.9, 0.48]

watch(() => voiceInput.isOverlayOpen.value, (active) => {
  if (active) {
    showAttachMenu.value = false
    showLinkComposer.value = false
    inputRef.value?.blur()
  }
})

const starterPrompts = computed(() => [
  t('chat.promptSchedule'),
  t('chat.promptReading'),
  t('chat.promptOrganize')
])

async function scrollBottom(smooth = false) {
  await nextTick()
  const list = listRef.value
  if (!list) return
  const behavior = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto'
  list.scrollTo({ top: list.scrollHeight, behavior })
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

watch(() => [props.state.messages.length, props.sending, props.toolEvents.length], async () => {
  if (props.open) await scrollBottom(true)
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
  attachments.bindInputs(imageInputRef.value, fileInputRef.value)
  if (props.open) void scrollBottom()
  document.addEventListener('pointerdown', handleDocumentPointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  if (activityTimer !== undefined) window.clearInterval(activityTimer)
})

function submitMessage(text?: string) {
  const raw = text ?? draft.value
  const composed = attachments.buildOutgoingMessage(raw)
  if (!composed || props.sending) return
  emit('send', composed)
  showAttachMenu.value = false
  showLinkComposer.value = false
  attachments.clearAttachments()
  if (!text) draft.value = ''
  void nextTick(() => inputRef.value?.focus())
}

function addLinkAttachment() {
  if (!attachments.addLink(linkDraft.value)) return
  linkDraft.value = ''
  showLinkComposer.value = false
  showAttachMenu.value = false
}

function removeAttachment(id: string) {
  attachments.removeAttachment(id)
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault()
    if (voiceInput.isOverlayOpen.value || voiceInput.statusNotice.value) {
      voiceInput.cancelSession()
      voiceInput.dismissNotice()
    } else if (showAttachMenu.value || showLinkComposer.value) {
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
  return new Date(t).toLocaleTimeString(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit' })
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
        :aria-label="t('chat.fullscreenRegion')"
        data-testid="kubo-chat-dialog"
        class="fixed inset-0 z-50 flex flex-col bg-kubo-bg text-zinc-900 dark:text-zinc-100"
        @keydown="handleKeydown"
      >
        <!-- Notion Mobile Fullscreen AI Header -->
        <header class="relative shrink-0 px-4 pt-3 pb-2">
          <div class="flex items-start justify-between">
            <button
              type="button"
              data-testid="chat-close-button"
              :aria-label="t('chat.backToCanvas')"
              class="kubo-glass flex h-11 w-11 items-center justify-center rounded-full text-zinc-700 transition active:scale-95 dark:text-zinc-200"
              @click="emit('close')"
            >
              <X class="h-5 w-5" />
            </button>

            <div class="flex flex-col items-center pt-1">
              <div class="h-14 w-14 overflow-hidden rounded-full bg-white shadow-[0_10px_28px_rgba(24,24,27,0.12)] dark:bg-kubo-surface-raised">
                <img :src="resolvedAgentAvatarUrl" :alt="agentName" class="h-full w-full object-cover" />
              </div>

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
        <div ref="listRef" class="flex-1 min-w-0 overflow-x-hidden overflow-y-auto px-5 py-4 space-y-3" role="log" :aria-label="t('chat.conversationLog')" aria-live="polite">
          <div v-if="state.messages.length === 0" class="flex h-full flex-col items-center justify-center py-8 text-center">
            <p class="text-sm text-zinc-400">
              {{ cardCount > 0 ? t('chat.linkedCards', { count: cardCount }) : t('chat.emptyMobile') }}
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
                  class="chat-markdown min-w-0 max-w-full break-words rounded-2xl bg-kubo-surface px-3.5 py-2.5 text-sm leading-relaxed text-zinc-800 shadow-[0_2px_10px_rgba(24,24,27,0.05)] dark:text-zinc-100"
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
              <div class="rounded-2xl bg-kubo-surface px-3.5 py-2.5 text-xs text-zinc-500 shadow-xs dark:text-zinc-400">
                <span :key="activityText || 'thinking'" class="chat-status-text inline-block">
                  {{ activityText || t('chat.thinking', { name: agentName }) }}
                </span>
              </div>
            </div>
          </Transition>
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
              <Link2 v-else-if="att.kind === 'link'" class="h-3.5 w-3.5 text-kubo-accent-ink" />
              <FileText v-else class="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
              <span class="max-w-[140px] truncate font-medium">{{ att.name }}</span>
              <button
                type="button"
                :aria-label="t('chat.removeAttachment')"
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

          <div class="relative mx-auto max-w-md">
            <p v-if="attachmentError" class="mb-2 px-1 text-xs text-red-500" role="alert">
              {{ attachmentError }}
            </p>

            <!-- Long-press Built-in Voice Input HUD (Mobile & Tablet) -->
            <Transition
              enter-active-class="transition duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]"
              enter-from-class="opacity-0 translate-y-2 scale-95"
              enter-to-class="opacity-100 translate-y-0 scale-100"
              leave-active-class="transition duration-120 ease-in"
              leave-from-class="opacity-100 translate-y-0 scale-100"
              leave-to-class="opacity-0 translate-y-2 scale-95"
            >
              <div
                v-if="voiceInput.isOverlayOpen.value"
                data-testid="chat-voice-hud"
                role="status"
                aria-live="polite"
                class="kubo-glass mb-2.5 rounded-3xl px-4 py-3.5"
                :class="voiceInput.phase.value === 'canceling' ? 'ring-1 ring-red-500/45' : ''"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2.5">
                    <span
                      class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-colors"
                      :class="
                        voiceInput.phase.value === 'canceling'
                          ? 'bg-red-500'
                          : voiceInput.phase.value === 'unsupported'
                            ? 'bg-zinc-500 dark:bg-zinc-600'
                            : 'bg-kubo-accent'
                      "
                    >
                      <MicOff v-if="voiceInput.phase.value === 'unsupported'" class="h-4 w-4" />
                      <Mic v-else class="h-4 w-4" />
                    </span>
                    <div class="min-w-0">
                      <p class="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {{
                          voiceInput.phase.value === 'canceling'
                            ? t('chat.voice.releaseToCancel')
                            : voiceInput.phase.value === 'unsupported'
                              ? t('chat.voice.unavailableTitle')
                              : t('chat.voice.listening')
                        }}
                      </p>
                    </div>
                  </div>
                  <span
                    v-if="voiceInput.phase.value !== 'unsupported'"
                    class="font-mono-tabular text-xs font-medium text-zinc-500 dark:text-zinc-400"
                  >
                    {{ voiceInput.formattedDuration.value }}
                  </span>
                </div>

                <div v-if="voiceInput.phase.value === 'unsupported'" class="mt-2.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {{ t('chat.voice.unavailableBody') }}
                </div>

                <template v-else>
                  <div class="mt-3 flex h-7 items-center justify-center gap-1.5" aria-hidden="true">
                    <span
                      v-for="(weight, index) in voiceWaveBars"
                      :key="index"
                      class="w-1 rounded-full transition-all duration-150"
                      :class="voiceInput.phase.value === 'canceling' ? 'bg-red-400' : 'bg-kubo-accent'"
                      :style="{
                        height: `${Math.max(6, Math.round((voiceInput.phase.value === 'canceling' ? 0.22 : voiceInput.audioLevel.value) * weight * 26))}px`
                      }"
                    ></span>
                  </div>

                  <p class="mt-2 min-h-[1.25rem] text-center text-xs text-zinc-700 dark:text-zinc-200">
                    {{ voiceInput.liveTranscript.value || t('chat.voice.previewPlaceholder') }}
                  </p>

                  <p
                    class="mt-2 text-center text-[11px] font-medium transition-colors"
                    :class="voiceInput.phase.value === 'canceling' ? 'text-red-500' : 'text-zinc-400 dark:text-zinc-500'"
                  >
                    {{ t('chat.voice.slideToCancel') }}
                  </p>
                </template>
              </div>
            </Transition>

            <!-- Built-in Speech Notice (Non-blocking fallback feedback) -->
            <Transition
              enter-active-class="transition duration-150 ease-out"
              enter-from-class="opacity-0 translate-y-1.5"
              enter-to-class="opacity-100 translate-y-0"
              leave-active-class="transition duration-120 ease-in"
              leave-from-class="opacity-100 translate-y-0"
              leave-to-class="opacity-0 translate-y-1.5"
            >
              <div
                v-if="!voiceInput.isOverlayOpen.value && voiceNoticeMessage"
                data-testid="chat-voice-notice"
                role="status"
                class="kubo-glass mb-2 flex items-start justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs text-zinc-700 dark:text-zinc-200"
              >
                <div class="flex items-start gap-2">
                  <MicOff class="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                  <span class="leading-relaxed">{{ voiceNoticeMessage }}</span>
                </div>
                <button
                  type="button"
                  :aria-label="t('common.close')"
                  class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900/10 hover:text-zinc-800 dark:hover:bg-white/10 dark:hover:text-white"
                  @click="voiceInput.dismissNotice()"
                >
                  <X class="h-3 w-3" />
                </button>
              </div>
            </Transition>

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
                  @click="attachments.takePhoto()"
                >
                  <CameraIcon class="h-4 w-4 text-kubo-accent-ink" />
                  <span>{{ t('chat.photo') }}</span>
                </button>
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
              class="kubo-glass flex h-12 items-center gap-2 rounded-full pr-1.5 pl-2 transition-shadow duration-150"
              :class="voiceInput.isOverlayOpen.value ? 'ring-2 ring-kubo-accent/45' : ''"
              @submit.prevent="submitMessage()"
            >
              <button
                type="button"
                data-testid="chat-attach-button"
                :aria-label="t('chat.attachment')"
                :aria-expanded="showAttachMenu"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/70 dark:text-zinc-400 dark:hover:bg-white/10"
                :class="showAttachMenu ? 'text-kubo-accent-ink bg-white/75 dark:bg-white/15' : ''"
                @click="showAttachMenu = !showAttachMenu; showLinkComposer = false"
              >
                <Plus class="h-4.5 w-4.5 transition-transform duration-150" :class="showAttachMenu ? 'rotate-45' : ''" />
              </button>
              <div
                data-testid="chat-input-hold-zone"
                class="relative flex min-w-0 flex-1 items-center"
                :class="voiceInput.phase.value === 'pressing' || voiceInput.isOverlayOpen.value ? 'select-none' : ''"
                @pointerdown="voiceInput.handlePointerDown"
                @contextmenu="voiceInput.handleContextMenu"
              >
                <input
                  ref="inputRef"
                  v-model="draft"
                  type="text"
                  data-testid="chat-message-input"
                  :placeholder="t('chat.ask', { name: agentName })"
                  :aria-description="voiceEnabled ? t('chat.voice.holdHint') : undefined"
                  class="min-w-0 flex-1 bg-transparent pr-6 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  :class="voiceInput.phase.value === 'pressing' || voiceInput.isOverlayOpen.value ? 'select-none' : ''"
                />
                <Mic
                  v-if="voiceEnabled && !draft.trim()"
                  aria-hidden="true"
                  class="pointer-events-none absolute right-1 h-4 w-4 transition-colors"
                  :class="voiceInput.isOverlayOpen.value ? 'text-kubo-accent-ink' : 'text-zinc-400/80 dark:text-zinc-500'"
                />
              </div>
              <button
                v-if="sending"
                type="button"
                data-testid="chat-stop-button"
                :aria-label="t('chat.stop')"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-red-500 dark:bg-kubo-accent-solid dark:hover:bg-red-500"
                @click="emit('stop')"
              >
                <Square class="h-3.5 w-3.5 fill-current" />
              </button>
              <button
                v-else
                type="submit"
                data-testid="chat-send-button"
                :aria-label="t('chat.send')"
                :disabled="!draft.trim() && pendingAttachments.length === 0"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-kubo-accent-solid disabled:bg-zinc-300 dark:bg-kubo-accent-solid dark:disabled:bg-zinc-700"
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
      </section>
    </Transition>
  </Teleport>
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

