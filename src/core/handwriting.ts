import getStroke, { type StrokeOptions } from 'perfect-freehand'
import type {
  HandwritingData,
  HandwritingExcerpt,
  HandwritingImageCrop,
  HandwritingImageLayer,
  HandwritingPage,
  HandwritingPenType,
  HandwritingPoint,
  HandwritingStroke,
  HandwritingToolType
} from './kubo-canvas-types'

export const DEFAULT_HANDWRITING_WIDTH = 1200
export const DEFAULT_HANDWRITING_HEIGHT = 840
export const MAX_HANDWRITING_HISTORY = 40
export const MIN_MARQUEE_SIZE = 12

export const HANDWRITING_INK_COLORS = [
  '#18181B',
  '#0284C7',
  '#DC2626',
  '#16A34A'
] as const

export interface HandwritingPenPreset {
  id: HandwritingPenType
  defaultSize: number
  opacity: number
}

export const HANDWRITING_PEN_PRESETS: Record<HandwritingPenType, HandwritingPenPreset> = {
  ballpoint: {
    id: 'ballpoint',
    defaultSize: 4.5,
    opacity: 1
  },
  fountain: {
    id: 'fountain',
    defaultSize: 7.5,
    opacity: 0.98
  },
  pencil: {
    id: 'pencil',
    defaultSize: 4,
    opacity: 0.8
  }
}

export interface HandwritingRect {
  x: number
  y: number
  width: number
  height: number
}

export interface HandwritingDocumentSnapshot {
  strokes: HandwritingStroke[]
  imageLayers: HandwritingImageLayer[]
}

export interface HandwritingHistoryState {
  past: HandwritingDocumentSnapshot[]
  present: HandwritingDocumentSnapshot
  future: HandwritingDocumentSnapshot[]
}

export interface PointerClassifyInput {
  pointerType: string
  activePenDown: boolean
  sawPenInput: boolean
  activeTouchCount: number
  tool: HandwritingToolType
}

export type PointerRoleAction = 'draw' | 'erase' | 'marquee' | 'pan-zoom' | 'ignore-palm'

export function createEmptyHandwritingData(): HandwritingData {
  return {
    canvasWidth: DEFAULT_HANDWRITING_WIDTH,
    canvasHeight: DEFAULT_HANDWRITING_HEIGHT,
    strokes: [],
    imageLayers: [],
    excerpts: [],
    thumbnailDataUrl: undefined
  }
}

export function cloneHandwritingStroke(stroke: HandwritingStroke): HandwritingStroke {
  return {
    ...stroke,
    points: stroke.points.map((pt) => ({ ...pt }))
  }
}

export function cloneHandwritingImageLayer(layer: HandwritingImageLayer): HandwritingImageLayer {
  return {
    ...layer,
    crop: layer.crop ? { ...layer.crop } : undefined
  }
}

export function cloneDocumentSnapshot(snapshot: HandwritingDocumentSnapshot): HandwritingDocumentSnapshot {
  return {
    strokes: snapshot.strokes.map(cloneHandwritingStroke),
    imageLayers: snapshot.imageLayers.map(cloneHandwritingImageLayer)
  }
}

export function createHandwritingHistory(data: Pick<HandwritingData, 'strokes' | 'imageLayers'>): HandwritingHistoryState {
  return {
    past: [],
    present: cloneDocumentSnapshot({
      strokes: data.strokes,
      imageLayers: data.imageLayers
    }),
    future: []
  }
}

export function pushHandwritingSnapshot(
  history: HandwritingHistoryState,
  next: HandwritingDocumentSnapshot
): HandwritingHistoryState {
  const past = [...history.past, cloneDocumentSnapshot(history.present)].slice(-MAX_HANDWRITING_HISTORY)
  return {
    past,
    present: cloneDocumentSnapshot(next),
    future: []
  }
}

export function undoHandwritingHistory(history: HandwritingHistoryState): HandwritingHistoryState {
  if (history.past.length === 0) return history
  const previous = history.past[history.past.length - 1]
  if (!previous) return history
  return {
    past: history.past.slice(0, -1),
    present: cloneDocumentSnapshot(previous),
    future: [cloneDocumentSnapshot(history.present), ...history.future].slice(0, MAX_HANDWRITING_HISTORY)
  }
}

export function redoHandwritingHistory(history: HandwritingHistoryState): HandwritingHistoryState {
  if (history.future.length === 0) return history
  const next = history.future[0]
  if (!next) return history
  return {
    past: [...history.past, cloneDocumentSnapshot(history.present)].slice(-MAX_HANDWRITING_HISTORY),
    present: cloneDocumentSnapshot(next),
    future: history.future.slice(1)
  }
}

