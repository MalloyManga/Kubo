import { getCardSizePreset } from './kubo-card-presets'
import {
  KUBO_GRID_SIZE,
  resolveCardSizePresetId,
  snapCoordinate,
  type CanvasCard
} from './kubo-canvas-types'

interface FreeformCardBox {
  x: number
  y: number
  width: number
  height: number
}

function getFreeformCardBox(card: CanvasCard): FreeformCardBox {
  const preset = getCardSizePreset(resolveCardSizePresetId(card))
  return {
    x: card.x,
    y: card.y,
    width: card.width || preset.width,
    height: card.height ?? preset.height
  }
}

function freeformBoxesOverlap(a: FreeformCardBox, b: FreeformCardBox, gap: number): boolean {
  return a.x < b.x + b.width + gap
    && a.x + a.width + gap > b.x
    && a.y < b.y + b.height + gap
    && a.y + a.height + gap > b.y
}

function reflowFreeformCardsForBox(
  cards: CanvasCard[],
  movedCardId: string,
  movedBox: FreeformCardBox,
  gap = 24,
  gridSnap = true,
  commitMovedCard = true
): CanvasCard[] {
  const movedCard = cards.find((card) => card.id === movedCardId)
  if (!movedCard) return cards

  const snappedX = snapCoordinate(movedBox.x, gridSnap)
  const snappedY = snapCoordinate(movedBox.y, gridSnap)
  const snappedBox = { ...movedBox, x: snappedX, y: snappedY }
  const hasOverlap = cards.some((card) => card.id !== movedCardId && freeformBoxesOverlap(snappedBox, getFreeformCardBox(card), gap))
  if (!hasOverlap) {
    if (!commitMovedCard) return cards
    const now = new Date().toISOString()
    return cards.map((card) => card.id === movedCardId ? { ...card, x: snappedX, y: snappedY, updatedAt: now } : card)
  }

  const next = cards.map((card) => ({ ...card }))
  const boxes = new Map(next.map((card) => [card.id, getFreeformCardBox(card)]))
  const queue: string[] = [movedCardId]
  const iterations = new Map<string, number>()
  const now = new Date().toISOString()

  if (commitMovedCard) {
    const target = next.find((card) => card.id === movedCardId)!
    target.x = snapCoordinate(movedBox.x, gridSnap)
    target.y = snapCoordinate(movedBox.y, gridSnap)
    target.updatedAt = now
  }

  boxes.set(movedCardId, {
    ...movedBox,
    x: snapCoordinate(movedBox.x, gridSnap),
    y: snapCoordinate(movedBox.y, gridSnap)
  })

  while (queue.length > 0) {
    const moverId = queue.shift()!
    const moverBox = boxes.get(moverId)
    if (!moverBox) continue

    for (const other of next) {
      if (other.id === moverId) continue
      const otherBox = boxes.get(other.id) ?? getFreeformCardBox(other)
      if (!freeformBoxesOverlap(moverBox, otherBox, gap)) continue

      const count = iterations.get(other.id) ?? 0
      if (count >= 32) continue
      iterations.set(other.id, count + 1)

      const overlapX = Math.min(moverBox.x + moverBox.width, otherBox.x + otherBox.width)
        - Math.max(moverBox.x, otherBox.x)
      const overlapY = Math.min(moverBox.y + moverBox.height, otherBox.y + otherBox.height)
        - Math.max(moverBox.y, otherBox.y)

      if (overlapX < overlapY) {
        const left = moverBox.x - otherBox.width - gap
        const right = moverBox.x + moverBox.width + gap
        other.x = snapCoordinate(
          Math.abs(left - otherBox.x) < Math.abs(right - otherBox.x) ? left : right,
          gridSnap
        )
      } else {
        const up = moverBox.y - otherBox.height - gap
        const down = moverBox.y + moverBox.height + gap
        other.y = snapCoordinate(
          Math.abs(up - otherBox.y) < Math.abs(down - otherBox.y) ? up : down,
          gridSnap
        )
      }

      if (commitMovedCard) other.updatedAt = now
      boxes.set(other.id, { ...otherBox, x: other.x, y: other.y })
      queue.push(other.id)
    }
  }

  // Cyclic card clusters can survive displacement; resolve the remaining overlaps deterministically.
  for (let pass = 0; pass < Math.max(64, next.length * 16); pass += 1) {
    let resolved = false
    outer: for (let aIndex = 0; aIndex < next.length; aIndex += 1) {
      for (let bIndex = aIndex + 1; bIndex < next.length; bIndex += 1) {
        const a = next[aIndex]
        const b = next[bIndex]
        const aBox = boxes.get(a.id) ?? getFreeformCardBox(a)
        const bBox = boxes.get(b.id) ?? getFreeformCardBox(b)
        if (!freeformBoxesOverlap(aBox, bBox, gap)) continue

        const moving = a.id === movedCardId ? b : b.id === movedCardId ? a : b
        const stationary = moving === a ? b : a
        const stationaryBox = boxes.get(stationary.id) ?? getFreeformCardBox(stationary)
        moving.y = snapCoordinate(stationaryBox.y + stationaryBox.height + gap, gridSnap)
        if (commitMovedCard) moving.updatedAt = now
        boxes.set(moving.id, { ...getFreeformCardBox(moving), y: moving.y })
        resolved = true
        break outer
      }
    }
    if (!resolved) break
  }

  const changed = next.some((card, index) => card.x !== cards[index].x || card.y !== cards[index].y || card.updatedAt !== cards[index].updatedAt)
  if (!changed) return cards
  return next.map((card, index) => {
    const original = cards[index]
    return card.x === original.x && card.y === original.y && card.updatedAt === original.updatedAt ? original : card
  })
}

