<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Copy, Minus, Square, X } from 'lucide-vue-next'

const maximized = ref(false)
let unsubscribe: (() => void) | undefined

function controls() {
  return window.kubo?.os === 'win32' ? window.kubo.windowControls : undefined
}

function minimize() {
  void controls()?.minimize()
}

function toggleMaximize() {
  void controls()?.toggleMaximize()
}

function close() {
  void controls()?.close()
}

onMounted(async () => {
  const windowControls = controls()
  if (!windowControls) return
  maximized.value = await windowControls.isMaximized()
  unsubscribe = windowControls.onMaximizedChanged((value) => {
    maximized.value = value
  })
})

onBeforeUnmount(() => {
  unsubscribe?.()
})
const { t } = useI18n()
</script>

<template>
  <div
    v-if="controls()"
    data-testid="windows-window-controls"
    class="fixed inset-x-0 top-0 z-[100] flex h-11 select-none items-center justify-end px-3"
    style="-webkit-app-region: drag"
    @dblclick.prevent="toggleMaximize"
  >
    <div
      class="kubo-capsule-glass mt-2 flex items-center gap-0.5 rounded-full p-1 shadow-[0_8px_24px_rgba(24,24,27,0.14)]"
      style="-webkit-app-region: no-drag"
    >
      <button
        type="button"
        data-testid="windows-window-minimize"
        :aria-label="t('window.minimize')"
        class="flex h-8 w-9 items-center justify-center rounded-full text-zinc-600 transition hover:bg-white/75 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
        @click="minimize"
      >
        <Minus class="h-4 w-4" />
      </button>
      <button
        type="button"
        data-testid="windows-window-maximize"
        :aria-label="maximized ? t('window.restore') : t('window.maximize')"
        class="flex h-8 w-9 items-center justify-center rounded-full text-zinc-600 transition hover:bg-white/75 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
        @click="toggleMaximize"
      >
        <Copy v-if="maximized" class="h-3.5 w-3.5" />
        <Square v-else class="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        data-testid="windows-window-close"
        :aria-label="t('window.close')"
        class="flex h-8 w-9 items-center justify-center rounded-full text-zinc-600 transition hover:bg-red-500 hover:text-white dark:text-zinc-300"
        @click="close"
      >
        <X class="h-4 w-4" />
      </button>
    </div>
  </div>
</template>
