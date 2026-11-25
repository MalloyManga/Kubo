<script setup lang="ts">
import { ref } from 'vue'
import AppButton from '../ui/AppButton.vue'
import Icon from '../icons/Icon.vue'

type PanelView = 'chat' | 'sources' | 'settings'

const props = defineProps<{
  activeView: PanelView
  sourceCount: number
  sending: boolean
}>()

const message = defineModel<string>('message', { required: true })
const emit = defineEmits<{
  send: [message: string]
  'toggle-view': [view: Exclude<PanelView, 'chat'>]
}>()

const messageInputRef = ref<HTMLTextAreaElement | null>(null)

function sendMessage() {
  const content = message.value.trim()
  if (!content || props.sending) return
  emit('send', content)
  message.value = ''
}

function handleComposerKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    sendMessage()
  }
}

defineExpose({ focus: () => messageInputRef.value?.focus() })
</script>

<template>
  <footer class="shrink-0 border-t border-line bg-[#141a22]/95 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5">
    <div class="mb-2 grid grid-cols-2 gap-1.5">
      <AppButton
        class="min-w-0 px-2 text-[11px]"
        :class="activeView === 'sources' && 'border-accent/35 bg-accent-soft text-content'"
        :aria-pressed="activeView === 'sources'"
        @click="emit('toggle-view', 'sources')"
      >
        <Icon name="link" class="size-[15px]" />关注来源
        <span v-if="sourceCount > 0" class="inline-grid min-w-[18px] place-items-center rounded-full bg-raised px-1 py-0.5 text-[9px] text-content">{{ sourceCount }}</span>
      </AppButton>
      <AppButton
        class="min-w-0 px-2 text-[11px]"
        :class="activeView === 'settings' && 'border-accent/35 bg-accent-soft text-content'"
        :aria-pressed="activeView === 'settings'"
        @click="emit('toggle-view', 'settings')"
      >
        <Icon name="settings" class="size-[15px]" />记忆与目标
      </AppButton>
    </div>

    <form v-if="activeView === 'chat'" class="flex items-end gap-1.5 rounded-[13px] border border-line-strong bg-canvas p-1.5 pl-3 focus-within:border-accent" @submit.prevent="sendMessage">
      <label class="sr-only" for="agent-message-input">给学习助手发消息</label>
      <textarea
        id="agent-message-input"
        ref="messageInputRef"
        v-model="message"
        rows="1"
        placeholder="继续问 Agent…"
        :disabled="sending"
        class="max-h-[116px] min-h-8 w-full resize-none overflow-y-auto border-0 bg-transparent py-2 text-base leading-relaxed text-content outline-none placeholder:text-subtle"
        @keydown="handleComposerKeydown"
      />
      <AppButton type="submit" variant="primary" size="icon" :disabled="sending || !message.trim()" aria-label="发送消息"><Icon name="send" /></AppButton>
    </form>
    <p v-else class="mb-0 pb-1 pt-3 text-center text-[11px] text-subtle">完成后返回对话，继续推进你的学习。</p>
  </footer>
</template>