export function reflowFreeformCardsAfterMove(
  cards: CanvasCard[],
  movedCardId: string,
  x: number,
  y: number,
  gap = 24,
  gridSnap = true,
  commitMovedCard = true
): CanvasCard[] {
  const card = cards.find((item) => item.id === movedCardId)
  if (!card) return cards
  const box = getFreeformCardBox(card)
  return reflowFreeformCardsForBox(cards, movedCardId, { ...box, x, y }, gap, gridSnap, commitMovedCard)
}

export function reflowFreeformCardsAfterResizePreview(
  cards: CanvasCard[],
  resizedCardId: string,
  width: number,
  height: number,
  gap = 24,
  gridSnap = true
): CanvasCard[] {
  const card = cards.find((item) => item.id === resizedCardId)
  if (!card) return cards
  const box = getFreeformCardBox(card)
  return reflowFreeformCardsForBox(cards, resizedCardId, { ...box, width, height }, gap, gridSnap, false)
}

export function reflowFreeformCardsAfterResize(
  cards: CanvasCard[],
  resizedCardId: string,
  gap = 24,
  gridSnap = true
): CanvasCard[] {
  const card = cards.find((item) => item.id === resizedCardId)
  if (!card) return cards
  return reflowFreeformCardsForBox(cards, resizedCardId, getFreeformCardBox(card), gap, gridSnap, true)
}

export function findFreeCardPosition(
  cards: CanvasCard[],
  width: number,
  height: number,
  preferredX = 96,
  preferredY = 120,
  gap = 24,
  gridSnap = true
): { x: number; y: number } {
  const stepX = Math.max(width + gap, KUBO_GRID_SIZE)
  const stepY = Math.max(height + gap, KUBO_GRID_SIZE)
  const boxes = cards.map(getFreeformCardBox)

  for (let row = 0; row < 100; row += 1) {
    for (let col = 0; col < 12; col += 1) {
      const candidate = {
        x: snapCoordinate(preferredX + col * stepX, gridSnap),
        y: snapCoordinate(preferredY + row * stepY, gridSnap),
        width,
        height
      }
      const overlaps = boxes.some((box) => freeformBoxesOverlap(candidate, box, gap))
      if (!overlaps) return { x: candidate.x, y: candidate.y }
    }
  }

  return {
    x: snapCoordinate(preferredX, gridSnap),
    y: snapCoordinate(preferredY + 100 * stepY, gridSnap)
  }
}

export function findCardPositionInViewport(
  cards: CanvasCard[],
  width: number,
  height: number,
  viewport: { left: number; top: number; right: number; bottom: number },
  preferred?: { x: number; y: number },
  gap = 24,
  gridSnap = true
): { x: number; y: number } | null {
  const grid = KUBO_GRID_SIZE
  const stepX = Math.max(width + gap, grid)
  const stepY = Math.max(height + gap, grid)
  const minX = gridSnap ? Math.ceil(viewport.left / grid) * grid : viewport.left
  const minY = gridSnap ? Math.ceil(viewport.top / grid) * grid : viewport.top
  const maxX = gridSnap ? Math.floor((viewport.right - width) / grid) * grid : viewport.right - width
  const maxY = gridSnap ? Math.floor((viewport.bottom - height) / grid) * grid : viewport.bottom - height
  if (maxX < minX || maxY < minY) return null

  const centerX = preferred?.x ?? (viewport.left + viewport.right - width) / 2
  const centerY = preferred?.y ?? (viewport.top + viewport.bottom - height) / 2
  const positions: Array<{ x: number; y: number }> = [{
    x: snapCoordinate(Math.max(minX, Math.min(maxX, centerX)), gridSnap),
    y: snapCoordinate(Math.max(minY, Math.min(maxY, centerY)), gridSnap)
  }]
  for (let y = minY; y <= maxY; y += stepY) {
    for (let x = minX; x <= maxX; x += stepX) {
      const candidate = { x: snapCoordinate(x, gridSnap), y: snapCoordinate(y, gridSnap) }
      if (!positions.some((position) => position.x === candidate.x && position.y === candidate.y)) positions.push(candidate)
      if (positions.length >= 10_000) break
    }
    if (positions.length >= 10_000) break
  }
  positions.sort((a, b) => (a.x - centerX) ** 2 + (a.y - centerY) ** 2 - ((b.x - centerX) ** 2 + (b.y - centerY) ** 2))

  const boxes = cards.map(getFreeformCardBox)
  for (const position of positions) {
    const candidate = { ...position, width, height }
    if (!boxes.some((box) => freeformBoxesOverlap(candidate, box, gap))) return position
  }
  return null
}

