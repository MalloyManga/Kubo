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

const DEFAULT_PANEL_WIDTH = 380
const DEFAULT_PANEL_HEIGHT = 420
const VIEWPORT_MARGIN = 16

const activeTab = ref<'concepts' | 'rules'>('concepts')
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
    aria-label="内容分析结果"
  >
    <header class="panel-header">
      <div>
        <p class="eyebrow">STUDYLENS</p>
        <h2>{{ fromCache ? '缓存结果' : '分析完成' }}</h2>
      </div>
      <button class="icon-button" type="button" aria-label="关闭结果" @click="emit('close')">×</button>
    </header>

    <div class="panel-summary">
      <span>{{ unknownWordCount }} 待学习</span>
      <span>{{ reviewCount }} 已收藏</span>
    </div>

    <section class="text-section" aria-label="原文与翻译">
      <div class="text-block source-block">
        <h3>原文</h3>
        <p class="original-text">{{ result.originalText }}</p>
      </div>
      <div class="text-block translation-block">
        <h3>摘要</h3>
        <p class="translation summary">{{ result.summary }}</p>
        <h3>翻译</h3>
        <p class="translation">{{ result.translation }}</p>
      </div>
    </section>

    <section class="detail-section" aria-label="分析详情">
      <div class="result-tabs" role="tablist" aria-label="分析详情">
        <button
          id="electron-concepts-tab"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'concepts'"
          aria-controls="electron-concepts-panel"
          @click="activeTab = 'concepts'"
        >
          关键概念 <span>{{ result.words.length }}</span>
        </button>
        <button
          id="electron-rules-tab"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'rules'"
          aria-controls="electron-rules-panel"
          @click="activeTab = 'rules'"
        >
          规则解释 <span>{{ result.grammarPoints.length }}</span>
        </button>
      </div>

      <div
        v-if="activeTab === 'concepts'"
        id="electron-concepts-panel"
        role="tabpanel"
        aria-labelledby="electron-concepts-tab"
        class="word-list"
      >
        <p v-if="result.words.length === 0" class="empty-state">未识别到关键概念。</p>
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
            >{{ word.isKnown ? '已掌握' : '标为已掌握' }}</button>
            <button
              type="button"
              :aria-label="`收藏 ${word.surface}`"
              @click="emit('add-review', word)"
            >收藏</button>
          </div>
        </article>
      </div>

      <div
        v-else
        id="electron-rules-panel"
        role="tabpanel"
        aria-labelledby="electron-rules-tab"
        class="rule-list"
      >
        <p v-if="result.grammarPoints.length === 0" class="empty-state">未识别到规则。</p>
        <article
          v-for="(point, index) in result.grammarPoints"
          :key="`${point.pattern}-${index}`"
          :class="{ known: point.isKnown }"
        >
          <div class="rule-heading">
            <strong>{{ point.pattern }}</strong>
            <span v-if="point.isKnown" class="known-badge">已掌握</span>
          </div>
          <p class="rule-explanation">{{ point.explanation }}</p>
          <p v-if="point.evidence" class="rule-evidence"><span>依据</span>{{ point.evidence }}</p>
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
  width: 380px;
  max-height: calc(100vh - 32px);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 16px;
  border: 1px solid var(--line-strong);
  border-radius: 14px;
  background: rgb(20 26 34 / 97%);
  box-shadow: 0 16px 44px rgb(0 0 0 / 38%);
  color: var(--text);
  backdrop-filter: blur(18px);
}

.panel-header,
.panel-summary,
.word-heading,
.rule-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.eyebrow {
  margin: 0 0 4px;
  color: var(--accent);
  font-size: 10px;
  font-weight: 750;
  letter-spacing: 0.12em;
}

h2,
h3,
p {
  margin: 0;
}

h2 {
  font-size: 17px;
  letter-spacing: -0.01em;
}

h3 {
  color: var(--accent);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
}

.panel-summary {
  margin: 12px 0 14px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface-raised);
  color: var(--muted);
  font-size: 11px;
}

.text-section {
  display: grid;
  gap: 8px;
}

.text-block {
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--bg);
}

.source-block {
  border-color: rgb(114 167 255 / 28%);
  background: linear-gradient(135deg, rgb(114 167 255 / 9%), var(--bg) 72%);
}

.original-text,
.translation {
  margin-top: 7px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.original-text {
  color: var(--text);
  font-size: 17px;
  font-weight: 650;
  line-height: 1.65;
}

.translation {
  color: #c1cad7;
  font-size: 13px;
  line-height: 1.7;
}

.summary {
  color: var(--text);
}

.detail-section {
  margin-top: 14px;
}

.result-tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--line);
}

.result-tabs button {
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.result-tabs button[aria-selected="true"] {
  border-bottom-color: var(--accent);
  color: var(--text);
}

.result-tabs button span {
  margin-left: 4px;
  color: var(--subtle);
  font-size: 10px;
}

.word-list,
.rule-list {
  display: grid;
  gap: 6px;
  padding-top: 10px;
}

.word-list article,
.rule-list article {
  min-width: 0;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface-raised);
}

.word-list article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.word-list article.known,
.rule-list article.known {
  opacity: 0.48;
  border-style: dashed;
  background: transparent;
}

.word-copy {
  min-width: 0;
}

.word-heading {
  align-items: baseline;
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 2px 7px;
}

.word-heading strong,
.rule-heading strong {
  overflow-wrap: anywhere;
  font-size: 14px;
  font-weight: 700;
}

.reading {
  color: var(--accent);
  font-size: 11px;
}

.word-copy p {
  margin-top: 4px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.word-actions {
  display: flex;
  flex-shrink: 0;
  gap: 5px;
}

.word-actions button,
.icon-button {
  border: 1px solid var(--line-strong);
  border-radius: 7px;
  background: transparent;
  color: var(--text);
  cursor: pointer;
}

.word-actions button {
  min-width: 68px;
  min-height: 44px;
  padding: 0 8px;
  font-size: 11px;
  white-space: nowrap;
}

.word-actions button:disabled {
  cursor: default;
  opacity: 0.65;
}

.word-actions button:hover:not(:disabled),
.icon-button:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.icon-button {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  padding: 0;
  color: var(--muted);
  font-size: 22px;
  line-height: 1;
}

.known-badge {
  flex-shrink: 0;
  color: var(--muted);
  font-size: 10px;
}

.rule-explanation {
  margin-top: 7px;
  color: #c1cad7;
  font-size: 12px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.rule-evidence {
  display: flex;
  gap: 7px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: 11px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.rule-evidence span {
  flex-shrink: 0;
  color: var(--subtle);
}

.notice {
  margin-top: 14px;
  padding-top: 11px;
  border-top: 1px solid var(--line);
  color: var(--success);
  font-size: 12px;
}

.empty-state {
  padding: 24px 8px;
  color: var(--muted);
  font-size: 12px;
  text-align: center;
}

@media (max-width: 440px) {
  .word-list article {
    align-items: stretch;
    flex-direction: column;
  }

  .word-actions {
    width: 100%;
  }

  .word-actions button {
    flex: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .result-tabs button,
  .word-actions button,
  .icon-button {
    transition: none;
  }
}
</style>
