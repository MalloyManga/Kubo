<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import type { AgentMessage, AgentNotification, AgentState } from '../../core/agent-types'
import type { AnalysisResult } from '../../core/types'
import AppButton from '../ui/AppButton.vue'
import Icon from '../icons/Icon.vue'
import { formatTimestamp, safeHttpUrl } from './agent-utils'

const props = defineProps<{
  context?: AnalysisResult | null
  state: AgentState
  sending: boolean
  latestNotification: AgentNotification | null
}>()

const emit = defineEmits<{
  send: [message: string]
  'mark-notification-read': [id: string]
}>()

const suggestions = ['帮我总结这段内容的重点', '结合我的目标，下一步该做什么？', '把这些要点整理成学习任务']
const conversationRef = ref<HTMLElement | null>(null)
const latestNotificationUrl = computed(() => safeHttpUrl(props.latestNotification?.sourceUrl))
const contextPreview = computed(() => {
  const context = props.context
  return context ? (context.summary || context.originalText || context.translation).trim() : ''
})

async function scrollToBottom() {
  await nextTick()
  if (conversationRef.value) conversationRef.value.scrollTop = conversationRef.value.scrollHeight
}

function sendSuggestion(message: string) {
  if (!props.sending) emit('send', message)
}

onMounted(() => void scrollToBottom())
defineExpose({ scrollToBottom })

function messageClass(message: AgentMessage) {
  return message.role === 'user'
    ? 'self-end rounded-[13px_13px_4px_13px] border-accent/25 bg-accent/15'
    : 'rounded-[13px_13px_13px_4px] border-line bg-raised'
}
</script>

<template>
  <section class="flex min-h-0 flex-1 flex-col" aria-label="学习助手对话">
    <section
      class="mx-3 mt-3 shrink-0 rounded-xl border border-line bg-canvas p-3.5"
      :class="latestNotification && !latestNotification.read && 'border-accent/35 bg-[linear-gradient(135deg,rgb(114_167_255/12%),var(--bg)_74%)]'"
      aria-label="主动动态"
      aria-live="polite"
    >
      <template v-if="latestNotification">
        <div class="flex items-center gap-2.5">
          <span class="grid size-[34px] shrink-0 place-items-center rounded-[10px] border border-accent/20 bg-accent-soft text-accent"><Icon name="bell" class="size-[17px]" /></span>
          <div class="min-w-0 flex-1">
            <p class="mb-1 text-[9px] font-bold tracking-[0.13em] text-accent">主动动态</p>
            <h3 class="m-0 truncate text-sm font-semibold leading-relaxed">{{ latestNotification.title }}</h3>
          </div>
          <span v-if="!latestNotification.read" class="self-start rounded-full bg-accent px-[7px] py-[3px] text-[10px] font-bold text-on-accent">新</span>
        </div>
        <p class="mb-0 mt-2.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#cbd4df]">{{ latestNotification.body }}</p>
        <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-muted">
          <span>{{ formatTimestamp(latestNotification.createdAt) }}</span>
          <a v-if="latestNotificationUrl" :href="latestNotificationUrl" target="_blank" rel="noopener noreferrer" class="inline-flex min-h-8 items-center text-accent hover:underline">查看来源</a>
          <AppButton v-if="!latestNotification.read" size="sm" class="ml-auto min-h-8 px-2.5 text-[11px]" @click="emit('mark-notification-read', latestNotification.id)">标为已读</AppButton>
          <span v-else class="ml-auto text-subtle">已读</span>
        </div>
      </template>
      <div v-else>
        <strong class="text-[13px]">暂无主动动态</strong>
        <p class="mb-0 mt-1.5 text-[11px] leading-relaxed text-muted">Agent 检查到重要更新时，会在这里提醒你。</p>
      </div>
    </section>

    <article v-if="contextPreview" class="mx-3 mt-2 shrink-0 rounded-r-lg border-l-2 border-accent/40 bg-accent/5 px-3 py-2.5">
      <p class="mb-1.5 text-[9px] font-bold tracking-[0.13em] text-accent">当前分析</p>
      <p class="m-0 line-clamp-2 text-[11px] leading-relaxed text-muted">{{ contextPreview }}</p>
    </article>

    <div ref="conversationRef" class="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-3 pb-[18px] pt-3.5" role="log" aria-label="对话记录" aria-live="polite" aria-relevant="additions" :aria-busy="sending">
      <div v-if="state.messages.length === 0" class="flex min-h-full flex-1 flex-col items-center justify-center px-2.5 py-5 text-center">
        <span class="mb-3.5 grid size-[50px] place-items-center rounded-[15px] border border-accent/20 bg-accent-soft text-accent"><Icon name="chat" class="size-6" /></span>
        <h3 class="m-0 text-[17px] font-semibold tracking-[-0.02em]">从眼前的内容开始</h3>
        <p class="mb-0 mt-2 max-w-[280px] text-xs leading-relaxed text-muted">你可以继续追问、整理重点，或把下一步变成任务。</p>
        <div class="mt-[18px] flex w-full flex-col gap-1.5">
          <AppButton v-for="suggestion in suggestions" :key="suggestion" :disabled="sending" class="justify-start border-line bg-raised px-3 text-xs text-[#c7d0dc] hover:border-accent/40 hover:bg-accent-soft" @click="sendSuggestion(suggestion)">{{ suggestion }}</AppButton>
        </div>
      </div>

      <article v-for="message in state.messages" :key="message.id" class="w-fit max-w-[88%] border px-3 py-2.5" :class="messageClass(message)">
        <div class="mb-1.5 flex items-baseline justify-between gap-3 text-[9px] text-subtle">
          <span class="font-semibold text-muted">{{ message.role === 'user' ? '你' : '学习助手' }}</span>
          <time :datetime="message.createdAt">{{ formatTimestamp(message.createdAt) }}</time>
        </div>
        <p class="m-0 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#dbe3ec]">{{ message.content }}</p>
      </article>

      <div v-if="sending" class="flex min-w-[132px] items-center gap-2 text-xs text-muted" role="status">
        <span class="size-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none" aria-hidden="true" />
        正在整理思路…
      </div>
    </div>
  </section>
</template>
