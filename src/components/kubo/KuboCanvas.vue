<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Calendar, Camera, Clock, FileText, ImagePlus, Link2, Plus, SlidersHorizontal, Target, X } from 'lucide-vue-next'
import {
  applyCardSizePreset,
  CARD_SIZE_PRESETS,
  clampCardDimensions,
  createCanvasCard,
  extractHostname,
  findFreeCardPosition,
  findGridDropTarget,
  findNearestCardSizePreset,
  getCardSizePreset,
  getMatchingCardIds,
  moveCardToIndex,
  packMobileGridCards,
  reflowFreeformCardsAfterMove,
  reflowFreeformCardsAfterResize,
  reflowFreeformCardsAfterResizePreview,
  reorderCards,
  resolveCardSizePresetId,
  snapCardPosition,
  wrapCanvasPanX,
  type CanvasCard,
  type CanvasCardType,
  type CanvasSettings,
  type CardSizePresetId,
  type EffectiveCanvasLayout,
  type MobileGridSlot
} from '../../core/kubo-canvas'
import KuboCard from './KuboCard.vue'
import KuboCardEditorModal from './KuboCardEditorModal.vue'

const props = withDefaults(defineProps<{
  cards: CanvasCard[]
  settings: CanvasSettings
  layout: EffectiveCanvasLayout
  canScreenCapture?: boolean
  isEditing?: boolean
  searchQuery?: string
  activeMatchId?: string | null
  showBottomAddButton?: boolean
  gridColumns?: 2 | 4 | 6 | 12
}>(), {
  canScreenCapture: false,
  isEditing: false,
  searchQuery: '',
  activeMatchId: null,
  showBottomAddButton: true,
  gridColumns: 4
})

