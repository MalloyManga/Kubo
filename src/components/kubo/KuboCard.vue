<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Calendar, Clock, ExternalLink, GripHorizontal, Image as ImageIcon, Minus, Sparkles, Target } from 'lucide-vue-next'
import {
  getCardSizePreset,
  getScheduleWidgetView,
  parseMinutes,
  resolveCardSizePresetId,
  resolveCurrentAndNextCourse,
  type CanvasCard,
  type EffectiveCanvasLayout,
  type MobileGridSlot
} from '../../core/kubo-canvas'
import { resolveKuboCardBorderState, type WaveBorderMode } from '../../core/kubo-wave'
import KuboWaveBorder from './KuboWaveBorder.vue'
import KuboResizeArcIcon from './icons/KuboResizeArcIcon.vue'
import KuboGoalWidget from './KuboGoalWidget.vue'
import KuboMaterialWidget from './KuboMaterialWidget.vue'
import KuboScheduleWidget from './KuboScheduleWidget.vue'

const { t, locale } = useI18n()
const weekdayLabel = (dayOfWeek: number) => t(`weekday.${dayOfWeek}`)

const props = withDefaults(defineProps<{
  card: CanvasCard
  allCards: CanvasCard[]
  layout: EffectiveCanvasLayout
  gridSlot?: MobileGridSlot | null
  resizeWidth?: number | null
  resizeHeight?: number | null
  dragDeltaX?: number
  dragDeltaY?: number
  isDragging?: boolean
  isResizing?: boolean
  isNew?: boolean
  isDeleting?: boolean
  suppressTransition?: boolean
  isEditing?: boolean
  isSelected?: boolean
  isSearchMatch?: boolean
  isActiveSearchMatch?: boolean
  isAgentProcessing?: boolean
}>(), {
  gridSlot: null,
  resizeWidth: null,
  resizeHeight: null,
  dragDeltaX: 0,
  dragDeltaY: 0,
  isDragging: false,
  isResizing: false,
  isNew: false,
  isDeleting: false,
  suppressTransition: false,
  isEditing: false,
  isSelected: false,
  isSearchMatch: false,
  isActiveSearchMatch: false,
  isAgentProcessing: false
})

const emit = defineEmits<{
  'drag-start': [payload: { cardId: string; event: PointerEvent }]
  'grid-drag-start': [payload: { cardId: string; event: PointerEvent }]
  'resize-start': [payload: { cardId: string; event: PointerEvent }]
  'resize-menu': [cardId: string]
  'select-card': [cardId: string]
  'edit-details': [cardId: string]
  'update-card': [card: CanvasCard]
  'delete-card': [cardId: string]
  'ask-kubo': [prompt: string]
  'follow-link': [payload: { url: string; title: string }]
}>()

const now = ref(new Date())
let clockTimer: number | undefined

// Frosted blur veil when switching card preset sizes so layout changes glide behind frost
const isMorphFrosting = ref(false)
let frostTimer: number | undefined
let resizePressTimer: number | undefined
let resizePressStart = { x: 0, y: 0 }
let resizePressMoved = false
let resizeMenuTriggered = false

onMounted(() => {
  clockTimer = window.setInterval(() => {
    now.value = new Date()
  }, 15_000)
})

onBeforeUnmount(() => {
  if (clockTimer !== undefined) window.clearInterval(clockTimer)
  if (frostTimer !== undefined) window.clearTimeout(frostTimer)
  if (resizePressTimer !== undefined) window.clearTimeout(resizePressTimer)
})

const presetId = computed(() => resolveCardSizePresetId(props.card))
const preset = computed(() => getCardSizePreset(presetId.value))
const isCompactRow = computed(() => presetId.value === 'xs' || presetId.value === 'strip')
const isTallOrLarge = computed(() => presetId.value === 'tall' || presetId.value === 'lg')
const showFrostCurtain = computed(() => props.isResizing || isMorphFrosting.value)
const borderState = computed(() => resolveKuboCardBorderState({
  isAgentProcessing: props.isAgentProcessing,
  isSearchMatch: props.isSearchMatch,
  isActiveSearchMatch: props.isActiveSearchMatch
}))
const waveMode = computed<WaveBorderMode>(() => borderState.value === 'agent' ? 'agent' : 'idle')
const searchBorderClass = computed(() => {
  if (borderState.value === 'active-search') return 'ring-2 ring-[#398bff]'
  if (borderState.value === 'search') return 'ring-2 ring-[#9299a3]'
  return ''
})

