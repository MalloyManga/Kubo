<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, GripVertical, PenTool, Plus, Trash2, X } from 'lucide-vue-next'
import { renderMarkdown } from '../../core/markdown'
import { createCardId, type CanvasCard, type ScheduleEntry, type TodoItem } from '../../core/kubo-canvas'
import type { SchedulePeriod } from '../../core/kubo-canvas-types'
import { scheduleEntryTimes, syncScheduleEntryTimes, normalizeScheduleCard } from '../../core/kubo-schedule'
import KuboHandwritingPreview from './KuboHandwritingPreview.vue'

const props = defineProps<{
  card: CanvasCard | null
}>()

const emit = defineEmits<{
  close: []
  update: [card: CanvasCard]
}>()

const { t } = useI18n()

const noteText = ref('')
const titleDraft = ref('')
const todoItems = ref<TodoItem[]>([])
const schedulePeriods = ref<SchedulePeriod[]>([])
const scheduleEntries = ref<ScheduleEntry[]>([])
const selectedEntryId = ref<string | null>(null)
const dragIndex = ref<number | null>(null)

const weekdayEntries = computed(() => [1, 2, 3, 4, 5, 6, 7].map((day) => ({
  day,
  label: t(`weekday.${day}`)
})))

const selectedEntry = computed(() => (
  scheduleEntries.value.find((entry) => entry.id === selectedEntryId.value) ?? null
))

function resetFromCard(card: CanvasCard | null) {
  if (!card) return
  const normalized = normalizeScheduleCard(card)
  titleDraft.value = card.title
  noteText.value = card.noteText ?? ''
  todoItems.value = (card.todoItems ?? []).map((item) => ({ ...item }))
  schedulePeriods.value = (normalized.schedulePeriods ?? []).map((period) => ({ ...period }))
  scheduleEntries.value = (normalized.scheduleEntries ?? []).map((entry) => ({ ...entry }))
  selectedEntryId.value = null
}

watch(() => props.card?.id, () => resetFromCard(props.card), { immediate: true })

function emitUpdate(patch: Partial<CanvasCard>) {
  if (!props.card) return
  emit('update', {
    ...props.card,
    ...patch,
    updatedAt: new Date().toISOString()
  })
}

function updateNote(value: string) {
  noteText.value = value
  emitUpdate({ noteText: value })
}

function updateTitle(value: string) {
  titleDraft.value = value
  emitUpdate({ title: value })
}

function emitTodo(items: TodoItem[]) {
  todoItems.value = items
  emitUpdate({ todoItems: items })
}

function updateTodoText(index: number, value: string) {
  const next = todoItems.value.map((item, itemIndex) => (
    itemIndex === index ? { ...item, text: value } : item
  ))
  emitTodo(next)
}

function toggleTodo(index: number) {
  const next = todoItems.value.map((item, itemIndex) => (
    itemIndex === index ? { ...item, done: !item.done } : item
  ))
  emitTodo(next)
}

function addTodo() {
  emitTodo([...todoItems.value, { id: createCardId('item'), text: t('editor.newTodo'), done: false }])
}

function removeTodo(index: number) {
  emitTodo(todoItems.value.filter((_, itemIndex) => itemIndex !== index))
}

function moveTodo(targetIndex: number) {
  const sourceIndex = dragIndex.value
  dragIndex.value = null
  if (sourceIndex === null || sourceIndex === targetIndex) return
  const next = [...todoItems.value]
  const [moved] = next.splice(sourceIndex, 1)
  if (!moved) return
  next.splice(targetIndex, 0, moved)
  emitTodo(next)
}

function emitSchedule(periods: SchedulePeriod[], entries: ScheduleEntry[]) {
  const synced = syncScheduleEntryTimes(entries, periods)
  schedulePeriods.value = periods
  scheduleEntries.value = synced
  emitUpdate({ schedulePeriods: periods, scheduleEntries: synced })
}

function updatePeriodTime(periodNumber: number, field: 'startTime' | 'endTime', value: string) {
  if (!/^\d{2}:\d{2}$/.test(value)) return
  const periods = schedulePeriods.value.map((period) => (
    period.period === periodNumber ? { ...period, [field]: value } : period
  ))
  emitSchedule(periods, scheduleEntries.value)
}

function createScheduleEntry(dayOfWeek: number, periodNumber: number) {
  const times = scheduleEntryTimes(schedulePeriods.value, periodNumber, periodNumber)
  const entry: ScheduleEntry = {
    id: createCardId('cls'),
    dayOfWeek,
    startPeriod: periodNumber,
    endPeriod: periodNumber,
    ...times,
    title: t('editor.newCourse'),
    location: ''
  }
  selectedEntryId.value = entry.id
  emitSchedule(schedulePeriods.value, [...scheduleEntries.value, entry])
}

