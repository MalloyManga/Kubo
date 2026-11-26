<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  formatDigitalTime,
  getClockParts,
  getCountdownDigitAsset,
  getCountdownParts,
  getRemainingSeconds,
  type DigitalTimeMode
} from '../../core/digital-time'

const props = withDefaults(defineProps<{
  mode?: DigitalTimeMode
  target?: number | Date | string
  showSeconds?: boolean
}>(), {
  mode: 'clock',
  target: undefined,
  showSeconds: true
})

const now = ref(Date.now())
const reducedMotion = ref(false)
let timer: number | undefined
let motionQuery: MediaQueryList | null = null

const parts = computed(() => props.mode === 'countdown'
  ? getCountdownParts(getRemainingSeconds(props.target ?? 0, now.value))
  : getClockParts(new Date(now.value)))
const display = computed(() => formatDigitalTime(parts.value, props.showSeconds))
const characters = computed(() => [...display.value])
const blinkColon = computed(() => !reducedMotion.value)

function handleMotionChange(event: MediaQueryListEvent) {
  reducedMotion.value = event.matches
}

onMounted(() => {
  timer = window.setInterval(() => { now.value = Date.now() }, 1000)
  if (window.matchMedia) {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotion.value = motionQuery.matches
    motionQuery.addEventListener?.('change', handleMotionChange)
  }
})

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
  motionQuery?.removeEventListener?.('change', handleMotionChange)
})
</script>

<template>
  <div
    role="timer"
    :aria-label="display"
    data-testid="digital-time"
    class="inline-flex items-center font-mono tabular-nums leading-none text-zinc-950 dark:text-white"
  >
    <template v-for="(character, index) in characters" :key="`${character}-${index}`">
      <img
        v-if="/^[0-9]$/.test(character)"
        :src="getCountdownDigitAsset(Number(character))"
        alt=""
        aria-hidden="true"
        class="h-[0.92em] w-[0.66em] object-contain"
      />
      <span
        v-else
        class="inline-flex flex-col items-center justify-center gap-[0.16em] px-[0.08em]"
        :class="blinkColon ? 'kubo-colon-blink' : ''"
        aria-hidden="true"
      >
        <span class="h-[0.09em] w-[0.09em] rounded-full bg-current"></span>
        <span class="h-[0.09em] w-[0.09em] rounded-full bg-current"></span>
      </span>
    </template>
  </div>
</template>

<style scoped>
@keyframes kubo-colon-blink {
  0%, 45% { opacity: 1; }
  55%, 100% { opacity: 0.35; }
}
.kubo-colon-blink { animation: kubo-colon-blink 1.8s steps(1, end) infinite; }
@media (prefers-reduced-motion: reduce) {
  .kubo-colon-blink { animation: none; opacity: 1; }
}
</style>