watch(presetId, (next, prev) => {
  if (next === prev) return
  if (frostTimer !== undefined) window.clearTimeout(frostTimer)
  isMorphFrosting.value = true
  frostTimer = window.setTimeout(() => {
    isMorphFrosting.value = false
    frostTimer = undefined
  }, 280)
})

const timeText = computed(() => {
  const h = String(now.value.getHours()).padStart(2, '0')
  const m = String(now.value.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
})

const dateText = computed(() => (
  now.value.toLocaleDateString(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric', weekday: 'short' })
))

const courseState = computed(() => resolveCurrentAndNextCourse(props.allCards, now.value))

const scheduleView = computed(() => (
  getScheduleWidgetView(props.card.scheduleEntries ?? [], presetId.value, now.value)
))

const clockProgressPct = computed(() => {
  const cur = courseState.value.current
  if (!cur) return 0
  const start = parseMinutes(cur.startTime)
  const end = parseMinutes(cur.endTime)
  if (start === null || end === null || end <= start) return 0
  const nowMin = now.value.getHours() * 60 + now.value.getMinutes()
  return Math.max(0, Math.min(100, Math.round(((nowMin - start) / (end - start)) * 100)))
})

const upcomingSchedulePreview = computed(() => (
  getScheduleWidgetView(
    props.allCards.filter((c) => c.type === 'schedule').flatMap((c) => c.scheduleEntries ?? []),
    'sm',
    now.value
  ).visibleEntries.slice(0, 2)
))

// Title inline edit
const editingTitle = ref(false)
const titleDraft = ref('')

function startEditTitle() {
  if (props.isEditing) {
    emit('select-card', props.card.id)
    return
  }
  titleDraft.value = props.card.title
  editingTitle.value = true
}

function commitTitle() {
  const next = titleDraft.value.trim()
  editingTitle.value = false
  if (next && next !== props.card.title) {
    emit('update-card', { ...props.card, title: next, updatedAt: new Date().toISOString() })
  }
}

const typeMeta = computed(() => {
  switch (props.card.type) {
    case 'schedule':
      return { label: t('card.schedule'), icon: Calendar }
    case 'clock-course':
      return { label: t('card.currentPeriod'), icon: Clock }
    case 'goal':
      return { label: t('card.goal'), icon: Target }
    case 'material':
      return { label: props.card.material?.kind === 'image' ? t('card.imageMaterial') : props.card.material?.kind === 'link' ? t('card.webLink') : t('card.note'), icon: ImageIcon }
    case 'agent-update':
    default:
      return { label: t('card.agentUpdate'), icon: Sparkles }
  }
})

const scheduleModeLabel = computed(() => {
  const mode = scheduleView.value.modeLabel
  const labels: Record<string, string> = {
    '暂无课表': t('card.noSchedule'),
    '当前课程': t('card.currentCourse'),
    '下一节课': t('card.nextClass'),
    '当前与下节': t('card.currentAndNext'),
    '近期课程': t('card.upcomingClasses'),
    '近期安排': t('card.upcomingClasses'),
    '近期课表': t('card.upcomingSchedule'),
    '本周总览': t('card.weekOverview')
  }
  return labels[mode] ?? mode
})

const cardInlineStyle = computed(() => {
  if (props.layout === 'freeform') {
    const liveX = props.card.x + (props.isDragging ? props.dragDeltaX : 0)
    const liveY = props.card.y + (props.isDragging ? props.dragDeltaY : 0)
    const w = props.isResizing && props.resizeWidth ? props.resizeWidth : preset.value.width
    const h = props.isResizing && props.resizeHeight ? props.resizeHeight : preset.value.height
    return {
      left: `${liveX}px`,
      top: `${liveY}px`,
      width: `${w}px`,
      height: `${h}px`,
      touchAction: props.isEditing ? 'none' : 'auto',
      transform: props.isDragging ? 'scale(1.02)' : undefined
    }
  }
  const slot = props.gridSlot
  const slotX = slot?.x ?? 0
  const slotY = slot?.y ?? 0
  const slotW = props.isResizing && props.resizeWidth ? props.resizeWidth : (slot?.width ?? preset.value.width)
  const slotH = props.isResizing && props.resizeHeight ? props.resizeHeight : (slot?.height ?? preset.value.height)
  const tx = props.isDragging ? props.dragDeltaX : slotX
  const ty = props.isDragging ? props.dragDeltaY : slotY
  return {
    left: '0px',
    top: '0px',
    width: `${slotW}px`,
    height: `${slotH}px`,
    touchAction: props.isEditing ? 'none' : 'auto',
    transform: props.isDragging
      ? `translate3d(${tx}px, ${ty}px, 0) scale(1.03)`
      : `translate3d(${tx}px, ${ty}px, 0)`
  }
})

let pointerDownAt = { x: 0, y: 0 }

function handleCardPointerDown(event: PointerEvent) {
  pointerDownAt = {
    x: event.clientX,
    y: event.clientY
  }

  if (props.isEditing) {
    emit('select-card', props.card.id)
  }
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, textarea, select, a, [data-resize-handle]') && !props.isEditing) return
  if (props.isEditing && target?.closest('[data-testid="card-edit-delete"], [data-resize-handle]')) return

  if (props.layout === 'freeform') {
    if (props.isEditing || target?.closest('[data-card-header]')) {
      event.preventDefault()
      const currentTarget = event.currentTarget as HTMLElement | null
      currentTarget?.setPointerCapture?.(event.pointerId)
      emit('drag-start', { cardId: props.card.id, event })
    }
    return
  }

  if (props.isEditing || target?.closest('[data-card-header]')) {
    event.preventDefault()
    const currentTarget = event.currentTarget as HTMLElement | null
    currentTarget?.setPointerCapture?.(event.pointerId)
    emit('grid-drag-start', { cardId: props.card.id, event })
  }
}

function handleCardClick(event: MouseEvent) {
  if (!props.isEditing) return
  const target = event.target as HTMLElement | null
  if (target?.closest('[data-testid="card-edit-delete"], [data-resize-handle]')) return
  const dist = Math.hypot(event.clientX - pointerDownAt.x, event.clientY - pointerDownAt.y)
  if (dist < 6) {
    emit('select-card', props.card.id)
    emit('edit-details', props.card.id)
  }
}

function handleResizePointerDown(event: PointerEvent) {
  event.preventDefault()
  event.stopPropagation()
  const target = event.currentTarget as HTMLElement | null
  target?.setPointerCapture?.(event.pointerId)
  resizePressStart = { x: event.clientX, y: event.clientY }
  resizePressMoved = false
  resizeMenuTriggered = false
  if (resizePressTimer !== undefined) window.clearTimeout(resizePressTimer)
  resizePressTimer = window.setTimeout(() => {
    resizePressTimer = undefined
    resizeMenuTriggered = true
    emit('resize-menu', props.card.id)
  }, 320)
  // A short press opens presets; movement past the touch slop converts the same gesture into resize.
  emit('select-card', props.card.id)
  emit('resize-start', { cardId: props.card.id, event })
}

function handleResizePointerMove(event: PointerEvent) {
  if (Math.hypot(event.clientX - resizePressStart.x, event.clientY - resizePressStart.y) <= 6) return
  resizePressMoved = true
  if (resizePressTimer !== undefined) window.clearTimeout(resizePressTimer)
  resizePressTimer = undefined
}

function handleResizePointerUp() {
  if (resizePressTimer !== undefined) window.clearTimeout(resizePressTimer)
  resizePressTimer = undefined
  if (!resizePressMoved && !resizeMenuTriggered) emit('resize-menu', props.card.id)
}

function handleResizePointerCancel() {
  if (resizePressTimer !== undefined) window.clearTimeout(resizePressTimer)
  resizePressTimer = undefined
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
    :data-agent-processing="isAgentProcessing ? 'true' : 'false'"
    :data-border-state="borderState"
    class="group absolute flex flex-col rounded-[20px] text-zinc-900 select-none dark:text-zinc-100"
    :class="[
      isDragging
        ? 'z-50 transition-none'
        : isResizing
          ? 'z-40 transition-none'
          : props.suppressTransition
            ? 'transition-none'
            : 'transition-[width,height,left,top,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]',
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
    <KuboWaveBorder :mode="waveMode" :corner-radius="20" />

    <!-- Opaque Rounded Card Surface Layer (sits above Wave Border inner edge, masks Wave inner band cleanly) -->
    <div
      class="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] bg-white transition-shadow duration-200 dark:bg-[#1b1c20]"
      :class="[
        searchBorderClass,
        isDragging
          ? 'shadow-[0_24px_52px_rgba(24,24,27,0.22)] dark:shadow-[0_24px_52px_rgba(0,0,0,0.65)]'
          : isResizing
            ? 'shadow-[0_22px_48px_rgba(24,24,27,0.18)] dark:shadow-[0_22px_48px_rgba(0,0,0,0.6)]'
            : isEditing && isSelected && borderState === 'idle'
              ? 'ring-2 ring-[#02A3FE]/75 shadow-[0_12px_32px_rgba(2,163,254,0.14)]'
              : 'shadow-[0_2px_12px_rgba(24,24,27,0.06)] hover:shadow-[0_10px_28px_rgba(24,24,27,0.10)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.32)] dark:hover:shadow-[0_12px_28px_rgba(0,0,0,0.48)]',
        props.isNew ? 'kubo-card-enter' : '',
        props.isDeleting ? 'kubo-card-leave' : ''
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
        style="touch-action: none"
        class="flex shrink-0 items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
        :class="[
          isCompactRow ? 'px-3.5 pt-2.5 pb-1' : 'px-4 pt-3.5 pb-2',
          isEditing ? 'pointer-events-none' : ''
        ]"
      >
        <div class="flex min-w-0 items-center gap-1.5">
          <span
            v-if="card.type === 'agent-update'"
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
            :title="isEditing ? t('card.editContent') : t('card.rename')"
            @click="startEditTitle"
          >
            {{ card.title }}
          </button>
        </div>

        <span v-if="card.type === 'schedule' && !isCompactRow" class="shrink-0 text-[10px] font-medium text-zinc-400 dark:text-zinc-500">
          {{ scheduleModeLabel }}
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

      <KuboScheduleWidget
        v-if="card.type === 'schedule'"
        :card="card"
        :layout="layout"
        :preset-id="presetId"
        :now="now"
        :is-editing="isEditing"
        @update-card="emit('update-card', $event)"
      />

      <!-- 2. Clock & Current Course -->
      <template v-else-if="card.type === 'clock-course'">
        <template v-if="isCompactRow">
          <div class="flex items-center justify-between gap-2.5">
            <div>
              <span class="font-mono-tabular text-xl font-bold tracking-tight text-zinc-950 dark:text-white">{{ timeText }}</span>
              <p v-if="presetId === 'strip'" class="text-[10px] text-zinc-400">{{ dateText }}</p>
            </div>
            <div class="min-w-0 flex-1 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 text-right dark:bg-[#27282e]">
              <p class="truncate text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                {{ courseState.current?.title || courseState.next?.title || t('card.freeStudy') }}
              </p>
              <p class="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                {{ courseState.current ? t('card.classEndsAt', { time: courseState.current.endTime }) : courseState.next ? t('card.nextAt', { time: courseState.next.startTime }) : dateText }}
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
              {{ courseState.status === 'in-class' ? t('card.inClassNow') : courseState.status === 'upcoming' ? t('card.nextClassSoon') : t('card.selfStudy') }}
            </p>
          </div>

          <div class="space-y-1.5">
            <div class="rounded-xl bg-[#f7f7f5] dark:bg-[#27282e]" :class="presetId === 'sm' ? 'p-2' : 'p-2.5'">
              <template v-if="courseState.status === 'in-class' && courseState.current">
                <p class="truncate text-[10px] font-medium text-[#02A3FE]">{{ t('card.inProgress') }} · {{ courseState.current.endTime }}</p>
                <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ courseState.current.title }}</p>
                <div v-if="isTallOrLarge" class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                  <div class="h-full rounded-full bg-[#02A3FE]" :style="{ width: `${clockProgressPct}%` }"></div>
                </div>
                <p v-if="courseState.current.location && presetId !== 'sm'" class="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {{ courseState.current.location }}
                </p>
              </template>
              <template v-else-if="courseState.status === 'upcoming' && courseState.next">
                <p class="truncate text-[10px] font-medium text-zinc-500 dark:text-zinc-400">{{ t('card.nextClass') }} · {{ courseState.next.startTime }}</p>
                <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ courseState.next.title }}</p>
                <p v-if="courseState.next.location && presetId !== 'sm'" class="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {{ courseState.next.location }}
                </p>
              </template>
              <template v-else-if="courseState.status === 'free'">
                <p class="text-xs font-medium text-zinc-700 dark:text-zinc-200">{{ t('card.finishedToday') }}</p>
                <p class="mt-0.5 truncate text-[10px] text-zinc-400">{{ t('card.reviewMaterials') }}</p>
              </template>
              <template v-else>
                <p class="text-xs font-medium text-zinc-700 dark:text-zinc-200">{{ t('card.freePace') }}</p>
                <p class="mt-0.5 truncate text-[10px] text-zinc-400">{{ t('card.linkSchedule') }}</p>
              </template>
            </div>

            <div
              v-if="isTallOrLarge && upcomingSchedulePreview.length > 0"
              class="space-y-1 pt-0.5"
            >
              <p class="text-[10px] font-medium text-zinc-400 dark:text-zinc-500">{{ t('card.laterSchedule') }}</p>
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

      <KuboGoalWidget
        v-else-if="card.type === 'goal'"
        :card="card" :preset-id="presetId" :is-editing="isEditing" @update-card="emit('update-card', $event)"
      />

      <KuboMaterialWidget
        v-else-if="card.type === 'material'"
        :card="card" :preset-id="presetId" :is-editing="isEditing" @update-card="emit('update-card', $event)" @follow-link="emit('follow-link', $event)"
      />

      <!-- 5. Agent Update Card -->
      <template v-else>
        <p
          class="whitespace-pre-line text-xs leading-relaxed text-zinc-700 dark:text-zinc-300"
          :class="isCompactRow ? 'line-clamp-2' : isTallOrLarge ? 'line-clamp-8' : 'line-clamp-4'"
        >
          {{ card.agentBody || t('card.agentFallback') }}
        </p>
        <a
          v-if="card.sourceUrl && !isCompactRow"
          :href="card.sourceUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#02A3FE] hover:underline"
        >
          <ExternalLink class="h-3 w-3" />
          {{ t('card.viewSource') }}
        </a>
      </template>
      </div>
    </div>

    <!-- Bonjour / macOS Control Center Top-Left Minus Delete Button -->
    <button
      v-if="isEditing"
      type="button"
      data-testid="card-edit-delete"
      :aria-label="t('card.deleteCard', { title: card.title })"
      class="absolute -top-2 -left-2 z-30 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-200/95 text-zinc-800 shadow-[0_3px_10px_rgba(24,24,27,0.16)] transition-transform hover:scale-110 hover:bg-red-500 hover:text-white dark:bg-zinc-700 dark:text-zinc-100"
      @click.stop="emit('delete-card', card.id)"
    >
      <Minus class="h-3.5 w-3.5 stroke-[2.5]" />
    </button>

    <!-- Larger Concentric Bottom-Right Curved Resize Arc Handle -->
    <button
      v-if="isEditing"
      type="button"
      data-resize-handle
      data-testid="card-resize-handle"
      :aria-label="t('card.resizeCard')"
      style="touch-action: none"
      class="absolute right-0 bottom-0 z-30 flex h-10 w-10 cursor-nwse-resize touch-none items-end justify-end p-0.5 transition-transform select-none hover:scale-110"
      :class="isSelected || isResizing ? 'text-[#02A3FE]' : 'text-zinc-500 hover:text-[#02A3FE] dark:text-zinc-400'"
      @pointerdown="handleResizePointerDown"
      @pointermove="handleResizePointerMove"
      @pointerup="handleResizePointerUp"
      @pointercancel="handleResizePointerCancel"
    >
      <KuboResizeArcIcon />
    </button>
  </article>
</template>
