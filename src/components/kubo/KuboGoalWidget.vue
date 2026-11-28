<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, X } from 'lucide-vue-next'
import { createCardId, type CanvasCard, type CardSizePresetId } from '../../core/kubo-canvas'
const props = defineProps<{ card: CanvasCard; presetId: CardSizePresetId; isEditing: boolean }>()
const emit = defineEmits<{ 'update-card': [card: CanvasCard] }>()
const { t } = useI18n()
const isCompactRow = computed(() => props.presetId === 'xs' || props.presetId === 'strip')
const isTallOrLarge = computed(() => props.presetId === 'tall' || props.presetId === 'lg')
const newGoalItem = ref('')
const goalProgress = computed(() => {
  const items = props.card.goalItems ?? []
  if (!items.length) return { done: 0, total: 0, pct: 0 }
  const done = items.filter((item) => item.done).length
  return { done, total: items.length, pct: Math.round(done / items.length * 100) }
})
const nextGoalItem = computed(() => (props.card.goalItems ?? []).find((item) => !item.done) ?? (props.card.goalItems ?? [])[0] ?? null)
const visibleGoalItems = computed(() => {
  const items = props.card.goalItems ?? []
  return items.slice(0, isCompactRow.value ? 1 : props.presetId === 'sm' ? 2 : props.presetId === 'md' ? 4 : 6)
})
function toggleGoalItem(id: string) {
  emit('update-card', { ...props.card, goalItems: (props.card.goalItems ?? []).map((item) => item.id === id ? { ...item, done: !item.done } : item), updatedAt: new Date().toISOString() })
}
function addGoalItem() {
  const text = newGoalItem.value.trim()
  if (!text) return
  emit('update-card', { ...props.card, goalItems: [...(props.card.goalItems ?? []), { id: createCardId('item'), text, done: false }], updatedAt: new Date().toISOString() })
  newGoalItem.value = ''
}
function removeGoalItem(id: string) {
  emit('update-card', { ...props.card, goalItems: (props.card.goalItems ?? []).filter((item) => item.id !== id), updatedAt: new Date().toISOString() })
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
            {{ nextGoalItem ? t('card.nextStep', { text: nextGoalItem.text }) : t('card.allDone') }}
          </p>
        </template>

        <template v-else-if="presetId === 'strip'">
          <button
            v-if="nextGoalItem"
            type="button"
            class="mt-1.5 flex w-full items-center gap-2 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 text-left dark:bg-[#27282e]"
            @click="toggleGoalItem(nextGoalItem.id)"
          >
            <span
              class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors"
              :class="nextGoalItem.done ? 'border-[#02A3FE] bg-[#02A3FE] text-white' : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-[#1b1c20]'"
            >
              <Check v-if="nextGoalItem.done" class="h-2.5 w-2.5" />
            </span>
            <span class="truncate text-xs" :class="nextGoalItem.done ? 'text-zinc-400 line-through' : 'text-zinc-800 dark:text-zinc-200'">
              {{ nextGoalItem.text }}
            </span>
          </button>
        </template>

        <template v-else>
          <ul
            class="my-1.5 overflow-hidden"
            :class="presetId === 'md' ? 'grid grid-cols-2 gap-1' : 'space-y-1'"
          >
            <li
              v-for="item in visibleGoalItems"
              :key="item.id"
              class="group/item flex items-center justify-between gap-1.5 rounded-lg px-1.5 py-1 hover:bg-[#f7f7f5] dark:hover:bg-[#27282e]"
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-2 text-left"
                @click="toggleGoalItem(item.id)"
              >
                <span
                  class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors"
                  :class="item.done ? 'border-[#02A3FE] bg-[#02A3FE] text-white' : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-[#1b1c20]'"
                >
                  <Check v-if="item.done" class="h-2.5 w-2.5" />
                </span>
                <span
                  class="truncate text-xs"
                  :class="item.done ? 'text-zinc-400 line-through' : 'text-zinc-800 dark:text-zinc-200'"
                >
                  {{ item.text }}
                </span>
              </button>
              <button
                v-if="isEditing"
                type="button"
                :aria-label="t('card.deleteItem')"
                class="flex h-5 w-5 shrink-0 items-center justify-center rounded text-zinc-400 hover:text-zinc-700 sm:opacity-0 sm:group-hover/item:opacity-100 dark:hover:text-zinc-200"
                @click="removeGoalItem(item.id)"
              >
                <X class="h-3 w-3" />
              </button>
            </li>
          </ul>

          <form v-if="isTallOrLarge" class="flex gap-1.5" @submit.prevent="addGoalItem">
            <input
              v-model="newGoalItem"
              type="text"
              :placeholder="t('card.newStep')"
              class="min-w-0 flex-1 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:bg-[#27282e] dark:text-zinc-100"
            />
            <button
              type="submit"
              :disabled="!newGoalItem.trim()"
              class="rounded-xl bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-35 dark:bg-[#02A3FE]"
            >
              {{ t('common.add') }}
            </button>
          </form>
        </template>
</template>
