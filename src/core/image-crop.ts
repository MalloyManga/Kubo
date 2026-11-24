import type { CaptureRect } from './types'

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function normalizeCropRect(
  rect: CaptureRect,
  sourceWidth: number,
  sourceHeight: number
): CaptureRect {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth < 1 || sourceHeight < 1) {
    throw new RangeError('Source dimensions must be positive numbers')
  }
  if (![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)) {
    throw new RangeError('Crop rectangle values must be finite numbers')
  }

  const maxWidth = Math.floor(sourceWidth)
  const maxHeight = Math.floor(sourceHeight)
  const left = clamp(Math.min(rect.x, rect.x + rect.width), 0, maxWidth)
  const top = clamp(Math.min(rect.y, rect.y + rect.height), 0, maxHeight)
  const right = clamp(Math.max(rect.x, rect.x + rect.width), 0, maxWidth)
  const bottom = clamp(Math.max(rect.y, rect.y + rect.height), 0, maxHeight)

  let x = Math.round(left)
  let y = Math.round(top)
  let endX = Math.round(right)
  let endY = Math.round(bottom)
  if (endX <= x) {
    x = clamp(Math.round((left + right) / 2), 0, maxWidth - 1)
    endX = x + 1
  }
  if (endY <= y) {
    y = clamp(Math.round((top + bottom) / 2), 0, maxHeight - 1)
    endY = y + 1
  }

  return { x, y, width: endX - x, height: endY - y }
}

export async function cropImageDataUrl(
  dataUrl: string,
  rect: CaptureRect,
  sourceWidth: number,
  sourceHeight: number
): Promise<string> {
  const normalized = normalizeCropRect(rect, sourceWidth, sourceHeight)

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('Image cropping requires a browser environment')
  }

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const nextImage = new Image()
    nextImage.onload = () => resolve(nextImage)
    nextImage.onerror = () => reject(new Error('Unable to load the source image'))
    nextImage.src = dataUrl
  })

  const canvas = document.createElement('canvas')
  canvas.width = normalized.width
  canvas.height = normalized.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create a canvas context')

  context.drawImage(
    image,
    normalized.x,
    normalized.y,
    normalized.width,
    normalized.height,
    0,
    0,
    normalized.width,
    normalized.height
  )

  return canvas.toDataURL('image/png')
}
