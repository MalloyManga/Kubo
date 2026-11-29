<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useCanvasGestures } from '../../composables/use-canvas-gestures'
import { Calendar, Plus, X } from 'lucide-vue-next'
import {
  CARD_SIZE_PRESETS,
  applyCardSizePreset,
  createCanvasCard,
  extractHostname,
  findCardPositionInViewport,
  findFreeCardPosition,
  getMatchingCardIds,
  packMobileGridCards,
  resolveCardSizePresetId,
  snapCardPosition,
  type CanvasCard,
  type CanvasCardType,
  type CanvasSettings,
  type CardSizePresetId,
  type EffectiveCanvasLayout,
  type KuboWorkspaceRegion
} from '../../core/kubo-canvas'
import { createKuboWorkspaceRegion, getKuboWorkspaceMinimumSize, isCardFullyInsideWorkspace } from '../../core/kubo-workspace'
import { GITHUB_WIDGET_VARIANTS, getGitHubWidgetVariant } from '../../core/kubo-card-presets'
import type { GitHubWidgetVariant } from '../../core/kubo-canvas-types'
import KuboCard from './KuboCard.vue'
import KuboCardEditorModal from './KuboCardEditorModal.vue'
import KuboWorkspaceRegionOverlay from './KuboWorkspaceRegion.vue'
import KuboWidgetPickerSheet from './KuboWidgetPickerSheet.vue'

const { t } = useI18n()

const props = withDefaults(defineProps<{
  cards: CanvasCard[]
  settings: CanvasSettings
  layout: EffectiveCanvasLayout
  canScreenCapture?: boolean
  isEditing?: boolean
  searchQuery?: string
  activeMatchId?: string | null
  showBottomAddButton?: boolean
  showFinishButton?: boolean
  onCardOperation?: () => void
  onResizeDockOpenChange?: (open: boolean) => void
  gridColumns?: 2 | 4 | 6 | 12
  kuborWorkspace?: KuboWorkspaceRegion | null
  isDesktop?: boolean
  showWorkspaceToggle?: boolean
  readLockedCardIds?: ReadonlySet<string>
}>(), {
  canScreenCapture: false,
  isEditing: false,
  searchQuery: '',
  activeMatchId: null,
  showBottomAddButton: true,
  showFinishButton: true,
  gridColumns: 4,
  kuborWorkspace: null,
  isDesktop: false,
  showWorkspaceToggle: false,
  readLockedCardIds: undefined
})

const emit = defineEmits<{
  'update:cards': [cards: CanvasCard[]]
  'update:kuborWorkspace': [region: KuboWorkspaceRegion | null]
  'update:settings': [settings: CanvasSettings]
  'update:isEditing': [value: boolean]
  'update:resizeDockOpen': [value: boolean]
  'pan-change': [value: boolean]
  'operate-card': []
  'clear-search': []
  'ask-kubo': [prompt: string]
  'follow-link': [payload: { url: string; title: string }]
  'trigger-capture': []
  'github-connect': [cardId: string]
  'github-refresh': [cardId: string]
  'saved-feedback': [label?: string]
}>()

const viewportRef = ref<HTMLElement | null>(null)
const gridRef = ref<HTMLElement | null>(null)
const desktopAddAreaRef = ref<HTMLElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const showAddMenu = ref(false)
const showLinkInput = ref(false)
const linkUrlDraft = ref('')
const selectedEditCardId = ref<string | null>(null)
const editingDetailCardId = ref<string | null>(null)
const gridContainerWidth = ref(358)
const showResizeDock = ref(false)
const enteringCardId = ref<string | null>(null)
const deletingCardId = ref<string | null>(null)
const workspaceMoving = ref(false)
let cardMotionTimer: number | undefined
let dockTimer: number | undefined

const isBlankState = computed(() => props.cards.length === 0)
const matchedCardIdSet = computed(() => new Set(getMatchingCardIds(props.cards, props.searchQuery)))

const packedMobileGrid = computed(() => (
  packMobileGridCards(props.cards, gridContainerWidth.value, 10, props.gridColumns)
))

