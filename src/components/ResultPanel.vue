<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { computeResultPosition } from '../core/result-position'
import type { AnalysisResult, CaptureRect, WordAnalysis } from '../core/types'

const props = withDefaults(defineProps<{
  result: AnalysisResult
  rect: CaptureRect
  fromCache: boolean
  reviewCount: number
  notice: string
}>(), {
  fromCache: false,
  reviewCount: 0,
  notice: ''
})

const emit = defineEmits<{
  close: []
  'mark-known': [word: WordAnalysis]
  'add-review': [word: WordAnalysis]
}>()

const DEFAULT_PANEL_WIDTH = 420
const DEFAULT_PANEL_HEIGHT = 480
const VIEWPORT_MARGIN = 16

const panel = ref<HTMLElement | null>(null)
const viewport = ref(readViewport())
const panelSize = ref({ width: DEFAULT_PANEL_WIDTH, height: DEFAULT_PANEL_HEIGHT })
let resizeObserver: ResizeObserver | undefined

const unknownWordCount = computed(
  () => props.result.words.filter((word) => !word.isKnown).length
)

const position = computed(() => computeResultPosition(
  props.rect,
  panelSize.value.width,
  panelSize.value.height,
  viewport.value.width,
  viewport.value.height,
  { margin: VIEWPORT_MARGIN }
))

const panelStyle = computed(() => ({
  left: `${position.value.x}px`,
  top: `${position.value.y}px`,
  width: `${panelSize.value.width}px`,
  maxHeight: `${Math.max(0, viewport.value.height - VIEWPORT_MARGIN * 2)}px`
}))

function readViewport(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1280, height: 800 }
  return {
    width: Math.max(0, window.innerWidth),
    height: Math.max(0, window.innerHeight)
  }
}

function measurePanel() {
  viewport.value = readViewport()
  const availableWidth = Math.max(0, viewport.value.width - VIEWPORT_MARGIN * 2)
  const availableHeight = Math.max(0, viewport.value.height - VIEWPORT_MARGIN * 2)
  const measuredHeight = panel.value?.offsetHeight || DEFAULT_PANEL_HEIGHT

  panelSize.value = {
    width: Math.min(DEFAULT_PANEL_WIDTH, availableWidth),
    height: Math.min(measuredHeight, availableHeight)
  }
}

onMounted(() => {
  measurePanel()
  resizeObserver = new ResizeObserver(measurePanel)
  if (panel.value) resizeObserver.observe(panel.value)
  window.addEventListener('resize', measurePanel)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', measurePanel)
})
</script>

<template>
  <aside
    ref="panel"
    class="result-panel"
    :style="panelStyle"
    role="dialog"
    aria-label="截图分析结果"
  >
    <header class="panel-header">
      <div>
        <p class="eyebrow">STUDYLENS</p>
        <h2>{{ fromCache ? '缓存结果' : '分析完成' }}</h2>
      </div>
      <button class="icon-button" type="button" aria-label="关闭结果" @click="emit('close')">×</button>
    </header>

    <div class="panel-summary">
      <span>{{ unknownWordCount }} 个待学词</span>
      <span>{{ reviewCount }} 个复习项</span>
    </div>

    <section class="text-section" aria-label="原文与翻译">
      <h3>原文</h3>
      <p class="original-text">{{ result.originalText }}</p>
      <h3>翻译</h3>
      <p class="translation">{{ result.translation }}</p>
    </section>

    <section class="word-section" aria-label="词汇">
      <div class="section-heading">
        <h3>词汇</h3>
        <span>{{ result.words.length }}</span>
      </div>
      <p v-if="result.words.length === 0" class="empty-state">未识别到词汇。</p>
      <div v-else class="word-list">
        <article
          v-for="(word, index) in result.words"
          :key="`${word.surface}-${index}`"
          :class="{ known: word.isKnown }"
        >
          <div class="word-copy">
            <div class="word-heading">
              <strong>{{ word.surface }}</strong>
              <span v-if="word.reading" class="reading">{{ word.reading }}</span>
            </div>
            <p>{{ word.meaning }}</p>
          </div>
          <div class="word-actions">
            <button
              type="button"
              :disabled="word.isKnown"
              :aria-label="word.isKnown ? `${word.surface} 已掌握` : `标记掌握 ${word.surface}`"
              @click="emit('mark-known', word)"
            >{{ word.isKnown ? '已掌握' : '标记掌握' }}</button>
            <button
              type="button"
              :aria-label="`将 ${word.surface} 加入复习`"
              @click="emit('add-review', word)"
            >加入复习</button>
          </div>
        </article>
      </div>
    </section>

    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
  </aside>
