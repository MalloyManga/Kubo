import { describe, expect, it } from 'vitest'
import {
  DEFAULT_HANDWRITING_HEIGHT,
  DEFAULT_HANDWRITING_WIDTH,
  classifyHandwritingPointer,
  createEmptyHandwritingData,
  createHandwritingHistory,
  createInitialImageLayerPlacement,
  eraseStrokesAtPoint,
  getPenStrokeOptions,
  getStrokeOutlinePoints,
  getSvgPathFromStroke,
  hasRealPressureData,
  normalizeHandwritingData,
  normalizeImageCrop,
  normalizeMarqueeRect,
  pushHandwritingSnapshot,
  redoHandwritingHistory,
  undoHandwritingHistory
} from './handwriting'
import {
  buildCanvasContextSummary,
  createCanvasCard,
  filterCanvasCards
} from './kubo-canvas'
import type { HandwritingStroke } from './kubo-canvas-types'

function sampleStroke(overrides: Partial<HandwritingStroke> = {}): HandwritingStroke {
  return {
    id: 'stroke-1',
    tool: 'ballpoint',
    color: '#18181B',
    size: 4.5,
    points: [
      { x: 100, y: 120, p: 0.5, t: 1 },
      { x: 140, y: 125, p: 0.5, t: 10 },
      { x: 190, y: 140, p: 0.5, t: 22 }
    ],
    ...overrides
  }
}

