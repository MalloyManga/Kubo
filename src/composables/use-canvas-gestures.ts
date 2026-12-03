import { computed, ref, type ComputedRef, type Ref } from 'vue'
import {
  applyCardSizePreset,
  clampCanvasPanToBounds,
  clampCardDimensions,
  findGridDropTarget,
  findNearestCardSizePreset,
  getCardSizePreset,
  moveCardToIndex,
  packMobileGridCards,
  reflowFreeformCardsAfterMove,
  reflowFreeformCardsAfterResize,
  reflowFreeformCardsAfterResizePreview,
  reorderCards,
  resolveCardSizePresetId,
  snapCardPosition,
  type CanvasCard,
  type CanvasSettings,
  type CardSizePresetId,
  type EffectiveCanvasLayout,
  type KuboWorkspaceRegion,
  type MobileGridPackResult
} from '../core/kubo-canvas'
import { doesCardCrossWorkspaceBoundary } from '../core/kubo-workspace'

interface CanvasGestureProps {
  cards: CanvasCard[]
  settings: CanvasSettings
  layout: EffectiveCanvasLayout
  gridColumns: 2 | 4 | 6 | 12
  kuborWorkspace?: KuboWorkspaceRegion | null
  readLockedCardIds?: ReadonlySet<string>
  onCardOperation?: () => void
}
interface CanvasGestureEmit {
  (event: 'update:cards', cards: CanvasCard[]): void
  (event: 'update:settings', settings: CanvasSettings): void
}