export function hasRealPressureData(points: readonly HandwritingPoint[]): boolean {
  if (points.length === 0) return false
  let nonDefaultCount = 0
  for (const pt of points) {
    if (typeof pt.p === 'number' && Number.isFinite(pt.p) && pt.p > 0 && Math.abs(pt.p - 0.5) > 0.015) {
      nonDefaultCount += 1
      if (nonDefaultCount >= 2) return true
    }
  }
  return false
}

export function getPenStrokeOptions(
  pen: HandwritingPenType,
  baseSize?: number,
  useDevicePressure = false
): StrokeOptions {
  const preset = HANDWRITING_PEN_PRESETS[pen]
  const size = typeof baseSize === 'number' && Number.isFinite(baseSize) && baseSize > 0
    ? baseSize
    : preset.defaultSize

  if (pen === 'fountain') {
    return {
      size,
      thinning: 0.58,
      smoothing: 0.55,
      streamline: 0.52,
      simulatePressure: !useDevicePressure,
      start: { taper: 4, cap: true },
      end: { taper: 10, cap: true }
    }
  }

  if (pen === 'pencil') {
    return {
      size,
      thinning: 0.32,
      smoothing: 0.28,
      streamline: 0.34,
      simulatePressure: !useDevicePressure,
      start: { taper: 2, cap: true },
      end: { taper: 4, cap: true }
    }
  }

  // Default: ballpoint — crisp, consistent line with subtle natural tapering
  return {
    size,
    thinning: 0.14,
    smoothing: 0.45,
    streamline: 0.48,
    simulatePressure: !useDevicePressure,
    start: { taper: 2, cap: true },
    end: { taper: 3, cap: true }
  }
}

export function getStrokeOutlinePoints(stroke: HandwritingStroke): number[][] {
  if (stroke.points.length === 0) return []
  const usePressure = hasRealPressureData(stroke.points)
  const inputPoints = stroke.points.map((pt) => [
    pt.x,
    pt.y,
    typeof pt.p === 'number' && Number.isFinite(pt.p) && pt.p > 0 ? pt.p : 0.5
  ])
  return getStroke(inputPoints, getPenStrokeOptions(stroke.tool, stroke.size, usePressure))
}

export function getSvgPathFromStroke(points: number[][]): string {
  if (points.length === 0) return ''
  const first = points[0]
  if (!first) return ''
  if (points.length === 1) {
    return `M ${first[0].toFixed(2)} ${first[1].toFixed(2)} Z`
  }

  const d: string[] = [`M ${first[0].toFixed(2)} ${first[1].toFixed(2)}`]
  for (let i = 0; i < points.length; i += 1) {
    const p0 = points[i]!
    const p1 = points[(i + 1) % points.length]!
    const midX = ((p0[0] + p1[0]) / 2).toFixed(2)
    const midY = ((p0[1] + p1[1]) / 2).toFixed(2)
    d.push(`Q ${p0[0].toFixed(2)} ${p0[1].toFixed(2)} ${midX} ${midY}`)
  }
  d.push('Z')
  return d.join(' ')
}

export function classifyHandwritingPointer(input: PointerClassifyInput): PointerRoleAction {
  const { pointerType, activePenDown, sawPenInput, activeTouchCount, tool } = input

  if (pointerType === 'pen') {
    if (tool === 'eraser') return 'erase'
    if (tool === 'select') return 'marquee'
    return 'draw'
  }

  if (pointerType === 'touch') {
    if (activePenDown) return 'ignore-palm'
    if (activeTouchCount >= 2 || sawPenInput) return 'pan-zoom'
    if (tool === 'eraser') return 'erase'
    if (tool === 'select') return 'marquee'
    return 'draw'
  }

  // Mouse or unknown pointer
  if (tool === 'eraser') return 'erase'
  if (tool === 'select') return 'marquee'
  return 'draw'
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lengthSq = dx * dx + dy * dy
  if (lengthSq === 0) return Math.hypot(px - x1, py - y1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSq))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

export function doesStrokeIntersectPoint(
  stroke: HandwritingStroke,
  target: { x: number; y: number },
  radius = 16
): boolean {
  const threshold = radius + stroke.size * 0.5
  const pts = stroke.points
  if (pts.length === 0) return false
  if (pts.length === 1) {
    return Math.hypot(target.x - pts[0]!.x, target.y - pts[0]!.y) <= threshold
  }
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!
    const b = pts[i + 1]!
    if (pointToSegmentDistance(target.x, target.y, a.x, a.y, b.x, b.y) <= threshold) {
      return true
    }
  }
  return false
}

export function eraseStrokesAtPoint(
  strokes: readonly HandwritingStroke[],
  target: { x: number; y: number },
  radius = 16
): HandwritingStroke[] {
  return strokes.filter((stroke) => !doesStrokeIntersectPoint(stroke, target, radius))
}

