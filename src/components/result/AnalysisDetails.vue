<script setup lang="ts">
import { ref } from 'vue'
import type { AnalysisResult, WordAnalysis } from '../../core/types'
import GrammarList from './GrammarList.vue'
import WordList from './WordList.vue'

defineProps<{
  result: AnalysisResult
  idPrefix: string
}>()

const emit = defineEmits<{
  'mark-known': [word: WordAnalysis]
  'add-review': [word: WordAnalysis]
}>()

const activeTab = ref<'concepts' | 'rules'>('concepts')
</script>

<template>
  <section class="mt-5" aria-label="分析详情">
    <div class="flex gap-1 border-b border-line" role="tablist" aria-label="分析详情">
      <button
        :id="`${idPrefix}-concepts-tab`"
        type="button"
        role="tab"
        :aria-selected="activeTab === 'concepts'"
        :aria-controls="`${idPrefix}-concepts-panel`"
        class="min-h-11 cursor-pointer border-b-2 border-transparent px-3 text-xs font-semibold text-muted transition-colors hover:text-content aria-selected:border-accent aria-selected:text-content"
        @click="activeTab = 'concepts'"
      >
        关键概念 <span class="ml-1 text-[11px] text-subtle">{{ result.words.length }}</span>
      </button>
      <button
        :id="`${idPrefix}-rules-tab`"
        type="button"
        role="tab"
        :aria-selected="activeTab === 'rules'"
        :aria-controls="`${idPrefix}-rules-panel`"
        class="min-h-11 cursor-pointer border-b-2 border-transparent px-3 text-xs font-semibold text-muted transition-colors hover:text-content aria-selected:border-accent aria-selected:text-content"
        @click="activeTab = 'rules'"
      >
        规则解释 <span class="ml-1 text-[11px] text-subtle">{{ result.grammarPoints.length }}</span>
      </button>
    </div>

    <div
      v-if="activeTab === 'concepts'"
      :id="`${idPrefix}-concepts-panel`"
      role="tabpanel"
      :aria-labelledby="`${idPrefix}-concepts-tab`"
    >
      <WordList :words="result.words" @mark-known="emit('mark-known', $event)" @add-review="emit('add-review', $event)" />
    </div>
    <div
      v-else
      :id="`${idPrefix}-rules-panel`"
      role="tabpanel"
      :aria-labelledby="`${idPrefix}-rules-tab`"
    >
      <GrammarList :points="result.grammarPoints" />
    </div>
  </section>
</template>
