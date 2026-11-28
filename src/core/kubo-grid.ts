import { getCardSizePreset } from './kubo-card-presets'
import { resolveCardSizePresetId, type CanvasCard } from './kubo-canvas-types'

export interface MobileGridSlot {
  cardId: string
  x: number
  y: number
  width: number
  height: number
  colStart: number
  rowStart: number
  cols: 2 | 4
  rows: 1 | 2 | 3 | 4
}

export interface GridDropRect {
  x: number
  y: number
  width: number
  height: number
}

export interface MobileGridPackResult {
  slotsById: Record<string, MobileGridSlot>
  orderedIds: string[]
  unitSize: number
  gap: number
  containerHeight: number
}

export function findGridDropTarget(
  dragged: GridDropRect,
  slots: readonly MobileGridSlot[],
  gap = 10
): MobileGridSlot | null {
  let best: MobileGridSlot | null = null
  let bestScore = Number.NEGATIVE_INFINITY
  const draggedCenterX = dragged.x + dragged.width / 2
  const draggedCenterY = dragged.y + dragged.height / 2
  const snapDistance = Math.max(dragged.width, dragged.height) * 0.75

  for (const slot of slots) {
    const overlapX = Math.max(0, Math.min(dragged.x + dragged.width, slot.x + slot.width) - Math.max(dragged.x, slot.x))
    const overlapY = Math.max(0, Math.min(dragged.y + dragged.height, slot.y + slot.height) - Math.max(dragged.y, slot.y))
    const overlapRatio = overlapX * overlapY / Math.max(1, Math.min(dragged.width * dragged.height, slot.width * slot.height))
    const centerDistance = Math.hypot(slot.x + slot.width / 2 - draggedCenterX, slot.y + slot.height / 2 - draggedCenterY)
    const centerInside = draggedCenterX >= slot.x - gap
      && draggedCenterX <= slot.x + slot.width + gap
      && draggedCenterY >= slot.y - gap
      && draggedCenterY <= slot.y + slot.height + gap
    const eligible = overlapRatio >= 0.2 || centerInside || centerDistance <= snapDistance
    if (!eligible) continue
    const score = overlapRatio * 1000 + (centerInside ? 200 : 0) - centerDistance / 1000
    if (score > bestScore) {
      best = slot
      bestScore = score
    }
  }

  return best
}

function isAreaFree(
  occupancy: boolean[][],
  rowStart: number,
  colStart: number,
  rows: number,
  cols: number,
  columnCount: number
): boolean {
  if (colStart < 0 || colStart + cols > columnCount) return false
  for (let r = rowStart; r < rowStart + rows; r += 1) {
    const row = occupancy[r]
    if (!row) continue
    for (let c = colStart; c < colStart + cols; c += 1) {
      if (row[c]) return false
    }
  }
  return true
}

function occupyArea(
  occupancy: boolean[][],
  rowStart: number,
  colStart: number,
  rows: number,
  cols: number,
  columnCount: number
) {
  for (let r = rowStart; r < rowStart + rows; r += 1) {
    if (!occupancy[r]) occupancy[r] = Array.from({ length: columnCount }, () => false)
    for (let c = colStart; c < colStart + cols; c += 1) {
      occupancy[r][c] = true
    }
  }
}

export function packMobileGridCards(
  cards: CanvasCard[],
  containerWidth: number,
  gap = 10,
  columnCount: 2 | 4 | 6 | 12 = 4
): MobileGridPackResult {
  const safeWidth = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 358
  const unitSize = Math.max(64, (safeWidth - gap * (columnCount - 1)) / columnCount)
  const occupancy: boolean[][] = []
  const slotsById: Record<string, MobileGridSlot> = {}
  const orderedIds: string[] = []
  let maxBottom = 0

  for (const card of cards) {
    const preset = getCardSizePreset(resolveCardSizePresetId(card))
    const cols: 2 | 4 = preset.mobileCols
    const rows: 1 | 2 | 3 | 4 = preset.mobileRows
    const preferredCol = cols === 2 && card.mobileColStart
      ? columnCount === 6
        ? (card.mobileColStart - 1) * 2
        : card.mobileColStart - 1
      : null

    let placedRow = 0
    let placedCol = 0
    let found = false

    for (let r = 0; !found && r < 200; r += 1) {
      const candidateCols = cols === 4
        ? columnCount === 12
          ? [0, 4, 8]
          : [0]
        : preferredCol !== null
          ? [preferredCol]
          : columnCount === 12
            ? [0, 2, 4, 6, 8, 10, 1, 3, 5, 7, 9, 11]
            : columnCount === 6
              ? [0, 2, 4, 1, 3]
              : [0, 2, 1]

      for (const c of candidateCols) {
        if (isAreaFree(occupancy, r, c, rows, cols, columnCount)) {
          placedRow = r
          placedCol = c
          found = true
          break
        }
      }
    }

    occupyArea(occupancy, placedRow, placedCol, rows, cols, columnCount)

    const x = Math.round(placedCol * (unitSize + gap))
    const y = Math.round(placedRow * (unitSize + gap))
    const width = Math.round(cols * unitSize + (cols - 1) * gap)
    const height = Math.round(rows * unitSize + (rows - 1) * gap)

    slotsById[card.id] = {
      cardId: card.id,
      x,
      y,
      width,
      height,
      colStart: placedCol,
      rowStart: placedRow,
      cols,
      rows
    }
    orderedIds.push(card.id)
    maxBottom = Math.max(maxBottom, y + height)
  }

  return {
    slotsById,
    orderedIds,
    unitSize,
    gap,
    containerHeight: maxBottom
  }
}
