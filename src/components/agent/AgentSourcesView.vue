<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AgentState } from '../../core/agent-types'
import AppButton from '../ui/AppButton.vue'
import Icon from '../icons/Icon.vue'
import { formatTimestamp, parseHttpUrl } from './agent-utils'

const MAX_SOURCES = 5
const props = defineProps<{
  state: AgentState
  scanning: boolean
}>()

const emit = defineEmits<{
  'add-source': [payload: { url: string; keywords: string[] }]
  'remove-source': [id: string]
  scan: []
  back: []
}>()

const sourceUrl = ref('')
const sourceKeywords = ref('')
const sourceFormError = ref('')
const enabledSourceCount = computed(() => props.state.sources.filter((source) => source.enabled).length)
const sourceLimitReached = computed(() => props.state.sources.length >= MAX_SOURCES)

function handleAddSource() {
  sourceFormError.value = ''
  const url = sourceUrl.value.trim()
  if (!parseHttpUrl(url)) {
    sourceFormError.value = '请输入以 http:// 或 https:// 开头的有效网址。'
    return
  }
  if (sourceLimitReached.value) {
    sourceFormError.value = '第一版最多关注 5 个来源，请先移除一个来源。'
    return
  }
  const keywords = [...new Set(sourceKeywords.value.split(/[,，\n]/).map((keyword) => keyword.trim()).filter(Boolean))]
  emit('add-source', { url, keywords })
  sourceUrl.value = ''
  sourceKeywords.value = ''
}
</script>

<template>
  <section class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-6 pt-4" aria-label="关注来源管理">
    <div class="mb-4">
      <AppButton variant="ghost" size="sm" class="-ml-1.5" @click="emit('back')"><Icon name="arrow-left" class="size-4" />返回对话</AppButton>
      <p class="mb-1.5 mt-3 text-[9px] font-bold tracking-[0.13em] text-accent">AGENT SETTINGS</p>
      <h3 class="m-0 text-xl font-semibold tracking-[-0.025em]">关注来源</h3>
      <p class="mb-0 mt-2 text-xs leading-relaxed text-muted">添加你想持续跟踪的页面，Agent 会在重要变化时主动提醒。</p>
    </div>

    <form class="grid gap-3 rounded-xl border border-line bg-canvas p-3.5" @submit.prevent="handleAddSource">
      <label class="flex min-w-0 flex-col gap-1.5">
        <span class="text-[11px] font-semibold text-muted">网页地址</span>
        <input v-model="sourceUrl" type="url" inputmode="url" autocomplete="url" placeholder="https://example.com/updates" :disabled="sourceLimitReached || scanning" required class="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-base text-content" />
      </label>
      <label class="flex min-w-0 flex-col gap-1.5">
        <span class="text-[11px] font-semibold text-muted">关键词 <small class="text-[10px] font-normal text-subtle">用逗号分隔，可选</small></span>
        <input v-model="sourceKeywords" type="text" placeholder="比赛, TypeScript" :disabled="sourceLimitReached || scanning" class="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-base text-content" />
      </label>
      <p v-if="sourceFormError" class="m-0 text-[11px] text-danger" role="alert">{{ sourceFormError }}</p>
      <div class="flex items-center justify-between gap-2.5">
        <span class="text-[11px] text-subtle">{{ state.sources.length }} / {{ MAX_SOURCES }} 个来源</span>
        <AppButton type="submit" variant="primary" :disabled="sourceLimitReached || scanning">添加来源</AppButton>
      </div>
    </form>

    <div class="mb-2 mt-5 flex items-center justify-between gap-2.5">
      <h4 class="m-0 text-[13px] font-semibold">已关注</h4>
      <AppButton size="sm" :loading="scanning" :disabled="scanning || enabledSourceCount === 0" @click="emit('scan')">
        <Icon v-if="!scanning" name="scan" class="size-4" />{{ scanning ? '正在检查…' : '立即检查' }}
      </AppButton>
    </div>

    <ul v-if="state.sources.length > 0" class="m-0 grid list-none gap-2 p-0">
      <li v-for="source in state.sources" :key="source.id" class="min-w-0 rounded-[10px] border border-line bg-raised p-3">
        <div class="flex items-start justify-between gap-2.5">
          <strong class="min-w-0 break-words text-[13px] leading-relaxed">{{ source.title || source.url }}</strong>
          <span class="shrink-0 rounded-full bg-success/10 px-[7px] py-[3px] text-[9px] text-success" :class="!source.enabled && 'bg-muted/10 text-muted'">{{ source.enabled ? '已启用' : '已暂停' }}</span>
        </div>
        <p class="mb-0 mt-1.5 truncate text-[10px] leading-relaxed text-subtle">{{ source.url }}</p>
        <div v-if="source.keywords.length > 0" class="mt-2 flex flex-wrap gap-1.5" aria-label="来源关键词">
          <span v-for="keyword in source.keywords" :key="keyword" class="rounded-full border border-line px-[7px] py-[3px] text-[9px] text-muted">{{ keyword }}</span>
        </div>
        <div class="mt-2.5 flex items-center justify-between gap-2.5 border-t border-line pt-2">
          <span class="text-[10px] text-subtle">{{ source.lastCheckedAt ? `上次检查 ${formatTimestamp(source.lastCheckedAt)}` : '尚未检查' }}</span>
          <AppButton size="sm" variant="danger" :disabled="scanning" :aria-label="`移除来源 ${source.title || source.url}`" @click="emit('remove-source', source.id)">移除</AppButton>
        </div>
      </li>
    </ul>
    <p v-else class="m-0 rounded-[10px] border border-dashed border-line-strong px-3.5 py-5 text-center text-xs leading-relaxed text-muted">还没有关注来源。先添加一个你想持续跟踪的页面。</p>
  </section>
</template>