export const FREEFORM_HORIZONTAL_PADDING = 1600
export const FREEFORM_VERTICAL_PADDING = 1200

export interface FreeformPanBounds {
  minPanX: number
  maxPanX: number
  minPanY: number
  maxPanY: number
}

export interface FreeformBoundaryState {
  left: boolean
  right: boolean
  top: boolean
  bottom: boolean
}

export interface FreeformPanClampResult {
  panX: number
  panY: number
  boundary: FreeformBoundaryState
}

export function getFreeformPanBounds(
  cards: CanvasCard[],
  viewportWidth: number,
  viewportHeight: number,
  zoom = 1,
  horizontalPadding = FREEFORM_HORIZONTAL_PADDING,
  verticalPadding = FREEFORM_VERTICAL_PADDING
): FreeformPanBounds {
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1
  const safeViewportWidth = Math.max(0, Number.isFinite(viewportWidth) ? viewportWidth : 0)
  const safeViewportHeight = Math.max(0, Number.isFinite(viewportHeight) ? viewportHeight : 0)
  const boxes = cards.map(getFreeformCardBox)
  const emptyWidth = safeViewportWidth / safeZoom
  const emptyHeight = safeViewportHeight / safeZoom
  const minX = boxes.length > 0 ? Math.min(...boxes.map((box) => box.x)) : 0
  const maxX = boxes.length > 0 ? Math.max(...boxes.map((box) => box.x + box.width)) : emptyWidth
  const minY = boxes.length > 0 ? Math.min(...boxes.map((box) => box.y)) : 0
  const maxY = boxes.length > 0 ? Math.max(...boxes.map((box) => box.y + box.height)) : emptyHeight
  const paddingX = Math.max(0, Number.isFinite(horizontalPadding) ? horizontalPadding : FREEFORM_HORIZONTAL_PADDING)
  const paddingY = Math.max(0, Number.isFinite(verticalPadding) ? verticalPadding : FREEFORM_VERTICAL_PADDING)

  return {
    minPanX: Math.floor(safeViewportWidth - (maxX + paddingX) * safeZoom),
    maxPanX: Math.ceil(paddingX * safeZoom - minX * safeZoom),
    minPanY: Math.floor(safeViewportHeight - (maxY + paddingY) * safeZoom),
    maxPanY: Math.ceil(paddingY * safeZoom - minY * safeZoom)
  }
}

export function clampCanvasPanToBounds(
  pan: { x: number; y: number },
  cards: CanvasCard[],
  viewportWidth: number,
  viewportHeight: number,
  zoom = 1,
  horizontalPadding = FREEFORM_HORIZONTAL_PADDING,
  verticalPadding = FREEFORM_VERTICAL_PADDING
): FreeformPanClampResult {
  const bounds = getFreeformPanBounds(
    cards,
    viewportWidth,
    viewportHeight,
    zoom,
    horizontalPadding,
    verticalPadding
  )
  const requestedX = Number.isFinite(pan.x) ? pan.x : 0
  const requestedY = Number.isFinite(pan.y) ? pan.y : 0

  return {
    panX: Math.max(bounds.minPanX, Math.min(bounds.maxPanX, requestedX)),
    panY: Math.max(bounds.minPanY, Math.min(bounds.maxPanY, requestedY)),
    boundary: {
      left: requestedX > bounds.maxPanX,
      right: requestedX < bounds.minPanX,
      top: requestedY > bounds.maxPanY,
      bottom: requestedY < bounds.minPanY
    }
  }
}

export function normalizeFreeformCards(
  cards: CanvasCard[],
  gap = 24,
  gridSnap = true
): CanvasCard[] {
  let next = cards.map((card) => ({ ...card }))
  for (let index = 0; index < next.length; index += 1) {
    const card = next[index]
    next = reflowFreeformCardsForBox(next, card.id, getFreeformCardBox(card), gap, gridSnap, true)
  }
  return next
}
