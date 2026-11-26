<script setup lang="ts">
defineProps<{
  status: 'idle' | 'loading' | 'saved'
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
      class="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 flex items-center gap-2.5 rounded-2xl bg-white/95 px-4 py-2 text-xs font-medium text-zinc-800 shadow-[0_10px_28px_rgba(24,24,27,0.12)] backdrop-blur-md dark:bg-[#23252b]/95 dark:text-zinc-100 dark:shadow-[0_12px_30px_rgba(0,0,0,0.55)]"
    >
      <div v-if="status === 'loading'" class="flex items-center gap-1" aria-hidden="true">
        <span class="kubo-cube-bounce h-2.5 w-2.5 rounded-[4px] bg-[#02A3FE]"></span>
        <span class="kubo-cube-bounce h-2.5 w-2.5 rounded-[4px] bg-[#02A3FE]/70" style="animation-delay: 120ms;"></span>
        <span class="kubo-cube-bounce h-2.5 w-2.5 rounded-[4px] bg-[#02A3FE]/40" style="animation-delay: 240ms;"></span>
      </div>

      <div v-else class="flex h-5 w-5 items-center justify-center rounded-md bg-[#02A3FE]/15 text-[#02A3FE]" aria-hidden="true">
        <svg viewBox="0 0 20 20" class="h-3.5 w-3.5 fill-none stroke-current" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path class="kubo-check-draw" d="M4.5 10.5 8.2 14.2 15.5 6.8" />
        </svg>
      </div>

      <span>{{ label || (status === 'loading' ? 'Kubor 正在整理…' : '已保存') }}</span>
    </div>
  </Transition>
</template>

<style scoped>
.kubo-cube-bounce {
  animation: kubo-bounce 0.9s ease-in-out infinite;
}

.kubo-check-draw {
  stroke-dasharray: 20;
  stroke-dashoffset: 20;
  animation: kubo-draw 0.28s ease-out forwards;
}

@keyframes kubo-bounce {
  0%, 100% {
    transform: translateY(0) scale(0.92);
  }
  50% {
    transform: translateY(-4px) scale(1.06);
  }
}

@keyframes kubo-draw {
  to {
    stroke-dashoffset: 0;
  }
}
</style>
