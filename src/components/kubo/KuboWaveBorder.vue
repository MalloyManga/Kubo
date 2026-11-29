<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { buildOceanWavePath, KUBO_WAVE_TRANSITION_MS, type WaveBorderMode } from '../../core/kubo-wave'

const props = withDefaults(defineProps<{
  mode: WaveBorderMode
  cornerRadius?: number
  color?: string
  paused?: boolean
}>(), {
  cornerRadius: 20,
  color: '#398bff',
  paused: false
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
  if (props.mode !== 'agent' || waveHeight.value <= 0) {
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
    if (props.mode === 'agent') rafId = requestAnimationFrame(renderFrame)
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
    :data-wave-paused="paused ? 'true' : 'false'"
    aria-hidden="true"
    class="pointer-events-none absolute inset-0 z-0 overflow-visible transition-opacity duration-300 ease-out"
    :class="paused ? 'opacity-0' : 'opacity-100'"
  >
    <svg
      v-if="mode === 'agent' && pathD"
      :viewBox="`0 0 ${boxWidth} ${boxHeight}`"
      preserveAspectRatio="none"
      class="h-full w-full overflow-visible"
    >
      <path
        :d="pathD"
        :fill="color"
        fill-rule="evenodd"
        :opacity="0.96"
      />
    </svg>
    <svg
      v-else-if="mode === 'attention'"
      :viewBox="`0 0 ${boxWidth} ${boxHeight}`"
      preserveAspectRatio="none"
      class="h-full w-full overflow-visible"
    >
      <rect
        :x="2"
        :y="2"
        :width="Math.max(0, boxWidth - 4)"
        :height="Math.max(0, boxHeight - 4)"
        :rx="cornerRadius"
        fill="none"
        :stroke="color"
        stroke-width="3.5"
        opacity="0.72"
      />
      <rect
        v-for="delay in [0, 1.2]"
        :key="delay"
        :x="2"
        :y="2"
        :width="Math.max(0, boxWidth - 4)"
        :height="Math.max(0, boxHeight - 4)"
        :rx="cornerRadius"
        fill="none"
        :stroke="color"
        stroke-width="3.5"
        class="kubo-attention-ripple"
        :style="{ animationDelay: `${delay}s` }"
      />
    </svg>
  </div>
</template>

<style scoped>
.kubo-attention-ripple {
  transform-box: fill-box;
  transform-origin: center;
  animation: kubo-attention-ripple 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

@keyframes kubo-attention-ripple {
  0% {
    transform: scale(1);
    opacity: 0.82;
  }
  75%,
  100% {
    transform: scale(1.12);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .kubo-attention-ripple {
    animation: none;
    opacity: 0.35;
  }
}
</style>
