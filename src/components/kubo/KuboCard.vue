<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Calendar,
  Check,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  GripHorizontal,
  Image as ImageIcon,
  ListTodo,
  Minus,
  Palette,
  Plus,
  Target,
  X
} from 'lucide-vue-next'
import {
  createId,
  resolveCurrentAndNextCourse,
  resolveWidgetPreset,
  weekdayLabel,
  type ScheduleEntry,
  type Widget,
  type WidgetLayout
} from '../../core/kubo-canvas'
import { locale, t } from '../../core/i18n'
import { resolveWaveBorderMode, type WaveBorderMode } from '../../core/kubo-wave'
import {
  countWords,
  getChecklistCapacity,
  getCompleteExcerpt,
  getTimetablePresentation
} from '../../core/widget-presentation'
import KuboWaveBorder from './KuboWaveBorder.vue'
import DigitalTime from './DigitalTime.vue'
import RollingCubes from './RollingCubes.vue'

const props = withDefaults(defineProps<{
  widget: Widget
  allWidgets: Widget[]
  layout: WidgetLayout
  dragDeltaX?: number
  dragDeltaY?: number
  isDragging?: boolean
  isResizing?: boolean
  previewCols?: 2 | 4
  previewRows?: 1 | 2 | 4
  isEditing?: boolean
  isSelected?: boolean
  isSearchMatch?: boolean
  isActiveSearchMatch?: boolean
}>(), {
  dragDeltaX: 0,
  dragDeltaY: 0,
  isDragging: false,
  isResizing: false,
  previewCols: undefined,
  previewRows: undefined,
  isEditing: false,
  isSelected: false,
  isSearchMatch: false,
  isActiveSearchMatch: false
})

const emit = defineEmits<{
  'drag-start': [payload: { widgetId: string; event: PointerEvent }]
  'resize-start': [payload: { widgetId: string; event: PointerEvent | MouseEvent }]
  'select-widget': [widgetId: string]
  'edit-details': [widgetId: string]
  'update-widget': [widget: Widget]
  'delete-widget': [widgetId: string]
  'ask-kubo': [prompt: string]
  'follow-link': [payload: { url: string; title: string }]
}>()

const card = computed(() => props.widget)
const now = ref(new Date())
let clockTimer: number | undefined
const isMorphFrosting = ref(false)
let frostTimer: number | undefined

onMounted(() => {
  clockTimer = window.setInterval(() => { now.value = new Date() }, 15_000)
})
onBeforeUnmount(() => {
  if (clockTimer !== undefined) window.clearInterval(clockTimer)
  if (frostTimer !== undefined) window.clearTimeout(frostTimer)
})

const effectiveCols = computed<2 | 4>(() => props.previewCols ?? card.value.cols)
const effectiveRows = computed<1 | 2 | 4>(() => props.previewRows ?? card.value.rows)
const presetId = computed(() => resolveWidgetPreset({ cols: effectiveCols.value, rows: effectiveRows.value }).id)
const isSummary = computed(() => presetId.value === 'xs' || presetId.value === 'strip')
const isMedium = computed(() => presetId.value === 'sm' || presetId.value === 'md')
const isTallOrLarge = computed(() => presetId.value === 'tall' || presetId.value === 'lg')
const contentCapacity = computed(() => isSummary.value ? 90 : isMedium.value ? 220 : 600)
const showFrostCurtain = computed(() => !props.isResizing && isMorphFrosting.value)
const waveMode = computed<WaveBorderMode>(() => resolveWaveBorderMode({
  isEditing: props.isEditing,
  isSearchMatch: props.isSearchMatch,
  isActiveSearchMatch: props.isActiveSearchMatch
}))
watch(presetId, (next, prev) => {
  if (next === prev) return
  if (frostTimer !== undefined) window.clearTimeout(frostTimer)
  isMorphFrosting.value = true
  frostTimer = window.setTimeout(() => { isMorphFrosting.value = false; frostTimer = undefined }, 280)
})

