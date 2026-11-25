<script setup lang="ts">
import type { ViewMode } from '../composables/use-capture-analysis'
import type { AnalysisResult, WordAnalysis } from '../core/types'
import AnalysisDetails from './result/AnalysisDetails.vue'
import AnalysisSummary from './result/AnalysisSummary.vue'
import AppButton from './ui/AppButton.vue'
import Icon from './icons/Icon.vue'

defineProps<{
  mode: ViewMode
  result: AnalysisResult | null
  errorMessage: string
  fromCache: boolean
  unknownWordCount: number
  reviewCount: number
  notice: string
}>()

const emit = defineEmits<{
  retry: []
  'mark-known': [word: WordAnalysis]
  'add-review': [word: WordAnalysis]
}>()
</script>

<template>
  <section class="mx-auto mt-[18px] min-h-[296px] w-full max-w-[1080px] rounded-[14px] border border-line bg-surface p-4 sm:p-[22px]" :aria-busy="mode === 'loading'">
    <div v-if="mode === 'idle'" class="flex min-h-[250px] items-center justify-center gap-4 max-[540px]:min-h-[220px] max-[540px]:justify-start">
      <span class="grid size-12 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent-soft text-accent">
        <Icon name="scan" class="size-6" />
      </span>
      <div>
        <h1 class="m-0 text-xl font-semibold tracking-[-0.02em]">开始分析</h1>
        <p class="mb-0 mt-2 text-[13px] leading-relaxed text-muted">截取或选择一段内容，开始分析。</p>
      </div>
    </div>

    <div v-else-if="mode === 'loading'" class="flex min-h-[250px] items-center justify-center gap-4 max-[540px]:min-h-[220px] max-[540px]:justify-start" role="status">
      <span class="size-6 animate-spin rounded-full border-2 border-line-strong border-t-accent motion-reduce:animate-none" aria-hidden="true" />
      <div>
        <h1 class="m-0 text-xl font-semibold tracking-[-0.02em]">正在分析</h1>
        <p class="mb-0 mt-2 text-[13px] leading-relaxed text-muted">识别语言并提取原文、翻译、关键概念与规则解释。</p>
      </div>
    </div>

    <div v-else-if="mode === 'error'" class="px-1 py-8" role="alert">
      <h1 class="m-0 text-xl font-semibold tracking-[-0.02em]">分析未完成</h1>
      <p class="mb-[18px] mt-2.5 text-[13px] leading-relaxed text-danger">{{ errorMessage }}</p>
      <AppButton @click="emit('retry')">重试</AppButton>
    </div>

    <template v-else-if="mode === 'result' && result">
      <div class="flex flex-col items-start justify-between gap-3 min-[541px]:flex-row min-[541px]:items-center">
        <div>
          <p class="mb-1.5 text-[11px] font-semibold tracking-[0.08em] text-muted">{{ result.sourceLanguage }} · 分析结果</p>
          <h1 class="m-0 text-xl font-semibold tracking-[-0.02em]">{{ fromCache ? '缓存结果' : '分析完成' }}</h1>
        </div>
        <div class="flex gap-2">
          <span class="whitespace-nowrap rounded-md border border-line bg-raised px-2.5 py-1.5 text-[11px] text-muted"><strong class="text-xs text-content">{{ unknownWordCount }}</strong> 待学习</span>
          <span class="whitespace-nowrap rounded-md border border-line bg-raised px-2.5 py-1.5 text-[11px] text-muted"><strong class="text-xs text-content">{{ reviewCount }}</strong> 已收藏</span>
        </div>
      </div>

      <div class="mt-5">
        <AnalysisSummary :result="result" />
      </div>
      <AnalysisDetails id-prefix="web" :result="result" @mark-known="emit('mark-known', $event)" @add-review="emit('add-review', $event)" />
    </template>

    <p v-if="notice" class="mb-0 mt-4 border-t border-line pt-3 text-xs text-success" role="status">{{ notice }}</p>
  </section>
</template>
