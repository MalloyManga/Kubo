<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CardSizePresetId, GitHubWidgetVariant } from '../../core/kubo-canvas-types'
import { KUBO_TEST_IDS } from '../../core/kubo-test-ids'

export interface CanvasResizeDockItem {
  id: CardSizePresetId | GitHubWidgetVariant
  label: string
  width: number
  height: number
}

const props = defineProps<{
  items: readonly CanvasResizeDockItem[]
  activeId: CardSizePresetId | GitHubWidgetVariant | null
}>()

const emit = defineEmits<{
  select: [id: CardSizePresetId | GitHubWidgetVariant]
}>()

const { t } = useI18n()

const activeIndex = computed(() => {
  const index = props.items.findIndex((item) => item.id === props.activeId)
  return index >= 0 ? index : 0
})

function presetIconSize(id: string, width: number, height: number) {
  if (id === 'xs') return { width: '22px', height: '13px' }
  if (id === 'sm') return { width: '22px', height: '22px' }
  if (id === 'strip') return { width: '28px', height: '13px' }
  if (id === 'md') return { width: '28px', height: '20px' }
  if (id === 'tall') return { width: '18px', height: '27px' }
  if (id === 'lg') return { width: '26px', height: '26px' }
  return {
    width: `${Math.max(18, Math.min(28, width / 16))}px`,
    height: `${Math.max(13, Math.min(28, height / 16))}px`
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      data-no-pan
      class="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4"
    >
      <Transition
        enter-active-class="transition duration-220 ease-[cubic-bezier(0.16,1,0.3,1)]"
        enter-from-class="opacity-0 translate-y-3 scale-80"
        enter-to-class="opacity-100 translate-y-0 scale-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-y-0 scale-100"
        leave-to-class="opacity-0 translate-y-3 scale-95"
      >
        <div
          :data-testid="KUBO_TEST_IDS.resizeDock"
          class="pointer-events-auto origin-bottom"
        >
          <div class="kubo-glass relative flex items-center rounded-[28px] p-2">
            <span
              aria-hidden="true"
              data-testid="preset-sliding-pill"
              class="pointer-events-none absolute top-2 left-2 h-11 w-11 rounded-2xl bg-[#02A3FE] shadow-[0_6px_16px_rgba(2,163,254,0.35)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              :style="{ transform: `translateX(${activeIndex * 48}px)` }"
            ></span>

            <button
              v-for="item in items"
              :key="item.id"
              type="button"
              :data-testid="`size-preset-${item.id}`"
              :title="item.label"
              :aria-label="t('canvas.presetSize', { label: item.label })"
              :aria-pressed="activeId === item.id"
              class="relative z-10 mr-1 last:mr-0 flex h-11 w-11 items-center justify-center rounded-2xl transition-colors duration-200 hover:scale-105 active:scale-95"
              :class="activeId === item.id ? 'text-white' : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
              @click="emit('select', item.id)"
            >
              <span
                class="flex flex-col justify-between rounded-[6px] p-1 transition-colors"
                :class="activeId === item.id ? 'bg-white/25' : 'bg-zinc-900/8 dark:bg-white/12'"
                :style="presetIconSize(item.id, item.width, item.height)"
              >
                <span class="h-[2px] w-2/3 rounded-full" :class="activeId === item.id ? 'bg-white' : 'bg-zinc-500/60 dark:bg-zinc-300/70'"></span>
                <span class="h-[2px] w-1/2 rounded-full" :class="activeId === item.id ? 'bg-white/80' : 'bg-zinc-400/50 dark:bg-zinc-400/50'"></span>
              </span>
            </button>
          </div>
        </div>
      </Transition>
    </div>
  </Teleport>
</template>
