<script setup lang="ts">
import type { AnalysisResult } from '../../core/types'

defineProps<{
  result: AnalysisResult
  stacked?: boolean
}>()
</script>

<template>
  <section class="grid gap-3" :class="stacked ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-[1.08fr_1fr]'" aria-label="原文与翻译">
    <div class="min-w-0 rounded-[10px] border border-accent/25 bg-bg p-4">
      <h2 class="mb-2 text-[11px] font-bold tracking-[0.06em] text-accent">原文</h2>
      <p class="whitespace-pre-wrap break-words text-lg font-semibold leading-[1.7] text-content">{{ result.originalText }}</p>
    </div>
    <div class="min-w-0 rounded-[10px] border border-line bg-bg p-4">
      <h2 class="mb-2 text-[11px] font-bold tracking-[0.06em] text-accent">摘要</h2>
      <p class="mb-3.5 whitespace-pre-wrap break-words text-sm leading-[1.75] text-content">{{ result.summary }}</p>
      <h2 class="mb-2 text-[11px] font-bold tracking-[0.06em] text-accent">翻译</h2>
      <p class="whitespace-pre-wrap break-words text-sm leading-[1.75] text-[#c1cad7]">{{ result.translation }}</p>
    </div>
  </section>
</template>
