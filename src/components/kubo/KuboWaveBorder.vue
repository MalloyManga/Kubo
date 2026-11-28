<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { buildOceanWavePath, KUBO_WAVE_COLORS, KUBO_WAVE_TRANSITION_MS, type WaveBorderMode } from '../../core/kubo-wave'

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
const waveHeight = ref(0)

let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null
let phaseStartTime = 0
let transitionStartTime = 0
let transitionFrom = 0
let transitionTarget: 0 | 1 = 0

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

function renderPath() {
  if (waveHeight.value <= 0) {
    pathD.value = ''
    return
  }
  const elapsed = prefersReducedMotion() || !phaseStartTime
    ? 0
    : (performance.now() - phaseStartTime) / 1000
  pathD.value = buildOceanWavePath(
    boxWidth.value,
    boxHeight.value,
    elapsed,
    props.cornerRadius,
    waveHeight.value
  )
}

function renderFrame(now: number) {
  rafId = null
  const progress = Math.min(1, Math.max(0, (now - transitionStartTime) / KUBO_WAVE_TRANSITION_MS))
  const eased = progress < 0.5
    ? 4 * progress ** 3
    : 1 - (-2 * progress + 2) ** 3 / 2
  waveHeight.value = transitionFrom + (transitionTarget - transitionFrom) * eased
  renderPath()

  if (progress < 1) {
    rafId = requestAnimationFrame(renderFrame)
  } else {
    waveHeight.value = transitionTarget
    renderPath()
  }
}

function syncWaveMode() {
  const nextTarget = props.mode === 'agent' ? 1 : 0
  if (nextTarget === transitionTarget && (rafId !== null || waveHeight.value === nextTarget)) return

  transitionFrom = waveHeight.value
  transitionTarget = nextTarget
  transitionStartTime = performance.now()
  if (!phaseStartTime) phaseStartTime = transitionStartTime

  if (nextTarget === 0 && waveHeight.value === 0) {
    pathD.value = ''
    stopLoop()
    return
  }
  if (rafId === null) rafId = requestAnimationFrame(renderFrame)
}

watch(() => props.mode, syncWaveMode)
watch(() => props.cornerRadius, renderPath)

onMounted(() => {
  measureBox()
  if (typeof ResizeObserver !== 'undefined' && hostRef.value) {
    resizeObserver = new ResizeObserver(() => {
      measureBox()
      renderPath()
    })
    resizeObserver.observe(hostRef.value)
  }
  syncWaveMode()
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
    :data-wave-height="waveHeight.toFixed(3)"
    aria-hidden="true"
    class="pointer-events-none absolute inset-0 z-0 overflow-visible"
  >
    <svg
      v-if="pathD"
      :viewBox="`0 0 ${boxWidth} ${boxHeight}`"
      preserveAspectRatio="none"
      class="h-full w-full overflow-visible"
    >
      <path
        :d="pathD"
        :fill="KUBO_WAVE_COLORS.agent"
        fill-rule="evenodd"
        :opacity="0.92"
      />
    </svg>
  </div>
</template>
