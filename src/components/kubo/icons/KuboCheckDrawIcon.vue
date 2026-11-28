<template>
  <svg viewBox="0 0 20 20" class="h-3.5 w-3.5 fill-none stroke-current" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path class="kubo-check-draw" d="M4.5 10.5 8.2 14.2 15.5 6.8" />
  </svg>
</template>

<style scoped>
.kubo-check-draw {
  stroke-dasharray: 20;
  stroke-dashoffset: 20;
  animation: kubo-draw 0.28s ease-out forwards;
}

@keyframes kubo-draw {
  to { stroke-dashoffset: 0; }
}
</style>