export function useCanvasGestures(
  props: CanvasGestureProps,
  emit: CanvasGestureEmit,
  packedMobileGrid: ComputedRef<MobileGridPackResult>,
  gridContainerWidth: Ref<number>,
  viewportRef: Ref<HTMLElement | null>
) {
  const draggingCardId = ref<string | null>(null)
  const dragVisualDelta = ref({ x: 0, y: 0 })
  const dragSnapTarget = ref<{ x: number; y: number } | null>(null)
  const dragOffset = ref({ startPointerX: 0, startPointerY: 0, startCardX: 0, startCardY: 0 })
  const gridDraggingCardId = ref<string | null>(null)
  const gridDragPointerStart = ref({ x: 0, y: 0 })
  const gridDragStartSlot = ref({ x: 0, y: 0, width: 170, height: 170 })
  const gridDragVisualPos = ref({ x: 0, y: 0 })
  const gridSnapTarget = ref<MobileGridPackResult['slotsById'][string] | null>(null)
  const gridDragTargetId = ref<string | null>(null)
  const gridDragStartIndex = ref(0)
  let lastGridSwapTimestamp = 0
  const lastGridSwapPointer = ref({ x: 0, y: 0 })
  const resizingCardId = ref<string | null>(null)
  const resizePreviewRect = ref<{ cardId: string; width: number; height: number; presetId: CardSizePresetId } | null>(null)
  const freeformPreviewCards = ref<CanvasCard[] | null>(null)
  const resizeOrigin = ref({ startPointerX: 0, startPointerY: 0, startWidth: 288, startHeight: 264 })
  const isPanning = ref(false)
  const isCanvasDragging = ref(false)
  const panOffset = ref({ startPointerX: 0, startPointerY: 0, startPanX: 0, startPanY: 0 })
  const freeformBoundary = ref({ left: false, right: false, top: false, bottom: false })
  const workspaceRejected = ref(false)
  const workspaceReturningCardId = ref<string | null>(null)
  let workspaceReturnFrame: number | undefined
  let boundaryFadeTimer: ReturnType<typeof setTimeout> | undefined

  function clearBoundaryState() {
    if (boundaryFadeTimer !== undefined) globalThis.clearTimeout(boundaryFadeTimer)
    boundaryFadeTimer = undefined
    freeformBoundary.value = { left: false, right: false, top: false, bottom: false }
  }

  function showBoundaryState(boundary: typeof freeformBoundary.value) {
    if (boundaryFadeTimer !== undefined) globalThis.clearTimeout(boundaryFadeTimer)
    if (!boundary.left && !boundary.right && !boundary.top && !boundary.bottom) {
      clearBoundaryState()
      return
    }
    freeformBoundary.value = boundary
    boundaryFadeTimer = setTimeout(clearBoundaryState, 160)
  }

  function clampCurrentPanToBounds() {
    if (props.layout !== 'freeform') return
    const viewportWidth = viewportRef.value?.clientWidth ?? 0
    const viewportHeight = viewportRef.value?.clientHeight ?? 0
    if (viewportWidth <= 0 || viewportHeight <= 0) return
    const clamped = clampCanvasPanToBounds(
      { x: props.settings.panX, y: props.settings.panY },
      props.cards,
      viewportWidth,
      viewportHeight,
      props.settings.zoom || 1
    )
    clearBoundaryState()
    if (clamped.panX !== props.settings.panX || clamped.panY !== props.settings.panY) {
      emit('update:settings', {
        ...props.settings,
        panX: Math.round(clamped.panX),
        panY: Math.round(clamped.panY)
      })
    }
  }

  const draggingCard = computed(() => props.cards.find((card) => card.id === draggingCardId.value) ?? null)
  const resizingCard = computed(() => props.cards.find((card) => card.id === resizingCardId.value) ?? null)
  const resizeSnapPreset = computed(() => resizePreviewRect.value ? getCardSizePreset(resizePreviewRect.value.presetId) : null)

  function startCardDrag(payload: { cardId: string; event: PointerEvent }) {
    if (props.layout !== 'freeform' || workspaceReturningCardId.value) return
    const card = props.cards.find((item) => item.id === payload.cardId)
    if (!card || props.readLockedCardIds?.has(card.id)) return
    props.onCardOperation?.()
    draggingCardId.value = card.id
    workspaceRejected.value = false
    freeformPreviewCards.value = null
    dragVisualDelta.value = { x: 0, y: 0 }
    dragSnapTarget.value = { x: card.x, y: card.y }
    dragOffset.value = { startPointerX: payload.event.clientX, startPointerY: payload.event.clientY, startCardX: card.x, startCardY: card.y }
  }

  function startGridCardDrag(payload: { cardId: string; event: PointerEvent }) {
    if (props.layout !== 'grid') return
    const slot = packedMobileGrid.value.slotsById[payload.cardId]
    props.onCardOperation?.()
    gridDraggingCardId.value = payload.cardId
    gridDragPointerStart.value = { x: payload.event.clientX, y: payload.event.clientY }
    gridDragStartSlot.value = { x: slot?.x ?? 0, y: slot?.y ?? 0, width: slot?.width ?? 170, height: slot?.height ?? 170 }
    gridDragVisualPos.value = { x: slot?.x ?? 0, y: slot?.y ?? 0 }
    gridSnapTarget.value = slot ?? null
    gridDragTargetId.value = null
    gridDragStartIndex.value = props.cards.findIndex((card) => card.id === payload.cardId)
    lastGridSwapPointer.value = { x: payload.event.clientX, y: payload.event.clientY }
  }

  function startCardResize(payload: { cardId: string; event: PointerEvent }) {
    const card = props.cards.find((item) => item.id === payload.cardId)
    if (!card || props.readLockedCardIds?.has(card.id)) return
    props.onCardOperation?.()
    const currentPreset = getCardSizePreset(resolveCardSizePresetId(card))
    const gridSlot = props.layout === 'grid' ? packedMobileGrid.value.slotsById[card.id] : null
    const startWidth = props.layout === 'grid' && gridSlot ? gridSlot.width : (card.width || currentPreset.width)
    const startHeight = props.layout === 'grid' && gridSlot ? gridSlot.height : (card.height ?? currentPreset.height)
    resizingCardId.value = card.id
    freeformPreviewCards.value = null
    resizeOrigin.value = { startPointerX: payload.event.clientX, startPointerY: payload.event.clientY, startWidth, startHeight }
    resizePreviewRect.value = { cardId: card.id, width: startWidth, height: startHeight, presetId: currentPreset.id }
  }

  function handleCanvasPointerDown(event: PointerEvent) {
    const target = event.target as HTMLElement | null
    if (target?.closest('[data-card-id], button, input, textarea, select, [data-no-pan]')) return
    if (props.layout !== 'freeform') return
    isPanning.value = true
    isCanvasDragging.value = false
    panOffset.value = { startPointerX: event.clientX, startPointerY: event.clientY, startPanX: props.settings.panX, startPanY: props.settings.panY }
  }

  function handlePointerMove(event: PointerEvent) {
    // Touch drags are handled by touchmove because pointer capture is unreliable in embedded Android webviews.
    if (event.pointerType === 'touch') return
    if (workspaceReturningCardId.value) return
    if (resizingCardId.value) {
      const zoom = props.layout === 'freeform' ? (props.settings.zoom || 1) : 1
      const rawW = resizeOrigin.value.startWidth + (event.clientX - resizeOrigin.value.startPointerX) / zoom
      const rawH = resizeOrigin.value.startHeight + (event.clientY - resizeOrigin.value.startPointerY) / zoom
      if (props.layout === 'grid') {
        const maxGridW = Math.max(240, gridContainerWidth.value)
        const clampedW = Math.round(Math.min(maxGridW, Math.max(120, rawW)))
        const clampedH = Math.round(Math.min(620, Math.max(82, rawH)))
        const unit = packedMobileGrid.value.unitSize
        const gap = packedMobileGrid.value.gap
        const twoColW = 2 * unit + gap
        const fourColW = 4 * unit + 3 * gap
        const estimatedWidth = Math.abs(clampedW - fourColW) < Math.abs(clampedW - twoColW) ? 432 : 288
        const estimatedRows = Math.max(1, Math.min(4, Math.round((clampedH + gap) / (unit + gap))))
        const estimatedHeight = estimatedRows === 1 ? 168 : estimatedRows === 2 ? 264 : 408
        resizePreviewRect.value = { cardId: resizingCardId.value, width: clampedW, height: clampedH, presetId: findNearestCardSizePreset(estimatedWidth, estimatedHeight).id }
        return
      }
      const clamped = clampCardDimensions(rawW, rawH)
      resizePreviewRect.value = { cardId: resizingCardId.value, width: clamped.width, height: clamped.height ?? 264, presetId: findNearestCardSizePreset(clamped.width, clamped.height).id }
      const resizedPreview = reflowFreeformCardsAfterResizePreview(props.cards, resizingCardId.value, clamped.width, clamped.height ?? 264, 24, props.settings.gridSnap)
      freeformPreviewCards.value = resizedPreview === props.cards ? null : resizedPreview
      return
    }

    if (gridDraggingCardId.value) {
      const dx = event.clientX - gridDragPointerStart.value.x
      const dy = event.clientY - gridDragPointerStart.value.y
      const nextX = Math.max(0, Math.min(Math.max(0, gridContainerWidth.value - gridDragStartSlot.value.width), gridDragStartSlot.value.x + dx))
      const nextY = gridDragStartSlot.value.y + dy
      gridDragVisualPos.value = { x: nextX, y: nextY }
      const draggedId = gridDraggingCardId.value
      const draggedCard = props.cards.find((card) => card.id === draggedId)
      if (!draggedCard) return
      const centerX = nextX + gridDragStartSlot.value.width / 2
      const nowMs = Date.now()
      const slots = Object.values(packedMobileGrid.value.slotsById).filter((slot) => slot.cardId !== draggedId)
      const hit = findGridDropTarget({ x: nextX, y: nextY, width: gridDragStartSlot.value.width, height: gridDragStartSlot.value.height }, slots, packedMobileGrid.value.gap)
      const original = gridDragStartSlot.value
      const overlapX = Math.max(0, Math.min(nextX + original.width, original.x + original.width) - Math.max(nextX, original.x))
      const overlapY = Math.max(0, Math.min(nextY + original.height, original.y + original.height) - Math.max(nextY, original.y))
      const nearOriginal = overlapX * overlapY / Math.max(1, original.width * original.height) >= 0.25
        || Math.hypot(nextX + original.width / 2 - (original.x + original.width / 2), nextY + original.height / 2 - (original.y + original.height / 2)) <= Math.min(original.width, original.height) * 0.35
      if (nearOriginal && gridDragTargetId.value) {
        gridDragTargetId.value = null
        lastGridSwapTimestamp = nowMs
        lastGridSwapPointer.value = { x: event.clientX, y: event.clientY }
        const restored = moveCardToIndex(props.cards, draggedId, gridDragStartIndex.value)
        gridSnapTarget.value = packMobileGridCards(restored, gridContainerWidth.value, 10, props.gridColumns).slotsById[draggedId] ?? null
        emit('update:cards', restored)
        return
      }
      const pointerMoved = Math.hypot(event.clientX - lastGridSwapPointer.value.x, event.clientY - lastGridSwapPointer.value.y) >= 24
      // Hysteresis prevents one dragged card from swapping across several slots during a single touch sample.
      if (hit && pointerMoved && nowMs - lastGridSwapTimestamp >= 160) {
        const draggedSlot = packedMobileGrid.value.slotsById[draggedId]
        const draggedIndex = props.cards.findIndex((card) => card.id === draggedId)
        let targetId = hit.cardId
        if (draggedSlot && draggedSlot.cols === 4 && hit.rowStart > draggedSlot.rowStart) {
          const lastInRow = slots.filter((slot) => slot.rowStart === hit.rowStart).reduce((best, slot) => {
            const index = props.cards.findIndex((card) => card.id === slot.cardId)
            return index > best.index ? { index, cardId: slot.cardId } : best
          }, { index: -1, cardId: hit.cardId })
          targetId = lastInRow.cardId
        } else if (draggedSlot && draggedSlot.cols === 4 && hit.rowStart < draggedSlot.rowStart) {
          const firstInRow = slots.filter((slot) => slot.rowStart === hit.rowStart).reduce((best, slot) => {
            const index = props.cards.findIndex((card) => card.id === slot.cardId)
            return index < best.index ? { index, cardId: slot.cardId } : best
          }, { index: Number.POSITIVE_INFINITY, cardId: hit.cardId })
          targetId = firstInRow.cardId
        }
        const targetIndex = props.cards.findIndex((card) => card.id === targetId)
        if (draggedIndex !== targetIndex && targetIndex >= 0 && targetId !== gridDragTargetId.value) {
          lastGridSwapTimestamp = nowMs
          lastGridSwapPointer.value = { x: event.clientX, y: event.clientY }
          gridDragTargetId.value = targetId
          const reordered = reorderCards(props.cards, draggedId, targetId)
          gridSnapTarget.value = packMobileGridCards(reordered, gridContainerWidth.value, 10, props.gridColumns).slotsById[draggedId] ?? hit
          emit('update:cards', reordered)
          return
        }
      }
      const preset = getCardSizePreset(resolveCardSizePresetId(draggedCard))
      let nextCards = props.cards
      if (preset.mobileCols === 2 && gridContainerWidth.value > 0) {
        const ratio = Math.max(0, Math.min(1, centerX / gridContainerWidth.value))
        const nextStart: 1 | 2 | 3 = ratio < 0.34 ? 1 : ratio < 0.66 ? 2 : 3
        if (draggedCard.mobileColStart !== nextStart) {
          nextCards = props.cards.map((card) => card.id === draggedCard.id ? { ...card, mobileColStart: nextStart } : card)
          emit('update:cards', nextCards)
        }
      }
      gridSnapTarget.value = gridDragTargetId.value ? packMobileGridCards(nextCards, gridContainerWidth.value, 10, props.gridColumns).slotsById[draggedId] ?? null : hit ?? packedMobileGrid.value.slotsById[draggedId] ?? null
      return
    }

    if (draggingCardId.value) {
      const zoom = props.settings.zoom || 1
      const dx = (event.clientX - dragOffset.value.startPointerX) / zoom
      const dy = (event.clientY - dragOffset.value.startPointerY) / zoom
      dragVisualDelta.value = { x: dx, y: dy }
      const rawTarget = snapCardPosition(dragOffset.value.startCardX + dx, dragOffset.value.startCardY + dy, props.settings.gridSnap)
      const resolved = reflowFreeformCardsAfterMove(props.cards, draggingCardId.value, rawTarget.x, rawTarget.y, 24, props.settings.gridSnap)
      const finalCard = resolved.find((card) => card.id === draggingCardId.value)
      const originalCard = props.cards.find((card) => card.id === draggingCardId.value)
      if (finalCard && props.kuborWorkspace && doesCardCrossWorkspaceBoundary(finalCard, props.kuborWorkspace)) {
        workspaceRejected.value = true
        if (originalCard) dragSnapTarget.value = { x: originalCard.x, y: originalCard.y }
      } else if (finalCard) {
        workspaceRejected.value = false
        dragSnapTarget.value = { x: finalCard.x, y: finalCard.y }
      }
      if (resolved === props.cards) {
        freeformPreviewCards.value = null
      } else {
        freeformPreviewCards.value = originalCard ? resolved.map((card) => card.id === draggingCardId.value ? { ...card, x: originalCard.x, y: originalCard.y, updatedAt: originalCard.updatedAt } : card) : resolved
      }
      return
    }

    if (isPanning.value) {
      const dx = event.clientX - panOffset.value.startPointerX
      const dy = event.clientY - panOffset.value.startPointerY
      if (!isCanvasDragging.value && Math.hypot(dx, dy) >= 4) isCanvasDragging.value = true
      const clamped = clampCanvasPanToBounds(
        {
          x: panOffset.value.startPanX + dx,
          y: panOffset.value.startPanY + dy
        },
        props.cards,
        viewportRef.value?.clientWidth ?? 0,
        viewportRef.value?.clientHeight ?? 0,
        props.settings.zoom || 1
      )
      emit('update:settings', {
        ...props.settings,
        panX: Math.round(clamped.panX),
        panY: Math.round(clamped.panY)
      })
      showBoundaryState(clamped.boundary)
    }
  }

  function handleTouchMove(event: TouchEvent) {
    if (!draggingCardId.value && !resizingCardId.value && !gridDraggingCardId.value && !isPanning.value) return
    const touch = event.touches[0]
    if (!touch) return
    // Pointer capture is not consistent across embedded Android webviews, so touch drags also listen globally.
    event.preventDefault()
    handlePointerMove({ clientX: touch.clientX, clientY: touch.clientY } as PointerEvent)
  }

  function clearDragState() {
    draggingCardId.value = null
    dragVisualDelta.value = { x: 0, y: 0 }
    dragSnapTarget.value = null
    freeformPreviewCards.value = null
    workspaceRejected.value = false
  }

  function returnDraggedCardToOrigin() {
    const cardId = draggingCardId.value
    if (!cardId) return
    workspaceReturningCardId.value = cardId
    const from = { ...dragVisualDelta.value }
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const duration = reduceMotion ? 0 : 180
    const startedAt = performance.now()
    const animate = (now: number) => {
      const progress = duration === 0 ? 1 : Math.min(1, Math.max(0, (now - startedAt) / duration))
      const eased = 1 - (1 - progress) ** 3
      dragVisualDelta.value = { x: from.x * (1 - eased), y: from.y * (1 - eased) }
      if (progress < 1) {
        workspaceReturnFrame = requestAnimationFrame(animate)
        return
      }
      workspaceReturnFrame = undefined
      workspaceReturningCardId.value = null
      clearDragState()
    }
    workspaceReturnFrame = requestAnimationFrame(animate)
  }

  function handlePointerUp() {
    if (workspaceReturningCardId.value) return
    if (draggingCardId.value) {
      if (workspaceRejected.value) {
        returnDraggedCardToOrigin()
        return
      }
      if (dragSnapTarget.value) {
        const targetId = draggingCardId.value
        const snapped = dragSnapTarget.value
        emit('update:cards', reflowFreeformCardsAfterMove(props.cards, targetId, snapped.x, snapped.y, 24, props.settings.gridSnap))
      }
    }
    clearDragState()
    if (resizingCardId.value && resizePreviewRect.value) {
      const { cardId, presetId } = resizePreviewRect.value
      const resized = props.cards.map((card) => card.id === cardId ? applyCardSizePreset(card, presetId) : card)
      emit('update:cards', props.layout === 'freeform' ? reflowFreeformCardsAfterResize(resized, cardId, 24, props.settings.gridSnap) : resized)
    }
    resizingCardId.value = null
    resizePreviewRect.value = null
    gridDraggingCardId.value = null
    gridSnapTarget.value = null
    gridDragTargetId.value = null
    isPanning.value = false
    isCanvasDragging.value = false
    clearBoundaryState()
  }

  function dispose() {
    if (workspaceReturnFrame !== undefined) cancelAnimationFrame(workspaceReturnFrame)
  }

  return {
    dispose,
    clampCurrentPanToBounds, clearBoundaryState, dragSnapTarget, dragVisualDelta, draggingCard,
    draggingCardId, freeformBoundary, freeformPreviewCards, gridDraggingCardId, gridDragVisualPos,
    gridSnapTarget, handleCanvasPointerDown, handlePointerMove, handlePointerUp, handleTouchMove,
    isPanning, isCanvasDragging, resizePreviewRect, resizeSnapPreset, resizingCard, resizingCardId, startCardDrag,
    startCardResize, startGridCardDrag
  }
}
