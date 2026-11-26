<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import lottie, { type AnimationItem } from 'lottie-web'

const containerRef = ref<HTMLElement | null>(null)
const loadFailed = ref(false)
const reducedMotion = ref(false)
let animation: AnimationItem | null = null
let motionQuery: MediaQueryList | null = null

function handleMotionChange(event: MediaQueryListEvent) {
  reducedMotion.value = event.matches
  applyMotionPreference()
}

function applyMotionPreference() {
  if (!animation) return
  if (reducedMotion.value) {
    animation.loop = false
    animation.goToAndStop(0, true)
  } else {
    animation.loop = true
    animation.play()
  }
}

async function init() {
  if (!containerRef.value) return
  try {
    const module = await import('../../assets/rolling-cubes.json')
    animation = lottie.loadAnimation({
      container: containerRef.value,
      renderer: 'svg',
      loop: !reducedMotion.value,
      autoplay: !reducedMotion.value,
      animationData: module.default as unknown as Record<string, unknown>,
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet' }
    })
    applyMotionPreference()
  } catch {
    loadFailed.value = true
  }
}

onMounted(() => {
  if (window.matchMedia) {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotion.value = motionQuery.matches
    motionQuery.addEventListener?.('change', handleMotionChange)
  }
  void init()
})

onBeforeUnmount(() => {
  motionQuery?.removeEventListener?.('change', handleMotionChange)
  animation?.destroy()
  animation = null
})
</script>

<template>
  <div class="relative h-full w-full" data-testid="rolling-cubes" aria-label="Rolling Cubes decorative animation">
    <div ref="containerRef" class="h-full w-full" aria-hidden="true"></div>
    <div v-if="loadFailed" class="absolute inset-0 flex items-center justify-center gap-2" aria-hidden="true">
      <span class="h-8 w-8 rounded-lg bg-[#7c83ff] shadow-md"></span>
      <span class="h-8 w-8 rounded-lg bg-[#ffd166] shadow-md"></span>
      <span class="h-8 w-8 rounded-lg bg-[#ff6b6b] shadow-md"></span>
    </div>
  </div>
</template>
