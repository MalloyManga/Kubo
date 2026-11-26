<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { buildOceanWavePath, KUBO_WAVE_COLORS, type WaveBorderMode } from '../../core/kubo-wave'

const props = withDefaults(defineProps<{
  mode: WaveBorderMode
  cornerRadius?: number
}>(), {
  cornerRadius: 20
})

const hostRef = ref<HTMLElement | null>(null)
const pathD = ref('')
const boxWidth = ref(288)
const boxHeight = ref(264)

const waveColor = computed(() => (
  props.mode === 'idle' ? 'transparent' : KUBO_WAVE_COLORS[props.mode]
))

let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null
let startTime = 0

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

function measureBox() {
  if (!hostRef.value) return
  const w = hostRef.value.clientWidth
  const h = hostRef.value.clientHeight
  if (w > 0 && h > 0) {
    boxWidth.value = w
    boxHeight.value = h
  }
}

function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}

function renderFrame(now: number) {
  if (props.mode === 'idle') {
    stopLoop()
    return
  }
  const elapsed = (now - startTime) / 1000
  pathD.value = buildOceanWavePath(boxWidth.value, boxHeight.value, elapsed, props.cornerRadius)
  if (!prefersReducedMotion()) {
    rafId = requestAnimationFrame(renderFrame)
  } else {
    rafId = null
  }
}

function startOrSync() {
  stopLoop()
  if (props.mode === 'idle') {
    pathD.value = ''
    return
  }
  measureBox()
  startTime = performance.now()
  if (prefersReducedMotion()) {
    pathD.value = buildOceanWavePath(boxWidth.value, boxHeight.value, 0, props.cornerRadius)
  } else {
    rafId = requestAnimationFrame(renderFrame)
  }
}

watch(() => props.mode, (next, prev) => {
  const wasIdle = !prev || prev === 'idle'
  const isNowIdle = !next || next === 'idle'
  if (wasIdle !== isNowIdle) {
    startOrSync()
  }
})

onMounted(() => {
  measureBox()
  if (typeof ResizeObserver !== 'undefined' && hostRef.value) {
    resizeObserver = new ResizeObserver(() => {
      measureBox()
      if (props.mode !== 'idle' && prefersReducedMotion()) {
        pathD.value = buildOceanWavePath(boxWidth.value, boxHeight.value, 0, props.cornerRadius)
      }
    })
    resizeObserver.observe(hostRef.value)
  }
  startOrSync()
})

onBeforeUnmount(() => {
  stopLoop()
  resizeObserver?.disconnect()
  resizeObserver = null
})
</script>

<template>
  <div
    ref="hostRef"
    :data-wave-mode="mode"
    aria-hidden="true"
    class="pointer-events-none absolute inset-0 z-0 overflow-visible"
  >
    <svg
      v-if="mode !== 'idle' && pathD"
      :viewBox="`0 0 ${boxWidth} ${boxHeight}`"
      preserveAspectRatio="none"
      class="h-full w-full overflow-visible transition-opacity duration-200"
    >
      <path
        :d="pathD"
        :fill="waveColor"
        fill-rule="evenodd"
        :opacity="mode === 'searching' ? 0.92 : 0.78"
      />
    </svg>
  </div>
</template>
