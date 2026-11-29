<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import lottie, { type AnimationItem } from 'lottie-web'
import {
  getBundledOrbLottieData,
  getSegmentForState,
  getSettledFrameForState,
  type KuboOrbState
} from '../../core/kubo-lottie'
import KuboOrbShellIcon from './icons/KuboOrbShellIcon.vue'

const props = withDefaults(defineProps<{
  mood?: KuboOrbState
  unreadCount?: number
  message?: string
  size?: 'sm' | 'fab'
  interactive?: boolean
  open?: boolean
  frameless?: boolean
}>(), {
  mood: 'idle',
  unreadCount: 0,
  message: '',
  size: 'fab',
  interactive: true,
  open: false,
  frameless: false
})

const emit = defineEmits<{
  click: []
}>()

const containerRef = ref<HTMLElement | null>(null)
const isHovered = ref(false)
const loadFailed = ref(false)
let animation: AnimationItem | null = null

const effectiveState = computed<KuboOrbState>(() => {
  if (props.mood !== 'idle') return props.mood
  return isHovered.value ? 'hover' : 'idle'
})

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function playState(state: KuboOrbState) {
  if (!animation) return
  if (prefersReducedMotion()) {
    animation.loop = false
    animation.goToAndStop(getSettledFrameForState(state), true)
    return
  }
  animation.loop = true
  animation.playSegments(getSegmentForState(state), true)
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
  animation?.destroy()
  animation = null
})
</script>

<template>
  <component
    :is="interactive ? 'button' : 'div'"
    :type="interactive ? 'button' : undefined"
    :aria-label="interactive ? (open ? '收起 Kubor 对话' : '打开 Kubor 对话') : undefined"
    :aria-expanded="interactive ? open : undefined"
    :data-testid="interactive ? 'kubo-orb-button' : 'kubo-orb-avatar'"
    class="relative inline-flex items-center justify-center rounded-full select-none transition-transform duration-200"
    :class="[
      frameless ? 'bg-transparent ring-0 shadow-none' : 'bg-[#f8f8f6] ring-1 ring-zinc-900/6 dark:bg-[#23252b] dark:ring-white/10',
      size === 'sm'
        ? 'h-9 w-9'
        : frameless
          ? 'h-14 w-14 sm:h-16 sm:w-16'
          : 'h-14 w-14 sm:h-16 sm:w-16 shadow-[0_10px_28px_rgba(24,24,27,0.12)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.45)]',
      interactive ? 'cursor-pointer hover:scale-[1.05] active:scale-[0.95] focus-visible:ring-4 focus-visible:ring-[#02A3FE]/35' : ''
    ]"
    @mouseenter="isHovered = true"
    @mouseleave="isHovered = false"
    @click="interactive && emit('click')"
  >
    <div
      class="relative h-full w-full overflow-hidden rounded-full"
      :class="frameless ? 'bg-transparent' : 'bg-[#f8f8f6] dark:bg-[#23252b]'"
    >
      <div
        v-if="!loadFailed"
        ref="containerRef"
        class="h-full w-full pointer-events-none"
        style="transform: translateY(7%) scale(1.2); transform-origin: center center;"
        aria-hidden="true"
      ></div>
      <div
        v-else
        class="flex h-full w-full items-center justify-center"
        :class="frameless ? 'bg-transparent' : 'bg-[#f8f8f6] dark:bg-[#23252b]'"
        aria-hidden="true"
      >
        <KuboOrbShellIcon />
      </div>
    </div>

    <div
      v-if="interactive && message"
      class="pointer-events-none absolute bottom-full right-0 mb-3 w-60 max-w-[70vw] rounded-2xl bg-white px-3.5 py-3 text-xs leading-relaxed text-zinc-700 shadow-[0_12px_36px_rgba(24,24,27,0.16)] ring-1 ring-zinc-900/6 dark:bg-[#23252b] dark:text-zinc-200 dark:ring-white/10"
    >
      <p class="line-clamp-3">{{ message }}</p>
    </div>

    <span
      v-if="interactive && unreadCount > 0"
      class="absolute -top-0.5 -right-0.5 flex min-w-5 h-5 items-center justify-center rounded-full bg-zinc-900 dark:bg-white px-1.5 text-[11px] font-semibold text-white dark:text-zinc-900 ring-2 ring-[#f5f5f2] dark:ring-[#111214] tabular-nums"
    >
      {{ unreadCount > 9 ? '9+' : unreadCount }}
    </span>
  </component>
</template>
