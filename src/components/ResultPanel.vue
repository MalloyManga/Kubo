<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { computeResultPosition } from '../core/result-position'
import type { AnalysisResult, CaptureRect, WordAnalysis } from '../core/types'
import AnalysisDetails from './result/AnalysisDetails.vue'
import AnalysisSummary from './result/AnalysisSummary.vue'
import IconButton from './ui/IconButton.vue'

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
const panel = ref<HTMLElement | null>(null)
const viewport = ref(readViewport())
const panelSize = ref({ width: DEFAULT_PANEL_WIDTH, height: DEFAULT_PANEL_HEIGHT })
let resizeObserver: ResizeObserver | undefined

const unknownWordCount = computed(() => props.result.words.filter((word) => !word.isKnown).length)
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
  return { width: Math.max(0, window.innerWidth), height: Math.max(0, window.innerHeight) }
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
  <aside ref="panel" class="fixed z-[90] box-border w-[380px] max-w-[calc(100vw-32px)] overflow-auto overscroll-contain rounded-[14px] border border-line-strong bg-[#141a22]/95 p-4 text-content shadow-2xl backdrop-blur-xl" :style="panelStyle" role="dialog" aria-label="内容分析结果">
    <header class="flex items-center justify-between gap-2.5">
      <div>
        <p class="mb-1 text-[10px] font-bold tracking-[0.12em] text-accent">STUDYLENS</p>
        <h2 class="m-0 text-[17px] font-semibold tracking-[-0.01em]">{{ fromCache ? '缓存结果' : '分析完成' }}</h2>
      </div>
      <IconButton label="关闭结果" @click="emit('close')" />
    </header>

    <div class="my-3 flex items-center justify-between gap-2.5 rounded-lg border border-line bg-raised px-2.5 py-2 text-[11px] text-muted">
      <span>{{ unknownWordCount }} 待学习</span>
      <span>{{ reviewCount }} 已收藏</span>
    </div>

    <AnalysisSummary :result="result" stacked />
    <AnalysisDetails id-prefix="electron" :result="result" @mark-known="emit('mark-known', $event)" @add-review="emit('add-review', $event)" />
    <p v-if="notice" class="mb-0 mt-3.5 border-t border-line pt-3 text-xs text-success" role="status">{{ notice }}</p>
  </aside>
</template>