function updateSelectedEntry(patch: Partial<ScheduleEntry>) {
  const id = selectedEntryId.value
  if (!id) return
  emitSchedule(
    schedulePeriods.value,
    scheduleEntries.value.map((entry) => entry.id === id ? { ...entry, ...patch } : entry)
  )
}

function removeSelectedEntry() {
  const id = selectedEntryId.value
  if (!id) return
  selectedEntryId.value = null
  emitSchedule(schedulePeriods.value, scheduleEntries.value.filter((entry) => entry.id !== id))
}

function entryStyle(entry: ScheduleEntry) {
  const start = Math.max(1, entry.startPeriod ?? 1)
  const end = Math.max(start, entry.endPeriod ?? start)
  return {
    gridColumn: String((entry.dayOfWeek ?? 1) + 1),
    gridRow: `${start + 1} / ${end + 2}`
  }
}

function handleEscape(event: KeyboardEvent) {
  if (props.card && event.key === 'Escape' && !event.isComposing) emit('close')
}

onMounted(() => window.addEventListener('keydown', handleEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', handleEscape))
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-240 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 scale-[0.97]"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-160 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-[0.97]"
    >
      <div
        v-if="card"
        class="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/35 p-6 backdrop-blur-sm dark:bg-black/60"
        data-testid="card-detail-modal"
        @click.self="emit('close')"
      >
        <template v-if="card.type === 'image'">
          <img
            v-if="card.imageDataUrl"
            :src="card.imageDataUrl"
            alt=""
            class="max-h-[86dvh] max-w-[90vw] rounded-2xl object-contain shadow-[0_30px_90px_rgba(0,0,0,0.45)]"
          />
        </template>

          <section
          v-else
          class="flex h-[86dvh] w-full flex-col overflow-hidden rounded-[28px] bg-kubo-surface-raised text-zinc-900 shadow-[0_28px_80px_rgba(24,24,27,0.25)] dark:bg-kubo-surface dark:text-zinc-100"
          :class="card.type === 'schedule' ? 'max-w-[1200px]' : card.type === 'note' || card.type === 'handwriting' ? 'max-w-5xl' : 'max-w-2xl'"
        >
          <header class="flex items-center justify-between border-b border-zinc-900/8 px-5 py-3.5 dark:border-white/10">
            <input
              v-if="card.type === 'todo' || card.type === 'note'"
              :value="titleDraft"
              class="min-w-0 flex-1 bg-transparent text-sm font-bold text-zinc-950 outline-none dark:text-white"
              :placeholder="t('cardModal.titlePlaceholder')"
              @input="updateTitle(($event.target as HTMLInputElement).value)"
            />
            <h2 v-else class="truncate text-sm font-bold text-zinc-950 dark:text-white">{{ card.title }}</h2>
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900/5 text-zinc-500 hover:text-zinc-900 dark:bg-white/10 dark:text-zinc-300 dark:hover:text-white"
              :aria-label="t('cardModal.close')"
              @click="emit('close')"
            >
              <X class="h-4 w-4" />
            </button>
          </header>

          <div v-if="card.type === 'note'" class="grid min-h-0 flex-1 grid-cols-2">
            <textarea
              :value="noteText"
              class="min-h-[60dvh] resize-none border-r border-zinc-900/8 bg-transparent p-5 font-mono text-sm leading-6 outline-none dark:border-white/10"
              :placeholder="t('cardModal.markdownPlaceholder')"
              @input="updateNote(($event.target as HTMLTextAreaElement).value)"
            ></textarea>
            <div class="chat-markdown min-h-0 overflow-y-auto p-5 text-sm leading-7" v-html="renderMarkdown(noteText)"></div>
          </div>

          <div
            v-else-if="card.type === 'handwriting'"
            data-testid="handwriting-readonly-modal"
            class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
          >
            <div class="flex min-h-[260px] flex-col items-stretch gap-3 overflow-y-auto rounded-2xl border border-zinc-900/8 bg-kubo-bg p-3 dark:border-white/10 dark:bg-kubo-inset">
              <template v-if="card.handwritingData?.pages?.length">
                <KuboHandwritingPreview
                  v-for="page in card.handwritingData.pages"
                  :key="page.id"
                  :data="card.handwritingData"
                  :page="page"
                  class="w-full"
                />
              </template>
              <KuboHandwritingPreview
                v-else-if="card.handwritingData"
                :data="card.handwritingData"
              />
              <div v-else class="flex min-h-[220px] flex-col items-center justify-center gap-2 text-zinc-400 dark:text-zinc-500">
                <PenTool class="h-6 w-6" />
                <span class="text-xs">{{ t('handwriting.tabletHint') }}</span>
              </div>
            </div>

            <div class="flex min-h-0 flex-col gap-3 rounded-2xl bg-white p-4 dark:bg-kubo-surface-raised">
              <div class="flex items-center justify-between gap-2 border-b border-zinc-900/6 pb-2 dark:border-white/10">
                <h3 class="text-xs font-bold text-zinc-800 dark:text-zinc-100">{{ t('handwriting.excerptsTitle') }}</h3>
                <span class="text-[11px] text-zinc-400 dark:text-zinc-500">{{ t('handwriting.tabletHint') }}</span>
              </div>

              <ul
                v-if="(card.handwritingData?.excerpts.length ?? 0) > 0"
                class="min-h-0 flex-1 space-y-2.5 overflow-y-auto"
              >
                <li
                  v-for="excerpt in card.handwritingData?.excerpts ?? []"
                  :key="excerpt.id"
                  class="rounded-xl bg-kubo-inset p-3 text-xs leading-relaxed text-zinc-700 dark:bg-kubo-surface dark:text-zinc-200"
                >
                  <p>{{ excerpt.text }}</p>
                  <p
                    v-if="excerpt.translation && excerpt.translation !== excerpt.text"
                    class="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400"
                  >
                    {{ excerpt.translation }}
                  </p>
                </li>
              </ul>
              <p v-else class="py-6 text-center text-xs text-zinc-400 dark:text-zinc-500">
                {{ t('handwriting.noExcerpts') }}
              </p>
            </div>
          </div>

          <div v-else-if="card.type === 'todo'" class="min-h-0 flex-1 overflow-y-auto p-5">
            <ul class="space-y-2">
              <li
                v-for="(item, index) in todoItems"
                :key="item.id"
                draggable="true"
                class="flex items-center gap-2 rounded-2xl bg-white px-3 py-2 dark:bg-kubo-surface-raised"
                @dragstart="dragIndex = index"
                @dragover.prevent
                @drop.prevent="moveTodo(index)"
              >
                <GripVertical class="h-4 w-4 shrink-0 cursor-grab text-zinc-300 dark:text-zinc-600" />
                <span class="w-5 shrink-0 text-right text-xs font-semibold text-zinc-400">{{ index + 1 }}.</span>
                <button
                  type="button"
                  class="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                  :class="item.done ? 'border-kubo-accent bg-kubo-accent text-white' : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-kubo-surface'"
                  @click="toggleTodo(index)"
                >
                  <Check v-if="item.done" class="h-3 w-3" />
                </button>
                <input
                  :value="item.text"
                  class="min-w-0 flex-1 bg-transparent text-sm outline-none"
                  :class="item.done ? 'text-zinc-400 line-through' : ''"
                  @input="updateTodoText(index, ($event.target as HTMLInputElement).value)"
                />
                <button type="button" class="text-zinc-300 hover:text-red-500" @click="removeTodo(index)">
                  <Trash2 class="h-4 w-4" />
                </button>
              </li>
            </ul>
            <button type="button" class="mt-4 inline-flex items-center gap-1 text-xs font-medium text-kubo-accent-ink" @click="addTodo">
              <Plus class="h-3.5 w-3.5" /> {{ t('cardModal.addTodo') }}
            </button>
          </div>

          <div v-else-if="card.type === 'schedule'" class="min-h-0 flex-1 overflow-auto p-4">
            <div
              class="grid min-w-[900px]"
              style="grid-template-columns: 96px repeat(7, minmax(0, 1fr)); grid-template-rows: 36px repeat(11, minmax(62px, auto));"
            >
              <div class="border-b border-zinc-900/8 px-2 py-1 text-[11px] font-semibold text-zinc-400 dark:border-white/10" style="grid-column: 1; grid-row: 1;">{{ t('cardModal.periodTime') }}</div>
              <div
                v-for="weekday in weekdayEntries"
                :key="weekday.day"
                class="border-b border-l border-zinc-900/8 px-2 py-1 text-center text-[11px] font-semibold text-zinc-500 dark:border-white/10 dark:text-zinc-400"
                :style="{ gridColumn: String(weekday.day + 1), gridRow: '1' }"
              >
                {{ weekday.label }}
              </div>

              <template v-for="period in schedulePeriods" :key="period.period">
                <div
                  class="flex items-center gap-1 border-b border-zinc-900/8 px-1 py-1 dark:border-white/10"
                  :style="{ gridColumn: '1', gridRow: String(period.period + 1) }"
                >
                  <span class="w-4 shrink-0 text-center text-[11px] font-semibold text-zinc-400">{{ period.period }}</span>
                  <div class="flex min-w-0 flex-1 flex-col">
                    <input
                      type="time"
                      :value="period.startTime"
                      class="w-full bg-transparent text-[10px] text-zinc-500 outline-none dark:text-zinc-400"
                      @change="updatePeriodTime(period.period, 'startTime', ($event.target as HTMLInputElement).value)"
                    />
                    <input
                      type="time"
                      :value="period.endTime"
                      class="w-full bg-transparent text-[10px] text-zinc-500 outline-none dark:text-zinc-400"
                      @change="updatePeriodTime(period.period, 'endTime', ($event.target as HTMLInputElement).value)"
                    />
                  </div>
                </div>
                <button
                  v-for="weekday in weekdayEntries"
                  :key="`${weekday.day}-${period.period}`"
                  type="button"
                  class="border-b border-l border-zinc-900/8 hover:bg-kubo-accent/5 dark:border-white/10"
                  :style="{ gridColumn: String(weekday.day + 1), gridRow: String(period.period + 1) }"
                  @click="createScheduleEntry(weekday.day, period.period)"
                />
              </template>

              <button
                v-for="entry in scheduleEntries"
                :key="entry.id"
                type="button"
                class="m-0.5 flex min-h-0 flex-col items-start overflow-hidden rounded-lg border border-kubo-accent/25 bg-kubo-accent/10 px-2 py-1 text-left"
                :class="selectedEntryId === entry.id ? 'ring-2 ring-kubo-accent' : ''"
                :style="entryStyle(entry)"
                @click.stop="selectedEntryId = entry.id"
              >
                <span class="w-full truncate text-[11px] font-semibold text-kubo-accent-ink">{{ entry.title }}</span>
                <span v-if="entry.location" class="w-full truncate text-[10px] text-zinc-500 dark:text-zinc-400">{{ entry.location }}</span>
              </button>
            </div>

            <div v-if="selectedEntry" class="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2.5 text-xs dark:bg-kubo-surface-raised">
              <input
                :value="selectedEntry.title"
                class="min-w-[160px] flex-1 rounded-lg bg-zinc-100 px-2 py-1.5 outline-none dark:bg-kubo-surface"
                :placeholder="t('cardModal.courseNamePlaceholder')"
                @input="updateSelectedEntry({ title: ($event.target as HTMLInputElement).value })"
              />
              <input
                :value="selectedEntry.location ?? ''"
                class="min-w-[120px] flex-1 rounded-lg bg-zinc-100 px-2 py-1.5 outline-none dark:bg-kubo-surface"
                :placeholder="t('cardModal.classroomPlaceholder')"
                @input="updateSelectedEntry({ location: ($event.target as HTMLInputElement).value })"
              />
              <label class="flex items-center gap-1 text-zinc-500">
                {{ t('cardModal.periodFrom') }}
                <select
                  :value="selectedEntry.startPeriod ?? 1"
                  class="rounded-lg bg-zinc-100 px-1 py-1 outline-none dark:bg-kubo-surface"
                  @change="updateSelectedEntry({ startPeriod: Number(($event.target as HTMLSelectElement).value) })"
                >
                  <option v-for="period in schedulePeriods" :key="period.period" :value="period.period">{{ period.period }}</option>
                </select>
                {{ t('cardModal.periodTo') }}
                <select
                  :value="selectedEntry.endPeriod ?? selectedEntry.startPeriod ?? 1"
                  class="rounded-lg bg-zinc-100 px-1 py-1 outline-none dark:bg-kubo-surface"
                  @change="updateSelectedEntry({ endPeriod: Number(($event.target as HTMLSelectElement).value) })"
                >
                  <option v-for="period in schedulePeriods" :key="period.period" :value="period.period">{{ period.period }}</option>
                </select>
                {{ t('cardModal.periodUnit') }}
              </label>
              <button type="button" class="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10" @click="removeSelectedEntry">
                <Trash2 class="h-3.5 w-3.5" /> {{ t('cardModal.delete') }}
              </button>
            </div>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.chat-markdown :deep(h1),
.chat-markdown :deep(h2),
.chat-markdown :deep(h3) {
  margin: 0.7em 0 0.35em;
  font-weight: 700;
}
.chat-markdown :deep(p) {
  margin: 0.45em 0;
}
.chat-markdown :deep(ul),
.chat-markdown :deep(ol) {
  margin: 0.45em 0;
  padding-left: 1.2em;
}
.chat-markdown :deep(code) {
  border-radius: 0.25rem;
  background: rgb(0 0 0 / 6%);
  padding: 0.1em 0.3em;
  font-size: 0.92em;
}
.chat-markdown :deep(pre) {
  overflow-x: auto;
  border-radius: 0.5rem;
  background: rgb(0 0 0 / 6%);
  padding: 0.6rem;
}
</style>
