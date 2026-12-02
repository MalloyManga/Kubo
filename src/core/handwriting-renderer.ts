import {
  DEFAULT_HANDWRITING_HEIGHT,
  DEFAULT_HANDWRITING_WIDTH,
  HANDWRITING_PEN_PRESETS,
  getStrokeOutlinePoints,
  getSvgPathFromStroke,
  normalizeImageCrop,
  type HandwritingRect
} from './handwriting'
import type { HandwritingData, HandwritingImageLayer, HandwritingStroke } from './kubo-canvas-types'
import type { ImagePayload } from './types'

export interface RenderHandwritingSceneOptions {
  loadedImages: ReadonlyMap<string, HTMLImageElement>
  selectedLayerId?: string | null
  marqueeRect?: HandwritingRect | null
  paperBackground?: string
  showGrid?: boolean
}

function drawPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  background = '#FFFFFF',
  showGrid = true
) {
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)

  if (!showGrid) return
  ctx.fillStyle = 'rgba(24, 24, 27, 0.09)'
  const step = 28
  for (let y = step; y < height; y += step) {
    for (let x = step; x < width; x += step) {
      ctx.beginPath()
      ctx.arc(x, y, 1.1, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

export function drawHandwritingStroke(ctx: CanvasRenderingContext2D, stroke: HandwritingStroke) {
  const outline = getStrokeOutlinePoints(stroke)
  const pathData = getSvgPathFromStroke(outline)
  if (!pathData) return

  ctx.save()
  ctx.globalAlpha = HANDWRITING_PEN_PRESETS[stroke.tool].opacity
  ctx.fillStyle = stroke.color
  if (typeof Path2D !== 'undefined') {
    const path = new Path2D(pathData)
    ctx.fill(path)
  } else if (outline.length > 0) {
    ctx.beginPath()
    ctx.moveTo(outline[0]![0], outline[0]![1])
    for (let i = 1; i < outline.length; i += 1) {
      ctx.lineTo(outline[i]![0], outline[i]![1])
    }
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

export function drawHandwritingImageLayer(
  ctx: CanvasRenderingContext2D,
  layer: HandwritingImageLayer,
  image: HTMLImageElement
) {
  const natW = image.naturalWidth || layer.naturalWidth || layer.width
  const natH = image.naturalHeight || layer.naturalHeight || layer.height
  const crop = normalizeImageCrop(layer.crop)
  const sx = crop.x * natW
  const sy = crop.y * natH
  const sw = Math.max(1, crop.width * natW)
  const sh = Math.max(1, crop.height * natH)

  ctx.save()
  ctx.drawImage(image, sx, sy, sw, sh, layer.x, layer.y, layer.width, layer.height)
  ctx.restore()
}

export function renderHandwritingScene(
  ctx: CanvasRenderingContext2D,
  data: Pick<HandwritingData, 'canvasWidth' | 'canvasHeight' | 'imageLayers' | 'strokes'>,
  options: RenderHandwritingSceneOptions
) {
  const width = data.canvasWidth || DEFAULT_HANDWRITING_WIDTH
  const height = data.canvasHeight || DEFAULT_HANDWRITING_HEIGHT

  drawPaperBackground(ctx, width, height, options.paperBackground ?? '#FFFFFF', options.showGrid ?? true)

  // Image layers sit underneath strokes
  for (const layer of data.imageLayers) {
    const img = options.loadedImages.get(layer.dataUrl)
    if (!img || !img.complete || img.naturalWidth === 0) continue
    drawHandwritingImageLayer(ctx, layer, img)

    if (options.selectedLayerId === layer.id) {
      ctx.save()
      ctx.strokeStyle = '#02A3FE'
      ctx.lineWidth = 2.5
      ctx.setLineDash([8, 6])
      ctx.strokeRect(layer.x, layer.y, layer.width, layer.height)
      ctx.restore()
    }
  }

  // Handwritten vector strokes sit strictly on top of image layers
  for (const stroke of data.strokes) {
    drawHandwritingStroke(ctx, stroke)
  }

  // Optional active marquee selection rectangle
  if (options.marqueeRect) {
    const r = options.marqueeRect
    ctx.save()
    ctx.fillStyle = 'rgba(2, 163, 254, 0.09)'
    ctx.fillRect(r.x, r.y, r.width, r.height)
    ctx.strokeStyle = '#02A3FE'
    ctx.lineWidth = 2.5
    ctx.setLineDash([8, 5])
    ctx.strokeRect(r.x, r.y, r.width, r.height)
    ctx.restore()
  }
}

export function loadHandwritingHtmlImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('handwriting_image_decode_failed'))
    img.src = dataUrl
  })
}

export async function preloadHandwritingImages(
  layers: readonly HandwritingImageLayer[],
  cache: Map<string, HTMLImageElement>
): Promise<void> {
  await Promise.all(layers.map(async (layer) => {
    if (cache.has(layer.dataUrl)) return
    try {
      const img = await loadHandwritingHtmlImage(layer.dataUrl)
      cache.set(layer.dataUrl, img)
    } catch {
      // Ignore individual broken layer image without crashing canvas rendering
    }
  }))
}

export function compositeMarqueeToPng(
  data: Pick<HandwritingData, 'canvasWidth' | 'canvasHeight' | 'imageLayers' | 'strokes'>,
  rect: HandwritingRect,
  loadedImages: ReadonlyMap<string, HTMLImageElement>
): ImagePayload | null {
  const maxDim = 1280
  const scale = Math.min(2, maxDim / Math.max(rect.width, rect.height))
  const outW = Math.max(24, Math.round(rect.width * scale))
  const outH = Math.max(24, Math.round(rect.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Clean white paper background so recognition sees high-contrast strokes & photos without grid noise
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, outW, outH)

  ctx.save()
  ctx.scale(scale, scale)
  ctx.translate(-rect.x, -rect.y)

  for (const layer of data.imageLayers) {
    const img = loadedImages.get(layer.dataUrl)
    if (!img || !img.complete || img.naturalWidth === 0) continue
    drawHandwritingImageLayer(ctx, layer, img)
  }

  for (const stroke of data.strokes) {
    drawHandwritingStroke(ctx, stroke)
  }

  ctx.restore()

  return {
    dataUrl: canvas.toDataURL('image/png'),
    mimeType: 'image/png',
    width: outW,
    height: outH
  }
}

export function renderHandwritingThumbnail(
  data: Pick<HandwritingData, 'canvasWidth' | 'canvasHeight' | 'imageLayers' | 'strokes'>,
  loadedImages: ReadonlyMap<string, HTMLImageElement>,
  targetWidth = 480,
  targetHeight = 336
): string | undefined {
  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined

  const srcW = data.canvasWidth || DEFAULT_HANDWRITING_WIDTH
  const srcH = data.canvasHeight || DEFAULT_HANDWRITING_HEIGHT
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, targetWidth, targetHeight)

  ctx.save()
  ctx.scale(targetWidth / srcW, targetHeight / srcH)
  renderHandwritingScene(ctx, data, {
    loadedImages,
    paperBackground: '#FFFFFF',
    showGrid: true
  })
  ctx.restore()

  return canvas.toDataURL('image/png')
}
