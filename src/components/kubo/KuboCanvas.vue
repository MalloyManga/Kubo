<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Calendar, Camera, Clock, FileText, ImagePlus, Link2, Plus, SlidersHorizontal, Target, X } from 'lucide-vue-next'
import {
  appendWidgetToWorkspace,
  applyWidgetPreset,
  extractHostname,
  getLayoutColumns,
  getMatchingWidgetIds,
  KUBO_GRID_GAP,
  KUBO_GRID_ROW_HEIGHT,
  moveWidget,
  removeWidget,
  resizeWidget,
  snapWidgetSpan,
  updateWidget as updateWidgetInList,
  WIDGET_SIZE_PRESETS,
  type Widget,
  type WidgetLayout,
  type WidgetSizePreset,
  type WidgetType,
  type WorkspaceSettings
} from '../../core/kubo-canvas'
import { t } from '../../core/i18n'
import KuboCard from './KuboCard.vue'
import KuboCardEditorModal from './KuboCardEditorModal.vue'

const props = withDefaults(defineProps<{
  widgets: Widget[]
  settings: WorkspaceSettings
  layout: WidgetLayout
  canScreenCapture?: boolean
  isEditing?: boolean
  searchQuery?: string
  activeMatchId?: string | null
  showBottomAddButton?: boolean
}>(), {
  canScreenCapture: false,
  isEditing: false,
  searchQuery: '',
  activeMatchId: null,
  showBottomAddButton: true
})

const emit = defineEmits<{
  'update:widgets': [widgets: Widget[]]
  'update:settings': [settings: WorkspaceSettings]
  'update:isEditing': [value: boolean]
  'ask-kubo': [prompt: string]
  'follow-link': [payload: { url: string; title: string }]
  'trigger-capture': []
  'saved-feedback': [label?: string]
}>()

const viewportRef = ref<HTMLElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const showAddMenu = ref(false)
const showLinkInput = ref(false)
const linkUrlDraft = ref('')
const selectedWidgetId = ref<string | null>(null)
const editingWidgetId = ref<string | null>(null)
const dragging = ref<{ id: string; startX: number; startY: number; dx: number; dy: number; colStart: number; rowStart: number; cellWidth: number; cellHeight: number } | null>(null)
const resizing = ref<{
  id: string
  startX: number
  startY: number
  startCols: 2 | 4
  startRows: 1 | 2 | 4
  cols: 2 | 4
  rows: 1 | 2 | 4
  cellWidth: number
  cellHeight: number
} | null>(null)

