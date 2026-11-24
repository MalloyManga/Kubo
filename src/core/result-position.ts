import type { CaptureRect } from './types'

export interface ResultPositionOptions {
  /** Minimum distance from the viewport edges, in CSS pixels. */
  margin?: number
  /** Distance between the capture rectangle and the result panel. */
  gap?: number
}

export interface ResultPosition {
  x: number
  y: number
}

const DEFAULT_MARGIN = 16
const DEFAULT_GAP = 12

function nonNegativeFinite(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? Math.max(0, value) : fallback
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

/**
 * Places a result panel to the right and below a capture by default.
 * Each axis independently falls back to the opposite side when needed,
 * then clamps the top-left corner to the viewport margin.
 */
export function computeResultPosition(
  rect: CaptureRect,
  panelWidth: number,
  panelHeight: number,
  viewportWidth: number,
  viewHeight: number,
  options: ResultPositionOptions = {}
): ResultPosition {
  const width = nonNegativeFinite(panelWidth, 0)
  const height = nonNegativeFinite(panelHeight, 0)
  const viewWidth = nonNegativeFinite(viewportWidth, 0)
  const viewportHeight = nonNegativeFinite(viewHeight, 0)
  const margin = nonNegativeFinite(options.margin, DEFAULT_MARGIN)
  const gap = nonNegativeFinite(options.gap, DEFAULT_GAP)

  const rectX = finiteOrZero(rect.x)
  const rectY = finiteOrZero(rect.y)
  const rectWidth = nonNegativeFinite(rect.width, 0)
  const rectHeight = nonNegativeFinite(rect.height, 0)

  // A viewport smaller than two margins cannot preserve the full margin.
  const horizontalMargin = Math.min(margin, viewWidth / 2)
  const verticalMargin = Math.min(margin, viewportHeight / 2)

  const rightX = rectX + rectWidth + gap
  const leftX = rectX - width - gap
  const preferredX = rightX + width <= viewWidth - horizontalMargin ? rightX : leftX

  const belowY = rectY + rectHeight + gap
  const aboveY = rectY - height - gap
  const preferredY = belowY + height <= viewportHeight - verticalMargin ? belowY : aboveY

  return {
    x: clamp(
      preferredX,
      horizontalMargin,
      Math.max(horizontalMargin, viewWidth - horizontalMargin - width)
    ),
    y: clamp(
      preferredY,
      verticalMargin,
      Math.max(verticalMargin, viewportHeight - verticalMargin - height)
    )
  }
}
