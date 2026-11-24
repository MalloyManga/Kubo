import { describe, expect, it } from 'vitest'
import { computeResultPosition } from './result-position'
import type { CaptureRect } from './types'

const options = { margin: 16, gap: 12 }

describe('computeResultPosition', () => {
  it('uses the space to the right and below when both fit', () => {
    const rect: CaptureRect = { x: 100, y: 100, width: 200, height: 80 }

    expect(computeResultPosition(rect, 320, 240, 1200, 800, options)).toEqual({
      x: 312,
      y: 192
    })
  })

  it('falls back to the left when the right side has insufficient space', () => {
    const rect: CaptureRect = { x: 900, y: 100, width: 200, height: 80 }

    expect(computeResultPosition(rect, 320, 240, 1200, 800, options)).toEqual({
      x: 568,
      y: 192
    })
  })

  it('falls back above the capture when the space below is insufficient', () => {
    const rect: CaptureRect = { x: 100, y: 600, width: 200, height: 80 }

    expect(computeResultPosition(rect, 320, 240, 1200, 800, options)).toEqual({
      x: 312,
      y: 348
    })
  })

  it.each([
    {
      name: 'bottom-right',
      rect: { x: 1300, y: 900, width: 200, height: 80 },
      expected: { x: 864, y: 544 }
    },
    {
      name: 'top-left',
      rect: { x: -300, y: -200, width: 200, height: 80 },
      expected: { x: 16, y: 16 }
    }
  ])('clamps the panel at the $name viewport corner', ({ rect, expected }) => {
    expect(computeResultPosition(rect, 320, 240, 1200, 800, options)).toEqual(expected)
  })

  it('keeps finite in-viewport coordinates in an extremely small viewport', () => {
    const rect: CaptureRect = { x: 10, y: 8, width: 8, height: 6 }

    expect(computeResultPosition(rect, 400, 300, 24, 16, options)).toEqual({
      x: 12,
      y: 8
    })
  })
})
