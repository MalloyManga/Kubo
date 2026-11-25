<script setup lang="ts">
import type { GrammarAnalysis } from '../../core/types'

defineProps<{ points: GrammarAnalysis[] }>()
</script>

<template>
  <div class="grid gap-2 pt-3">
    <p v-if="points.length === 0" class="px-2 py-7 text-center text-[13px] text-muted">未识别到规则。</p>
    <article
      v-for="(point, index) in points"
      :key="`${point.pattern}-${index}`"
      class="min-w-0 rounded-[9px] border border-line bg-raised p-2.5"
      :class="point.isKnown && 'border-dashed bg-transparent opacity-50'"
    >
      <div class="flex items-center justify-between gap-3">
        <strong class="break-words text-sm font-bold">{{ point.pattern }}</strong>
        <span v-if="point.isKnown" class="shrink-0 text-[11px] text-muted">已掌握</span>
      </div>
      <p class="mt-2 break-words text-xs leading-relaxed text-[#c1cad7]">{{ point.explanation }}</p>
      <p v-if="point.evidence" class="mt-2 flex gap-2 break-words border-t border-line pt-2 text-[11px] leading-relaxed text-muted">
        <span class="shrink-0 text-subtle">依据</span>{{ point.evidence }}
      </p>
    </article>
  </div>
</template>
