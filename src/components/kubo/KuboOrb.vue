<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import lottie, { type AnimationItem } from 'lottie-web'
import {
  getBundledOrbLottieData,
  getBridgeSegmentForStates,
  getSegmentForState,
  getSettledFrameForState,
  type KuboOrbState
} from '../../core/kubo-lottie'
import { t } from '../../core/i18n'

const props = withDefaults(defineProps<{
  mood?: KuboOrbState
  unreadCount?: number
  size?: 'sm' | 'fab'
  interactive?: boolean
  open?: boolean
}>(), {
  mood: 'idle',
  unreadCount: 0,
  size: 'fab',
  interactive: true,
  open: false
})

const emit = defineEmits<{
  click: []
}>()

const containerRef = ref<HTMLElement | null>(null)
const isHovered = ref(false)
const loadFailed = ref(false)
const currentState = ref<KuboOrbState>(props.mood)
const isTransitioning = ref(false)
let animation: AnimationItem | null = null
let completeHandler: (() => void) | null = null

const effectiveState = computed<KuboOrbState>(() => {
  if (props.mood !== 'idle') return props.mood
  return isHovered.value ? 'hover' : 'idle'
})

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function clearCompleteHandler() {
  if (!animation || !completeHandler) return
  animation.removeEventListener('complete', completeHandler)
  completeHandler = null
}

function playState(state: KuboOrbState) {
  if (!animation) return
  clearCompleteHandler()
  if (prefersReducedMotion()) {
    animation.loop = false
    animation.goToAndStop(getSettledFrameForState(state), true)
    currentState.value = state
    isTransitioning.value = false
    return
  }
  const bridge = getBridgeSegmentForStates(currentState.value, state)
  if (bridge) {
    isTransitioning.value = true
    animation.loop = false
    completeHandler = () => {
      clearCompleteHandler()
      if (!animation) return
      animation.loop = true
      animation.playSegments(getSegmentForState(state), true)
      currentState.value = state
      isTransitioning.value = false
    }
    animation.addEventListener('complete', completeHandler)
    animation.playSegments(bridge, true)
    return
  }
  animation.loop = true
  animation.playSegments(getSegmentForState(state), true)
  currentState.value = state
  isTransitioning.value = false
}

function initLottie() {
  if (!containerRef.value) return
  try {
    animation?.destroy()
    animation = lottie.loadAnimation({
      container: containerRef.value,
      renderer: 'svg',
      loop: true,
      autoplay: false,
      animationData: getBundledOrbLottieData() as Record<string, unknown>,
      rendererSettings: {
        preserveAspectRatio: 'xMidYMid meet'
      }
    })
    animation.setSubframe(true)
    loadFailed.value = false
    playState(effectiveState.value)
  } catch {
    loadFailed.value = true
  }
}

let motionQuery: MediaQueryList | null = null
function handleMotionChange() {
  playState(effectiveState.value)
}

watch(effectiveState, (nextState) => {
  playState(nextState)
})

onMounted(() => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    motionQuery.addEventListener?.('change', handleMotionChange)
  }
  initLottie()
})

onBeforeUnmount(() => {
  motionQuery?.removeEventListener?.('change', handleMotionChange)
  clearCompleteHandler()
  animation?.destroy()
  animation = null
})
</script>

<template>
  <component
    :is="interactive ? 'button' : 'div'"
    :type="interactive ? 'button' : undefined"
    :aria-label="interactive ? (open ? t('orb.close') : t('orb.open')) : undefined"
    :aria-expanded="interactive ? open : undefined"
    :data-testid="interactive ? 'kubo-orb-button' : 'kubo-orb-avatar'"
    :data-bridge-active="isTransitioning ? 'true' : 'false'"
    class="relative inline-flex items-center justify-center rounded-full bg-[#f8f8f6] ring-1 ring-zinc-900/6 select-none transition-transform duration-200 dark:bg-[#23252b] dark:ring-white/10"
    :class="[
      size === 'sm' ? 'h-9 w-9' : 'h-14 w-14 sm:h-16 sm:w-16 shadow-[0_10px_28px_rgba(24,24,27,0.12)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.45)]',
      interactive ? 'cursor-pointer hover:scale-[1.05] active:scale-[0.95] focus-visible:ring-4 focus-visible:ring-[#02A3FE]/35' : ''
    ]"
    @mouseenter="isHovered = true"
    @mouseleave="isHovered = false"
    @click="interactive && emit('click')"
  >
    <div class="relative h-full w-full overflow-hidden rounded-full bg-[#f8f8f6] dark:bg-[#23252b]">
      <div
        v-if="!loadFailed"
        ref="containerRef"
        class="h-full w-full pointer-events-none"
        style="transform: translateY(7%) scale(1.2); transform-origin: center center;"
        aria-hidden="true"
      ></div>
      <div
        v-else
        class="flex h-full w-full items-center justify-center bg-[#f8f8f6] dark:bg-[#23252b]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" class="h-full w-full">
          <rect x="6" y="8" width="28" height="24" rx="12" fill="#02A3FE" />
          <circle cx="15" cy="19" r="3.4" fill="#ffffff" />
          <circle cx="25" cy="19" r="3.4" fill="#ffffff" />
          <circle cx="15.6" cy="19" r="1.7" fill="#18181b" />
          <circle cx="25.6" cy="19" r="1.7" fill="#18181b" />
        </svg>
      </div>
    </div>

    <span
      v-if="interactive && unreadCount > 0"
      class="absolute -top-0.5 -right-0.5 flex min-w-5 h-5 items-center justify-center rounded-full bg-zinc-900 dark:bg-white px-1.5 text-[11px] font-semibold text-white dark:text-zinc-900 ring-2 ring-[#f5f5f2] dark:ring-[#111214] tabular-nums"
    >
      {{ unreadCount > 9 ? '9+' : unreadCount }}
    </span>
  </component>
</template>
