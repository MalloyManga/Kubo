<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Calendar, Clock, FileText, Github, GripHorizontal, Image as ImageIcon, Link2, ListChecks, Minus, PenTool } from 'lucide-vue-next'
import { getCardSizePreset, getGitHubWidgetVariant } from '../../core/kubo-card-presets'
import {
  parseMinutes,
  resolveCardSizePresetId,
  resolveCurrentAndNextCourse,
  type CanvasCard,
  type EffectiveCanvasLayout,
  type MobileGridSlot
} from '../../core/kubo-canvas'
import { resolveKuboCardBorderState, type WaveBorderMode } from '../../core/kubo-wave'
import { KUBO_TEST_IDS, kuboTestIdSelector } from '../../core/kubo-test-ids'
import KuboWaveBorder from './KuboWaveBorder.vue'
import KuboResizeArcIcon from './icons/KuboResizeArcIcon.vue'
import KuboTodoWidget from './KuboTodoWidget.vue'
import KuboContentWidget from './KuboContentWidget.vue'
import KuboGitHubWidget from './KuboGitHubWidget.vue'
import KuboScheduleWidget from './KuboScheduleWidget.vue'

const { t, locale } = useI18n()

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
  longPressDragInEdit?: boolean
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
  longPressDragInEdit: false,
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
  'toggle-todo': [payload: { cardId: string; itemId: string }]
  'delete-card': [cardId: string]
  'github-connect': [cardId: string]
  'github-refresh': [cardId: string]
}>()

const now = ref(new Date())
let clockTimer: number | undefined

// Frosted blur veil when switching card preset sizes so layout changes glide behind frost
const isMorphFrosting = ref(false)
let frostTimer: number | undefined
let dragPressTimer: number | undefined
let dragPressStart = { x: 0, y: 0 }
let dragPressPointerId: number | null = null
let dragPressTarget: HTMLElement | null = null

onMounted(() => {
  clockTimer = window.setInterval(() => {
    now.value = new Date()
  }, 15_000)
})

onBeforeUnmount(() => {
  if (clockTimer !== undefined) window.clearInterval(clockTimer)
  if (frostTimer !== undefined) window.clearTimeout(frostTimer)
  if (dragPressTimer !== undefined) window.clearTimeout(dragPressTimer)
})

const presetId = computed(() => resolveCardSizePresetId(props.card))
const preset = computed(() => (
  props.card.type === 'github'
    ? getGitHubWidgetVariant(props.card.githubVariant)
    : getCardSizePreset(presetId.value)
))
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

const clockProgressPct = computed(() => {
  const cur = courseState.value.current
  if (!cur) return 0
  const start = parseMinutes(cur.startTime)
  const end = parseMinutes(cur.endTime)
  if (start === null || end === null || end <= start) return 0
  const nowMin = now.value.getHours() * 60 + now.value.getMinutes()
  return Math.max(0, Math.min(100, Math.round(((nowMin - start) / (end - start)) * 100)))
})

const typeMeta = computed(() => {
  switch (props.card.type) {
    case 'schedule':
      return { label: t('card.schedule'), icon: Calendar }
    case 'clock-course':
      return { label: t('card.currentPeriod'), icon: Clock }
    case 'todo':
      return { label: t('card.todo'), icon: ListChecks }
    case 'note':
      return { label: t('card.note'), icon: FileText }
    case 'link':
      return { label: t('card.webLink'), icon: Link2 }
    case 'image':
      return { label: t('card.imageMaterial'), icon: ImageIcon }
    case 'handwriting':
      return { label: t('card.handwriting'), icon: PenTool }
    case 'github':
      return { label: 'GitHub', icon: Github }
  }
})

const cardInlineStyle = computed(() => {
  if (props.layout === 'freeform') {
    const w = props.isResizing && props.resizeWidth ? props.resizeWidth : preset.value.width
    const h = props.isResizing && props.resizeHeight ? props.resizeHeight : preset.value.height
    return {
      left: `${props.card.x}px`,
      top: `${props.card.y}px`,
      width: `${w}px`,
      height: `${h}px`,
      touchAction: props.isEditing && !props.longPressDragInEdit ? 'none' : 'auto',
      transform: props.isDragging ? `translate3d(${props.dragDeltaX}px, ${props.dragDeltaY}px, 0) scale(1.02)` : undefined,
      willChange: props.isDragging ? 'transform' : undefined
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
    touchAction: props.isEditing && !props.longPressDragInEdit ? 'none' : 'auto',
    transform: props.isDragging
      ? `translate3d(${tx}px, ${ty}px, 0) scale(1.03)`
      : `translate3d(${tx}px, ${ty}px, 0)`
  }
})

let pointerDownAt = { x: 0, y: 0 }

function isInteractiveCardTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest(`button, input, textarea, select, a, [data-resize-handle], ${kuboTestIdSelector(KUBO_TEST_IDS.cardDelete)}`))
}

