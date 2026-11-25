<script setup lang="ts">
import type { WordAnalysis } from '../../core/types'
import AppButton from '../ui/AppButton.vue'

defineProps<{ words: WordAnalysis[] }>()
const emit = defineEmits<{
  'mark-known': [word: WordAnalysis]
  'add-review': [word: WordAnalysis]
}>()
</script>

<template>
  <div class="@container grid gap-2 pt-3">
    <p v-if="words.length === 0" class="px-2 py-7 text-center text-[13px] text-muted">未识别到关键概念。</p>
    <article
      v-for="(word, index) in words"
      :key="`${word.surface}-${index}`"
      class="flex min-w-0 flex-col gap-3 rounded-[9px] border border-line bg-raised p-2.5 @sm:flex-row @sm:items-center @sm:justify-between"
      :class="word.isKnown && 'border-dashed bg-transparent opacity-50'"
    >
      <div class="min-w-0">
        <div class="flex flex-wrap items-baseline gap-2">
          <strong class="break-words text-sm font-bold">{{ word.surface }}</strong>
          <span v-if="word.reading" class="text-[11px] text-accent">{{ word.reading }}</span>
        </div>
        <p class="mt-1 break-words text-xs leading-relaxed text-muted">{{ word.meaning }}</p>
      </div>
      <div class="flex shrink-0 flex-wrap gap-1.5 @sm:flex-nowrap">
        <AppButton size="sm" :disabled="word.isKnown" :aria-label="word.isKnown ? `${word.surface} 已掌握` : `标记掌握 ${word.surface}`" @click="emit('mark-known', word)">
          {{ word.isKnown ? '已掌握' : '标为已掌握' }}
        </AppButton>
        <AppButton size="sm" :aria-label="`收藏 ${word.surface}`" @click="emit('add-review', word)">收藏</AppButton>
      </div>
    </article>
  </div>
</template>
