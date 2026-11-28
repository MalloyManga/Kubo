<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { getScheduleWidgetView, type CanvasCard, type EffectiveCanvasLayout, type CardSizePresetId } from '../../core/kubo-canvas'

const props = defineProps<{
  card: CanvasCard
  layout: EffectiveCanvasLayout
  presetId: CardSizePresetId
  now: Date
  isEditing: boolean
}>()
const { t } = useI18n()
const weekdayLabel = (dayOfWeek: number) => t(`weekday.${dayOfWeek}`)
const scheduleView = computed(() => getScheduleWidgetView(props.card.scheduleEntries ?? [], props.presetId, props.now))
</script>

<template>
      <!-- 1. Schedule (Apple Calendar Widget Density Rules) -->
      <template v-if="card.type === 'schedule'">
        <!-- xs (2×1): ONLY current or single next course -->
        <template v-if="presetId === 'xs'">
          <div v-if="scheduleView.visibleEntries[0]" class="rounded-xl bg-[#f7f7f5] px-2.5 py-2 dark:bg-[#27282e]">
            <p class="truncate text-[10px] font-medium text-[#02A3FE]">
              {{ scheduleView.currentEntry ? t('card.nowRunning') : t('card.nextClass') }} · {{ weekdayLabel(scheduleView.visibleEntries[0].dayOfWeek) }} {{ scheduleView.visibleEntries[0].startTime }}
            </p>
            <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {{ scheduleView.visibleEntries[0].title }}
            </p>
          </div>
          <p v-else class="text-xs text-zinc-400">{{ t('card.noCourses') }}</p>
          <p v-if="scheduleView.totalCount > 0" class="text-[10px] text-zinc-400 dark:text-zinc-500">
            {{ t('card.courseCount', { count: scheduleView.totalCount }) }}
          </p>
        </template>

        <!-- strip (4×1): Side-by-side Current + Next -->
        <template v-else-if="presetId === 'strip'">
          <div v-if="scheduleView.visibleEntries.length > 0" class="grid grid-cols-2 gap-2 overflow-hidden">
            <div
              v-for="(entry, idx) in scheduleView.visibleEntries"
              :key="entry.id"
              class="min-w-0 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]"
            >
              <p class="truncate text-[10px] font-medium" :class="idx === 0 && scheduleView.currentEntry ? 'text-[#02A3FE]' : 'text-zinc-500 dark:text-zinc-400'">
                {{ idx === 0 && scheduleView.currentEntry ? t('card.inProgress') : weekdayLabel(entry.dayOfWeek) }} · {{ entry.startTime }}
              </p>
              <p class="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ entry.title }}</p>
            </div>
          </div>
          <p v-else class="text-xs text-zinc-400">{{ t('card.noCourses') }}</p>
          <p v-if="scheduleView.overflowCount > 0" class="text-[10px] text-zinc-400 dark:text-zinc-500">
            {{ t('card.moreCourses', { count: scheduleView.overflowCount }) }}
          </p>
        </template>

        <!-- sm (2×2): Today's classes / upcoming 2 rows -->
        <template v-else-if="presetId === 'sm'">
          <div v-if="scheduleView.visibleEntries.length > 0" class="space-y-1.5 overflow-hidden">
            <div
              v-for="entry in scheduleView.visibleEntries"
              :key="entry.id"
              class="rounded-xl bg-[#f7f7f5] px-2.5 py-2 dark:bg-[#27282e]"
            >
              <div class="flex items-center justify-between gap-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                <span class="font-medium text-zinc-700 dark:text-zinc-300">{{ weekdayLabel(entry.dayOfWeek) }}</span>
                <span class="font-mono-tabular">{{ entry.startTime }}–{{ entry.endTime }}</span>
              </div>
              <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ entry.title }}</p>
            </div>
          </div>
          <p v-else class="py-2 text-xs text-zinc-400">{{ t('card.noScheduleToday') }}</p>
          <div class="flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
            <span>{{ t('card.courseCount', { count: scheduleView.totalCount }) }}</span>
          </div>
        </template>

        <!-- md (4×2): Wide 2-col layout with locations on freeform -->
        <template v-else-if="presetId === 'md'">
          <div
            v-if="scheduleView.visibleEntries.length > 0"
            class="grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5 overflow-hidden"
          >
            <div
              v-for="entry in scheduleView.visibleEntries"
              :key="entry.id"
              class="min-w-0 rounded-xl bg-[#f7f7f5] px-2.5 dark:bg-[#27282e]"
              :class="layout === 'grid' ? 'py-1.5' : 'py-2'"
            >
              <div class="flex items-center justify-between gap-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                <span class="font-medium text-zinc-700 dark:text-zinc-300">{{ weekdayLabel(entry.dayOfWeek) }}</span>
                <span class="font-mono-tabular">{{ entry.startTime }}</span>
              </div>
              <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ entry.title }}</p>
              <p v-if="entry.location && layout === 'freeform'" class="truncate text-[10px] text-zinc-400 dark:text-zinc-500">{{ entry.location }}</p>
            </div>
          </div>
          <p v-else class="py-2 text-xs text-zinc-400">{{ t('card.noCourseArrangement') }}</p>
          <div class="flex shrink-0 items-center justify-between pt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
            <span>{{ t('card.courseCount', { count: scheduleView.totalCount }) }}</span>
          </div>
        </template>

        <!-- tall (2×3) & lg (4×4): Detailed list + quick inline add -->
        <template v-else>
          <div
            v-if="scheduleView.visibleEntries.length > 0"
            class="min-h-0 flex-1 overflow-hidden"
            :class="presetId === 'lg' ? 'grid grid-cols-2 content-start gap-1.5' : 'space-y-1.5'"
          >
            <div
              v-for="entry in (layout === 'grid' && presetId === 'tall' ? scheduleView.visibleEntries.slice(0, 4) : scheduleView.visibleEntries)"
              :key="entry.id"
              class="group/row flex items-center justify-between gap-1.5 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]"
            >
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 whitespace-nowrap text-[10px] text-zinc-500 dark:text-zinc-400">
                  <span class="shrink-0 font-medium text-zinc-700 dark:text-zinc-300">{{ weekdayLabel(entry.dayOfWeek) }}</span>
                  <span class="truncate font-mono-tabular">{{ entry.startTime }}–{{ entry.endTime }}</span>
                </div>
                <p class="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ entry.title }}</p>
                <p v-if="entry.location && presetId === 'lg'" class="truncate text-[10px] text-zinc-400 dark:text-zinc-500">{{ entry.location }}</p>
              </div>

            </div>
          </div>
          <p v-else class="py-2 text-xs text-zinc-400">{{ t('card.noCourses') }}</p>
        </template>
      </template>

</template>
