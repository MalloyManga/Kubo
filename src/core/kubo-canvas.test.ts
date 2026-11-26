import { describe, expect, it } from 'vitest'
import {
  appendWidgetToWorkspace,
  applyWidgetPreset,
  clampSidebarWidth,
  createDefaultWorkspace,
  createWidget,
  findNextWidgetPosition,
  loadWorkspace,
  moveWidget,
  resizeWidget,
  saveWorkspace,
  snapWidgetSpan,
  type Widget
} from './kubo-canvas'

describe('Kubo Widget workspace model', () => {
  it('stores shared spans and separate wide/compact positions without pixels', () => {
    const widget = createWidget('note', { content: { text: 'Hello' } })
    expect(widget).not.toHaveProperty('x')
    expect(widget).not.toHaveProperty('y')
    expect(widget).not.toHaveProperty('width')
    expect(widget).not.toHaveProperty('height')
    expect(widget.cols).toBe(2)
    expect(widget.rows).toBe(1)
  })

  it('finds valid positions for both 6-column and 4-column layouts', () => {
    const widgets: Widget[] = []
    for (let index = 0; index < 5; index += 1) {
      widgets.push(...appendWidgetToWorkspace(widgets, 'note', { cols: 2, rows: 1, content: { text: String(index) } }))
    }
    for (const widget of widgets) {
      expect(widget.wide.colStart).toBeGreaterThanOrEqual(1)
      expect(widget.wide.colStart + widget.cols - 1).toBeLessThanOrEqual(6)
      expect(widget.compact.colStart).toBeGreaterThanOrEqual(1)
      expect(widget.compact.colStart + widget.cols - 1).toBeLessThanOrEqual(4)
    }
    expect(findNextWidgetPosition(widgets, 4, 1, 'compact').colStart).toBe(1)
  })

  it('moves one layout without mutating the other and clamps to the grid', () => {
    const widget = createWidget('note', {
      cols: 4,
      rows: 2,
      wide: { colStart: 3, rowStart: 2 },
      compact: { colStart: 1, rowStart: 2 },
      content: { text: 'Move me' }
    })
    const moved = moveWidget(widget, 'wide', 99, 4)
    expect(moved.wide).toEqual({ colStart: 3, rowStart: 4 })
    expect(moved.compact).toEqual({ colStart: 1, rowStart: 2 })
  })

  it('resizes with the shared 2|4 by 1|2|4 span contract', () => {
    const widget = createWidget('todo', { content: { items: [] } })
    const resized = resizeWidget(widget, 4, 4)
    expect(resized.cols).toBe(4)
    expect(resized.rows).toBe(4)
    expect(applyWidgetPreset(resized, 'strip')).toMatchObject({ cols: 4, rows: 1 })
  })

  it('snaps pointer resize to the nearest allowed shared span', () => {
    const cellWidth = 180
    const cellHeight = 92
    const gap = 12
    expect(snapWidgetSpan({
      startCols: 2,
      startRows: 1,
      deltaX: 2 * cellWidth + 2 * gap,
      deltaY: cellHeight + gap,
      cellWidth,
      cellHeight,
      gap,
      columns: 6
    })).toEqual({ cols: 4, rows: 2 })
    expect(snapWidgetSpan({
      startCols: 2,
      startRows: 2,
      deltaX: 10_000,
      deltaY: 10_000,
      cellWidth,
      cellHeight,
      gap,
      columns: 4
    })).toEqual({ cols: 4, rows: 4 })
  })

  it('clamps persisted sidebar width to the supported range', () => {
    expect(clampSidebarWidth(200)).toBe(320)
    expect(clampSidebarWidth(420)).toBe(420)
    expect(clampSidebarWidth(900)).toBe(560)
  })

  it('round-trips the local-first workspace cache', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value) }
    }
    const workspace = createDefaultWorkspace()
    workspace.widgets = appendWidgetToWorkspace(workspace.widgets, 'note', { content: { text: 'Cached' } })
    expect(saveWorkspace(workspace, storage)).toBe(true)
    expect(loadWorkspace(storage)).toEqual(workspace)
  })
})
