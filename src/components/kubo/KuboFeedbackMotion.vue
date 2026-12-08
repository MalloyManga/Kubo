<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { FeedbackStatus } from '../../core/ui-types'
import KuboCheckDrawIcon from './icons/KuboCheckDrawIcon.vue'
const { t } = useI18n()

defineProps<{
  status: FeedbackStatus
  label?: string
}>()
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="opacity-0 translate-y-2 scale-95"
    enter-to-class="opacity-100 translate-y-0 scale-100"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="opacity-100 translate-y-0 scale-100"
    leave-to-class="opacity-0 translate-y-1 scale-95"
  >
    <div
      v-if="status !== 'idle'"
      role="status"
      aria-live="polite"
      class="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 flex items-center gap-2.5 rounded-2xl bg-white/95 px-4 py-2 text-xs font-medium text-zinc-800 shadow-[0_10px_28px_rgba(24,24,27,0.12)] backdrop-blur-xl dark:bg-kubo-surface-raised/95 dark:text-zinc-100 dark:shadow-[0_12px_30px_rgba(0,0,0,0.55)]"
    >
      <div v-if="status === 'loading'" class="flex items-center gap-1" aria-hidden="true">
        <span class="kubo-cube-bounce h-2.5 w-2.5 rounded-[4px] bg-kubo-accent"></span>
        <span class="kubo-cube-bounce h-2.5 w-2.5 rounded-[4px] bg-kubo-accent/70" style="animation-delay: 120ms;"></span>
        <span class="kubo-cube-bounce h-2.5 w-2.5 rounded-[4px] bg-kubo-accent/40" style="animation-delay: 240ms;"></span>
      </div>

      <div v-else class="flex h-5 w-5 items-center justify-center rounded-md bg-kubo-accent/15 text-kubo-accent-ink" aria-hidden="true">
        <KuboCheckDrawIcon />
      </div>

      <span>{{ label || (status === 'loading' ? t('feedback.organizing') : t('common.saved')) }}</span>
    </div>
  </Transition>
</template>

<style scoped>
.kubo-cube-bounce {
  animation: kubo-bounce 0.9s ease-in-out infinite;
}

@keyframes kubo-bounce {
  0%, 100% {
    transform: translateY(0) scale(0.92);
  }
  50% {
    transform: translateY(-4px) scale(1.06);
  }
}
</style>
