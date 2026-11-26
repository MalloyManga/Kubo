<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Calendar, Check, Clock, ExternalLink, GripHorizontal, Image as ImageIcon, Minus, Plus, Sparkles, Target, X } from 'lucide-vue-next'
import {
  createId,
  getScheduleWidgetView,
  parseMinutes,
  resolveCurrentAndNextCourse,
  resolveWidgetPreset,
  weekdayLabel,
  type ScheduleEntry,
  type Widget,
  type WidgetLayout
} from '../../core/kubo-canvas'
import { locale, t } from '../../core/i18n'
import { resolveWaveBorderMode, type WaveBorderMode } from '../../core/kubo-wave'
import KuboWaveBorder from './KuboWaveBorder.vue'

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
const isCompactRow = computed(() => presetId.value === 'xs' || presetId.value === 'strip')
const isTallOrLarge = computed(() => presetId.value === 'tall' || presetId.value === 'lg')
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

const timeText = computed(() => now.value.toLocaleTimeString(locale.value === 'zh' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: false }))
const dateText = computed(() => now.value.toLocaleDateString(locale.value === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric', weekday: 'short' }))
const scheduleEntries = computed<ScheduleEntry[]>(() => card.value.type === 'timetable' ? card.value.content.entries : [])
const goalItems = computed(() => card.value.type === 'learning_goals' ? card.value.content.items : [])
const courseState = computed(() => {
  const resolution = resolveCurrentAndNextCourse(props.allWidgets, now.value)
  return { ...resolution, status: resolution.current ? 'in-class' : resolution.next ? 'upcoming' : 'free' }
})
const scheduleView = computed(() => {
  const view = getScheduleWidgetView(scheduleEntries.value, presetId.value, now.value)
  const today = now.value.getDay() === 0 ? 7 : now.value.getDay()
  return { ...view, todayEntries: scheduleEntries.value.filter((entry) => entry.dayOfWeek === today) }
})
const clockProgressPct = computed(() => {
  const cur = courseState.value.current
  if (!cur) return 0
  const start = parseMinutes(cur.startTime)
  const end = parseMinutes(cur.endTime)
  if (start === null || end === null || end <= start) return 0
  const nowMin = now.value.getHours() * 60 + now.value.getMinutes()
  return Math.max(0, Math.min(100, Math.round(((nowMin - start) / (end - start)) * 100)))
})
const upcomingSchedulePreview = computed(() => getScheduleWidgetView(
  props.allWidgets.filter((widget) => widget.type === 'timetable').flatMap((widget) => widget.type === 'timetable' ? widget.content.entries : []),
  'sm',
  now.value
).visibleEntries.slice(0, 2))

const showScheduleForm = ref(false)
const newClassDay = ref(1)
const newClassStart = ref('10:00')
const newClassEnd = ref('11:30')
const newClassTitle = ref('')
const newClassLocation = ref('')
const newGoalItem = ref('')
const editingTitle = ref(false)
const titleDraft = ref('')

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
function removeScheduleEntry(entryId: string) {
  if (card.value.type !== 'timetable') return
  updateWidget({ ...card.value, content: { entries: card.value.content.entries.filter((entry) => entry.id !== entryId) } })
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
const materialContent = computed(() => {
  if (card.value.type === 'note') return { kind: 'note', summary: card.value.content.text }
  if (card.value.type === 'link_material') return { kind: 'link', url: card.value.content.url, summary: card.value.content.summary, monitoringRequested: card.value.content.monitoringRequested }
  if (card.value.type === 'image_material') return { kind: 'image', imageDataUrl: card.value.content.imageDataUrl, summary: card.value.content.summary }
  if (card.value.type === 'document_material') return { kind: 'note', summary: card.value.content.summary || card.value.content.text }
  return null
})
function updateNoteSummary(value: string) {
  if (card.value.type === 'note') updateWidget({ ...card.value, content: { text: value } })
  else if (card.value.type === 'link_material') updateWidget({ ...card.value, content: { ...card.value.content, summary: value } })
  else if (card.value.type === 'image_material') updateWidget({ ...card.value, content: { ...card.value.content, summary: value } })
  else if (card.value.type === 'document_material') updateWidget({ ...card.value, content: { ...card.value.content, summary: value } })
}
const goalProgress = computed(() => {
  const items = goalItems.value
  const done = items.filter((item) => item.done).length
  return { done, total: items.length, pct: items.length ? Math.round(done / items.length * 100) : 0 }
})
const nextGoalItem = computed(() => goalItems.value.find((item) => !item.done) ?? goalItems.value[0] ?? null)
const visibleGoalItems = computed(() => isCompactRow.value ? goalItems.value.slice(0, 1) : presetId.value === 'sm' ? goalItems.value.slice(0, 2) : presetId.value === 'md' ? goalItems.value.slice(0, 4) : goalItems.value.slice(0, 6))
const isMaterial = computed(() => ['note', 'link_material', 'image_material', 'document_material'].includes(card.value.type))
const typeMeta = computed(() => {
  switch (card.value.type) {
    case 'timetable': return { label: t('widget.timetable'), icon: Calendar }
    case 'time': return { label: t('widget.time'), icon: Clock }
    case 'learning_goals': return { label: t('widget.learning_goals'), icon: Target }
    case 'todo': return { label: t('widget.todo'), icon: Check }
    case 'exams': return { label: t('widget.exams'), icon: Calendar }
    case 'note': return { label: t('widget.note'), icon: FileTextIcon }
    case 'link_material': return { label: t('widget.link_material'), icon: ExternalLink }
    case 'image_material': return { label: t('widget.image_material'), icon: ImageIcon }
    case 'document_material': return { label: t('widget.document_material'), icon: FileTextIcon }
    default: return { label: t('widget.decorative'), icon: Sparkles }
  }
})
const FileTextIcon = Sparkles
const genericText = computed(() => {
  if (card.value.type === 'todo') return card.value.content.items.map((item) => `${item.done ? '✓' : '□'} ${item.text}`).join('\n')
  if (card.value.type === 'exams') return card.value.content.entries.map((entry) => `${entry.title} · ${entry.date}`).join('\n')
  if (card.value.type === 'decorative') return card.value.content.preset
  return t('widget.empty')
})
const cardInlineStyle = computed(() => {
  const position = card.value[props.layout]
  return {
    gridColumn: `${position.colStart} / span ${effectiveCols.value}`,
    gridRow: `${position.rowStart} / span ${effectiveRows.value}`,
    transform: props.isDragging ? `translate3d(${props.dragDeltaX}px, ${props.dragDeltaY}px, 0) scale(1.02)` : undefined
  }
})
let pointerDownAt = { x: 0, y: 0 }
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
    class="group relative flex flex-col rounded-[20px] text-zinc-900 select-none dark:text-zinc-100"
    :class="[
      isDragging
        ? 'z-50 transition-none'
        : isResizing
          ? 'z-40 transition-none'
          : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
      !isDragging && !isResizing && isActiveSearchMatch
        ? 'z-25'
        : !isDragging && !isResizing && isSearchMatch
          ? 'z-15'
          : !isDragging && !isResizing && isEditing && isSelected
            ? 'z-20'
            : ''
    ]"
    :style="cardInlineStyle"
    @pointerdown="handleCardPointerDown"
    @click="handleCardClick"
  >
    <!-- Seamless Ocean Wave SVG Border (Searching = Blue #398bff, Editing = Gray #9299a3, Idle = Unmounted) -->
    <KuboWaveBorder v-if="waveMode !== 'idle'" :mode="waveMode" :corner-radius="20" />

    <!-- Opaque Rounded Card Surface Layer (sits above Wave Border inner edge, masks Wave inner band cleanly) -->
    <div
      class="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] bg-white transition-shadow duration-200 dark:bg-[#1b1c20]"
      :class="[
        isDragging
          ? 'shadow-[0_24px_52px_rgba(24,24,27,0.22)] dark:shadow-[0_24px_52px_rgba(0,0,0,0.65)]'
          : isResizing
            ? 'shadow-[0_22px_48px_rgba(24,24,27,0.18)] dark:shadow-[0_22px_48px_rgba(0,0,0,0.6)]'
            : isEditing && isSelected
              ? 'ring-2 ring-[#02A3FE] shadow-[0_12px_32px_rgba(2,163,254,0.14)]'
              : 'shadow-[0_2px_12px_rgba(24,24,27,0.06)] hover:shadow-[0_10px_28px_rgba(24,24,27,0.10)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.32)] dark:hover:shadow-[0_12px_28px_rgba(0,0,0,0.48)]'
      ]"
    >
      <!-- Full-Card Frosted Surface Veil (Covers Title/Header + Body smoothly during Resize & Preset Morph) -->
      <Transition
        enter-active-class="transition-opacity duration-100 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition-opacity duration-240 ease-out"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          v-if="showFrostCurtain"
          data-testid="card-frost-veil"
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 z-25 rounded-[20px] bg-white/80 backdrop-blur-md dark:bg-[#1b1c20]/80"
        ></div>
      </Transition>

      <!-- Header / Drag Handle -->
      <header
        data-card-header
        class="flex shrink-0 items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
        :class="[
          isCompactRow ? 'px-3.5 pt-2.5 pb-1' : 'px-4 pt-3.5 pb-2',
          isEditing ? 'pointer-events-none' : ''
        ]"
      >
        <div class="flex min-w-0 items-center gap-1.5">
          <span
            v-if="false"
            class="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md bg-[#02A3FE] text-white"
            aria-hidden="true"
          >
            <span class="h-1.5 w-1.5 rounded-[2px] bg-white"></span>
          </span>
          <component
            :is="typeMeta.icon"
            v-else
            class="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500"
            aria-hidden="true"
          />

          <input
            v-if="editingTitle && !isEditing"
            v-model="titleDraft"
            type="text"
            class="min-h-6 w-full rounded-md bg-[#f7f7f5] px-2 py-0.5 text-xs font-semibold text-zinc-900 focus:outline-none dark:bg-[#27282e] dark:text-zinc-100"
            @blur="commitTitle"
            @keydown.enter="commitTitle"
          />
          <button
            v-else
            type="button"
            class="min-w-0 truncate text-left text-xs font-semibold text-zinc-800 hover:text-zinc-950 dark:text-zinc-200 dark:hover:text-white"
            :title="isEditing ? t('common.edit') : t('common.edit')"
            @click="startEditTitle"
          >
            {{ card.title }}
          </button>
        </div>

        <span v-if="card.type === 'timetable' && !isCompactRow" class="shrink-0 text-[10px] font-medium text-zinc-400 dark:text-zinc-500">
          {{ scheduleView.modeLabel }}
        </span>
        <GripHorizontal v-else class="h-3.5 w-3.5 shrink-0 text-zinc-300 group-hover:text-zinc-400 dark:text-zinc-600 dark:group-hover:text-zinc-400" aria-hidden="true" />
      </header>

      <!-- Apple-Widget Adaptive Card Body (Distinguished Density Per Preset) -->
      <div
        class="relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-b-[20px]"
        :class="[
          isCompactRow ? 'px-3.5 pb-3 pt-0.5 text-xs' : 'px-4 pb-3.5 pt-1 text-sm',
          isEditing ? 'pointer-events-none' : ''
        ]"
      >

      <!-- 1. Schedule (Apple Calendar Widget Density Rules) -->
      <template v-if="card.type === 'timetable'">
        <!-- xs (2×1): ONLY current or single next course -->
        <template v-if="presetId === 'xs'">
          <div v-if="scheduleView.visibleEntries[0]" class="rounded-xl bg-[#f7f7f5] px-2.5 py-2 dark:bg-[#27282e]">
            <p class="truncate text-[10px] font-medium text-[#02A3FE]">
              {{ scheduleView.currentEntry ? t('widget.inProgress') : t('widget.next') }} · {{ weekdayLabel(scheduleView.visibleEntries[0].dayOfWeek) }} {{ scheduleView.visibleEntries[0].startTime }}
            </p>
            <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {{ scheduleView.visibleEntries[0].title }}
            </p>
          </div>
          <p v-else class="text-xs text-zinc-400">{{ t('widget.noClasses') }}</p>
          <p class="text-[10px] text-zinc-400 dark:text-zinc-500">
            {{ scheduleView.totalCount > 0 ? t('widget.totalClasses', { count: scheduleView.totalCount }) : t('widget.editToAdd') }}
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
                {{ idx === 0 && scheduleView.currentEntry ? t('widget.inProgress') : weekdayLabel(entry.dayOfWeek) }} · {{ entry.startTime }}
              </p>
              <p class="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ entry.title }}</p>
            </div>
          </div>
          <p v-else class="text-xs text-zinc-400">{{ t('widget.noClasses') }}</p>
          <p v-if="scheduleView.overflowCount > 0" class="text-[10px] text-zinc-400 dark:text-zinc-500">
            {{ t('widget.moreClasses', { count: scheduleView.overflowCount }) }}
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
          <p v-else class="py-2 text-xs text-zinc-400">{{ t('widget.noClassesToday') }}</p>
          <div class="flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
            <span>{{ scheduleView.todayEntries.length > 0 ? t('widget.todayCount', { count: scheduleView.todayEntries.length }) : t('widget.upcomingSchedule') }}</span>
            <span v-if="scheduleView.overflowCount > 0">+{{ scheduleView.overflowCount }}</span>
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
              :class="layout === 'compact' ? 'py-1.5' : 'py-2'"
            >
              <div class="flex items-center justify-between gap-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                <span class="font-medium text-zinc-700 dark:text-zinc-300">{{ weekdayLabel(entry.dayOfWeek) }}</span>
                <span class="font-mono-tabular">{{ entry.startTime }}</span>
              </div>
              <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ entry.title }}</p>
              <p v-if="entry.location && layout === 'wide'" class="truncate text-[10px] text-zinc-400 dark:text-zinc-500">{{ entry.location }}</p>
            </div>
          </div>
          <p v-else class="py-2 text-xs text-zinc-400">{{ t('widget.noSchedule') }}</p>
          <div class="flex shrink-0 items-center justify-between pt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
            <span>{{ t('widget.totalClasses', { count: scheduleView.totalCount }) }}</span>
            <span v-if="scheduleView.overflowCount > 0">{{ t('widget.remainingInFull', { count: scheduleView.overflowCount }) }}</span>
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
              v-for="entry in (layout === 'compact' && presetId === 'tall' ? scheduleView.visibleEntries.slice(0, 4) : scheduleView.visibleEntries)"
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
              <button
                type="button"
                :aria-label="t('widget.removeClass', { title: entry.title })"
                class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 sm:h-6 sm:w-6 sm:opacity-0 sm:group-hover/row:opacity-100 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                @click="removeScheduleEntry(entry.id)"
              >
                <X class="h-3 w-3" />
              </button>
            </div>
          </div>
          <p v-else class="py-2 text-xs text-zinc-400">{{ t('widget.addFirstClass') }}</p>

          <form v-if="showScheduleForm" class="mt-2 space-y-1.5 rounded-xl bg-[#f7f7f5] p-2.5 dark:bg-[#27282e]" @submit.prevent="addScheduleEntry">
            <div class="grid grid-cols-3 gap-1.5">
              <select v-model.number="newClassDay" class="rounded-lg bg-white px-1.5 py-1 text-[11px] text-zinc-800 dark:bg-[#1b1c20] dark:text-zinc-200">
                <option :value="1">{{ t('weekday.mon') }}</option>
                <option :value="2">{{ t('weekday.tue') }}</option>
                <option :value="3">{{ t('weekday.wed') }}</option>
                <option :value="4">{{ t('weekday.thu') }}</option>
                <option :value="5">{{ t('weekday.fri') }}</option>
                <option :value="6">{{ t('weekday.sat') }}</option>
                <option :value="7">{{ t('weekday.sun') }}</option>
              </select>
              <input v-model="newClassStart" type="time" class="rounded-lg bg-white px-1.5 py-1 text-[11px] font-mono-tabular text-zinc-900 dark:bg-[#1b1c20] dark:text-zinc-100" />
              <input v-model="newClassEnd" type="time" class="rounded-lg bg-white px-1.5 py-1 text-[11px] font-mono-tabular text-zinc-900 dark:bg-[#1b1c20] dark:text-zinc-100" />
            </div>
            <input
              v-model="newClassTitle"
              type="text"
              :placeholder="t('widget.classTitle')"
              class="w-full rounded-lg bg-white px-2.5 py-1 text-xs text-zinc-900 dark:bg-[#1b1c20] dark:text-zinc-100"
              required
            />
            <div class="flex justify-end gap-1.5">
              <button type="button" class="rounded-lg px-2 py-1 text-[11px] text-zinc-500" @click="showScheduleForm = false">{{ t('common.cancel') }}</button>
              <button type="submit" class="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white dark:bg-[#02A3FE]">{{ t('common.add') }}</button>
            </div>
          </form>

          <div class="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
            <button
              v-if="!showScheduleForm"
              type="button"
              class="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 font-medium text-zinc-500 hover:bg-[#f7f7f5] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-[#27282e] dark:hover:text-white"
              @click="showScheduleForm = true"
            >
              <Plus class="h-3 w-3" /> {{ t('widget.addClass') }}
            </button>
            <span v-if="scheduleView.overflowCount > 0">
              +{{ scheduleView.overflowCount }} {{ t('widget.more') }}
            </span>
          </div>
        </template>
      </template>

      <!-- 2. Clock & Current Course -->
      <template v-else-if="card.type === 'time'">
        <template v-if="isCompactRow">
          <div class="flex items-center justify-between gap-2.5">
            <div>
              <span class="font-mono-tabular text-xl font-bold tracking-tight text-zinc-950 dark:text-white">{{ timeText }}</span>
              <p v-if="presetId === 'strip'" class="text-[10px] text-zinc-400">{{ dateText }}</p>
            </div>
            <div class="min-w-0 flex-1 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 text-right dark:bg-[#27282e]">
              <p class="truncate text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                {{ courseState.current?.title || courseState.next?.title || t('widget.freeRhythm') }}
              </p>
              <p class="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                {{ courseState.current ? t('widget.classEnds', { time: courseState.current.endTime }) : courseState.next ? t('widget.nextStarts', { time: courseState.next.startTime }) : dateText }}
              </p>
            </div>
          </div>
        </template>

        <template v-else>
          <div>
            <div class="flex items-baseline justify-between gap-1.5">
              <span
                class="font-mono-tabular font-bold tracking-tight text-zinc-950 dark:text-white"
                :class="presetId === 'sm' ? 'text-2xl' : 'text-3xl'"
              >
                {{ timeText }}
              </span>
              <span class="truncate text-[10px] text-zinc-500 dark:text-zinc-400">{{ dateText }}</span>
            </div>
            <p class="mt-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {{ courseState.status === 'in-class' ? t('widget.focusNow') : courseState.status === 'upcoming' ? t('widget.startingSoon') : t('widget.selfStudy') }}
            </p>
          </div>

          <div class="space-y-1.5">
            <div class="rounded-xl bg-[#f7f7f5] dark:bg-[#27282e]" :class="presetId === 'sm' ? 'p-2' : 'p-2.5'">
              <template v-if="courseState.status === 'in-class' && courseState.current">
                <p class="truncate text-[10px] font-medium text-[#02A3FE]">{{ t('widget.inClassNow') }} · {{ courseState.current.endTime }}</p>
                <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ courseState.current.title }}</p>
                <div v-if="isTallOrLarge" class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                  <div class="h-full rounded-full bg-[#02A3FE]" :style="{ width: `${clockProgressPct}%` }"></div>
                </div>
                <p v-if="courseState.current.location && presetId !== 'sm'" class="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {{ courseState.current.location }}
                </p>
              </template>
              <template v-else-if="courseState.status === 'upcoming' && courseState.next">
                <p class="truncate text-[10px] font-medium text-zinc-500 dark:text-zinc-400">{{ t('widget.nextStarts', { time: courseState.next.startTime }) }}</p>
                <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ courseState.next.title }}</p>
                <p v-if="courseState.next.location && presetId !== 'sm'" class="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {{ courseState.next.location }}
                </p>
              </template>
              <template v-else-if="courseState.status === 'free'">
                <p class="text-xs font-medium text-zinc-700 dark:text-zinc-200">{{ t('widget.classFinished') }}</p>
                <p class="mt-0.5 truncate text-[10px] text-zinc-400">{{ t('widget.reviewTime') }}</p>
              </template>
              <template v-else>
                <p class="text-xs font-medium text-zinc-700 dark:text-zinc-200">{{ t('widget.freeRhythm') }}</p>
                <p class="mt-0.5 truncate text-[10px] text-zinc-400">{{ t('widget.linkTimetable') }}</p>
              </template>
            </div>

            <div
              v-if="isTallOrLarge && upcomingSchedulePreview.length > 0"
              class="space-y-1 pt-0.5"
            >
              <p class="text-[10px] font-medium text-zinc-400 dark:text-zinc-500">{{ t('widget.laterSchedule') }}</p>
              <div
                v-for="item in upcomingSchedulePreview"
                :key="item.id"
                class="flex items-center justify-between gap-2 rounded-lg bg-[#f7f7f5]/80 px-2.5 py-1 text-[11px] dark:bg-[#27282e]/70"
              >
                <span class="truncate font-medium text-zinc-700 dark:text-zinc-200">{{ item.title }}</span>
                <span class="shrink-0 font-mono-tabular text-[10px] text-zinc-400">{{ weekdayLabel(item.dayOfWeek) }} {{ item.startTime }}</span>
              </div>
            </div>
          </div>
        </template>
      </template>

      <!-- 3. Learning Goal -->
      <template v-else-if="card.type === 'learning_goals'">
        <div>
          <div class="mb-1 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>{{ t('widget.progress', { pct: goalProgress.pct }) }}</span>
            <span class="font-mono-tabular font-semibold">{{ goalProgress.done }}/{{ goalProgress.total }}</span>
          </div>
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              class="h-full rounded-full bg-[#02A3FE] transition-all duration-300"
              :style="{ width: `${goalProgress.pct}%` }"
            ></div>
          </div>
        </div>

        <template v-if="presetId === 'xs'">
          <p class="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            {{ nextGoalItem ? t('widget.nextStep', { text: nextGoalItem.text }) : t('widget.allDone') }}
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
                type="button"
                :aria-label="t('widget.deleteItem')"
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
              :placeholder="t('widget.newStep')"
              class="min-w-0 flex-1 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:bg-[#27282e] dark:text-zinc-100"
            />
            <button
              type="submit"
              :disabled="!newGoalItem.trim()"
              class="rounded-xl bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-35 dark:bg-[#02A3FE]"
            >
              添加
            </button>
          </form>
        </template>
      </template>

      <!-- 4. Material Card -->
      <template v-else-if="isMaterial">
        <template v-if="isCompactRow">
          <div class="flex items-center justify-between gap-2">
            <p class="min-w-0 flex-1 truncate text-xs text-zinc-600 dark:text-zinc-300">
              {{ materialContent?.summary || materialContent?.url || t('widget.emptyNote') }}
            </p>
            <button
              type="button"
              class="shrink-0 rounded-lg bg-[#f7f7f5] px-2.5 py-1 text-[11px] font-medium text-[#02A3FE] dark:bg-[#27282e]"
              @click="emit('ask-kubo', t('widget.understandCard', { title: card.title, body: materialContent?.url || materialContent?.summary || '' }))"
            >
              理解
            </button>
          </div>
        </template>

        <template v-else-if="presetId === 'sm'">
          <div class="min-h-0 flex-1 space-y-2 overflow-hidden">
            <img
              v-if="materialContent?.imageDataUrl"
              :src="materialContent.imageDataUrl"
              :alt="card.title"
              class="h-20 w-full rounded-xl object-cover"
            />
            <div v-else-if="materialContent?.url" class="flex items-center gap-1.5 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]">
              <ExternalLink class="h-3 w-3 shrink-0 text-[#02A3FE]" />
              <span class="truncate text-xs font-medium text-[#02A3FE]">{{ materialContent.url }}</span>
            </div>
            <p class="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              {{ materialContent?.summary || t('widget.noteHint') }}
            </p>
          </div>
          <div class="flex items-center justify-between text-[11px]">
            <button
              type="button"
              class="font-medium text-zinc-600 hover:text-[#02A3FE] dark:text-zinc-300"
              @click="emit('ask-kubo', t('widget.understandCard', { title: card.title, body: materialContent?.url || materialContent?.summary || '' }))"
            >
              让 Kubor 理解
            </button>
          </div>
        </template>

        <template v-else>
          <div class="min-h-0 flex-1 space-y-2 overflow-hidden">
            <div v-if="materialContent?.imageDataUrl && isTallOrLarge" class="overflow-hidden rounded-xl bg-zinc-50 dark:bg-[#27282e]">
              <img :src="materialContent.imageDataUrl" :alt="card.title" class="h-32 w-full object-cover" />
            </div>

            <div v-if="materialContent?.url" class="flex items-center gap-1.5 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]">
              <a
                :href="materialContent.url"
                target="_blank"
                rel="noopener noreferrer"
                class="flex min-w-0 items-center gap-1.5 text-xs font-medium text-[#02A3FE] hover:underline"
              >
                <ExternalLink class="h-3 w-3 shrink-0" />
                <span class="truncate">{{ materialContent.url }}</span>
              </a>
            </div>

            <textarea
              :value="materialContent?.summary ?? ''"
              :rows="isTallOrLarge ? 5 : 3"
              :placeholder="t('widget.notePlaceholder')"
              class="w-full resize-none rounded-xl bg-[#f7f7f5] p-2.5 text-xs leading-relaxed text-zinc-700 placeholder:text-zinc-400 focus:outline-none dark:bg-[#27282e] dark:text-zinc-200 dark:placeholder:text-zinc-500"
              @input="updateNoteSummary(($event.target as HTMLTextAreaElement).value)"
            ></textarea>
          </div>

          <div class="mt-2 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              class="font-medium text-zinc-600 hover:text-[#02A3FE] dark:text-zinc-300"
              @click="emit('ask-kubo', t('widget.understandCard', { title: card.title, body: materialContent?.url || materialContent?.summary || '' }))"
            >
              让 Kubor 理解
            </button>
            <button
              v-if="materialContent?.kind === 'link' && materialContent?.url"
              type="button"
              class="font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              @click="emit('follow-link', { url: materialContent.url!, title: card.title })"
            >
              {{ materialContent.monitoringRequested ? 'Following' : 'Follow link' }}
            </button>
          </div>
        </template>
      </template>

      <!-- 5. Agent Update Card -->
      <template v-else>
        <p
          class="whitespace-pre-line text-xs leading-relaxed text-zinc-700 dark:text-zinc-300"
          :class="isCompactRow ? 'line-clamp-2' : isTallOrLarge ? 'line-clamp-8' : 'line-clamp-4'"
        >
          {{ genericText }}
        </p>

      </template>
      </div>
    </div>

    <!-- Bonjour / macOS Control Center Top-Left Minus Delete Button -->
    <button
      v-if="isEditing"
      type="button"
      data-testid="card-edit-delete"
      :aria-label="t('widget.deleteWidget', { title: card.title })"
      class="absolute -top-2 -left-2 z-30 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-200/95 text-zinc-800 shadow-[0_3px_10px_rgba(24,24,27,0.16)] transition-transform hover:scale-110 hover:bg-red-500 hover:text-white dark:bg-zinc-700 dark:text-zinc-100"
      @click.stop="emit('delete-widget', card.id)"
    >
      <Minus class="h-3.5 w-3.5 stroke-[2.5]" />
    </button>

    <!-- Larger Concentric Bottom-Right Curved Resize Arc Handle -->
    <button
      v-if="isEditing"
      type="button"
      data-resize-handle
      data-testid="card-resize-handle"
      :aria-label="t('widget.resizeWidget')"
      class="absolute right-0 bottom-0 z-30 flex h-10 w-10 cursor-nwse-resize items-end justify-end p-0.5 transition-transform hover:scale-110"
      :class="isSelected || isResizing ? 'text-[#02A3FE]' : 'text-zinc-500 hover:text-[#02A3FE] dark:text-zinc-400'"
      @click.stop
      @pointerdown="handleResizePointerDown"
      @mousedown="handleResizePointerDown"
    >
      <svg viewBox="0 0 36 36" class="h-7 w-7 fill-none stroke-current drop-shadow-[0_1px_3px_rgba(255,255,255,0.85)] dark:drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]" stroke-width="4.2" stroke-linecap="round">
        <path d="M 31 14 A 17 17 0 0 1 14 31" />
      </svg>
    </button>
  </article>
</template>