const gridWorkspaceFrame = computed(() => {
  if (props.layout !== 'grid' || !props.kuborWorkspace || !props.showWorkspaceToggle) return null
  const slots = props.cards
    .filter((card) => isCardFullyInsideWorkspace(card, props.kuborWorkspace!))
    .map((card) => packedMobileGrid.value.slotsById[card.id])
    .filter(Boolean)
  if (slots.length === 0) {
    return {
      x: 16,
      y: 16,
      width: Math.max(240, Math.min(props.kuborWorkspace.width, gridContainerWidth.value - 32)),
      height: Math.max(168, Math.min(props.kuborWorkspace.height, 320))
    }
  }
  const left = Math.min(...slots.map((slot) => slot.x)) - 12
  const top = Math.min(...slots.map((slot) => slot.y)) - 12
  const right = Math.max(...slots.map((slot) => slot.x + slot.width)) + 12
  const bottom = Math.max(...slots.map((slot) => slot.y + slot.height)) + 12
  return { x: left, y: top, width: right - left, height: bottom - top }
})

const gestures = useCanvasGestures(props, emit, packedMobileGrid, gridContainerWidth, viewportRef)
const {
  dispose: disposeCanvasGestures, clampCurrentPanToBounds, clearBoundaryState, dragSnapTarget, dragVisualDelta, draggingCard,
  draggingCardId, freeformBoundary, freeformPreviewCards, gridDraggingCardId, gridDragVisualPos,
  gridSnapTarget, handleCanvasPointerDown, handlePointerMove, handlePointerUp, handleTouchMove,
  isPanning, isCanvasDragging, resizePreviewRect, resizeSnapPreset, resizingCard, resizingCardId, startCardDrag,
  startCardResize, startGridCardDrag
} = gestures

watch([isCanvasDragging, workspaceMoving], ([dragging, moving]) => emit('pan-change', dragging || moving), { flush: 'sync' })

const selectedEditCard = computed(() => (
  props.cards.find((c) => c.id === selectedEditCardId.value) ?? null
))

const editingDetailCard = computed(() => (
  editingDetailCardId.value ? props.cards.find((c) => c.id === editingDetailCardId.value) ?? null : null
))

const activePresetId = computed<CardSizePresetId | null>(() => {
  if (resizePreviewRect.value && resizePreviewRect.value.cardId === selectedEditCardId.value) {
    return resizePreviewRect.value.presetId
  }
  return selectedEditCard.value ? resolveCardSizePresetId(selectedEditCard.value) : null
})

const dockItems = computed(() => {
  if (selectedEditCard.value?.type !== 'github') return CARD_SIZE_PRESETS
  return Object.entries(GITHUB_WIDGET_VARIANTS).map(([id, size]) => ({
    id: id as GitHubWidgetVariant,
    label: id === 'contributions-small' ? '绿墙 · 小'
      : id === 'contributions-large' ? '绿墙 · 大'
        : id === 'pr-count' ? 'PR 数量'
          : id === 'pr-list-medium' ? 'PR 列表 · 中' : 'PR 列表 · 大',
    ...size
  }))
})

const activeDockId = computed(() => (
  selectedEditCard.value?.type === 'github'
    ? selectedEditCard.value.githubVariant ?? 'contributions-small'
    : activePresetId.value
))

const activeDockIndex = computed(() => {
  const index = dockItems.value.findIndex((item) => item.id === activeDockId.value)
  return index >= 0 ? index : 0
})

