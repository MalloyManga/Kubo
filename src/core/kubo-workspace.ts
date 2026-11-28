import { CARD_SIZE_PRESETS, getCardSizePreset } from './kubo-card-presets'
import {
  KUBO_GRID_SIZE,
  resolveCardSizePresetId,
  type CanvasCard,
  type KuboWorkspaceRegion
} from './kubo-canvas-types'

export const KUBO_WORKSPACE_EDGE_PADDING = KUBO_GRID_SIZE

interface CardBox {
  x: number
  y: number
  width: number
  height: number
}

function ceilToGrid(value: number): number {
  return Math.ceil(value / KUBO_GRID_SIZE) * KUBO_GRID_SIZE
}

function floorToGrid(value: number): number {
  return Math.floor(value / KUBO_GRID_SIZE) * KUBO_GRID_SIZE
}

function getCardBox(card: CanvasCard): CardBox {
  const preset = getCardSizePreset(resolveCardSizePresetId(card))
  return {
    x: card.x,
    y: card.y,
    width: preset.width,
    height: preset.height
  }
}

function getRequiredRegion(cards: CanvasCard[]): KuboWorkspaceRegion | null {
  if (cards.length === 0) return null
  const boxes = cards.map(getCardBox)
  const left = Math.min(...boxes.map((box) => box.x)) - KUBO_WORKSPACE_EDGE_PADDING
  const top = Math.min(...boxes.map((box) => box.y)) - KUBO_WORKSPACE_EDGE_PADDING
  const right = Math.max(...boxes.map((box) => box.x + box.width)) + KUBO_WORKSPACE_EDGE_PADDING
  const bottom = Math.max(...boxes.map((box) => box.y + box.height)) + KUBO_WORKSPACE_EDGE_PADDING
  const x = floorToGrid(left)
  const y = floorToGrid(top)
  return {
    x,
    y,
    width: ceilToGrid(right) - x,
    height: ceilToGrid(bottom) - y
  }
}

function getEmptyMinimumSize(): { width: number; height: number } {
  return {
    width: Math.max(...CARD_SIZE_PRESETS.map((preset) => preset.width)) + KUBO_WORKSPACE_EDGE_PADDING * 2,
    height: Math.max(...CARD_SIZE_PRESETS.map((preset) => preset.height)) + KUBO_WORKSPACE_EDGE_PADDING * 2
  }
}

export function getKuboWorkspaceMinimumSize(
  cards: CanvasCard[],
  region?: KuboWorkspaceRegion | null
): { width: number; height: number } {
  const scopedCards = region
    ? cards.filter((card) => !isCardFullyOutsideWorkspace(card, region))
    : cards
  const required = getRequiredRegion(scopedCards)
  if (required) return { width: required.width, height: required.height }
  return getEmptyMinimumSize()
}

export function normalizeKuboWorkspaceRegion(
  value: unknown,
  cards: CanvasCard[] = []
): KuboWorkspaceRegion | null {
  if (!value || typeof value !== 'object') return null
  const candidate = value as Partial<KuboWorkspaceRegion>
  if (![candidate.x, candidate.y, candidate.width, candidate.height].every((item) => Number.isFinite(item))) {
    return null
  }

  const current: KuboWorkspaceRegion = {
    x: Number(candidate.x),
    y: Number(candidate.y),
    width: Number(candidate.width),
    height: Number(candidate.height)
  }
  const overlappingCards = cards.filter((card) => !isCardFullyOutsideWorkspace(card, current))
  const required = getRequiredRegion(overlappingCards)
  const minimum = getEmptyMinimumSize()
  const left = required ? Math.min(current.x, required.x) : current.x
  const top = required ? Math.min(current.y, required.y) : current.y
  const right = Math.max(
    current.x + current.width,
    required ? required.x + required.width : left + minimum.width,
    left + minimum.width
  )
  const bottom = Math.max(
    current.y + current.height,
    required ? required.y + required.height : top + minimum.height,
    top + minimum.height
  )
  const x = floorToGrid(left)
  const y = floorToGrid(top)
  return {
    x,
    y,
    width: ceilToGrid(right) - x,
    height: ceilToGrid(bottom) - y
  }
}