function beginCardDrag(event: PointerEvent, currentTarget: HTMLElement | null) {
  event.preventDefault()
  currentTarget?.setPointerCapture?.(event.pointerId)
  if (props.layout === 'freeform') {
    emit('drag-start', { cardId: props.card.id, event })
  } else {
    emit('grid-drag-start', { cardId: props.card.id, event })
  }
}

function clearDragPress() {
  if (dragPressTimer !== undefined) window.clearTimeout(dragPressTimer)
  dragPressTimer = undefined
  dragPressPointerId = null
  dragPressTarget = null
  window.removeEventListener('pointermove', handleDragPressMove)
  window.removeEventListener('pointerup', handleDragPressEnd)
  window.removeEventListener('pointercancel', handleDragPressEnd)
}

function handleDragPressMove(event: PointerEvent) {
  if (event.pointerId !== dragPressPointerId) return
  if (Math.hypot(event.clientX - dragPressStart.x, event.clientY - dragPressStart.y) <= 8) return
  clearDragPress()
}

function handleDragPressEnd(event: PointerEvent) {
  if (event.pointerId === dragPressPointerId) clearDragPress()
}

async function vibrateForDragPress() {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return
  try {
    await Haptics.impact({ style: ImpactStyle.Medium })
  } catch {
    return
  }
}

function handleCardPointerDown(event: PointerEvent) {
  pointerDownAt = {
    x: event.clientX,
    y: event.clientY
  }

  const target = event.target
  if (isInteractiveCardTarget(target)) return
  const currentTarget = event.currentTarget as HTMLElement | null
  const isMouse = event.pointerType === 'mouse'
  const longPressInEdit = props.isEditing && props.longPressDragInEdit && !isMouse

  if (props.isEditing && !longPressInEdit) {
    emit('select-card', props.card.id)
    beginCardDrag(event, currentTarget)
    return
  }

  if (isMouse) {
    if (props.isEditing) emit('select-card', props.card.id)
    beginCardDrag(event, currentTarget)
    return
  }

  if (!(target instanceof Element) || !target.closest('[data-card-header]')) return
  event.preventDefault()
  clearDragPress()
  dragPressStart = { x: event.clientX, y: event.clientY }
  dragPressPointerId = event.pointerId
  dragPressTarget = currentTarget
  dragPressTimer = window.setTimeout(() => {
    dragPressTimer = undefined
    const pressEvent = event
    const pressTarget = dragPressTarget
    dragPressPointerId = null
    dragPressTarget = null
    window.removeEventListener('pointermove', handleDragPressMove)
    window.removeEventListener('pointerup', handleDragPressEnd)
    window.removeEventListener('pointercancel', handleDragPressEnd)
    if (props.isEditing) emit('select-card', props.card.id)
    void vibrateForDragPress()
    beginCardDrag(pressEvent, pressTarget)
  }, 320)
  window.addEventListener('pointermove', handleDragPressMove)
  window.addEventListener('pointerup', handleDragPressEnd)
  window.addEventListener('pointercancel', handleDragPressEnd)
}

function handleCardClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (target?.closest(`${kuboTestIdSelector(KUBO_TEST_IDS.cardDelete)}, [data-resize-handle], button, input, textarea, select, a`)) return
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
  emit('select-card', props.card.id)
  emit('resize-menu', props.card.id)
  emit('resize-start', { cardId: props.card.id, event })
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
          class="pointer-events-none absolute inset-0 z-25 rounded-[20px] bg-white/80 backdrop-blur-xl dark:bg-[#1b1c20]/80"
        ></div>
      </Transition>

      <!-- Header / Drag Handle -->
      <header
        v-if="card.type !== 'github'"
        data-card-header
        style="touch-action: none"
        class="flex shrink-0 items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
        :class="[
          isCompactRow ? 'px-3.5 pt-2.5 pb-1' : 'px-4 pt-3.5 pb-2',
          isEditing && !longPressDragInEdit ? 'pointer-events-none' : ''
        ]"
      >
        <div class="flex min-w-0 items-center gap-1.5">
          <component
            :is="typeMeta.icon"
            class="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500"
            aria-hidden="true"
          />

          <span class="min-w-0 truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            {{ card.title }}
          </span>
        </div>

        <GripHorizontal class="h-3.5 w-3.5 shrink-0 text-zinc-300 dark:text-zinc-600" aria-hidden="true" />
      </header>

      <!-- Apple-Widget Adaptive Card Body (Distinguished Density Per Preset) -->
      <div
        class="relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-b-[20px]"
        :class="[
          isCompactRow ? 'px-3.5 pb-3 pt-0.5 text-xs' : 'px-4 pb-3.5 pt-1 text-sm',
          isEditing ? 'pointer-events-none' : ''
        ]"
      >

      <KuboGitHubWidget
        v-if="card.type === 'github'"
        :card="card"
        @connect="emit('github-connect', card.id)"
        @refresh="emit('github-refresh', card.id)"
      />

      <KuboScheduleWidget
        v-else-if="card.type === 'schedule'"
        :card="card"
        :layout="layout"
        :preset-id="presetId"
        :now="now"
        :is-editing="isEditing"
      />

      <!-- 2. Clock & Current Course -->
      <template v-else-if="card.type === 'clock-course'">
        <template v-if="isCompactRow">
          <div class="flex items-center justify-between gap-2.5">
            <div class="shrink-0">
              <span class="font-mono-tabular text-xl font-bold tracking-tight text-zinc-950 dark:text-white">{{ timeText }}</span>
              <p class="mt-0.5 text-[10px] text-zinc-400">{{ dateText }}</p>
            </div>
            <div class="min-w-0 flex-1 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]">
              <template v-if="courseState.current || courseState.next">
                <p class="truncate text-[10px] font-medium" :class="courseState.status === 'in-class' ? 'text-[#02A3FE]' : 'text-zinc-500 dark:text-zinc-400'">
                  {{ courseState.status === 'in-class' ? t('card.inProgress') : t('card.nextClass') }}
                  · {{ courseState.current?.endTime || courseState.next?.startTime }}
                </p>
                <p class="mt-0.5 truncate text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                  {{ courseState.current?.title || courseState.next?.title }}
                </p>
                <p v-if="courseState.current?.location || courseState.next?.location" class="truncate text-[10px] text-zinc-400">
                  {{ courseState.current?.location || courseState.next?.location }}
                </p>
              </template>
              <p v-else class="truncate text-[11px] text-zinc-400">{{ t('card.noCourses') }}</p>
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

          </div>

          <div class="space-y-1.5">
            <div v-if="courseState.current || courseState.next" class="rounded-xl bg-[#f7f7f5] dark:bg-[#27282e]" :class="presetId === 'sm' ? 'p-2' : 'p-2.5'">
              <template v-if="courseState.status === 'in-class' && courseState.current">
                <p class="truncate text-[10px] font-medium text-[#02A3FE]">{{ courseState.current.endTime }}</p>
                <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ courseState.current.title }}</p>
                <div v-if="isTallOrLarge" class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                  <div class="h-full rounded-full bg-[#02A3FE]" :style="{ width: `${clockProgressPct}%` }"></div>
                </div>
                <p v-if="courseState.current.location && presetId !== 'sm'" class="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {{ courseState.current.location }}
                </p>
              </template>
              <template v-else-if="courseState.status === 'upcoming' && courseState.next">
                <p class="truncate text-[10px] font-medium text-zinc-500 dark:text-zinc-400">{{ courseState.next.startTime }}</p>
                <p class="mt-0.5 truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ courseState.next.title }}</p>
                <p v-if="courseState.next.location && presetId !== 'sm'" class="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {{ courseState.next.location }}
                </p>
              </template>

            </div>


          </div>
        </template>
      </template>

      <KuboTodoWidget
        v-else-if="card.type === 'todo'"
        :card="card" :preset-id="presetId" :is-editing="isEditing"
        @toggle-item="emit('toggle-todo', { cardId: card.id, itemId: $event })"
      />

      <KuboContentWidget
        v-else-if="card.type === 'note' || card.type === 'link' || card.type === 'image' || card.type === 'handwriting'"
        :card="card" :preset-id="presetId" :is-editing="isEditing"
      />
      </div>
    </div>

    <!-- Bonjour / macOS Control Center Top-Left Minus Delete Button -->
    <button
      v-if="isEditing"
      type="button"
      :data-testid="KUBO_TEST_IDS.cardDelete"
      :aria-label="t('card.deleteCard', { title: card.title })"
      class="absolute -top-2 -left-2 z-30 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-200/95 text-zinc-800 shadow-[0_3px_10px_rgba(24,24,27,0.16)] transition-transform hover:scale-110 hover:bg-red-500 hover:text-white dark:bg-zinc-700 dark:text-zinc-100"
      @click.stop="emit('delete-card', card.id)"
    >
      <Minus class="h-3.5 w-3.5 stroke-[2.5]" />
    </button>

    <!-- Larger Concentric Bottom-Right Curved Resize Arc Handle -->
    <button
      v-if="isEditing && card.type !== 'github'"
      type="button"
      data-resize-handle
      data-testid="card-resize-handle"
      :aria-label="t('card.resizeCard')"
      style="touch-action: none"
      class="absolute right-0 bottom-0 z-30 flex h-10 w-10 cursor-nwse-resize touch-none items-end justify-end p-0.5 transition-transform select-none hover:scale-110"
      :class="isSelected || isResizing ? 'text-[#02A3FE]' : 'text-zinc-500 hover:text-[#02A3FE] dark:text-zinc-400'"
      @pointerdown="handleResizePointerDown"
    >
      <KuboResizeArcIcon />
    </button>
  </article>
</template>