const columns = computed(() => getLayoutColumns(props.layout))
const matchedIds = computed(() => new Set(getMatchingWidgetIds(props.widgets, props.searchQuery)))
const selectedWidget = computed(() => props.widgets.find((widget) => widget.id === selectedWidgetId.value) ?? null)
const editingWidget = computed(() => props.widgets.find((widget) => widget.id === editingWidgetId.value) ?? null)
const selectedPresetId = computed(() => {
  const preview = resizing.value?.id === selectedWidgetId.value ? resizing.value : null
  const cols = preview?.cols ?? selectedWidget.value?.cols
  const rows = preview?.rows ?? selectedWidget.value?.rows
  return cols && rows ? WIDGET_SIZE_PRESETS.find((preset) => preset.cols === cols && preset.rows === rows)?.id ?? 'sm' : 'sm'
})
const selectedPresetIndex = computed(() => Math.max(0, WIDGET_SIZE_PRESETS.findIndex((preset) => preset.id === selectedPresetId.value)))
const isBlank = computed(() => props.widgets.length === 0)
const gridRows = computed(() => Math.max(1, ...props.widgets.map((widget) => widget[props.layout].rowStart + widget.rows)))
const gridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${columns.value}, minmax(0, 1fr))`,
  gridAutoRows: `${KUBO_GRID_ROW_HEIGHT}px`,
  minHeight: `${Math.max(320, gridRows.value * (KUBO_GRID_ROW_HEIGHT + KUBO_GRID_GAP))}px`
}))
const resizeGhostStyle = computed(() => {
  if (!resizing.value) return {}
  const widget = props.widgets.find((item) => item.id === resizing.value?.id)
  if (!widget) return {}
  const position = widget[props.layout]
  return {
    gridColumn: `${position.colStart} / span ${resizing.value.cols}`,
    gridRow: `${position.rowStart} / span ${resizing.value.rows}`
  }
})

watch(() => props.isEditing, (editing) => {
  if (editing && !selectedWidgetId.value) selectedWidgetId.value = props.widgets[0]?.id ?? null
  if (!editing) { selectedWidgetId.value = null; editingWidgetId.value = null }
})
watch(() => props.widgets.length, () => {
  if (selectedWidgetId.value && !props.widgets.some((widget) => widget.id === selectedWidgetId.value)) selectedWidgetId.value = props.widgets[0]?.id ?? null
  if (editingWidgetId.value && !props.widgets.some((widget) => widget.id === editingWidgetId.value)) editingWidgetId.value = null
})

function addWidget(type: WidgetType, overrides: Record<string, unknown> = {}) {
  emit('update:widgets', appendWidgetToWorkspace(props.widgets, type, overrides))
  emit('saved-feedback', t('common.saved'))
  showAddMenu.value = false
}
function triggerLinkInput() { showLinkInput.value = true; showAddMenu.value = false }
function triggerImagePicker() { fileInputRef.value?.click(); showAddMenu.value = false }
defineExpose({ addCard: addWidget, addWidget, triggerLinkInput, triggerImagePicker })

function updateWidget(updated: Widget) {
  emit('update:widgets', updateWidgetInList(props.widgets, updated))
}
function deleteWidget(id: string) {
  emit('update:widgets', removeWidget(props.widgets, id))
  emit('saved-feedback', t('common.saved'))
}
function applyPreset(presetId: WidgetSizePreset['id']) {
  if (!selectedWidget.value) return
  const preset = WIDGET_SIZE_PRESETS.find((item) => item.id === presetId)
  if (!preset) return
  updateWidget(applyWidgetPreset(selectedWidget.value, presetId))
}
function startWithTimetable() {
  const timetable = appendWidgetToWorkspace(props.widgets, 'timetable', { cols: 2, rows: 4 })[0]
  const withTime = appendWidgetToWorkspace([timetable], 'time', { cols: 2, rows: 2 })
  emit('update:widgets', withTime)
  emit('update:settings', { ...props.settings, onboardingDismissed: true })
}
function addLinkMaterial() {
  const raw = linkUrlDraft.value.trim()
  if (!raw) return
  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  addWidget('link_material', { title: extractHostname(normalized), content: { url: normalized, summary: '' } })
  linkUrlDraft.value = ''
  showLinkInput.value = false
}
function handleImageFiles(files: FileList | null) {
  const file = files?.[0]
  if (!file || !file.type.startsWith('image/')) return
  const reader = new FileReader()
  reader.onload = () => {
    const dataUrl = typeof reader.result === 'string' ? reader.result : ''
    if (dataUrl) addWidget('image_material', { title: file.name.replace(/\.[^.]+$/, '') || t('widget.image_material'), content: { imageDataUrl: dataUrl, summary: '' } })
  }
  reader.readAsDataURL(file)
}
function startDrag(payload: { widgetId: string; event: PointerEvent }) {
  const widget = props.widgets.find((item) => item.id === payload.widgetId)
  const rect = viewportRef.value?.getBoundingClientRect()
  if (!widget || !rect) return
  selectedWidgetId.value = widget.id
  const cellWidth = (rect.width - KUBO_GRID_GAP * (columns.value - 1)) / columns.value
  dragging.value = {
    id: widget.id,
    startX: payload.event.clientX,
    startY: payload.event.clientY,
    dx: 0,
    dy: 0,
    colStart: widget[props.layout].colStart,
    rowStart: widget[props.layout].rowStart,
    cellWidth,
    cellHeight: KUBO_GRID_ROW_HEIGHT
  }
}
function startResize(payload: { widgetId: string; event: PointerEvent | MouseEvent }) {
  if (resizing.value) return
  const widget = props.widgets.find((item) => item.id === payload.widgetId)
  const rect = viewportRef.value?.getBoundingClientRect()
  if (!widget || !rect) return
  selectedWidgetId.value = widget.id
  resizing.value = {
    id: widget.id,
    startX: payload.event.clientX,
    startY: payload.event.clientY,
    startCols: widget.cols,
    startRows: widget.rows,
    cols: widget.cols,
    rows: widget.rows,
    cellWidth: (rect.width - KUBO_GRID_GAP * (columns.value - 1)) / columns.value,
    cellHeight: KUBO_GRID_ROW_HEIGHT
  }
}
function handlePointerMove(event: PointerEvent) {
  if (resizing.value) {
    const snapped = snapWidgetSpan({
      startCols: resizing.value.startCols,
      startRows: resizing.value.startRows,
      deltaX: event.clientX - resizing.value.startX,
      deltaY: event.clientY - resizing.value.startY,
      cellWidth: resizing.value.cellWidth,
      cellHeight: resizing.value.cellHeight,
      gap: KUBO_GRID_GAP,
      columns: columns.value
    })
    resizing.value.cols = snapped.cols
    resizing.value.rows = snapped.rows
    return
  }
  if (!dragging.value) return
  dragging.value.dx = event.clientX - dragging.value.startX
  dragging.value.dy = event.clientY - dragging.value.startY
}
function handlePointerUp() {
  if (resizing.value) {
    const snapshot = resizing.value
    resizing.value = null
    emit('update:widgets', props.widgets.map((item) => item.id === snapshot.id ? resizeWidget(item, snapshot.cols, snapshot.rows) : item))
    return
  }
  const drag = dragging.value
  dragging.value = null
  if (!drag) return
  const widget = props.widgets.find((item) => item.id === drag.id)
  if (!widget) return
  const colDelta = Math.round(drag.dx / (drag.cellWidth + KUBO_GRID_GAP))
  const rowDelta = Math.round(drag.dy / (drag.cellHeight + KUBO_GRID_GAP))
  if (!colDelta && !rowDelta) return
  emit('update:widgets', props.widgets.map((item) => item.id === drag.id ? moveWidget(item, props.layout, drag.colStart + colDelta, drag.rowStart + rowDelta) : item))
}
function handlePaste(event: ClipboardEvent) {
  const tag = document.activeElement?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  const image = Array.from(event.clipboardData?.items ?? []).find((item) => item.type.startsWith('image/'))?.getAsFile()
  if (image) {
    const transfer = new DataTransfer()
    transfer.items.add(image)
    handleImageFiles(transfer.files)
    return
  }
  const text = event.clipboardData?.getData('text/plain')?.trim()
  if (!text) return
  if (/^https?:\/\/\S+$/i.test(text)) addWidget('link_material', { title: extractHostname(text), content: { url: text, summary: '' } })
  else addWidget('note', { title: t('widget.note'), content: { text } })
}
function handleDrop(event: DragEvent) {
  event.preventDefault()
  if (event.dataTransfer?.files?.length) { handleImageFiles(event.dataTransfer.files); return }
  const text = event.dataTransfer?.getData('text/plain')?.trim()
  if (text && /^https?:\/\//i.test(text)) addWidget('link_material', { title: extractHostname(text), content: { url: text, summary: '' } })
}
function handleDocumentPointerDown(event: PointerEvent) {
  if (!showAddMenu.value && !showLinkInput.value) return
  const target = event.target as HTMLElement | null
  if (target && !target.closest('[data-testid="desktop-add-area"]')) { showAddMenu.value = false; showLinkInput.value = false }
}
onMounted(() => {
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', handlePointerUp)
  window.addEventListener('paste', handlePaste)
  document.addEventListener('pointerdown', handleDocumentPointerDown)
})
onBeforeUnmount(() => {
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('pointerup', handlePointerUp)
  window.removeEventListener('paste', handlePaste)
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
})
</script>

<template>
  <section
    ref="viewportRef"
    data-testid="kubo-canvas-viewport"
    :data-resizing="resizing ? 'true' : 'false'"
    :data-resize-cols="resizing?.cols"
    :data-resize-rows="resizing?.rows"
    :data-resize-cell-width="resizing?.cellWidth"
    :aria-label="t('canvas.label')"
    class="kubo-dot-grid relative min-h-dvh w-full overflow-x-hidden overflow-y-auto px-4 pt-24 pb-36 select-none sm:px-6"
    @dragover.prevent
    @drop="handleDrop"
  >
    <div class="mx-auto w-full" :class="layout === 'wide' ? 'max-w-[1500px]' : 'max-w-3xl sm:max-w-5xl'">
      <div class="grid gap-3" :style="gridStyle">
        <KuboCard
          v-for="widget in widgets"
          :key="widget.id"
          :widget="widget"
          :all-widgets="widgets"
          :layout="layout"
          :drag-delta-x="dragging?.id === widget.id ? dragging.dx : 0"
          :drag-delta-y="dragging?.id === widget.id ? dragging.dy : 0"
          :is-dragging="dragging?.id === widget.id"
          :is-resizing="resizing?.id === widget.id"
          :preview-cols="resizing?.id === widget.id ? resizing.cols : undefined"
          :preview-rows="resizing?.id === widget.id ? resizing.rows : undefined"
          :is-editing="isEditing"
          :is-selected="isEditing && selectedWidgetId === widget.id"
          :is-search-match="matchedIds.has(widget.id)"
          :is-active-search-match="activeMatchId === widget.id"
          @drag-start="startDrag"
          @resize-start="startResize"
          @select-widget="selectedWidgetId = $event"
          @edit-details="editingWidgetId = $event"
          @update-widget="updateWidget"
          @delete-widget="deleteWidget"
          @ask-kubo="emit('ask-kubo', $event)"
          @follow-link="emit('follow-link', $event)"
        />
        <div
          v-if="resizing"
          data-testid="widget-resize-ghost"
          aria-hidden="true"
          class="pointer-events-none z-30 rounded-[20px] border-2 border-dashed border-[#02A3FE] bg-[#02A3FE]/10"
          :style="resizeGhostStyle"
        ></div>
      </div>
    </div>

    <Transition enter-active-class="transition duration-200" enter-from-class="opacity-0 -translate-y-2" leave-active-class="transition duration-150" leave-to-class="opacity-0 -translate-y-2">
      <div v-if="isBlank && !settings.onboardingDismissed" class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4">
        <div class="kubo-glass pointer-events-auto w-full max-w-sm rounded-3xl p-6 text-center">
          <div class="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE]"><Calendar class="h-5 w-5" /></div>
          <h2 class="text-base font-semibold text-zinc-900 dark:text-zinc-100">{{ t('canvas.emptyTitle') }}</h2>
          <p class="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{{ t('canvas.emptyBody') }}</p>
          <div class="mt-5 flex items-center justify-center gap-2.5">
            <button type="button" data-testid="onboarding-create-timetable" class="min-h-[44px] rounded-2xl bg-zinc-900 px-4 text-xs font-semibold text-white dark:bg-[#02A3FE]" @click="startWithTimetable">{{ t('canvas.createTimetable') }}</button>
            <button type="button" data-testid="onboarding-skip" class="min-h-[44px] rounded-2xl bg-white/80 px-4 text-xs font-medium text-zinc-700 dark:bg-white/10 dark:text-zinc-200" @click="emit('update:settings', { ...settings, onboardingDismissed: true })">{{ t('canvas.skip') }}</button>
          </div>
        </div>
      </div>
    </Transition>

    <Teleport to="body">
      <div class="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center lg:top-5">
        <button v-if="isEditing" type="button" data-testid="finish-editing-button" class="pointer-events-auto rounded-full bg-[#02A3FE] px-4 py-1.5 text-xs font-semibold text-white" @click="emit('update:isEditing', false)">{{ t('canvas.done') }}</button>
      </div>
      <div v-if="isEditing && selectedWidget" class="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4">
        <div data-testid="widget-size-dock" class="kubo-glass kubo-glass-surface pointer-events-auto relative flex items-center rounded-[28px] p-2">
          <span class="pointer-events-none absolute top-2 left-2 h-11 w-11 rounded-2xl bg-[#02A3FE] transition-transform duration-300" :style="{ transform: `translateX(${selectedPresetIndex * 48}px)` }"></span>
          <button
            v-for="preset in WIDGET_SIZE_PRESETS"
            :key="preset.id"
            type="button"
            :data-testid="`size-preset-${preset.id}`"
            :aria-label="`${preset.cols} × ${preset.rows}`"
            class="relative z-10 mr-1 flex h-11 w-11 items-center justify-center rounded-2xl text-xs font-semibold last:mr-0"
            :class="selectedPresetId === preset.id ? 'text-white' : 'text-zinc-500'"
            @click="applyPreset(preset.id)"
          >{{ preset.label }}</button>
        </div>
      </div>
      <div v-if="showBottomAddButton || showLinkInput" data-testid="desktop-add-area" class="fixed bottom-6 left-6 z-30 h-11 w-11">
        <div v-if="showLinkInput" class="kubo-glass kubo-glass-surface absolute bottom-full left-0 mb-3 flex w-72 items-center gap-1.5 rounded-2xl p-2">
          <input v-model="linkUrlDraft" type="url" :placeholder="t('canvas.linkPlaceholder')" class="min-w-0 flex-1 rounded-xl bg-white/80 px-2.5 py-2 text-xs dark:bg-zinc-800/85" @keydown.enter="addLinkMaterial" />
          <button type="button" class="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-white dark:bg-[#02A3FE]" @click="addLinkMaterial">{{ t('canvas.place') }}</button>
          <button type="button" :aria-label="t('common.close')" @click="showLinkInput = false"><X class="h-3.5 w-3.5" /></button>
        </div>
        <div v-if="showBottomAddButton && showAddMenu" class="kubo-glass kubo-glass-surface absolute bottom-full left-0 mb-3 flex w-60 flex-col rounded-3xl p-1.5">
          <button v-for="type in (['timetable', 'time', 'learning_goals', 'todo', 'exams', 'note', 'link_material', 'image_material', 'document_material', 'decorative'] as WidgetType[])" :key="type" type="button" class="flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium hover:bg-white/75 dark:hover:bg-white/10" @click="type === 'link_material' ? triggerLinkInput() : type === 'image_material' ? triggerImagePicker() : addWidget(type)">
            <component :is="type === 'timetable' ? Calendar : type === 'time' ? Clock : type === 'learning_goals' ? Target : type === 'note' || type === 'document_material' ? FileText : type === 'link_material' ? Link2 : type === 'image_material' ? ImagePlus : Plus" class="h-4 w-4" />
            {{ t(`widget.${type}`) }}
          </button>
          <button v-if="canScreenCapture" type="button" class="flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium hover:bg-white/75" @click="emit('trigger-capture'); showAddMenu = false"><Camera class="h-4 w-4" />{{ t('canvas.capture') }}</button>
          <div class="my-1 border-t border-zinc-900/6 dark:border-white/10"></div>
          <button type="button" data-testid="toggle-edit-controls" class="flex min-h-[40px] w-full items-center justify-between rounded-2xl px-3 text-left text-xs font-medium" @click="emit('update:isEditing', !isEditing); showAddMenu = false"><span class="inline-flex items-center gap-2.5"><SlidersHorizontal class="h-4 w-4" />{{ isEditing ? t('canvas.exitAdjust') : t('canvas.adjust') }}</span></button>
        </div>
        <button v-if="showBottomAddButton" type="button" data-testid="canvas-add-button" :aria-label="t('canvas.add')" class="kubo-glass flex h-11 w-11 items-center justify-center rounded-full" @click="showAddMenu = !showAddMenu; showLinkInput = false"><Plus class="h-5 w-5" :class="showAddMenu ? 'rotate-45' : ''" /></button>
      </div>
    </Teleport>

    <KuboCardEditorModal :widget="editingWidget" @close="editingWidgetId = null" @save="updateWidget" />
    <input ref="fileInputRef" type="file" accept="image/*" class="hidden" @change="handleImageFiles(($event.target as HTMLInputElement).files)" />
  </section>
</template>