export function createKuboWorkspaceRegion(
  cards: CanvasCard[],
  preferred?: { x: number; y: number }
): KuboWorkspaceRegion {
  const required = getRequiredRegion(cards)
  if (required) return required
  const minimum = getEmptyMinimumSize()
  const x = floorToGrid(preferred?.x ?? 96)
  const y = floorToGrid(preferred?.y ?? 120)
  return {
    x,
    y,
    width: ceilToGrid(minimum.width),
    height: ceilToGrid(minimum.height)
  }
}

export function isCardFullyInsideWorkspace(
  card: CanvasCard,
  region: KuboWorkspaceRegion
): boolean {
  const box = getCardBox(card)
  return box.x >= region.x + KUBO_WORKSPACE_EDGE_PADDING
    && box.y >= region.y + KUBO_WORKSPACE_EDGE_PADDING
    && box.x + box.width <= region.x + region.width - KUBO_WORKSPACE_EDGE_PADDING
    && box.y + box.height <= region.y + region.height - KUBO_WORKSPACE_EDGE_PADDING
}

export function isCardFullyOutsideWorkspace(
  card: CanvasCard,
  region: KuboWorkspaceRegion
): boolean {
  const box = getCardBox(card)
  return box.x + box.width <= region.x - KUBO_WORKSPACE_EDGE_PADDING
    || box.y + box.height <= region.y - KUBO_WORKSPACE_EDGE_PADDING
    || box.x >= region.x + region.width + KUBO_WORKSPACE_EDGE_PADDING
    || box.y >= region.y + region.height + KUBO_WORKSPACE_EDGE_PADDING
}

export function doesCardCrossWorkspaceBoundary(
  card: CanvasCard,
  region: KuboWorkspaceRegion
): boolean {
  return !isCardFullyInsideWorkspace(card, region) && !isCardFullyOutsideWorkspace(card, region)
}

export function getKuboWorkspaceCardIds(
  cards: CanvasCard[],
  region: KuboWorkspaceRegion | null
): string[] {
  if (!region) return cards.map((card) => card.id)
  return cards.filter((card) => isCardFullyInsideWorkspace(card, region)).map((card) => card.id)
}

export function moveKuboWorkspaceRegion(
  region: KuboWorkspaceRegion,
  cards: CanvasCard[],
  deltaX: number,
  deltaY: number,
  now = new Date().toISOString()
): { region: KuboWorkspaceRegion; cards: CanvasCard[] } {
  const nextRegion = {
    ...region,
    x: snapToGrid(region.x + deltaX),
    y: snapToGrid(region.y + deltaY)
  }
  const actualDeltaX = nextRegion.x - region.x
  const actualDeltaY = nextRegion.y - region.y
  const insideIds = new Set(getKuboWorkspaceCardIds(cards, region))
  return {
    region: nextRegion,
    cards: cards.map((card) => (
      insideIds.has(card.id)
        ? { ...card, x: card.x + actualDeltaX, y: card.y + actualDeltaY, updatedAt: now }
        : card
    ))
  }
}

export function resizeKuboWorkspaceRegion(
  region: KuboWorkspaceRegion,
  cards: CanvasCard[],
  width: number,
  height: number
): KuboWorkspaceRegion {
  const overlappingCards = cards.filter((card) => !isCardFullyOutsideWorkspace(card, region))
  const required = getRequiredRegion(overlappingCards)
  const minimum = getEmptyMinimumSize()
  const left = required ? Math.min(region.x, required.x) : region.x
  const top = required ? Math.min(region.y, required.y) : region.y
  const right = Math.max(
    left + width,
    required ? required.x + required.width : left + minimum.width,
    left + minimum.width
  )
  const bottom = Math.max(
    top + height,
    required ? required.y + required.height : top + minimum.height,
    top + minimum.height
  )
  const x = floorToGrid(left)
  const y = floorToGrid(top)
  return {
    x,
    y,
    width: ceilToGrid(right) - x,
    height: ceilToGrid(bottom) - y
  }
}

function snapToGrid(value: number): number {
  return Math.round(value / KUBO_GRID_SIZE) * KUBO_GRID_SIZE
}