function dockPresetIconSize(id: string, width: number, height: number) {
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

function updateMobileGridWidth() {
  if (!gridRef.value) return
  const width = gridRef.value.clientWidth
  if (width > 0) {
    gridContainerWidth.value = width
  }
}

let gridObserver: ResizeObserver | null = null
let viewportObserver: ResizeObserver | null = null

watch([() => props.cards, () => props.settings.zoom, () => props.layout], () => {
  gestures.clampCurrentPanToBounds()
}, { flush: 'post' })

watch(() => props.isEditing, (editing) => {
  closeResizeDock()
  if (editing) {
    if (!selectedEditCardId.value || !props.cards.some((c) => c.id === selectedEditCardId.value)) {
      selectedEditCardId.value = props.cards[0]?.id ?? null
    }
  } else {
    selectedEditCardId.value = null
    editingDetailCardId.value = null
  }
})

watch(() => props.cards.length, () => {
  if (props.isEditing && selectedEditCardId.value && !props.cards.some((c) => c.id === selectedEditCardId.value)) {
    selectedEditCardId.value = props.cards[0]?.id ?? null
  }
  if (editingDetailCardId.value && !props.cards.some((c) => c.id === editingDetailCardId.value)) {
    editingDetailCardId.value = null
  }
})

watch(() => props.activeMatchId, (matchId) => {
  if (!matchId || !viewportRef.value) return
  const el = viewportRef.value.querySelector(`[data-card-id="${matchId}"]`) as HTMLElement | null
  if (el && props.layout === 'grid') {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
})

function addCard(type: CanvasCardType, overrides: Partial<CanvasCard> = {}) {
  const draft = createCanvasCard(type, { ...overrides, x: 0, y: 0 })
  const rect = viewportRef.value?.getBoundingClientRect()
  const zoom = props.settings.zoom || 1
  const padding = 24 / zoom
  const viewport = rect
    ? {
        left: -props.settings.panX / zoom + padding,
        top: -props.settings.panY / zoom + padding,
        right: (rect.width - props.settings.panX) / zoom - padding,
        bottom: (rect.height - props.settings.panY) / zoom - padding
      }
    : { left: 0, top: 0, right: 1200, bottom: 800 }
  const center = {
    x: (viewport.left + viewport.right - draft.width) / 2,
    y: (viewport.top + viewport.bottom - (draft.height ?? 264)) / 2
  }
  const requested = {
    x: overrides.x ?? center.x,
    y: overrides.y ?? center.y
  }
  const preferred = requested.x >= viewport.left && requested.y >= viewport.top
    && requested.x + draft.width <= viewport.right && requested.y + (draft.height ?? 264) <= viewport.bottom
    ? requested
    : center
  const visiblePosition = findCardPositionInViewport(
    props.cards,
    draft.width,
    draft.height ?? 264,
    viewport,
    preferred,
    24,
    props.settings.gridSnap
  )
  const position = visiblePosition ?? findFreeCardPosition(
    props.cards,
    draft.width,
    draft.height ?? 264,
    preferred.x,
    preferred.y,
    24,
    props.settings.gridSnap
  )
  const card = { ...draft, ...position }
  emit('update:cards', [...props.cards, card])
  enteringCardId.value = card.id
  if (cardMotionTimer !== undefined) window.clearTimeout(cardMotionTimer)
  cardMotionTimer = window.setTimeout(() => {
    enteringCardId.value = null
    cardMotionTimer = undefined
  }, 360)
  emit('saved-feedback', t('canvas.addedCard', { title: card.title }))
  showAddMenu.value = false
}

function triggerLinkInput() {
  showLinkInput.value = true
  showAddMenu.value = false
}

function triggerImagePicker() {
  fileInputRef.value?.click()
  showAddMenu.value = false
}

defineExpose({
  addCard,
  triggerLinkInput,
  triggerImagePicker,
  createWorkspace,
  deleteWorkspace,
  toggleWorkspace
})

function createWorkspace() {
  const rect = viewportRef.value?.getBoundingClientRect()
  const zoom = props.settings.zoom || 1
  const minimum = getKuboWorkspaceMinimumSize(props.cards)
  const centerX = rect ? (rect.width / 2 - props.settings.panX) / zoom : 480
  const centerY = rect ? (rect.height / 2 - props.settings.panY) / zoom : 320
  const region = createKuboWorkspaceRegion(props.cards, {
    x: centerX - minimum.width / 2,
    y: centerY - minimum.height / 2
  })
  emit('update:kuborWorkspace', region)
  props.onCardOperation?.()
  showAddMenu.value = false
}

function deleteWorkspace() {
  emit('update:kuborWorkspace', null)
  props.onCardOperation?.()
  showAddMenu.value = false
}

function toggleWorkspace() {
  if (props.kuborWorkspace) deleteWorkspace()
  else createWorkspace()
}

function handleStartWithSchedule() {
  const schedule = createCanvasCard('schedule', { x: 96, y: 120 })
  const clock = createCanvasCard('clock-course', { x: 408, y: 120 })
  emit('update:cards', [schedule, clock])
  emit('update:settings', { ...props.settings, onboardingDismissed: true })
  emit('saved-feedback', t('canvas.scheduleCreated'))
}

function handleSkipOnboarding() {
  emit('update:settings', { ...props.settings, onboardingDismissed: true })
}

function selectCard(cardId: string) {
  selectedEditCardId.value = cardId
  props.onCardOperation?.()
}

function updateCard(updated: CanvasCard) {
  props.onCardOperation?.()
  emit('update:cards', props.cards.map((c) => (c.id === updated.id ? updated : c)))
}

function saveDetailEditorCard(updated: CanvasCard) {
  updateCard(updated)
  editingDetailCardId.value = null
  emit('saved-feedback', t('canvas.cardSaved'))
}

function deleteCard(cardId: string) {
  if (deletingCardId.value) return
  props.onCardOperation?.()
  deletingCardId.value = cardId
  if (cardMotionTimer !== undefined) window.clearTimeout(cardMotionTimer)
  cardMotionTimer = window.setTimeout(() => {
    emit('update:cards', props.cards.filter((card) => card.id !== cardId))
    deletingCardId.value = null
    cardMotionTimer = undefined
    emit('saved-feedback', t('canvas.cardRemoved'))
  }, 150)
}

function closeResizeDock() {
  if (dockTimer !== undefined) window.clearTimeout(dockTimer)
  dockTimer = undefined
  showResizeDock.value = false
  props.onResizeDockOpenChange?.(false)
}

function openResizeMenu(cardId: string) {
  selectedEditCardId.value = cardId
  resizingCardId.value = null
  resizePreviewRect.value = null
  const pickerWasOpen = showAddMenu.value
  showAddMenu.value = false
  closeResizeDock()
  dockTimer = window.setTimeout(() => {
    dockTimer = undefined
    showResizeDock.value = true
    props.onResizeDockOpenChange?.(true)
    props.onCardOperation?.()
  }, pickerWasOpen ? 180 : 0)
}

function applyDockPreset(presetId: CardSizePresetId | GitHubWidgetVariant) {
  const targetId = selectedEditCardId.value
  if (!targetId) return
  emit('update:cards', props.cards.map((card) => {
    if (card.id !== targetId) return card
    if (card.type === 'github') {
      const variant = presetId as GitHubWidgetVariant
      const size = getGitHubWidgetVariant(variant)
      return {
        ...card,
        githubVariant: variant,
        width: size.width,
        height: size.height,
        updatedAt: new Date().toISOString()
      }
    }
    return applyCardSizePreset(card, presetId as CardSizePresetId)
  }))
}

function addLinkCard() {
  const raw = linkUrlDraft.value.trim()
  if (!raw) return
  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  addCard('link', {
    title: extractHostname(normalized),
    linkUrl: normalized,
    summary: ''
  })
  linkUrlDraft.value = ''
  showLinkInput.value = false
}

function handleImageFiles(files: FileList | null) {
  if (!files || files.length === 0) return
  const file = files[0]
  if (!file || !file.type.startsWith('image/')) return
  const reader = new FileReader()
  reader.onload = () => {
    const dataUrl = typeof reader.result === 'string' ? reader.result : ''
    if (!dataUrl) return
    addCard('image', {
      title: file.name.replace(/\.[^.]+$/, '') || t('canvas.imageMaterial'),
      imageDataUrl: dataUrl,
      summary: ''
    })
  }
  reader.readAsDataURL(file)
}

function handleCanvasDoubleClick(event: MouseEvent) {
  if (props.layout !== 'freeform') return
  const target = event.target as HTMLElement | null
  if (target?.closest('[data-card-id], button, input, textarea, [data-no-pan]')) return
  const rect = viewportRef.value?.getBoundingClientRect()
  const zoom = props.settings.zoom || 1
  const localX = rect ? (event.clientX - rect.left - props.settings.panX) / zoom : 144
  const localY = rect ? (event.clientY - rect.top - props.settings.panY) / zoom : 144
  const snapped = snapCardPosition(Math.max(48, localX - 144), Math.max(72, localY - 40), props.settings.gridSnap)
  addCard('note', {
    x: snapped.x,
    y: snapped.y,
    title: t('canvas.newIdea'),
    noteText: ''
  })
}

function handlePaste(event: ClipboardEvent) {
  const activeTag = document.activeElement?.tagName
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return
  const items = event.clipboardData?.items
  if (items) {
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          const dt = new DataTransfer()
          dt.items.add(file)
          handleImageFiles(dt.files)
          return
        }
      }
    }
  }
  const text = event.clipboardData?.getData('text/plain')?.trim()
  if (!text) return
  if (/^https?:\/\/\S+$/i.test(text)) {
    addCard('link', {
      title: extractHostname(text),
      linkUrl: text,
      summary: ''
    })
  } else {
    addCard('note', {
      title: t('canvas.clipboardNote'),
      noteText: text
    })
  }
}

