import { CARD_SIZE_PRESETS } from './kubo-card-presets'
import {
  KUBO_GRID_SIZE,
  type CanvasCard,
  type KuboWorkspaceRegion
} from './kubo-canvas-types'

export const KUBO_WORKSPACE_EDGE_PADDING = KUBO_GRID_SIZE

function ceilToGrid(value: number): number {
  return Math.ceil(value / KUBO_GRID_SIZE) * KUBO_GRID_SIZE
}

function snapToGrid(value: number): number {
  return Math.round(value / KUBO_GRID_SIZE) * KUBO_GRID_SIZE
}

export function getKuboWorkspaceMinimumSize(
  cards: CanvasCard[],
  region?: KuboWorkspaceRegion | null
): { width: number; height: number } {
  const maxCardWidth = cards.length > 0
    ? Math.max(...cards.map((card) => card.width))
    : Math.max(...CARD_SIZE_PRESETS.map((preset) => preset.width))
  const maxCardHeight = cards.length > 0
    ? Math.max(...cards.map((card) => card.height ?? 264))
    : Math.max(...CARD_SIZE_PRESETS.map((preset) => preset.height))

  let width = maxCardWidth + KUBO_WORKSPACE_EDGE_PADDING * 2
  let height = maxCardHeight + KUBO_WORKSPACE_EDGE_PADDING * 2

  if (region) {
    for (const card of cards) {
      if (!isCardFullyInsideWorkspace(card, region)) continue
      width = Math.max(width, card.x + card.width - region.x + KUBO_WORKSPACE_EDGE_PADDING)
      height = Math.max(height, card.y + (card.height ?? 264) - region.y + KUBO_WORKSPACE_EDGE_PADDING)
    }
  }

  return {
    width: ceilToGrid(width),
    height: ceilToGrid(height)
  }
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

  const minimum = getKuboWorkspaceMinimumSize(cards)
  const width = Math.max(minimum.width, Math.round(candidate.width ?? minimum.width))
  const height = Math.max(minimum.height, Math.round(candidate.height ?? minimum.height))
  return {
    x: snapToGrid(candidate.x ?? 0),
    y: snapToGrid(candidate.y ?? 0),
    width: ceilToGrid(width),
    height: ceilToGrid(height)
  }
}

export function createKuboWorkspaceRegion(
  cards: CanvasCard[],
  preferred?: { x: number; y: number }
): KuboWorkspaceRegion {
  const minimum = getKuboWorkspaceMinimumSize(cards)
  return {
    x: snapToGrid(preferred?.x ?? 96),
    y: snapToGrid(preferred?.y ?? 120),
    width: minimum.width,
    height: minimum.height
  }
}

export function isCardFullyInsideWorkspace(
  card: CanvasCard,
  region: KuboWorkspaceRegion
): boolean {
  return card.x >= region.x
    && card.y >= region.y
    && card.x + card.width <= region.x + region.width
    && card.y + (card.height ?? 264) <= region.y + region.height
}

export function isCardFullyOutsideWorkspace(
  card: CanvasCard,
  region: KuboWorkspaceRegion
): boolean {
  return card.x + card.width <= region.x
    || card.y + (card.height ?? 264) <= region.y
    || card.x >= region.x + region.width
    || card.y >= region.y + region.height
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
  const minimum = getKuboWorkspaceMinimumSize(cards, region)
  return {
    ...region,
    width: ceilToGrid(Math.max(minimum.width, width)),
    height: ceilToGrid(Math.max(minimum.height, height))
  }
}
