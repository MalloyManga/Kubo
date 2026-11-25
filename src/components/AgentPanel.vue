<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { AgentNotification, AgentState } from '../core/agent-types'
import type { AnalysisResult, JapaneseLevel } from '../core/types'
import AgentChatView from './agent/AgentChatView.vue'
import AgentFooter from './agent/AgentFooter.vue'
import AgentHeader from './agent/AgentHeader.vue'
import AgentSettingsView from './agent/AgentSettingsView.vue'
import AgentSourcesView from './agent/AgentSourcesView.vue'

type PanelView = 'chat' | 'sources' | 'settings'
type AgentChatViewInstance = InstanceType<typeof AgentChatView>
type AgentFooterInstance = InstanceType<typeof AgentFooter>

const props = withDefaults(defineProps<{
  level: JapaneseLevel
  context?: AnalysisResult | null
  state: AgentState
  sending: boolean
  scanning: boolean
  error: string
  standalone?: boolean
}>(), {
  context: null,
  sending: false,
  scanning: false,
  error: '',
  standalone: false
})

const emit = defineEmits<{
  close: []
  send: [message: string]
  'add-source': [payload: { url: string; keywords: string[] }]
  'remove-source': [id: string]
  scan: []
  'toggle-task': [payload: { id: string; done: boolean }]
  'update-memory': [payload: { id: string; content: string }]
  'delete-memory': [id: string]
  'mark-notification-read': [id: string]
  'unread-count': [number]
}>()

const activeView = ref<PanelView>('chat')
const panelRef = ref<HTMLElement | null>(null)
const chatRef = ref<AgentChatViewInstance | null>(null)
const footerRef = ref<AgentFooterInstance | null>(null)
const messageDraft = ref('')
const unreadCount = computed(() => props.state.notifications.filter((notification) => !notification.read).length)
const latestNotification = computed<AgentNotification | null>(() => {
  if (props.state.notifications.length === 0) return null
  return [...props.state.notifications].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))[0] ?? null
})

watch(unreadCount, (count) => emit('unread-count', count), { immediate: true })
watch(() => [props.state.messages.length, props.sending], () => void chatRef.value?.scrollToBottom())
watch(activeView, async (view) => {
  if (view !== 'chat') return
  await nextTick()
  footerRef.value?.focus()
  void chatRef.value?.scrollToBottom()
})
onMounted(() => {
  footerRef.value?.focus()
  void chatRef.value?.scrollToBottom()
})

function toggleView(view: Exclude<PanelView, 'chat'>) {
  activeView.value = activeView.value === view ? 'chat' : view
}

function returnToChat() {
  activeView.value = 'chat'
}

function handlePanelKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key !== 'Tab' || !panelRef.value) return
  const focusable = Array.from(panelRef.value.querySelectorAll<HTMLElement>(
    'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter((element) => element.getClientRects().length > 0)
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!first || !last) return
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}
</script>

<template>
  <div class="fixed inset-0 z-[120] flex justify-end text-content">
    <button v-if="!standalone" class="absolute inset-0 h-full w-full cursor-pointer border-0 bg-[rgb(4_8_13/62%)] backdrop-blur-sm max-[720px]:hidden" type="button" tabindex="-1" aria-label="关闭学习助手" @click="emit('close')" />
    <aside
      ref="panelRef"
      class="relative flex h-dvh w-full flex-col overflow-hidden border-line bg-surface shadow-2xl md:w-[min(440px,100vw)] md:border-l"
      :class="standalone && 'md:w-full md:border-l-0'"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agent-panel-title"
      @keydown="handlePanelKeydown"
    >
      <AgentHeader :level="level" @close="emit('close')" />
      <p v-if="error" class="m-0 shrink-0 border-b border-danger/20 bg-danger/5 px-4 py-2.5 text-xs leading-relaxed text-danger" role="alert">{{ error }}</p>

      <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AgentChatView
          v-if="activeView === 'chat'"
          ref="chatRef"
          :context="context"
          :state="state"
          :sending="sending"
          :latest-notification="latestNotification"
          @send="emit('send', $event)"
          @mark-notification-read="emit('mark-notification-read', $event)"
        />
        <AgentSourcesView
          v-else-if="activeView === 'sources'"
          :state="state"
          :scanning="scanning"
          @back="returnToChat"
          @add-source="emit('add-source', $event)"
          @remove-source="emit('remove-source', $event)"
          @scan="emit('scan')"
        />
        <AgentSettingsView
          v-else
          :state="state"
          @back="returnToChat"
          @toggle-task="emit('toggle-task', $event)"
          @update-memory="emit('update-memory', $event)"
          @delete-memory="emit('delete-memory', $event)"
        />
      </div>

      <AgentFooter
        ref="footerRef"
        v-model:message="messageDraft"
        :active-view="activeView"
        :source-count="state.sources.length"
        :sending="sending"
        @send="emit('send', $event)"
        @toggle-view="toggleView"
      />
    </aside>
  </div>
</template>