const emit = defineEmits<{
  'update:cards': [cards: CanvasCard[]]
  'update:settings': [settings: CanvasSettings]
  'update:isEditing': [value: boolean]
  'clear-search': []
  'ask-kubo': [prompt: string]
  'follow-link': [payload: { url: string; title: string }]
  'trigger-capture': []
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

// Smooth Freeform drag state (60fps visual transform while dragging; snaps smoothly on drop)
const draggingCardId = ref<string | null>(null)
const dragVisualDelta = ref({ x: 0, y: 0 })
const dragSnapTarget = ref<{ x: number; y: number } | null>(null)
const dragOffset = ref({ startPointerX: 0, startPointerY: 0, startCardX: 0, startCardY: 0 })

// Smooth Animated Mobile Grid drag-to-reorder state (slots stay animated via translate3d while dragged card floats)
const gridDraggingCardId = ref<string | null>(null)
const gridDragPointerStart = ref({ x: 0, y: 0 })
const gridDragStartSlot = ref({ x: 0, y: 0, width: 170, height: 170 })
const gridDragVisualPos = ref({ x: 0, y: 0 })
const gridSnapTarget = ref<MobileGridSlot | null>(null)
const gridDragTargetId = ref<string | null>(null)
const gridDragStartIndex = ref(0)
let lastGridSwapTimestamp = 0
const lastGridSwapPointer = ref({ x: 0, y: 0 })

// Flicker-free Live Resize state (fluid visual width/height while dragging; snaps & reflows on pointerup)
const resizingCardId = ref<string | null>(null)
const resizePreviewRect = ref<{
  cardId: string
  width: number
  height: number
  presetId: CardSizePresetId
} | null>(null)
const freeformPreviewCards = ref<CanvasCard[] | null>(null)
const enteringCardId = ref<string | null>(null)
const deletingCardId = ref<string | null>(null)
let cardMotionTimer: number | undefined
const resizeOrigin = ref({
  startPointerX: 0,
  startPointerY: 0,
  startWidth: 288,
  startHeight: 264
})

const isPanning = ref(false)
const panOffset = ref({ startPointerX: 0, startPointerY: 0, startPanX: 0, startPanY: 0 })

const isBlankState = computed(() => props.cards.length === 0)
const matchedCardIdSet = computed(() => new Set(getMatchingCardIds(props.cards, props.searchQuery)))

const packedMobileGrid = computed(() => (
  packMobileGridCards(props.cards, gridContainerWidth.value, 10, props.gridColumns)
))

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

const activePresetIndex = computed(() => {
  if (!activePresetId.value) return 0
  const idx = CARD_SIZE_PRESETS.findIndex((p) => p.id === activePresetId.value)
  return idx >= 0 ? idx : 0
})

const draggingCard = computed(() => (
  draggingCardId.value ? props.cards.find((c) => c.id === draggingCardId.value) ?? null : null
))

const resizingCard = computed(() => (
  resizingCardId.value ? props.cards.find((c) => c.id === resizingCardId.value) ?? null : null
))

const resizeSnapPreset = computed(() => (
  resizePreviewRect.value ? getCardSizePreset(resizePreviewRect.value.presetId) : null
))

function updateMobileGridWidth() {
  if (!gridRef.value) return
  const width = gridRef.value.clientWidth
  if (width > 0) {
    gridContainerWidth.value = width
  }
}

let gridObserver: ResizeObserver | null = null

watch(() => props.isEditing, (editing) => {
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
  const preferredX = overrides.x ?? 96
  const preferredY = overrides.y ?? 120
  const draft = createCanvasCard(type, {
    ...overrides,
    x: preferredX,
    y: preferredY
  })
  const position = findFreeCardPosition(
    props.cards,
    draft.width,
    draft.height ?? 264,
    preferredX,
    preferredY,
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
  emit('saved-feedback', `已添加${card.title}`)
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
  triggerImagePicker
})

function handleStartWithSchedule() {
  const schedule = createCanvasCard('schedule', { x: 96, y: 120 })
  const clock = createCanvasCard('clock-course', { x: 408, y: 120 })
  emit('update:cards', [schedule, clock])
  emit('update:settings', { ...props.settings, onboardingDismissed: true })
  emit('saved-feedback', '已创建初始课表')
}

function handleSkipOnboarding() {
  emit('update:settings', { ...props.settings, onboardingDismissed: true })
}

function updateCard(updated: CanvasCard) {
  emit('update:cards', props.cards.map((c) => (c.id === updated.id ? updated : c)))
}

function saveDetailEditorCard(updated: CanvasCard) {
  updateCard(updated)
  editingDetailCardId.value = null
  emit('saved-feedback', '卡片内容已保存')
}

function deleteCard(cardId: string) {
  if (deletingCardId.value) return
  deletingCardId.value = cardId
  if (cardMotionTimer !== undefined) window.clearTimeout(cardMotionTimer)
  cardMotionTimer = window.setTimeout(() => {
    emit('update:cards', props.cards.filter((card) => card.id !== cardId))
    deletingCardId.value = null
    cardMotionTimer = undefined
    emit('saved-feedback', '已移除卡片')
  }, 150)
}

function applyPresetToSelected(presetId: CardSizePresetId) {
  const targetId = selectedEditCardId.value
  if (!targetId) return
  emit('update:cards', props.cards.map((card) => (
    card.id === targetId ? applyCardSizePreset(card, presetId) : card
  )))
}

function addLinkMaterial() {
  const raw = linkUrlDraft.value.trim()
  if (!raw) return
  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  addCard('material', {
    title: extractHostname(normalized),
    material: {
      kind: 'link',
      url: normalized,
      summary: ''
    }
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
    addCard('material', {
      title: file.name.replace(/\.[^.]+$/, '') || '图片材料',
      material: {
        kind: 'image',
        imageDataUrl: dataUrl,
        summary: ''
      }
    })
  }
  reader.readAsDataURL(file)
}

function startCardDrag(payload: { cardId: string; event: PointerEvent }) {
  if (props.layout !== 'freeform') return
  const card = props.cards.find((c) => c.id === payload.cardId)
  if (!card) return
  selectedEditCardId.value = card.id
  draggingCardId.value = card.id
  freeformPreviewCards.value = null
  dragVisualDelta.value = { x: 0, y: 0 }
  dragSnapTarget.value = { x: card.x, y: card.y }
  dragOffset.value = {
    startPointerX: payload.event.clientX,
    startPointerY: payload.event.clientY,
    startCardX: card.x,
    startCardY: card.y
  }
}

function startGridCardDrag(payload: { cardId: string; event: PointerEvent }) {
  if (props.layout !== 'grid') return
  const slot = packedMobileGrid.value.slotsById[payload.cardId]
  selectedEditCardId.value = payload.cardId
  gridDraggingCardId.value = payload.cardId
  gridDragPointerStart.value = { x: payload.event.clientX, y: payload.event.clientY }
  gridDragStartSlot.value = {
    x: slot?.x ?? 0,
    y: slot?.y ?? 0,
    width: slot?.width ?? 170,
    height: slot?.height ?? 170
  }
  gridDragVisualPos.value = { x: slot?.x ?? 0, y: slot?.y ?? 0 }
  gridSnapTarget.value = slot ?? null
  gridDragTargetId.value = null
  gridDragStartIndex.value = props.cards.findIndex((card) => card.id === payload.cardId)
  lastGridSwapPointer.value = { x: payload.event.clientX, y: payload.event.clientY }
}

function startCardResize(payload: { cardId: string; event: PointerEvent }) {
  const card = props.cards.find((c) => c.id === payload.cardId)
  if (!card) return
  selectedEditCardId.value = card.id
  const currentPreset = getCardSizePreset(resolveCardSizePresetId(card))
  const gridSlot = props.layout === 'grid' ? packedMobileGrid.value.slotsById[card.id] : null
  const startWidth = props.layout === 'grid' && gridSlot ? gridSlot.width : (card.width || currentPreset.width)
  const startHeight = props.layout === 'grid' && gridSlot ? gridSlot.height : (card.height ?? currentPreset.height)

  resizingCardId.value = card.id
  freeformPreviewCards.value = null
  resizeOrigin.value = {
    startPointerX: payload.event.clientX,
    startPointerY: payload.event.clientY,
    startWidth,
    startHeight
  }
  resizePreviewRect.value = {
    cardId: card.id,
    width: startWidth,
    height: startHeight,
    presetId: currentPreset.id
  }
}

function handleCanvasPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement | null
  if (target?.closest('[data-card-id], button, input, textarea, select, [data-no-pan]')) return
  showAddMenu.value = false
  showLinkInput.value = false
  if (props.layout !== 'freeform') return
  isPanning.value = true
  panOffset.value = {
    startPointerX: event.clientX,
    startPointerY: event.clientY,
    startPanX: props.settings.panX,
    startPanY: props.settings.panY
  }
}

function handlePointerMove(event: PointerEvent) {
  if (resizingCardId.value) {
    const zoom = props.layout === 'freeform' ? (props.settings.zoom || 1) : 1
    const dx = (event.clientX - resizeOrigin.value.startPointerX) / zoom
    const dy = (event.clientY - resizeOrigin.value.startPointerY) / zoom
    const rawW = resizeOrigin.value.startWidth + dx
    const rawH = resizeOrigin.value.startHeight + dy

    if (props.layout === 'grid') {
      const maxGridW = Math.max(240, gridContainerWidth.value)
      const clampedW = Math.round(Math.min(maxGridW, Math.max(120, rawW)))
      const clampedH = Math.round(Math.min(620, Math.max(82, rawH)))
      const unit = packedMobileGrid.value.unitSize
      const gap = packedMobileGrid.value.gap
      const twoColW = 2 * unit + gap
      const fourColW = 4 * unit + 3 * gap
      const estWidth = Math.abs(clampedW - fourColW) < Math.abs(clampedW - twoColW) ? 432 : 288
      const estRows = Math.max(1, Math.min(4, Math.round((clampedH + gap) / (unit + gap))))
      const estHeight = estRows === 1 ? 168 : estRows === 2 ? 264 : 408
      const nearest = findNearestCardSizePreset(estWidth, estHeight)
      resizePreviewRect.value = {
        cardId: resizingCardId.value,
        width: clampedW,
        height: clampedH,
        presetId: nearest.id
      }
      return
    }

    const clamped = clampCardDimensions(rawW, rawH)
    const nearest = findNearestCardSizePreset(clamped.width, clamped.height)
    resizePreviewRect.value = {
      cardId: resizingCardId.value,
      width: clamped.width,
      height: clamped.height ?? 264,
      presetId: nearest.id
    }
    freeformPreviewCards.value = reflowFreeformCardsAfterResizePreview(
      props.cards,
      resizingCardId.value,
      clamped.width,
      clamped.height ?? 264,
      24,
      props.settings.gridSnap
    )
    return
  }

  if (gridDraggingCardId.value) {
    const dx = event.clientX - gridDragPointerStart.value.x
    const dy = event.clientY - gridDragPointerStart.value.y
    const maxDragX = Math.max(0, gridContainerWidth.value - gridDragStartSlot.value.width)
    const nextX = Math.max(0, Math.min(maxDragX, gridDragStartSlot.value.x + dx))
    const nextY = gridDragStartSlot.value.y + dy
    gridDragVisualPos.value = { x: nextX, y: nextY }

    const draggedId = gridDraggingCardId.value
    const draggedCard = props.cards.find((c) => c.id === draggedId)
    if (!draggedCard) return

    const cx = nextX + gridDragStartSlot.value.width / 2
    const nowMs = Date.now()

    const slots = Object.values(packedMobileGrid.value.slotsById).filter((s) => s.cardId !== draggedId)
    const hit = findGridDropTarget({
      x: nextX,
      y: nextY,
      width: gridDragStartSlot.value.width,
      height: gridDragStartSlot.value.height
    }, slots, packedMobileGrid.value.gap)
    const originalSlot = gridDragStartSlot.value
    const originalOverlapX = Math.max(0, Math.min(nextX + originalSlot.width, originalSlot.x + originalSlot.width) - Math.max(nextX, originalSlot.x))
    const originalOverlapY = Math.max(0, Math.min(nextY + originalSlot.height, originalSlot.y + originalSlot.height) - Math.max(nextY, originalSlot.y))
    const originalOverlapRatio = originalOverlapX * originalOverlapY / Math.max(1, originalSlot.width * originalSlot.height)
    const originalCenterDistance = Math.hypot(
      nextX + originalSlot.width / 2 - (originalSlot.x + originalSlot.width / 2),
      nextY + originalSlot.height / 2 - (originalSlot.y + originalSlot.height / 2)
    )
    const nearOriginal = originalOverlapRatio >= 0.25
      || originalCenterDistance <= Math.min(originalSlot.width, originalSlot.height) * 0.35

    if (nearOriginal && gridDragTargetId.value) {
      gridDragTargetId.value = null
      lastGridSwapTimestamp = nowMs
      lastGridSwapPointer.value = { x: event.clientX, y: event.clientY }
      const restored = moveCardToIndex(props.cards, draggedId, gridDragStartIndex.value)
      const packed = packMobileGridCards(restored, gridContainerWidth.value, 10, props.gridColumns)
      gridSnapTarget.value = packed.slotsById[draggedId] ?? null
      emit('update:cards', restored)
      return
    }

    const pointerMoved = Math.hypot(event.clientX - lastGridSwapPointer.value.x, event.clientY - lastGridSwapPointer.value.y) >= 24

    if (hit && pointerMoved && nowMs - lastGridSwapTimestamp >= 160) {
      const draggedSlot = packedMobileGrid.value.slotsById[draggedId]
      const draggedIdx = props.cards.findIndex((c) => c.id === draggedId)
      let targetId = hit.cardId
      // If moving a 4-wide card down onto a row containing multiple 2-wide cards, move past the whole visual row cleanly
      if (draggedSlot && draggedSlot.cols === 4 && hit.rowStart > draggedSlot.rowStart) {
        const sameRowCards = slots.filter((s) => s.rowStart === hit.rowStart)
        const lastInRow = sameRowCards.reduce((best, s) => {
          const idx = props.cards.findIndex((c) => c.id === s.cardId)
          return idx > best.idx ? { idx, cardId: s.cardId } : best
        }, { idx: -1, cardId: hit.cardId })
        targetId = lastInRow.cardId
      } else if (draggedSlot && draggedSlot.cols === 4 && hit.rowStart < draggedSlot.rowStart) {
        const sameRowCards = slots.filter((s) => s.rowStart === hit.rowStart)
        const firstInRow = sameRowCards.reduce((best, s) => {
          const idx = props.cards.findIndex((c) => c.id === s.cardId)
          return idx < best.idx ? { idx, cardId: s.cardId } : best
        }, { idx: Number.POSITIVE_INFINITY, cardId: hit.cardId })
        targetId = firstInRow.cardId
      }
      const targetIdx = props.cards.findIndex((c) => c.id === targetId)
      if (draggedIdx !== targetIdx && targetIdx >= 0 && targetId !== gridDragTargetId.value) {
        lastGridSwapTimestamp = nowMs
        lastGridSwapPointer.value = { x: event.clientX, y: event.clientY }
        gridDragTargetId.value = targetId
        const reordered = reorderCards(props.cards, draggedId, targetId)
        const packed = packMobileGridCards(reordered, gridContainerWidth.value, 10, props.gridColumns)
        gridSnapTarget.value = packed.slotsById[draggedId] ?? hit
        emit('update:cards', reordered)
        return
      }
    }
    gridSnapTarget.value = gridDragTargetId.value
      ? packedMobileGrid.value.slotsById[draggedId] ?? null
      : hit ?? packedMobileGrid.value.slotsById[draggedId] ?? null

    const preset = getCardSizePreset(resolveCardSizePresetId(draggedCard))
    let nextCards = props.cards
    if (preset.mobileCols === 2 && gridContainerWidth.value > 0) {
      const ratio = Math.max(0, Math.min(1, cx / gridContainerWidth.value))
      const nextStart: 1 | 2 | 3 = ratio < 0.34 ? 1 : ratio < 0.66 ? 2 : 3
      if (draggedCard.mobileColStart !== nextStart) {
        nextCards = props.cards.map((c) => (
          c.id === draggedCard.id ? { ...c, mobileColStart: nextStart } : c
        ))
        emit('update:cards', nextCards)
      }
    }
    const packed = packMobileGridCards(nextCards, gridContainerWidth.value, 10, props.gridColumns)
    gridSnapTarget.value = gridDragTargetId.value
      ? packed.slotsById[draggedId] ?? null
      : hit ?? packed.slotsById[draggedId] ?? null
    return
  }

  if (draggingCardId.value) {
    const zoom = props.settings.zoom || 1
    const dx = (event.clientX - dragOffset.value.startPointerX) / zoom
    const dy = (event.clientY - dragOffset.value.startPointerY) / zoom
    dragVisualDelta.value = { x: dx, y: dy }
    const rawTarget = snapCardPosition(
      dragOffset.value.startCardX + dx,
      dragOffset.value.startCardY + dy,
      props.settings.gridSnap
    )
    const resolved = reflowFreeformCardsAfterMove(
      props.cards,
      draggingCardId.value,
      rawTarget.x,
      rawTarget.y,
      24,
      props.settings.gridSnap
    )
    const finalCard = resolved.find((card) => card.id === draggingCardId.value)
    const originalCard = props.cards.find((card) => card.id === draggingCardId.value)
    if (finalCard) dragSnapTarget.value = { x: finalCard.x, y: finalCard.y }
    freeformPreviewCards.value = originalCard
      ? resolved.map((card) => (
          card.id === draggingCardId.value
            ? { ...card, x: originalCard.x, y: originalCard.y, updatedAt: originalCard.updatedAt }
            : card
        ))
      : resolved
    return
  }

  if (isPanning.value) {
    const dx = event.clientX - panOffset.value.startPointerX
    const dy = event.clientY - panOffset.value.startPointerY
    const viewportWidth = viewportRef.value?.clientWidth ?? 0
    emit('update:settings', {
      ...props.settings,
      panX: Math.round(wrapCanvasPanX(
        panOffset.value.startPanX + dx,
        props.cards,
        viewportWidth,
        props.settings.zoom || 1
      )),
      panY: Math.round(panOffset.value.startPanY + dy)
    })
  }
}

function handleTouchMove(event: TouchEvent) {
  if (!draggingCardId.value && !resizingCardId.value && !gridDraggingCardId.value && !isPanning.value) return
  const touch = event.touches[0]
  if (!touch) return
  event.preventDefault()
  handlePointerMove({ clientX: touch.clientX, clientY: touch.clientY } as PointerEvent)
}

function handlePointerUp() {
  if (draggingCardId.value && dragSnapTarget.value) {
    const targetId = draggingCardId.value
    const snapped = dragSnapTarget.value
    draggingCardId.value = null
    dragVisualDelta.value = { x: 0, y: 0 }
    dragSnapTarget.value = null
    freeformPreviewCards.value = null
    emit('update:cards', reflowFreeformCardsAfterMove(
      props.cards,
      targetId,
      snapped.x,
      snapped.y,
      24,
      props.settings.gridSnap
    ))
  } else {
    draggingCardId.value = null
    dragVisualDelta.value = { x: 0, y: 0 }
    dragSnapTarget.value = null
    freeformPreviewCards.value = null
  }

  if (resizingCardId.value && resizePreviewRect.value) {
    const { cardId, presetId } = resizePreviewRect.value
    const resizedCards = props.cards.map((card) => (
      card.id === cardId ? applyCardSizePreset(card, presetId) : card
    ))
    const finalCards = props.layout === 'freeform'
      ? reflowFreeformCardsAfterResize(resizedCards, cardId, 24, props.settings.gridSnap)
      : resizedCards
    resizingCardId.value = null
    resizePreviewRect.value = null
    freeformPreviewCards.value = null
    emit('update:cards', finalCards)
  } else {
    resizingCardId.value = null
    resizePreviewRect.value = null
    freeformPreviewCards.value = null
  }

  gridDraggingCardId.value = null
  gridSnapTarget.value = null
  gridDragTargetId.value = null
  isPanning.value = false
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
  addCard('material', {
    x: snapped.x,
    y: snapped.y,
    title: '新想法',
    material: { kind: 'note', summary: '' }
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
    addCard('material', {
      title: extractHostname(text),
      material: { kind: 'link', url: text, summary: '' }
    })
  } else {
    addCard('material', {
      title: '剪贴板记录',
      material: { kind: 'note', summary: text }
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
    addCard('material', {
      title: extractHostname(text),
      material: { kind: 'link', url: text, summary: '' }
    })
  }
}

function handleDocumentPointerDown(event: PointerEvent) {
  if (!showAddMenu.value && !showLinkInput.value) return
  const target = event.target as Node | null
  if (desktopAddAreaRef.value && target && !desktopAddAreaRef.value.contains(target)) {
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
  if (typeof ResizeObserver !== 'undefined' && gridRef.value) {
    gridObserver = new ResizeObserver(() => updateMobileGridWidth())
    gridObserver.observe(gridRef.value)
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
  gridObserver?.disconnect()
  if (cardMotionTimer !== undefined) window.clearTimeout(cardMotionTimer)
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
    aria-label="Kubo 学习画布"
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
            v-if="isEditing"
            type="button"
            data-testid="finish-editing-button"
            class="pointer-events-auto rounded-full bg-[#02A3FE] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_8px_22px_rgba(2,163,254,0.32)] transition hover:bg-[#0090e3] active:scale-95"
            @click="emit('update:isEditing', false)"
          >
            完成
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
        :suppress-transition="draggingCardId === card.id || resizingCardId === card.id"
        :is-editing="isEditing"
        :is-selected="isEditing && selectedEditCardId === card.id"
        :is-search-match="matchedCardIdSet.has(card.id)"
        :is-active-search-match="activeMatchId === card.id"
        @select-card="selectedEditCardId = $event"
        @edit-details="editingDetailCardId = $event"
        @drag-start="startCardDrag"
        @resize-start="startCardResize"
        @update-card="updateCard"
        @delete-card="deleteCard"
        @ask-kubo="emit('ask-kubo', $event)"
        @follow-link="emit('follow-link', $event)"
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
        @select-card="selectedEditCardId = $event"
        @edit-details="editingDetailCardId = $event"
        @grid-drag-start="startGridCardDrag"
        @resize-start="startCardResize"
        @update-card="updateCard"
        @delete-card="deleteCard"
        @ask-kubo="emit('ask-kubo', $event)"
        @follow-link="emit('follow-link', $event)"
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
          <h2 class="text-base font-semibold text-zinc-900 dark:text-zinc-100">从一份课表开始，或保持空白</h2>
          <p class="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Kubor 会根据画布上的课表与材料了解你的节奏；不上课也可以直接跳过，随时粘贴链接、图片或想法。
          </p>
          <div class="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              data-testid="onboarding-create-schedule"
              class="min-h-[44px] rounded-2xl bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-[#02A3FE] dark:hover:bg-[#0091e4]"
              @click="handleStartWithSchedule"
            >
              创建我的课表
            </button>
            <button
              type="button"
              data-testid="onboarding-skip"
              class="min-h-[44px] rounded-2xl bg-white/80 px-4 text-xs font-medium text-zinc-700 transition hover:bg-white dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
              @click="handleSkipOnboarding"
            >
              跳过
            </button>
          </div>
        </div>
      </div>
    </Transition>

    <!-- Bonjour-Style Bottom Preset Card Size Dock -->
    <Teleport to="body">
      <div
        data-no-pan
        class="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4"
      >
        <Transition
          enter-active-class="transition duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
          enter-from-class="opacity-0 translate-y-4 scale-95"
          enter-to-class="opacity-100 translate-y-0 scale-100"
          leave-active-class="transition duration-150 ease-in"
          leave-from-class="opacity-100 translate-y-0 scale-100"
          leave-to-class="opacity-0 translate-y-3 scale-95"
        >
          <div
            v-if="isEditing && selectedEditCard"
            data-testid="card-preset-size-dock"
            class="pointer-events-auto"
          >
            <div class="kubo-glass relative flex items-center rounded-[28px] p-2">
              <span
                aria-hidden="true"
                data-testid="preset-sliding-pill"
                class="pointer-events-none absolute top-2 left-2 h-11 w-11 rounded-2xl bg-[#02A3FE] shadow-[0_6px_16px_rgba(2,163,254,0.35)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                :style="{ transform: `translateX(${activePresetIndex * 48}px)` }"
              ></span>

              <button
                v-for="preset in CARD_SIZE_PRESETS"
                :key="preset.id"
                type="button"
                :data-testid="`size-preset-${preset.id}`"
                :title="preset.label"
                :aria-label="`设为${preset.label}`"
                :aria-pressed="activePresetId === preset.id"
                class="relative z-10 mr-1 last:mr-0 flex h-11 w-11 items-center justify-center rounded-2xl transition-colors duration-200 hover:scale-105 active:scale-95"
                :class="activePresetId === preset.id ? 'text-white' : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
                @click="applyPresetToSelected(preset.id)"
              >
                <span
                  class="flex flex-col justify-between rounded-[6px] p-1 transition-colors"
                  :class="activePresetId === preset.id ? 'bg-white/25' : 'bg-zinc-900/8 dark:bg-white/12'"
                  :style="{
                    width: preset.id === 'xs' ? '22px' : preset.id === 'sm' ? '22px' : preset.id === 'strip' ? '28px' : preset.id === 'md' ? '28px' : preset.id === 'tall' ? '18px' : '26px',
                    height: preset.id === 'xs' ? '13px' : preset.id === 'sm' ? '22px' : preset.id === 'strip' ? '13px' : preset.id === 'md' ? '20px' : preset.id === 'tall' ? '27px' : '26px'
                  }"
                >
                  <span class="h-[2px] w-2/3 rounded-full" :class="activePresetId === preset.id ? 'bg-white' : 'bg-zinc-500/60 dark:bg-zinc-300/70'"></span>
                  <span class="h-[2px] w-1/2 rounded-full" :class="activePresetId === preset.id ? 'bg-white/80' : 'bg-zinc-400/50 dark:bg-zinc-400/50'"></span>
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
            placeholder="输入网页链接 https://..."
            class="min-w-0 flex-1 rounded-xl bg-white/80 px-2.5 py-2 text-xs text-zinc-900 focus:outline-none dark:bg-zinc-800/85 dark:text-zinc-100"
            @keydown.enter="addLinkMaterial"
          />
          <button
            type="button"
            class="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-white dark:bg-[#02A3FE]"
            @click="addLinkMaterial"
          >
            放入
          </button>
          <button
            type="button"
            aria-label="关闭链接输入"
            class="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-white"
            @click="showLinkInput = false"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </Transition>

      <Transition
        enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        enter-from-class="opacity-0 translate-y-3 scale-95"
        enter-to-class="opacity-100 translate-y-0 scale-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-y-0 scale-100"
        leave-to-class="opacity-0 translate-y-2 scale-95"
      >
        <div
          v-if="showBottomAddButton && showAddMenu"
          data-testid="desktop-add-popover"
          class="kubo-glass absolute bottom-full left-0 mb-3 flex w-60 flex-col rounded-3xl p-1.5"
        >
          <button type="button" class="flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="addCard('schedule')">
            <Calendar class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 课表卡片
          </button>
          <button type="button" class="flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="addCard('clock-course')">
            <Clock class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 时间与当前课程
          </button>
          <button type="button" class="flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="addCard('goal')">
            <Target class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 学习目标
          </button>
          <button type="button" class="flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="addCard('material', { title: '随手笔记', material: { kind: 'note', summary: '' } })">
            <FileText class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 随手笔记
          </button>
          <button type="button" class="flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="triggerLinkInput">
            <Link2 class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 放入链接
          </button>
          <button type="button" class="flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="triggerImagePicker">
            <ImagePlus class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 放入图片
          </button>
          <button
            v-if="canScreenCapture"
            type="button"
            class="flex min-h-[40px] w-full items-center gap-2.5 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="emit('trigger-capture'); showAddMenu = false"
          >
            <Camera class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 截取或识别图片
          </button>

          <div class="my-1 border-t border-zinc-900/6 dark:border-white/10"></div>
          <button
            type="button"
            data-testid="toggle-edit-controls"
            class="flex min-h-[40px] w-full items-center justify-between rounded-2xl px-3 text-left text-xs font-medium transition"
            :class="isEditing ? 'bg-[#02A3FE]/15 text-[#02A3FE]' : 'text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10'"
            @click="emit('update:isEditing', !isEditing); showAddMenu = false"
          >
            <span class="inline-flex items-center gap-2.5">
              <SlidersHorizontal class="h-4 w-4" />
              {{ isEditing ? '退出调整卡片' : '调整卡片大小与删除' }}
            </span>
          </button>
        </div>
      </Transition>

      <button
        v-if="showBottomAddButton"
        type="button"
        data-testid="canvas-add-button"
        aria-label="在画布上添加对象或调整卡片"
        :aria-expanded="showAddMenu"
        class="kubo-glass flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full text-zinc-800 transition-transform hover:scale-105 active:scale-95 dark:text-zinc-100"
        @click="showAddMenu = !showAddMenu; showLinkInput = false"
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