</template>

<style scoped>
.result-panel {
  position: fixed;
  z-index: 90;
  box-sizing: border-box;
  width: 420px;
  max-height: calc(100vh - 32px);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 20px;
  border: 1px solid rgb(255 255 255 / 12%);
  border-radius: 18px;
  background: rgb(19 27 48 / 96%);
  box-shadow: 0 18px 50px rgb(0 0 0 / 32%);
  color: #edf2ff;
  backdrop-filter: blur(18px);
}

.panel-header,
.panel-summary,
.section-heading,
.word-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.eyebrow {
  margin: 0 0 6px;
  color: #8cb4ff;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.16em;
}

h2,
h3,
p {
  margin: 0;
}

h2 {
  font-size: 20px;
}

h3 {
  font-size: 13px;
  font-weight: 700;
}

.panel-summary {
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgb(140 180 255 / 8%);
  color: #aab6d3;
  font-size: 12px;
}

.text-section,
.word-section {
  margin-top: 20px;
}

.text-section h3 {
  color: #8cb4ff;
}

.original-text {
  margin-top: 7px;
  color: #f5f7ff;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.6;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.translation {
  margin-top: 7px;
  color: #b8c4df;
  font-size: 14px;
  line-height: 1.7;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.translation + h3 {
  margin-top: 16px;
}

.section-heading {
  margin-bottom: 10px;
}

.section-heading span {
  color: #8cb4ff;
  font-size: 12px;
}

.word-list {
  display: grid;
  gap: 10px;
}

.word-list article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  border: 1px solid rgb(140 180 255 / 18%);
  border-radius: 12px;
  background: rgb(140 180 255 / 7%);
}

.word-list article.known {
  opacity: 0.48;
  border-style: dashed;
}

.word-copy {
  min-width: 0;
}

.word-heading {
  justify-content: flex-start;
}

.word-heading strong {
  font-size: 16px;
  overflow-wrap: anywhere;
}

.reading {
  color: #8cb4ff;
  font-size: 12px;
}

.word-copy p {
  margin-top: 5px;
  color: #b8c4df;
  font-size: 13px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.word-actions {
  display: flex;
  flex-shrink: 0;
  gap: 6px;
}

.word-actions button,
.icon-button {
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 8px;
  background: transparent;
  color: #dfe7fa;
  cursor: pointer;
}

.word-actions button {
  padding: 7px 9px;
  font-size: 12px;
}

.word-actions button:disabled {
  cursor: default;
  opacity: 0.7;
}

.icon-button {
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  padding: 0;
  font-size: 22px;
  line-height: 1;
}

.word-actions button:hover:not(:disabled),
.icon-button:hover {
  border-color: rgb(140 180 255 / 55%);
  background: rgb(140 180 255 / 10%);
}

.word-actions button:focus-visible,
.icon-button:focus-visible {
  outline: 2px solid #8cb4ff;
  outline-offset: 2px;
}

.notice {
  margin-top: 16px;
  color: #7ee2bd;
  font-size: 13px;
}

.empty-state {
  color: #aab6d3;
  font-size: 13px;
}

@media (max-width: 520px) {
  .result-panel {
    padding: 16px;
  }

  .word-list article {
    align-items: flex-start;
    flex-direction: column;
  }

  .word-actions {
    width: 100%;
  }

  .word-actions button {
    flex: 1;
  }
}
</style>
