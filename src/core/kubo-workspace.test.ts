import { describe, expect, it } from 'vitest'
import { CARD_SIZE_PRESETS } from './kubo-card-presets'
import { createCanvasCard } from './kubo-canvas'
import {
  createKuboWorkspaceRegion,
  doesCardCrossWorkspaceBoundary,
  getKuboWorkspaceCardIds,
  getKuboWorkspaceMinimumSize,
  isCardFullyInsideWorkspace,
  isCardFullyOutsideWorkspace,
  moveKuboWorkspaceRegion,
  normalizeKuboWorkspaceRegion,
  resizeKuboWorkspaceRegion
} from './kubo-workspace'

describe('Kubo workspace geometry', () => {
  it('creates an empty workspace from the largest card preset with visible edge padding', () => {
    const region = createKuboWorkspaceRegion([])
    const maxWidth = Math.max(...CARD_SIZE_PRESETS.map((preset) => preset.width))
    const maxHeight = Math.max(...CARD_SIZE_PRESETS.map((preset) => preset.height))

    expect(region.width).toBeGreaterThanOrEqual(maxWidth + 48)
    expect(region.height).toBeGreaterThanOrEqual(maxHeight + 48)
    expect(region.width % 24).toBe(0)
    expect(region.height % 24).toBe(0)
  })

  it('uses the largest current card when calculating the minimum size', () => {
    const card = createCanvasCard('material', { width: 640, height: 620 })
    const minimum = getKuboWorkspaceMinimumSize([card])

    expect(minimum.width).toBeGreaterThanOrEqual(688)
    expect(minimum.height).toBeGreaterThanOrEqual(668)
  })

  it('distinguishes fully inside, fully outside, and boundary-crossing cards', () => {
    const region = { x: 0, y: 0, width: 400, height: 300 }
    const inside = createCanvasCard('goal', { x: 24, y: 24, width: 240, height: 168 })
    const outside = createCanvasCard('goal', { x: 500, y: 24, width: 240, height: 168 })
    const crossing = createCanvasCard('goal', { x: 350, y: 24, width: 240, height: 168 })

    expect(isCardFullyInsideWorkspace(inside, region)).toBe(true)
    expect(isCardFullyOutsideWorkspace(outside, region)).toBe(true)
    expect(doesCardCrossWorkspaceBoundary(crossing, region)).toBe(true)
  })

  it('returns only cards fully inside the workspace as tool IDs', () => {
    const region = { x: 0, y: 0, width: 400, height: 300 }
    const inside = createCanvasCard('goal', { x: 24, y: 24, width: 240, height: 168 })
    const crossing = createCanvasCard('goal', { x: 350, y: 24, width: 240, height: 168 })
    const outside = createCanvasCard('goal', { x: 500, y: 24, width: 240, height: 168 })

    expect(getKuboWorkspaceCardIds([inside, crossing, outside], region)).toEqual([inside.id])
    expect(getKuboWorkspaceCardIds([inside], null)).toEqual([inside.id])
  })

  it('moves inside cards with the workspace and leaves outside cards unchanged', () => {
    const region = { x: 0, y: 0, width: 400, height: 300 }
    const inside = createCanvasCard('goal', { x: 24, y: 24, width: 240, height: 168 })
    const outside = createCanvasCard('goal', { x: 500, y: 24, width: 240, height: 168 })
    const moved = moveKuboWorkspaceRegion(region, [inside, outside], 48, 24, '2026-11-28T00:00:00.000Z')

    expect(moved.region).toEqual({ x: 48, y: 24, width: 400, height: 300 })
    expect(moved.cards[0]).toMatchObject({ id: inside.id, x: 72, y: 48 })
    expect(moved.cards[1]).toEqual(outside)
  })

  it('clamps workspace resizing to the contained cards and grid units', () => {
    const card = createCanvasCard('material', { x: 300, y: 200, width: 640, height: 620 })
    const region = { x: 0, y: 0, width: 1000, height: 1000 }
    const resized = resizeKuboWorkspaceRegion(region, [card], 100, 100)

    expect(resized.width).toBeGreaterThanOrEqual(964)
    expect(resized.height).toBeGreaterThanOrEqual(844)
    expect(resized.width % 24).toBe(0)
    expect(resized.height % 24).toBe(0)
  })

  it('normalizes invalid stored regions to null', () => {
    expect(normalizeKuboWorkspaceRegion(null)).toBeNull()
    expect(normalizeKuboWorkspaceRegion({ x: 'bad', y: 0, width: 100, height: 100 })).toBeNull()
  })
})