describe('handwriting core', () => {
  it('supports ballpoint, fountain, and pencil stroke generation with automatic pressure handling', () => {
    const flatStroke = sampleStroke()
    expect(hasRealPressureData(flatStroke.points)).toBe(false)
    expect(getPenStrokeOptions('ballpoint', 4.5, false).simulatePressure).toBe(true)
    expect(getPenStrokeOptions('fountain', 7.5, true).simulatePressure).toBe(false)
    expect(getPenStrokeOptions('fountain', 7.5, true).thinning).toBeGreaterThan(
      getPenStrokeOptions('ballpoint', 4.5, false).thinning ?? 0
    )

    const pressureStroke = sampleStroke({
      tool: 'fountain',
      points: [
        { x: 50, y: 50, p: 0.2 },
        { x: 80, y: 60, p: 0.72 },
        { x: 120, y: 70, p: 0.88 }
      ]
    })
    expect(hasRealPressureData(pressureStroke.points)).toBe(true)

    for (const tool of ['ballpoint', 'fountain', 'pencil'] as const) {
      const outline = getStrokeOutlinePoints(sampleStroke({ tool }))
      expect(outline.length).toBeGreaterThan(4)
      expect(getSvgPathFromStroke(outline)).toMatch(/^M .* Z$/)
    }
  })

  it('classifies pen vs finger pointers automatically and enforces palm rejection', () => {
    // Active stylus always draws / erases / marquees depending on tool
    expect(classifyHandwritingPointer({
      pointerType: 'pen',
      activePenDown: true,
      sawPenInput: true,
      activeTouchCount: 0,
      tool: 'ballpoint'
    })).toBe('draw')

    // Palm resting while stylus is down must be ignored
    expect(classifyHandwritingPointer({
      pointerType: 'touch',
      activePenDown: true,
      sawPenInput: true,
      activeTouchCount: 1,
      tool: 'ballpoint'
    })).toBe('ignore-palm')

    // Once stylus has been detected, single-finger touch pans/zooms
    expect(classifyHandwritingPointer({
      pointerType: 'touch',
      activePenDown: false,
      sawPenInput: true,
      activeTouchCount: 1,
      tool: 'ballpoint'
    })).toBe('pan-zoom')

    // When no stylus has been detected yet, single-finger touch can write, while two fingers pan/zoom
    expect(classifyHandwritingPointer({
      pointerType: 'touch',
      activePenDown: false,
      sawPenInput: false,
      activeTouchCount: 1,
      tool: 'fountain'
    })).toBe('draw')

    expect(classifyHandwritingPointer({
      pointerType: 'touch',
      activePenDown: false,
      sawPenInput: false,
      activeTouchCount: 2,
      tool: 'fountain'
    })).toBe('pan-zoom')

    // Marquee selection tool stays marquee for pen & fallback finger
    expect(classifyHandwritingPointer({
      pointerType: 'pen',
      activePenDown: true,
      sawPenInput: true,
      activeTouchCount: 0,
      tool: 'select'
    })).toBe('marquee')
  })

  it('erases intersecting strokes and supports immutable undo/redo history', () => {
    const strokeA = sampleStroke({ id: 'a' })
    const strokeB = sampleStroke({
      id: 'b',
      points: [
        { x: 500, y: 500, p: 0.5 },
        { x: 560, y: 510, p: 0.5 }
      ]
    })

    const afterErase = eraseStrokesAtPoint([strokeA, strokeB], { x: 145, y: 127 }, 18)
    expect(afterErase.map((s) => s.id)).toEqual(['b'])

    let history = createHandwritingHistory(createEmptyHandwritingData())
    history = pushHandwritingSnapshot(history, { strokes: [strokeA], imageLayers: [] })
    history = pushHandwritingSnapshot(history, { strokes: [strokeA, strokeB], imageLayers: [] })
    expect(history.present.strokes).toHaveLength(2)

    history = undoHandwritingHistory(history)
    expect(history.present.strokes.map((s) => s.id)).toEqual(['a'])

    history = redoHandwritingHistory(history)
    expect(history.present.strokes.map((s) => s.id)).toEqual(['a', 'b'])
  })

  it('normalizes marquee rectangles, image layers, and persisted handwriting data cleanly', () => {
    expect(normalizeMarqueeRect({ x: 100, y: 100 }, { x: 104, y: 105 })).toBeNull()
    expect(normalizeMarqueeRect({ x: 300, y: 400 }, { x: 120, y: 180 })).toEqual({
      x: 120,
      y: 180,
      width: 180,
      height: 220
    })

    const placement = createInitialImageLayerPlacement(2400, 1600, DEFAULT_HANDWRITING_WIDTH, DEFAULT_HANDWRITING_HEIGHT, 'img-1', 'data:image/png;base64,AAA')
    expect(placement.width).toBeLessThanOrEqual(DEFAULT_HANDWRITING_WIDTH * 0.62)
    expect(normalizeImageCrop({ x: -0.2, y: 0.2, width: 1.5, height: 0.5 })).toEqual({
      x: 0,
      y: 0.2,
      width: 1,
      height: 0.5
    })

    const sanitized = normalizeHandwritingData({
      canvasWidth: 1200,
      canvasHeight: 840,
      strokes: [sampleStroke()],
      imageLayers: [placement, { id: 'bad', dataUrl: 'http://evil.example/a.png', x: 0, y: 0, width: 100, height: 100 }],
      excerpts: [{ id: 'ex-1', text: '微积分链式法则要点', createdAt: '2026-12-01T10:00:00.000Z' }],
      thumbnailDataUrl: 'data:image/png;base64,thumb'
    })
    expect(sanitized.strokes).toHaveLength(1)
    expect(sanitized.imageLayers).toHaveLength(1)
    expect(sanitized.excerpts).toHaveLength(1)
    expect(sanitized.thumbnailDataUrl).toBe('data:image/png;base64,thumb')
  })

  it('integrates handwriting cards into Kubo canvas creation, search, and context summary', () => {
    const card = createCanvasCard('handwriting', {
      title: '高等数学手写笔记',
      handwritingData: {
        ...createEmptyHandwritingData(),
        strokes: [sampleStroke()],
        excerpts: [{ id: 'ex-1', text: '洛必达法则适用条件', createdAt: '2026-12-01T10:00:00.000Z' }]
      }
    })
    expect(card.type).toBe('handwriting')
    expect(card.handwritingData?.strokes).toHaveLength(1)
    expect(filterCanvasCards([card], '洛必达')).toHaveLength(1)
    expect(buildCanvasContextSummary([card], '')).toContain('高等数学手写笔记')
    expect(buildCanvasContextSummary([card], '')).toContain('洛必达法则适用条件')
  })
})