const dateText = computed(() => now.value.toLocaleDateString(locale.value === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric', weekday: 'short' }))
const scheduleEntries = computed<ScheduleEntry[]>(() => card.value.type === 'timetable' ? card.value.content.entries : [])
const timetable = computed(() => getTimetablePresentation(scheduleEntries.value, presetId.value, now.value))
const courseState = computed(() => {
  const resolution = resolveCurrentAndNextCourse(props.allWidgets, now.value)
  return { ...resolution, status: resolution.current ? 'in-class' : resolution.next ? 'upcoming' : 'free' }
})

const goalItems = computed(() => card.value.type === 'learning_goals' ? card.value.content.items : [])
const goalProgress = computed(() => {
  const done = goalItems.value.filter((item) => item.done).length
  return { done, total: goalItems.value.length, pct: goalItems.value.length ? Math.round(done / goalItems.value.length * 100) : 0 }
})
const nextGoalItem = computed(() => goalItems.value.find((item) => !item.done) ?? null)
const showAllGoals = computed(() => !isSummary.value && goalItems.value.length <= getChecklistCapacity(presetId.value))

const todoItems = computed(() => card.value.type === 'todo' ? card.value.content.items : [])
const todoOpen = computed(() => todoItems.value.filter((item) => !item.done).length)
const nextTodoItem = computed(() => todoItems.value.find((item) => !item.done) ?? null)
const showAllTodos = computed(() => !isSummary.value && todoItems.value.length <= getChecklistCapacity(presetId.value))

const examEntries = computed(() => card.value.type === 'exams' ? card.value.content.entries : [])
const nextExam = computed(() => [...examEntries.value].sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0] ?? null)
const showAllExams = computed(() => !isSummary.value && examEntries.value.length <= getChecklistCapacity(presetId.value))

const noteText = computed(() => card.value.type === 'note' ? card.value.content.text : '')
const noteWords = computed(() => countWords(noteText.value))
const showFullNote = computed(() => noteText.value.length <= contentCapacity.value)
const noteExcerpt = computed(() => showFullNote.value ? noteText.value : getCompleteExcerpt(noteText.value, contentCapacity.value))
const linkSummary = computed(() => card.value.type === 'link_material' ? card.value.content.summary ?? '' : '')
const linkExcerpt = computed(() => linkSummary.value.length <= contentCapacity.value ? linkSummary.value : getCompleteExcerpt(linkSummary.value, contentCapacity.value))
const documentText = computed(() => card.value.type === 'document_material' ? card.value.content.text ?? '' : '')
const documentWords = computed(() => countWords(documentText.value))
const showFullDocument = computed(() => documentText.value.length <= contentCapacity.value)
const documentExcerpt = computed(() => showFullDocument.value ? documentText.value : getCompleteExcerpt(documentText.value, contentCapacity.value))
const genericText = computed(() => {
  if (card.value.type === 'decorative') return card.value.content.preset
  return t('widget.empty')
})
const typeMeta = computed(() => {
  switch (card.value.type) {
    case 'timetable': return { label: t('widget.timetable'), icon: Calendar }
    case 'time': return { label: t('widget.time'), icon: Clock }
    case 'learning_goals': return { label: t('widget.learning_goals'), icon: Target }
    case 'todo': return { label: t('widget.todo'), icon: ListTodo }
    case 'exams': return { label: t('widget.exams'), icon: GraduationCap }
    case 'note': return { label: t('widget.note'), icon: FileText }
    case 'link_material': return { label: t('widget.link_material'), icon: ExternalLink }
    case 'image_material': return { label: t('widget.image_material'), icon: ImageIcon }
    case 'document_material': return { label: t('widget.document_material'), icon: FileText }
    default: return { label: t('widget.decorative'), icon: Palette }
  }
})
const cardInlineStyle = computed(() => {
  const position = card.value[props.layout]
  return {
    gridColumn: `${position.colStart} / span ${effectiveCols.value}`,
    gridRow: `${position.rowStart} / span ${effectiveRows.value}`,
    transform: props.isDragging ? `translate3d(${props.dragDeltaX}px, ${props.dragDeltaY}px, 0) scale(1.02)` : undefined
  }
})

const showScheduleForm = ref(false)
const newClassDay = ref(1)
const newClassStart = ref('10:00')
const newClassEnd = ref('11:30')
const newClassTitle = ref('')
const newClassLocation = ref('')
const newGoalItem = ref('')
const editingTitle = ref(false)
const titleDraft = ref('')
let pointerDownAt = { x: 0, y: 0 }

function updateWidget(updated: Widget) {
  emit('update-widget', { ...updated, updatedAt: new Date().toISOString() })
}
function startEditTitle() {
  if (props.isEditing) { emit('select-widget', card.value.id); return }
  titleDraft.value = card.value.title
  editingTitle.value = true
}
function commitTitle() {
  const next = titleDraft.value.trim()
  editingTitle.value = false
  if (next && next !== card.value.title) updateWidget({ ...card.value, title: next })
}
function addScheduleEntry() {
  if (card.value.type !== 'timetable' || !newClassTitle.value.trim()) return
  const entry: ScheduleEntry = { id: createId('class'), dayOfWeek: newClassDay.value, startTime: newClassStart.value, endTime: newClassEnd.value, title: newClassTitle.value.trim(), location: newClassLocation.value.trim() || undefined }
  updateWidget({ ...card.value, content: { entries: [...card.value.content.entries, entry] } })
  newClassTitle.value = ''
  newClassLocation.value = ''
  showScheduleForm.value = false
}
function toggleGoalItem(itemId: string) {
  if (card.value.type !== 'learning_goals') return
  updateWidget({ ...card.value, content: { ...card.value.content, items: card.value.content.items.map((item) => item.id === itemId ? { ...item, done: !item.done } : item) } })
}
function addGoalItem() {
  if (card.value.type !== 'learning_goals' || !newGoalItem.value.trim()) return
  updateWidget({ ...card.value, content: { ...card.value.content, items: [...card.value.content.items, { id: createId('goal'), text: newGoalItem.value.trim(), done: false }] } })
  newGoalItem.value = ''
}
function removeGoalItem(itemId: string) {
  if (card.value.type !== 'learning_goals') return
  updateWidget({ ...card.value, content: { ...card.value.content, items: card.value.content.items.filter((item) => item.id !== itemId) } })
}
function toggleTodoItem(itemId: string) {
  if (card.value.type !== 'todo') return
  updateWidget({ ...card.value, content: { items: card.value.content.items.map((item) => item.id === itemId ? { ...item, done: !item.done } : item) } })
}
function handleCardPointerDown(event: PointerEvent) {
  pointerDownAt = { x: event.clientX, y: event.clientY }
  if (props.isEditing) emit('select-widget', card.value.id)
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, textarea, select, a, [data-resize-handle]') && !props.isEditing) return
  if (props.isEditing && target?.closest('[data-testid="card-edit-delete"], [data-resize-handle]')) return
  if (props.isEditing || target?.closest('[data-card-header]')) emit('drag-start', { widgetId: card.value.id, event })
}
function handleCardClick(event: MouseEvent) {
  if (!props.isEditing) return
  const target = event.target as HTMLElement | null
  if (target?.closest('[data-testid="card-edit-delete"], [data-resize-handle]')) return
  if (Math.hypot(event.clientX - pointerDownAt.x, event.clientY - pointerDownAt.y) < 6) {
    emit('select-widget', card.value.id)
    emit('edit-details', card.value.id)
  }
}
function handleResizePointerDown(event: PointerEvent | MouseEvent) {
  event.stopPropagation()
  emit('select-widget', card.value.id)
  emit('resize-start', { widgetId: card.value.id, event })
}
</script>

<template>
  <article
    :data-card-id="card.id"
    :data-card-type="card.type"
    :data-preset-id="presetId"
    :data-selected="isSelected ? 'true' : 'false'"
    :data-search-match="isSearchMatch ? 'true' : 'false'"
    :data-search-active="isActiveSearchMatch ? 'true' : 'false'"
    class="group relative flex min-h-0 flex-col rounded-[20px] text-zinc-900 select-none dark:text-zinc-100"
    :class="[
      isDragging ? 'z-50 transition-none' : isResizing ? 'z-40 transition-none' : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
      !isDragging && !isResizing && isActiveSearchMatch ? 'z-25' : !isDragging && !isResizing && isSearchMatch ? 'z-15' : !isDragging && !isResizing && isEditing && isSelected ? 'z-20' : ''
    ]"
    :style="cardInlineStyle"
    @pointerdown="handleCardPointerDown"
    @click="handleCardClick"
  >
    <KuboWaveBorder v-if="waveMode !== 'idle'" :mode="waveMode" :corner-radius="20" />

    <div
      class="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] bg-white transition-shadow duration-200 dark:bg-[#1b1c20]"
      :class="[
        isDragging ? 'shadow-[0_24px_52px_rgba(24,24,27,0.22)] dark:shadow-[0_24px_52px_rgba(0,0,0,0.65)]' : isResizing ? 'shadow-[0_22px_48px_rgba(24,24,27,0.18)] dark:shadow-[0_22px_48px_rgba(0,0,0,0.6)]' : isEditing && isSelected ? 'ring-2 ring-[#02A3FE] shadow-[0_12px_32px_rgba(2,163,254,0.14)]' : 'shadow-[0_2px_12px_rgba(24,24,27,0.06)] hover:shadow-[0_10px_28px_rgba(24,24,27,0.10)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.32)] dark:hover:shadow-[0_12px_30px_rgba(0,0,0,0.48)]'
      ]"
    >
      <Transition enter-active-class="transition-opacity duration-100" enter-from-class="opacity-0" leave-active-class="transition-opacity duration-240" leave-from-class="opacity-100" leave-to-class="opacity-0">
        <div v-if="showFrostCurtain" data-testid="card-frost-veil" aria-hidden="true" class="pointer-events-none absolute inset-0 z-25 rounded-[20px] bg-white/80 backdrop-blur-md dark:bg-[#1b1c20]/80"></div>
      </Transition>

      <header data-card-header class="flex shrink-0 items-start justify-between gap-2 cursor-grab active:cursor-grabbing" :class="isSummary ? 'px-3.5 pt-2.5 pb-1' : 'px-4 pt-3.5 pb-2'">
        <div class="flex min-w-0 items-start gap-1.5">
          <component :is="typeMeta.icon" class="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" aria-hidden="true" />
          <input v-if="editingTitle && !isEditing" v-model="titleDraft" type="text" class="min-h-6 w-full rounded-md bg-[#f7f7f5] px-2 py-0.5 text-xs font-semibold text-zinc-900 focus:outline-none dark:bg-[#27282e] dark:text-zinc-100" @blur="commitTitle" @keydown.enter="commitTitle" />
          <button v-else type="button" class="min-w-0 break-words text-left text-xs font-semibold text-zinc-800 hover:text-zinc-950 dark:text-zinc-200 dark:hover:text-white" @click="startEditTitle">{{ card.title }}</button>
        </div>
        <GripHorizontal class="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-300 group-hover:text-zinc-400 dark:text-zinc-600 dark:group-hover:text-zinc-400" aria-hidden="true" />
      </header>

      <div class="relative flex min-h-0 flex-1 flex-col gap-2 px-4 pb-3.5 pt-1" :class="isSummary ? 'px-3.5 pb-3 text-xs' : 'text-sm'">
        <template v-if="card.type === 'timetable'">
          <div v-if="timetable.entries.length" class="space-y-1.5">
            <div v-for="entry in timetable.entries" :key="entry.id" class="rounded-xl bg-[#f7f7f5] px-2.5 py-2 dark:bg-[#27282e]">
              <p class="break-words text-[10px] font-medium text-[#02A3FE]">
                {{ timetable.current?.id === entry.id ? t('widget.inProgress') : timetable.next?.id === entry.id ? t('widget.next') : weekdayLabel(entry.dayOfWeek) }} · {{ entry.startTime }}–{{ entry.endTime }}
              </p>
              <p class="mt-0.5 break-words text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ entry.title }}</p>
              <p v-if="entry.location && !isSummary" class="mt-0.5 break-words text-[10px] text-zinc-400 dark:text-zinc-500">{{ entry.location }}</p>
            </div>
          </div>
          <div v-else-if="timetable.mode === 'week'" class="grid grid-cols-2 gap-1.5">
            <div v-for="day in timetable.weekly.filter((item) => item.count > 0)" :key="day.day" class="rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]">
              <p class="text-[10px] font-medium text-zinc-700 dark:text-zinc-200">{{ day.label }}</p>
              <p class="text-[11px] text-zinc-500 dark:text-zinc-400">{{ day.count }}</p>
            </div>
          </div>
          <p v-else class="text-xs text-zinc-400">{{ t('widget.noClasses') }}</p>
          <form v-if="isTallOrLarge && showScheduleForm" class="mt-auto space-y-1.5 rounded-xl bg-[#f7f7f5] p-2.5 dark:bg-[#27282e]" @submit.prevent="addScheduleEntry">
            <div class="grid grid-cols-3 gap-1.5">
              <select v-model.number="newClassDay" class="rounded-lg bg-white px-1.5 py-1 text-[11px] dark:bg-[#1b1c20]"><option v-for="day in 7" :key="day" :value="day">{{ weekdayLabel(day) }}</option></select>
              <input v-model="newClassStart" type="time" class="rounded-lg bg-white px-1.5 py-1 text-[11px] dark:bg-[#1b1c20]" />
              <input v-model="newClassEnd" type="time" class="rounded-lg bg-white px-1.5 py-1 text-[11px] dark:bg-[#1b1c20]" />
            </div>
            <input v-model="newClassTitle" type="text" :placeholder="t('widget.classTitle')" class="w-full rounded-lg bg-white px-2.5 py-1 text-xs dark:bg-[#1b1c20]" required />
            <div class="flex justify-end gap-1.5"><button type="button" class="rounded-lg px-2 py-1 text-[11px] text-zinc-500" @click="showScheduleForm = false">{{ t('common.cancel') }}</button><button type="submit" class="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white dark:bg-[#02A3FE]">{{ t('common.add') }}</button></div>
          </form>
          <button v-else-if="isTallOrLarge" type="button" class="inline-flex items-center gap-1 self-start rounded-lg px-1.5 py-1 text-[11px] font-medium text-zinc-500 hover:bg-[#f7f7f5] hover:text-zinc-900 dark:hover:bg-[#27282e] dark:hover:text-white" @click="showScheduleForm = true"><Plus class="h-3 w-3" />{{ t('widget.addClass') }}</button>
        </template>

        <template v-else-if="card.type === 'time'">
          <template v-if="isSummary">
            <div class="flex items-center justify-between gap-2">
              <DigitalTime :mode="card.content.mode ?? 'clock'" :target="card.content.countdownTarget" class="text-xl" />
              <div class="min-w-0 text-right">
                <p v-if="courseState.current || courseState.next" class="break-words text-[10px] font-semibold text-zinc-800 dark:text-zinc-200">{{ courseState.current?.title || courseState.next?.title }}</p>
                <p v-else class="text-[10px] text-zinc-500">{{ t('widget.freeRhythm') }}</p>
                <p class="break-words text-[9px] text-zinc-400">{{ courseState.current ? courseState.current.endTime : courseState.next ? courseState.next.startTime : dateText }}</p>
              </div>
            </div>
          </template>
          <template v-else-if="isMedium">
            <div class="flex flex-wrap items-baseline justify-between gap-1.5"><DigitalTime :mode="card.content.mode ?? 'clock'" :target="card.content.countdownTarget" class="text-2xl" /><span class="break-words text-[10px] text-zinc-500">{{ dateText }}</span></div>
            <div class="rounded-xl bg-[#f7f7f5] px-2.5 py-2 dark:bg-[#27282e]">
              <template v-if="courseState.current"><p class="break-words text-[10px] font-medium text-[#02A3FE]">{{ t('widget.inClassNow') }} · {{ courseState.current.endTime }}</p><p class="mt-0.5 break-words text-xs font-semibold">{{ courseState.current.title }}</p></template>
              <template v-else-if="courseState.next"><p class="break-words text-[10px] font-medium text-zinc-500">{{ t('widget.nextStarts', { time: courseState.next.startTime }) }}</p><p class="mt-0.5 break-words text-xs font-semibold">{{ courseState.next.title }}</p></template>
              <template v-else><p class="text-xs font-medium">{{ t('widget.freeRhythm') }}</p></template>
            </div>
          </template>
          <template v-else>
            <div>
              <div class="flex flex-wrap items-baseline justify-between gap-1.5"><DigitalTime :mode="card.content.mode ?? 'clock'" :target="card.content.countdownTarget" class="text-2xl" /><span class="break-words text-[10px] text-zinc-500">{{ dateText }}</span></div>
              <p class="mt-1 text-[11px] font-medium text-zinc-500">{{ courseState.status === 'in-class' ? t('widget.focusNow') : courseState.status === 'upcoming' ? t('widget.startingSoon') : t('widget.selfStudy') }}</p>
            </div>
            <div class="rounded-xl bg-[#f7f7f5] p-2.5 dark:bg-[#27282e]">
              <template v-if="courseState.current"><p class="break-words text-[10px] font-medium text-[#02A3FE]">{{ t('widget.inClassNow') }} · {{ courseState.current.endTime }}</p><p class="mt-0.5 break-words text-xs font-semibold">{{ courseState.current.title }}</p><p v-if="courseState.current.location" class="mt-1 break-words text-[11px] text-zinc-500">{{ courseState.current.location }}</p></template>
              <template v-else-if="courseState.next"><p class="break-words text-[10px] font-medium text-zinc-500">{{ t('widget.nextStarts', { time: courseState.next.startTime }) }}</p><p class="mt-0.5 break-words text-xs font-semibold">{{ courseState.next.title }}</p><p v-if="courseState.next.location" class="mt-1 break-words text-[11px] text-zinc-500">{{ courseState.next.location }}</p></template>
              <template v-else><p class="text-xs font-medium">{{ t('widget.freeRhythm') }}</p><p class="mt-0.5 break-words text-[10px] text-zinc-400">{{ t('widget.linkTimetable') }}</p></template>
            </div>
          </template>
        </template>

        <template v-else-if="card.type === 'learning_goals'">
          <div><div class="flex items-center justify-between text-[11px] text-zinc-500"><span>{{ t('widget.progress', { pct: goalProgress.pct }) }}</span><span class="font-mono-tabular font-semibold">{{ goalProgress.done }}/{{ goalProgress.total }}</span></div><div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"><div class="h-full rounded-full bg-[#02A3FE]" :style="{ width: `${goalProgress.pct}%` }"></div></div></div>
          <template v-if="isSummary || !showAllGoals">
            <p v-if="nextGoalItem" class="break-words text-[11px] text-zinc-600 dark:text-zinc-300">{{ t('widget.nextItem', { text: nextGoalItem.text }) }}</p>
            <p v-else class="text-[11px] text-zinc-500">{{ t('widget.allDone') }}</p>
            <p v-if="!isSummary" class="text-[10px] text-zinc-400">{{ t('widget.doneItems', { count: goalProgress.done }) }} · {{ t('widget.openItems', { count: goalProgress.total - goalProgress.done }) }}</p>
          </template>
          <ul v-else class="my-1.5 space-y-1">
            <li v-for="item in goalItems" :key="item.id" class="flex items-center justify-between gap-1.5 rounded-lg px-1.5 py-1 hover:bg-[#f7f7f5] dark:hover:bg-[#27282e]"><button type="button" class="flex min-w-0 items-center gap-2 text-left" @click="toggleGoalItem(item.id)"><span class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border" :class="item.done ? 'border-[#02A3FE] bg-[#02A3FE] text-white' : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-[#1b1c20]'"><Check v-if="item.done" class="h-2.5 w-2.5" /></span><span class="break-words text-xs" :class="item.done ? 'text-zinc-400 line-through' : 'text-zinc-800 dark:text-zinc-200'">{{ item.text }}</span></button><button type="button" :aria-label="t('widget.deleteItem')" @click="removeGoalItem(item.id)"><X class="h-3 w-3 text-zinc-400" /></button></li>
          </ul>
          <form v-if="isTallOrLarge" class="mt-auto flex gap-1.5" @submit.prevent="addGoalItem"><input v-model="newGoalItem" type="text" :placeholder="t('widget.newStep')" class="min-w-0 flex-1 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 text-xs dark:bg-[#27282e]" /><button type="submit" :disabled="!newGoalItem.trim()" class="rounded-xl bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-35 dark:bg-[#02A3FE]">{{ t('common.add') }}</button></form>
        </template>

        <template v-else-if="card.type === 'todo'">
          <div class="flex flex-wrap gap-2 text-[11px] text-zinc-500"><span>{{ t('widget.openItems', { count: todoOpen }) }}</span><span>{{ t('widget.doneItems', { count: todoItems.length - todoOpen }) }}</span></div>
          <template v-if="isSummary || !showAllTodos"><p v-if="nextTodoItem" class="break-words text-xs text-zinc-700 dark:text-zinc-200">{{ t('widget.nextItem', { text: nextTodoItem.text }) }}</p><p v-else class="text-xs text-zinc-500">{{ todoItems.length ? t('widget.allDone') : t('widget.noItems') }}</p></template>
          <ul v-else class="my-1.5 space-y-1"><li v-for="item in todoItems" :key="item.id" class="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[#f7f7f5] dark:hover:bg-[#27282e]"><button type="button" class="flex min-w-0 items-center gap-2 text-left" @click="toggleTodoItem(item.id)"><span class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border" :class="item.done ? 'border-[#02A3FE] bg-[#02A3FE] text-white' : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-[#1b1c20]'"><Check v-if="item.done" class="h-2.5 w-2.5" /></span><span class="break-words text-xs" :class="item.done ? 'text-zinc-400 line-through' : 'text-zinc-800 dark:text-zinc-200'">{{ item.text }}</span></button></li></ul>
        </template>

        <template v-else-if="card.type === 'exams'">
          <template v-if="isSummary || !showAllExams"><div v-if="nextExam"><p class="break-words text-[10px] font-medium text-[#02A3FE]">{{ new Date(nextExam.date).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric' }) }}</p><p class="mt-0.5 break-words text-xs font-semibold">{{ nextExam.title }}</p><p v-if="nextExam.location && !isSummary" class="mt-1 break-words text-[11px] text-zinc-500">{{ nextExam.location }}</p></div><p v-else class="text-xs text-zinc-500">{{ t('widget.noItems') }}</p><p v-if="!isSummary" class="text-[10px] text-zinc-400">{{ examEntries.length }}</p></template>
          <ul v-else class="my-1.5 space-y-1"><li v-for="entry in examEntries" :key="entry.id" class="rounded-lg bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]"><p class="break-words text-[10px] font-medium text-[#02A3FE]">{{ new Date(entry.date).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric' }) }}</p><p class="break-words text-xs font-semibold">{{ entry.title }}</p><p v-if="entry.location" class="break-words text-[10px] text-zinc-500">{{ entry.location }}</p></li></ul>
        </template>

        <template v-else-if="card.type === 'note'">
          <p v-if="noteExcerpt" class="whitespace-pre-line break-words text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">{{ noteExcerpt }}</p>
          <p v-else class="text-xs text-zinc-500">{{ t('widget.words', { count: noteWords }) }}</p>
          <p v-if="!showFullNote && noteExcerpt" class="text-[10px] text-zinc-400">{{ t('widget.excerpt') }} · {{ t('widget.words', { count: noteWords }) }}</p>
        </template>

        <template v-else-if="card.type === 'link_material'">
          <a :href="card.content.url" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 break-all text-xs font-medium text-[#02A3FE] hover:underline"><ExternalLink class="h-3 w-3 shrink-0" /><span>{{ card.content.url }}</span></a>
          <p v-if="linkExcerpt" class="whitespace-pre-line break-words text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">{{ linkExcerpt }}</p>
          <p v-else class="text-xs text-zinc-500">{{ t('widget.linkSaved') }}</p>
          <button v-if="!isSummary" type="button" class="self-start text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white" @click="emit('follow-link', { url: card.content.url, title: card.title })">{{ card.content.monitoringRequested ? t('widget.following') : t('widget.follow') }}</button>
        </template>

        <template v-else-if="card.type === 'image_material'">
          <img :src="card.content.imageDataUrl" :alt="card.title" class="max-h-28 w-full rounded-xl object-cover" />
          <p v-if="card.content.summary" class="whitespace-pre-line break-words text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">{{ card.content.summary.length <= contentCapacity ? card.content.summary : getCompleteExcerpt(card.content.summary, contentCapacity) || t('widget.imageMeta', { count: countWords(card.content.summary) }) }}</p>
          <p v-else class="text-xs text-zinc-500">{{ t('widget.imageMeta', { count: 0 }) }}</p>
        </template>

        <template v-else-if="card.type === 'document_material'">
          <p class="break-words text-xs font-semibold text-zinc-800 dark:text-zinc-200">{{ card.content.fileName }}</p>
          <p v-if="documentExcerpt" class="whitespace-pre-line break-words text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">{{ documentExcerpt }}</p>
          <p v-else class="text-xs text-zinc-500">{{ t('widget.documentMeta', { count: documentWords }) }}</p>
          <p v-if="!showFullDocument && documentExcerpt" class="text-[10px] text-zinc-400">{{ t('widget.excerpt') }} · {{ t('widget.words', { count: documentWords }) }}</p>
        </template>

        <template v-else><RollingCubes v-if="card.type === 'decorative' && card.content.preset === 'rolling-cubes'" /><p v-else class="break-words text-xs text-zinc-500">{{ genericText }}</p></template>
      </div>
    </div>

    <button v-if="isEditing" type="button" data-testid="card-edit-delete" :aria-label="t('widget.deleteWidget', { title: card.title })" class="absolute -top-2 -left-2 z-30 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-200/95 text-zinc-800 shadow-md transition-transform hover:scale-110 hover:bg-red-500 hover:text-white dark:bg-zinc-700 dark:text-zinc-100" @click.stop="emit('delete-widget', card.id)"><Minus class="h-3.5 w-3.5 stroke-[2.5]" /></button>
    <button v-if="isEditing" type="button" data-resize-handle data-testid="card-resize-handle" :aria-label="t('widget.resizeWidget')" class="absolute right-0 bottom-0 z-30 flex h-10 w-10 cursor-nwse-resize items-end justify-end p-0.5 transition-transform hover:scale-110" :class="isSelected || isResizing ? 'text-[#02A3FE]' : 'text-zinc-500 hover:text-[#02A3FE] dark:text-zinc-400'" @click.stop @pointerdown="handleResizePointerDown" @mousedown="handleResizePointerDown"><svg viewBox="0 0 36 36" class="h-7 w-7 fill-none stroke-current drop-shadow-sm" stroke-width="4.2" stroke-linecap="round"><path d="M 31 14 A 17 17 0 0 1 14 31" /></svg></button>
  </article>
</template>