function handleDrop(event: DragEvent) {
  event.preventDefault()
  const files = event.dataTransfer?.files
  if (files && files.length > 0) {
    handleImageFiles(files)
    return
  }
  const text = event.dataTransfer?.getData('text/plain')?.trim()
  if (text && /^https?:\/\//i.test(text)) {
    addCard('link', {
      title: extractHostname(text),
      linkUrl: text,
      summary: ''
    })
  }
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement | null
  if (showResizeDock.value && target && !target.closest('[data-testid="card-preset-size-dock"], [data-resize-handle]')) {
    const isInsideViewport = Boolean(viewportRef.value?.contains(target))
    const isBlankCanvas = isInsideViewport && !target.closest('[data-card-id], button, input, textarea, select, a, [data-no-pan]')
    if (isBlankCanvas) {
      closeResizeDock()
      showLinkInput.value = false
      showAddMenu.value = true
      emit('update:isEditing', true)
      return
    }
  }
  if (!showAddMenu.value && !showLinkInput.value) return
  if (desktopAddAreaRef.value && target && !desktopAddAreaRef.value.contains(target)
    && !target.closest('[data-testid="widget-picker-overlay"]')) {
    showAddMenu.value = false
    showLinkInput.value = false
  }
}

onMounted(() => {
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', handlePointerUp)
  window.addEventListener('touchmove', handleTouchMove, { passive: false })
  window.addEventListener('touchend', handlePointerUp)
  window.addEventListener('touchcancel', handlePointerUp)
  window.addEventListener('paste', handlePaste)
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  updateMobileGridWidth()
  clampCurrentPanToBounds()
  if (typeof ResizeObserver !== 'undefined' && gridRef.value) {
    gridObserver = new ResizeObserver(() => updateMobileGridWidth())
    gridObserver.observe(gridRef.value)
  }
  if (typeof ResizeObserver !== 'undefined' && viewportRef.value) {
    viewportObserver = new ResizeObserver(() => clampCurrentPanToBounds())
    viewportObserver.observe(viewportRef.value)
  }
})