export function normalizeMarqueeRect(
  start: { x: number; y: number },
  end: { x: number; y: number },
  canvasWidth = DEFAULT_HANDWRITING_WIDTH,
  canvasHeight = DEFAULT_HANDWRITING_HEIGHT
): HandwritingRect | null {
  const x1 = Math.max(0, Math.min(canvasWidth, Math.min(start.x, end.x)))
  const y1 = Math.max(0, Math.min(canvasHeight, Math.min(start.y, end.y)))
  const x2 = Math.max(0, Math.min(canvasWidth, Math.max(start.x, end.x)))
  const y2 = Math.max(0, Math.min(canvasHeight, Math.max(start.y, end.y)))
  const width = Math.round(x2 - x1)
  const height = Math.round(y2 - y1)
  if (width < MIN_MARQUEE_SIZE || height < MIN_MARQUEE_SIZE) return null
  return {
    x: Math.round(x1),
    y: Math.round(y1),
    width,
    height
  }
}

export function createInitialImageLayerPlacement(
  naturalWidth: number,
  naturalHeight: number,
  canvasWidth = DEFAULT_HANDWRITING_WIDTH,
  canvasHeight = DEFAULT_HANDWRITING_HEIGHT,
  id = `img-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
  dataUrl = ''
): HandwritingImageLayer {
  const safeNatW = Math.max(1, Math.round(naturalWidth))
  const safeNatH = Math.max(1, Math.round(naturalHeight))
  const maxWidth = canvasWidth * 0.62
  const maxHeight = canvasHeight * 0.62
  const scale = Math.min(1, maxWidth / safeNatW, maxHeight / safeNatH)
  const width = Math.max(80, Math.round(safeNatW * scale))
  const height = Math.max(80, Math.round(safeNatH * scale))
  return {
    id,
    dataUrl,
    naturalWidth: safeNatW,
    naturalHeight: safeNatH,
    x: Math.round((canvasWidth - width) / 2),
    y: Math.round((canvasHeight - height) / 2),
    width,
    height,
    crop: {
      x: 0,
      y: 0,
      width: 1,
      height: 1
    }
  }
}

export function normalizeImageCrop(crop?: Partial<HandwritingImageCrop>): HandwritingImageCrop {
  const rawX = typeof crop?.x === 'number' && Number.isFinite(crop.x) ? crop.x : 0
  const rawY = typeof crop?.y === 'number' && Number.isFinite(crop.y) ? crop.y : 0
  const rawW = typeof crop?.width === 'number' && Number.isFinite(crop.width) ? crop.width : 1
  const rawH = typeof crop?.height === 'number' && Number.isFinite(crop.height) ? crop.height : 1

  const x = Math.max(0, Math.min(0.9, rawX))
  const y = Math.max(0, Math.min(0.9, rawY))
  const width = Math.max(0.1, Math.min(1 - x, rawW))
  const height = Math.max(0.1, Math.min(1 - y, rawH))

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(width.toFixed(4)),
    height: Number(height.toFixed(4))
  }
}

export function normalizeHandwritingData(raw: unknown): HandwritingData {
  if (!raw || typeof raw !== 'object') return createEmptyHandwritingData()
  const value = raw as Partial<HandwritingData>

  const canvasWidth = typeof value.canvasWidth === 'number' && Number.isFinite(value.canvasWidth) && value.canvasWidth >= 320
    ? Math.min(4096, Math.round(value.canvasWidth))
    : DEFAULT_HANDWRITING_WIDTH
  const canvasHeight = typeof value.canvasHeight === 'number' && Number.isFinite(value.canvasHeight) && value.canvasHeight >= 240
    ? Math.min(4096, Math.round(value.canvasHeight))
    : DEFAULT_HANDWRITING_HEIGHT

  const strokes: HandwritingStroke[] = Array.isArray(value.strokes)
    ? value.strokes
        .filter((item): item is HandwritingStroke => (
          Boolean(item)
          && typeof item === 'object'
          && typeof item.id === 'string'
          && (item.tool === 'ballpoint' || item.tool === 'fountain' || item.tool === 'pencil')
          && typeof item.color === 'string'
          && typeof item.size === 'number' && Number.isFinite(item.size) && item.size > 0
          && Array.isArray(item.points)
        ))
        .slice(0, 2000)
        .map((stroke) => ({
          id: stroke.id.slice(0, 128),
          tool: stroke.tool,
          color: stroke.color.slice(0, 32),
          size: Math.min(64, Math.max(1, stroke.size)),
          points: stroke.points
            .filter((pt) => pt && typeof pt.x === 'number' && Number.isFinite(pt.x) && typeof pt.y === 'number' && Number.isFinite(pt.y))
            .slice(0, 5000)
            .map((pt) => ({
              x: Math.round(pt.x * 100) / 100,
              y: Math.round(pt.y * 100) / 100,
              ...(typeof pt.p === 'number' && Number.isFinite(pt.p) ? { p: Math.max(0, Math.min(1, Math.round(pt.p * 1000) / 1000)) } : {}),
              ...(typeof pt.t === 'number' && Number.isFinite(pt.t) ? { t: Math.round(pt.t) } : {})
            }))
        }))
    : []

  const imageLayers: HandwritingImageLayer[] = Array.isArray(value.imageLayers)
    ? value.imageLayers
        .filter((layer): layer is HandwritingImageLayer => (
          Boolean(layer)
          && typeof layer === 'object'
          && typeof layer.id === 'string'
          && typeof layer.dataUrl === 'string'
          && layer.dataUrl.startsWith('data:image/')
          && typeof layer.x === 'number' && Number.isFinite(layer.x)
          && typeof layer.y === 'number' && Number.isFinite(layer.y)
          && typeof layer.width === 'number' && Number.isFinite(layer.width) && layer.width > 0
          && typeof layer.height === 'number' && Number.isFinite(layer.height) && layer.height > 0
        ))
        .slice(0, 20)
        .map((layer) => ({
          id: layer.id.slice(0, 128),
          dataUrl: layer.dataUrl,
          naturalWidth: typeof layer.naturalWidth === 'number' && layer.naturalWidth > 0 ? Math.round(layer.naturalWidth) : Math.round(layer.width),
          naturalHeight: typeof layer.naturalHeight === 'number' && layer.naturalHeight > 0 ? Math.round(layer.naturalHeight) : Math.round(layer.height),
          x: Math.round(layer.x),
          y: Math.round(layer.y),
          width: Math.max(24, Math.round(layer.width)),
          height: Math.max(24, Math.round(layer.height)),
          ...(layer.crop ? { crop: normalizeImageCrop(layer.crop) } : {})
        }))
    : []

  const excerpts: HandwritingExcerpt[] = Array.isArray(value.excerpts)
    ? value.excerpts
        .filter((ex): ex is HandwritingExcerpt => (
          Boolean(ex)
          && typeof ex === 'object'
          && typeof ex.id === 'string'
          && typeof ex.text === 'string'
          && ex.text.trim().length > 0
        ))
        .slice(0, 100)
        .map((ex) => ({
          id: ex.id.slice(0, 128),
          text: ex.text.slice(0, 4000),
          ...(typeof ex.originalText === 'string' && ex.originalText.trim() ? { originalText: ex.originalText.slice(0, 4000) } : {}),
          ...(typeof ex.translation === 'string' && ex.translation.trim() ? { translation: ex.translation.slice(0, 4000) } : {}),
          createdAt: typeof ex.createdAt === 'string' ? ex.createdAt.slice(0, 64) : new Date().toISOString()
        }))
    : []

  const thumbnailDataUrl = typeof value.thumbnailDataUrl === 'string' && value.thumbnailDataUrl.startsWith('data:image/')
    ? value.thumbnailDataUrl
    : undefined

  const pages: HandwritingPage[] | undefined = Array.isArray(value.pages) && value.pages.length > 0
    ? value.pages.slice(0, 50).map((page, index) => {
        const normalized = normalizeHandwritingData(page)
        const rawPage = page as { id?: unknown }
        return {
          id: typeof rawPage?.id === 'string' && rawPage.id.trim() ? rawPage.id.slice(0, 128) : `page-${index + 1}`,
          canvasWidth: normalized.canvasWidth,
          canvasHeight: normalized.canvasHeight,
          strokes: normalized.strokes,
          imageLayers: normalized.imageLayers
        }
      })
    : undefined

  const firstPage = pages?.[0]
  return {
    canvasWidth: firstPage?.canvasWidth ?? canvasWidth,
    canvasHeight: firstPage?.canvasHeight ?? canvasHeight,
    strokes: firstPage?.strokes ?? strokes,
    imageLayers: firstPage?.imageLayers ?? imageLayers,
    excerpts,
    ...(pages ? { pages } : {}),
    ...(thumbnailDataUrl ? { thumbnailDataUrl } : {})
  }
}

export function buildHandwritingContextText(data: HandwritingData | undefined): string {
  if (!data) return '空白手写笔记'
  const parts: string[] = []
  parts.push(`${data.strokes.length} 条笔画`)
  if (data.imageLayers.length > 0) parts.push(`${data.imageLayers.length} 张插图`)
  if (data.excerpts.length > 0) {
    parts.push(`${data.excerpts.length} 条摘录`)
    const preview = data.excerpts.slice(-3).map((e) => e.text).join('；')
    if (preview) parts.push(preview.slice(0, 320))
  }
  return parts.join(' · ')
}
