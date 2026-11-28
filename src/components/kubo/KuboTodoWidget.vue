<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check } from 'lucide-vue-next'
import type { CanvasCard, CardSizePresetId } from '../../core/kubo-canvas'
const props = defineProps<{ card: CanvasCard; presetId: CardSizePresetId; isEditing: boolean }>()
const { t, locale } = useI18n()
const isCompactRow = computed(() => props.presetId === 'xs' || props.presetId === 'strip')
const goalProgress = computed(() => {
  const items = props.card.todoItems ?? []
  if (!items.length) return { done: 0, total: 0, pct: 0 }
  const done = items.filter((item) => item.done).length
  return { done, total: items.length, pct: Math.round(done / items.length * 100) }
})
const nextTodoItem = computed(() => (props.card.todoItems ?? []).find((item) => !item.done) ?? (props.card.todoItems ?? [])[0] ?? null)
const visibleGoalItems = computed(() => {
  const items = props.card.todoItems ?? []
  return items.slice(0, isCompactRow.value ? 1 : props.presetId === 'sm' ? 2 : props.presetId === 'md' ? 4 : 6)
})
function formatDueAt(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return date.toLocaleString(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<template>
        <div class="mb-1 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>{{ t('card.progress', { percent: goalProgress.pct }) }}</span>
            <span class="font-mono-tabular font-semibold">{{ goalProgress.done }}/{{ goalProgress.total }}</span>
          </div>
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              class="h-full rounded-full bg-[#02A3FE] transition-all duration-300"
              :style="{ width: `${goalProgress.pct}%` }"
            ></div>
          </div>

        <template v-if="presetId === 'xs'">
          <p class="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            {{ nextTodoItem?.text ?? '' }}
          </p>
        </template>

        <template v-else-if="presetId === 'strip'">
          <div
            v-if="nextTodoItem"
            class="mt-1.5 flex w-full items-center gap-2 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 text-left dark:bg-[#27282e]"
          >
            <span
              class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors"
              :class="nextTodoItem.done ? 'border-[#02A3FE] bg-[#02A3FE] text-white' : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-[#1b1c20]'"
            >
              <Check v-if="nextTodoItem.done" class="h-2.5 w-2.5" />
            </span>
            <span class="truncate text-xs" :class="nextTodoItem.done ? 'text-zinc-400 line-through' : 'text-zinc-800 dark:text-zinc-200'">
              {{ nextTodoItem.text }}
            </span>
          </div>
        </template>

        <template v-else>
          <ul
            class="my-1.5 overflow-hidden"
            :class="presetId === 'md' ? 'grid grid-cols-2 gap-1' : 'space-y-1'"
          >
            <li
              v-for="item in visibleGoalItems"
              :key="item.id"
              class="flex items-center justify-between gap-1.5 rounded-lg px-1.5 py-1"
            >
              <div class="flex min-w-0 flex-1 items-center gap-2 text-left">
                <span
                  class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border"
                  :class="item.done ? 'border-[#02A3FE] bg-[#02A3FE] text-white' : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-[#1b1c20]'"
                >
                  <Check v-if="item.done" class="h-2.5 w-2.5" />
                </span>
                <span class="min-w-0 flex-1">
                  <span
                    class="block truncate text-xs"
                    :class="item.done ? 'text-zinc-400 line-through' : 'text-zinc-800 dark:text-zinc-200'"
                  >
                    {{ item.text }}
                  </span>
                  <span
                    v-if="item.dueAt"
                    class="mt-0.5 block truncate text-[10px] text-zinc-400 dark:text-zinc-500"
                  >
                    {{ formatDueAt(item.dueAt) }}
                  </span>
                </span>
              </div>
            </li>
          </ul>
        </template>
</template>