watch(gridRef, (nextEl) => {
  gridObserver?.disconnect()
  if (nextEl && typeof ResizeObserver !== 'undefined') {
    updateMobileGridWidth()
    gridObserver = new ResizeObserver(() => updateMobileGridWidth())
    gridObserver.observe(nextEl)
  }
})

onBeforeUnmount(() => {
  disposeCanvasGestures()
  gridObserver?.disconnect()
  viewportObserver?.disconnect()
  clearBoundaryState()
  if (cardMotionTimer !== undefined) window.clearTimeout(cardMotionTimer)
  if (dockTimer !== undefined) window.clearTimeout(dockTimer)
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('pointerup', handlePointerUp)
  window.removeEventListener('touchmove', handleTouchMove)
  window.removeEventListener('touchend', handlePointerUp)
  window.removeEventListener('touchcancel', handlePointerUp)
  window.removeEventListener('paste', handlePaste)
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
})
</script>

<template>
  <section
    ref="viewportRef"
    data-testid="kubo-canvas-viewport"
    :aria-label="t('canvas.label')"
    class="relative w-full overflow-x-hidden select-none"
    :class="[
      layout === 'freeform'
        ? 'h-dvh overflow-hidden'
        : 'h-dvh overflow-y-auto px-4 pt-20 pb-36 sm:px-6',
      settings.gridSnap ? 'kubo-dot-grid' : 'kubo-soft-grid',
      isPanning ? 'cursor-grabbing' : ''
    ]"
    @pointerdown="handleCanvasPointerDown"
    @dblclick="handleCanvasDoubleClick"
    @dragover.prevent
    @drop="handleDrop"
  >
    <!-- Minimal Edit Complete Pill -->
    <Teleport to="body">
      <div
        data-no-pan
        class="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center lg:top-5"
      >
        <Transition
          enter-active-class="transition duration-200 ease-out"
          enter-from-class="opacity-0 -translate-y-2 scale-95"
          enter-to-class="opacity-100 translate-y-0 scale-100"
          leave-active-class="transition duration-150 ease-in"
          leave-from-class="opacity-100 translate-y-0 scale-100"
          leave-to-class="opacity-0 -translate-y-2 scale-95"
        >
          <button
            v-if="isEditing && showFinishButton"
            type="button"
            data-testid="finish-editing-button"
            class="pointer-events-auto rounded-full bg-[#02A3FE] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_8px_22px_rgba(2,163,254,0.32)] transition hover:bg-[#0090e3] active:scale-95"
            @click="emit('update:isEditing', false)"
          >
            {{ t('canvas.finish') }}
          </button>
        </Transition>
      </div>
    </Teleport>

    <!-- Freeform Infinite Layer -->
    <div
      v-if="layout === 'freeform'"
      class="relative h-full w-full origin-top-left"
      :style="{
        transform: `translate(${settings.panX}px, ${settings.panY}px) scale(${settings.zoom})`
      }"
    >
      <!-- Smooth Snap Footprint Indicator while dragging or resizing -->
      <div
        v-if="draggingCard && dragSnapTarget && settings.gridSnap"
        data-testid="freeform-snap-footprint"
        class="pointer-events-none absolute rounded-[20px] border border-dashed border-[#02A3FE]/65 bg-[#02A3FE]/[0.06]"
        :style="{
          left: `${dragSnapTarget.x}px`,
          top: `${dragSnapTarget.y}px`,
          width: `${draggingCard.width}px`,
          height: `${draggingCard.height ?? 264}px`
        }"
      ></div>
      <div
        v-if="resizingCard && resizeSnapPreset"
        class="pointer-events-none absolute rounded-[20px] border border-dashed border-[#02A3FE]/70 bg-[#02A3FE]/[0.06] transition-[width,height] duration-150 ease-out"
        :style="{
          left: `${resizingCard.x}px`,
          top: `${resizingCard.y}px`,
          width: `${resizeSnapPreset.width}px`,
          height: `${resizeSnapPreset.height}px`
        }"
      ></div>

      <KuboWorkspaceRegionOverlay
        v-if="isDesktop && kuborWorkspace"
        :region="kuborWorkspace"
        :cards="cards"
        :zoom="settings.zoom"
        :read-locked-card-ids="readLockedCardIds"
        @update:region="emit('update:kuborWorkspace', $event)"
        @update:cards="emit('update:cards', $event)"
        @move-change="workspaceMoving = $event"
      />

      <KuboCard
        v-for="card in freeformPreviewCards ?? cards"
        :key="card.id"
        :card="card"
        :all-cards="cards"
        layout="freeform"
        :resize-width="resizePreviewRect?.cardId === card.id ? resizePreviewRect.width : null"
        :resize-height="resizePreviewRect?.cardId === card.id ? resizePreviewRect.height : null"
        :drag-delta-x="draggingCardId === card.id ? dragVisualDelta.x : 0"
        :drag-delta-y="draggingCardId === card.id ? dragVisualDelta.y : 0"
        :is-dragging="draggingCardId === card.id"
        :is-resizing="resizingCardId === card.id"
        :is-new="enteringCardId === card.id"
        :is-deleting="deletingCardId === card.id"
        :suppress-transition="draggingCardId === card.id || resizingCardId === card.id || workspaceMoving"
        :is-editing="isEditing"
        :is-selected="isEditing && selectedEditCardId === card.id"
        :is-search-match="matchedCardIdSet.has(card.id)"
        :is-active-search-match="activeMatchId === card.id"
        @select-card="selectCard"
        @edit-details="editingDetailCardId = $event"
        @drag-start="startCardDrag"
        @resize-start="startCardResize"
        @resize-menu="openResizeMenu"
        @delete-card="deleteCard"
        @github-connect="emit('github-connect', $event)"
        @github-refresh="emit('github-refresh', $event)"
      />
    </div>

    <div
      v-if="layout === 'freeform'"
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      <div
        data-testid="freeform-boundary-left"
        class="absolute inset-y-0 left-0 w-28 bg-gradient-to-r from-[#02A3FE]/45 to-transparent transition-opacity duration-200 ease-out"
        :class="freeformBoundary.left ? 'opacity-100' : 'opacity-0'"
      />
      <div
        data-testid="freeform-boundary-right"
        class="absolute inset-y-0 right-0 w-28 bg-gradient-to-l from-[#02A3FE]/45 to-transparent transition-opacity duration-200 ease-out"
        :class="freeformBoundary.right ? 'opacity-100' : 'opacity-0'"
      />
      <div
        data-testid="freeform-boundary-top"
        class="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#02A3FE]/45 to-transparent transition-opacity duration-200 ease-out"
        :class="freeformBoundary.top ? 'opacity-100' : 'opacity-0'"
      />
      <div
        data-testid="freeform-boundary-bottom"
        class="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#02A3FE]/45 to-transparent transition-opacity duration-200 ease-out"
        :class="freeformBoundary.bottom ? 'opacity-100' : 'opacity-0'"
      />
    </div>

    <!-- Animated Mobile / Tablet Unit Grid Layer (Absolute 2D Packer -> Smooth Glide Reflow) -->
    <div
      v-else
      ref="gridRef"
      data-testid="mobile-grid-layer"
      class="relative mx-auto w-full transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      :class="gridColumns === 12 ? 'max-w-[1600px]' : gridColumns === 6 ? 'max-w-6xl' : 'max-w-2xl'"
      :style="{ height: `${Math.max(240, packedMobileGrid.containerHeight)}px` }"
    >
      <div
        v-if="gridWorkspaceFrame"
        data-testid="kubo-workspace-region"
        class="pointer-events-none absolute z-10 rounded-[20px] border-2 border-[#02A3FE]/70 bg-[#02A3FE]/[0.055] shadow-[0_0_0_1px_rgba(2,163,254,0.08)]"
        :style="{
          left: `${gridWorkspaceFrame.x}px`,
          top: `${gridWorkspaceFrame.y}px`,
          width: `${gridWorkspaceFrame.width}px`,
          height: `${gridWorkspaceFrame.height}px`
        }"
      ></div>
      <div
        v-if="gridDraggingCardId && gridSnapTarget"
        data-testid="grid-snap-footprint"
        class="pointer-events-none absolute rounded-[20px] border border-dashed border-[#02A3FE]/70 bg-[#02A3FE]/[0.06]"
        :style="{
          left: `${gridSnapTarget.x}px`,
          top: `${gridSnapTarget.y}px`,
          width: `${gridSnapTarget.width}px`,
          height: `${gridSnapTarget.height}px`
        }"
      />
      <KuboCard
        v-for="card in cards"
        :key="card.id"
        :card="card"
        :all-cards="cards"
        layout="grid"
        :grid-slot="packedMobileGrid.slotsById[card.id]"
        :resize-width="resizePreviewRect?.cardId === card.id ? resizePreviewRect.width : null"
        :resize-height="resizePreviewRect?.cardId === card.id ? resizePreviewRect.height : null"
        :drag-delta-x="gridDraggingCardId === card.id ? gridDragVisualPos.x : 0"
        :drag-delta-y="gridDraggingCardId === card.id ? gridDragVisualPos.y : 0"
        :is-dragging="gridDraggingCardId === card.id"
        :is-resizing="resizingCardId === card.id"
        :is-new="enteringCardId === card.id"
        :is-deleting="deletingCardId === card.id"
        :suppress-transition="gridDraggingCardId === card.id || resizingCardId === card.id"
        :is-editing="isEditing"
        :is-selected="isEditing && selectedEditCardId === card.id"
        :is-search-match="matchedCardIdSet.has(card.id)"
        :is-active-search-match="activeMatchId === card.id"
        @select-card="selectCard"
        @edit-details="editingDetailCardId = $event"
        @grid-drag-start="startGridCardDrag"
        @resize-start="startCardResize"
        @resize-menu="openResizeMenu"
        @delete-card="deleteCard"
        @github-connect="emit('github-connect', $event)"
        @github-refresh="emit('github-refresh', $event)"
      />
    </div>

    <!-- Lightweight Optional Onboarding Prompt on Blank Canvas -->
    <Transition
      enter-active-class="transition duration-250 ease-out"
      enter-from-class="opacity-0 scale-95 translate-y-2"
      enter-to-class="opacity-100 scale-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-if="isBlankState && !settings.onboardingDismissed"
        data-no-pan
        class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4"
      >
        <div class="pointer-events-auto kubo-glass w-full max-w-sm rounded-3xl p-6 text-center">
          <div class="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE]">
            <Calendar class="h-5 w-5" />
          </div>
          <h2 class="text-base font-semibold text-zinc-900 dark:text-zinc-100">{{ t('canvas.startTitle') }}</h2>
          <p class="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            {{ t('canvas.startDescription') }}
          </p>
          <div class="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              data-testid="onboarding-create-schedule"
              class="min-h-[44px] rounded-2xl bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-[#02A3FE] dark:hover:bg-[#0091e4]"
              @click="handleStartWithSchedule"
            >
              {{ t('canvas.createSchedule') }}
            </button>
            <button
              type="button"
              data-testid="onboarding-skip"
              class="min-h-[44px] rounded-2xl bg-white/80 px-4 text-xs font-medium text-zinc-700 transition hover:bg-white dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
              @click="handleSkipOnboarding"
            >
              {{ t('canvas.skip') }}
            </button>
          </div>
        </div>
      </div>
    </Transition>

    <!-- Edit Widgets Bottom Dock -->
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
            v-if="showResizeDock && selectedEditCard"
            data-testid="card-preset-size-dock"
            class="pointer-events-auto origin-bottom"
          >
            <div class="kubo-glass relative flex items-center rounded-[28px] p-2">
              <span
                aria-hidden="true"
                data-testid="preset-sliding-pill"
                class="pointer-events-none absolute top-2 left-2 h-11 w-11 rounded-2xl bg-[#02A3FE] shadow-[0_6px_16px_rgba(2,163,254,0.35)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                :style="{ transform: `translateX(${activeDockIndex * 48}px)` }"
              ></span>

              <button
                v-for="item in dockItems"
                :key="item.id"
                type="button"
                :data-testid="`size-preset-${item.id}`"
                :title="item.label"
                :aria-label="t('canvas.presetSize', { label: item.label })"
                :aria-pressed="activeDockId === item.id"
                class="relative z-10 mr-1 last:mr-0 flex h-11 w-11 items-center justify-center rounded-2xl transition-colors duration-200 hover:scale-105 active:scale-95"
                :class="activeDockId === item.id ? 'text-white' : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
                @click="applyDockPreset(item.id)"
              >
                <span
                  class="flex flex-col justify-between rounded-[6px] p-1 transition-colors"
                  :class="activeDockId === item.id ? 'bg-white/25' : 'bg-zinc-900/8 dark:bg-white/12'"
                  :style="dockPresetIconSize(item.id, item.width, item.height)"
                >
                  <span class="h-[2px] w-2/3 rounded-full" :class="activeDockId === item.id ? 'bg-white' : 'bg-zinc-500/60 dark:bg-zinc-300/70'"></span>
                  <span class="h-[2px] w-1/2 rounded-full" :class="activeDockId === item.id ? 'bg-white/80' : 'bg-zinc-400/50 dark:bg-zinc-400/50'"></span>
                </span>
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </Teleport>

    <!-- Quiet Bottom-Left Quick Add Button (Desktop: Popover Anchored Above Without Reflow) -->
    <div
      v-if="showBottomAddButton || showLinkInput"
      ref="desktopAddAreaRef"
      data-testid="desktop-add-area"
      data-no-pan
      class="fixed bottom-6 left-6 z-30 h-11 w-11 sm:h-12 sm:w-12"
    >
      <Transition
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0 translate-y-2 scale-95"
        enter-to-class="opacity-100 translate-y-0 scale-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-y-0 scale-100"
        leave-to-class="opacity-0 translate-y-2 scale-95"
      >
        <div
          v-if="showLinkInput"
          data-testid="desktop-link-input-popover"
          class="kubo-glass absolute bottom-full left-0 mb-3 flex w-72 items-center gap-1.5 rounded-2xl p-2"
        >
          <input
            v-model="linkUrlDraft"
            type="url"
            :placeholder="t('canvas.linkPlaceholder')"
            class="min-w-0 flex-1 rounded-xl bg-white/80 px-2.5 py-2 text-xs text-zinc-900 focus:outline-none dark:bg-zinc-800/85 dark:text-zinc-100"
            @keydown.enter="addLinkCard"
          />
          <button
            type="button"
            class="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-white dark:bg-[#02A3FE]"
            @click="addLinkCard"
          >
            {{ t('canvas.place') }}
          </button>
          <button
            type="button"
            :aria-label="t('canvas.closeLink')"
            class="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-white"
            @click="showLinkInput = false"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </Transition>

      <Transition
        enter-active-class="transition duration-360 ease-[cubic-bezier(0.16,1,0.3,1)]"
        enter-from-class="opacity-0 translate-y-10"
        enter-to-class="opacity-100 translate-y-0"
        leave-active-class="transition duration-180 ease-[cubic-bezier(0.4,0,1,1)]"
        leave-from-class="opacity-100 translate-y-0"
        leave-to-class="opacity-0 translate-y-8"
      >
        <KuboWidgetPickerSheet
          v-if="showBottomAddButton && showAddMenu"
          :show-workspace="showWorkspaceToggle"
          :workspace-active="Boolean(kuborWorkspace)"
          @close="showAddMenu = false"
          @select="addCard($event.type, $event.overrides)"
          @toggle-workspace="toggleWorkspace"
        />
      </Transition>

      <button
        v-if="showBottomAddButton"
        type="button"
        data-testid="canvas-add-button"
        :aria-label="t('canvas.addOrAdjust')"
        :aria-expanded="showAddMenu"
        class="kubo-glass flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full text-zinc-800 transition-transform hover:scale-105 active:scale-95 dark:text-zinc-100"
        @click="showAddMenu = !showAddMenu; showLinkInput = false; if (showAddMenu) emit('update:isEditing', true)"
      >
        <Plus class="h-5 w-5 transition-transform duration-200" :class="showAddMenu ? 'rotate-45' : ''" />
      </button>
    </div>

    <KuboCardEditorModal
      :card="editingDetailCard"
      @close="editingDetailCardId = null"
      @save="saveDetailEditorCard"
    />

    <input
      ref="fileInputRef"
      type="file"
      accept="image/*"
      class="hidden"
      @change="handleImageFiles(($event.target as HTMLInputElement).files)"
    />
  </section>
</template>
