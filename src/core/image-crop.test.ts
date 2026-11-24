import { describe, expect, it } from 'vitest'
import { normalizeCropRect } from './image-crop'

describe('normalizeCropRect', () => {
  it('clips a rectangle that extends beyond the image bounds', () => {
    expect(normalizeCropRect({ x: -20, y: -10, width: 150, height: 100 }, 100, 80)).toEqual({
      x: 0,
      y: 0,
      width: 100,
      height: 80
    })
  })

  it('clips negative coordinates to the image origin', () => {
    expect(normalizeCropRect({ x: -30, y: 20, width: 50, height: 30 }, 100, 80)).toEqual({
      x: 0,
      y: 20,
      width: 20,
      height: 30
    })
  })

  it('gives a tiny selection a positive pixel size', () => {
    expect(normalizeCropRect({ x: 10.2, y: 10.2, width: 0.1, height: 0.1 }, 100, 80)).toEqual({
      x: 10,
      y: 10,
      width: 1,
      height: 1
    })
  })

  it('normalizes rectangles drawn from bottom-right to top-left', () => {
    expect(normalizeCropRect({ x: 80, y: 60, width: -30, height: -20 }, 100, 80)).toEqual({
      x: 50,
      y: 40,
      width: 30,
      height: 20
    })
  })

  it('preserves a normal in-bounds rectangle', () => {
    const rect = { x: 10, y: 15, width: 30, height: 40 }

    expect(normalizeCropRect(rect, 100, 80)).toEqual(rect)
  })
})
