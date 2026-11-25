<script setup lang="ts">
import type { ViewMode } from '../composables/use-capture-analysis'
import IconButton from './ui/IconButton.vue'

defineProps<{
  mode: Extract<ViewMode, 'loading' | 'error'>
  errorMessage: string
}>()

const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <aside class="fixed right-5 top-5 z-[90] max-h-[calc(100vh-40px)] w-[min(380px,calc(100vw-40px))] overflow-auto rounded-[14px] border border-line-strong bg-[#141a22]/95 p-[18px] text-content shadow-2xl backdrop-blur-xl max-[760px]:right-3 max-[760px]:top-3 max-[760px]:w-[calc(100vw-24px)]" role="dialog" aria-label="内容分析状态">
    <header class="flex items-center justify-between gap-3">
      <div>
        <p class="mb-1 text-[10px] font-bold tracking-[0.12em] text-accent">STUDYLENS</p>
        <h2 class="m-0 text-[17px] font-semibold">{{ mode === 'loading' ? '正在分析' : '分析失败' }}</h2>
      </div>
      <IconButton label="关闭" @click="emit('close')" />
    </header>
    <p v-if="mode === 'error'" class="mb-0 mt-[18px] text-[13px] leading-relaxed text-danger">{{ errorMessage }}</p>
    <p v-else class="mb-0 mt-[18px] text-[13px] leading-relaxed text-muted">正在识别语言并提取内容结构…</p>
  </aside>
</template>
