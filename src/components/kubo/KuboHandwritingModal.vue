<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Capacitor } from '@capacitor/core'
import {
  BookmarkPlus,
  Camera as CameraIcon,
  Check,
  Crop,
  Eraser,
  Feather,
  Image as ImageIcon,
  ImagePlus,
  Move,
  PenTool,
  Pencil,
  Redo2,
  Scan,
  Trash2,
  Undo2,
  X
} from 'lucide-vue-next'
import kuborAvatar from '../../assets/kubor-avatar.png'
import {
  DEFAULT_HANDWRITING_HEIGHT,
  DEFAULT_HANDWRITING_WIDTH,
  HANDWRITING_INK_COLORS,
  HANDWRITING_PEN_PRESETS,
  classifyHandwritingPointer,
  cloneDocumentSnapshot,
  createEmptyHandwritingData,
  createHandwritingHistory,
  createInitialImageLayerPlacement,
  eraseStrokesAtPoint,
  normalizeHandwritingData,
  normalizeImageCrop,
  normalizeMarqueeRect,
  pushHandwritingSnapshot,
  redoHandwritingHistory,
  undoHandwritingHistory,
  type HandwritingHistoryState,
  type HandwritingRect
} from '../../core/handwriting'
import {
  compositeMarqueeToPng,
  drawHandwritingStroke,
  loadHandwritingHtmlImage,
  preloadHandwritingImages,
  renderHandwritingScene,
  renderHandwritingThumbnail
} from '../../core/handwriting-renderer'
import { optimizeImageFile } from '../../core/image-upload'
import type {
  CanvasCard,
  HandwritingData,
  HandwritingExcerpt,
  HandwritingImageLayer,
  HandwritingStroke,
  HandwritingToolType
} from '../../core/kubo-canvas-types'
import type { AnalysisResult, ImagePayload } from '../../core/types'

const props = withDefaults(defineProps<{
  card: CanvasCard | null
  agentName?: string
  agentAvatarUrl?: string
  analyzeImage: (image: ImagePayload) => Promise<AnalysisResult>
}>(), {
  agentName: 'Kubor',
  agentAvatarUrl: ''
})

const emit = defineEmits<{
  close: []
  save: [card: CanvasCard]
}>()

const { t } = useI18n()

const stageRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const cameraInputRef = ref<HTMLInputElement | null>(null)

const titleDraft = ref('')
const activeTool = ref<HandwritingToolType>('ballpoint')
const activeColor = ref<string>(HANDWRITING_INK_COLORS[0])
const showImageMenu = ref(false)
const showExcerptsPopover = ref(false)

const canvasWidth = ref(DEFAULT_HANDWRITING_WIDTH)
const canvasHeight = ref(DEFAULT_HANDWRITING_HEIGHT)
const strokes = ref<HandwritingStroke[]>([])
const imageLayers = ref<HandwritingImageLayer[]>([])
const excerpts = ref<HandwritingExcerpt[]>([])
const historyState = ref<HandwritingHistoryState>(
  createHandwritingHistory(createEmptyHandwritingData())
)

// Viewport pan & zoom within the tablet studio stage
const stageWidth = ref(960)
const stageHeight = ref(640)
const viewZoom = ref(1)
const viewPanX = ref(0)
const viewPanY = ref(0)

// Image layer editing state
const isImageEditMode = ref(false)
const selectedLayerId = ref<string | null>(null)
const isCroppingLayer = ref(false)

// Active drawing / erasing / marquee state
const activeStroke = ref<HandwritingStroke | null>(null)
const marqueeStart = ref<{ x: number; y: number } | null>(null)
const marqueeRect = ref<HandwritingRect | null>(null)
const eraserCursor = ref<{ left: number; top: number; size: number } | null>(null)

// Automatic stylus vs finger tracking (NO manual switches)
const sawPenInput = ref(false)
const activePenPointerId = ref<number | null>(null)
const activeTouchPointers = new Map<number, { clientX: number; clientY: number }>()
let drawingPointerId: number | null = null
let drawingAction: 'draw' | 'erase' | 'marquee' | null = null
let eraseChangedDuringDrag = false
let panPinchLastCenter: { x: number; y: number } | null = null
let panPinchLastDist = 0

// Layer drag / scale / crop drag state
type LayerDragMode = 'move' | 'resize' | 'crop-left' | 'crop-right' | 'crop-top' | 'crop-bottom'
let layerDragState: {
  mode: LayerDragMode
  pointerId: number
  startCanvasX: number
  startCanvasY: number
  initialLayer: HandwritingImageLayer
} | null = null

// Kubor lightweight floating recognition overlay state
const kuborOverlay = ref<{
  visible: boolean
  loading: boolean
  error: string
  result: AnalysisResult | null
  saved: boolean
}>({
  visible: false,
  loading: false,
  error: '',
  result: null,
  saved: false
})

const loadedImages = new Map<string, HTMLImageElement>()
let renderFrameId: number | undefined
let stageObserver: ResizeObserver | undefined
let sceneCacheCanvas: HTMLCanvasElement | null = null
let sceneCacheDirty = true

const canUndo = computed(() => historyState.value.past.length > 0)
const canRedo = computed(() => historyState.value.future.length > 0)
const effectiveAgentAvatar = computed(() => props.agentAvatarUrl || kuborAvatar)
const selectedLayer = computed(() => (
  selectedLayerId.value
    ? imageLayers.value.find((layer) => layer.id === selectedLayerId.value) ?? null
    : null
))
const showInkColors = computed(() => (
  activeTool.value === 'ballpoint' || activeTool.value === 'fountain' || activeTool.value === 'pencil'
))

watch(strokes, () => {
  sceneCacheDirty = true
})
watch(imageLayers, () => {
  sceneCacheDirty = true
})
watch([canvasWidth, canvasHeight], () => {
  sceneCacheDirty = true
  sceneCacheCanvas = null
})

function fitSheetToStage() {
  const sw = stageWidth.value
  const sh = stageHeight.value
  if (sw <= 0 || sh <= 0) return
  const padX = 48
  const padY = 48
  const fitZoom = Math.min(1, (sw - padX) / canvasWidth.value, (sh - padY) / canvasHeight.value)
  const clamped = Math.max(0.45, Math.min(1.4, Number(fitZoom.toFixed(3))))
  viewZoom.value = clamped
  viewPanX.value = Math.round((sw - canvasWidth.value * clamped) / 2)
  viewPanY.value = Math.round((sh - canvasHeight.value * clamped) / 2)
}

function scheduleCanvasRender() {
  if (renderFrameId !== undefined) return
  renderFrameId = window.requestAnimationFrame(() => {
    renderFrameId = undefined
    drawNow()
  })
}

function drawNow() {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true })
  if (!ctx) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const targetW = Math.round(canvasWidth.value * dpr)
  const targetH = Math.round(canvasHeight.value * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
    sceneCacheCanvas = null
  }

  if (!sceneCacheCanvas) {
    sceneCacheCanvas = document.createElement('canvas')
  }
  if (sceneCacheCanvas.width !== targetW || sceneCacheCanvas.height !== targetH) {
    sceneCacheCanvas.width = targetW
    sceneCacheCanvas.height = targetH
    sceneCacheDirty = true
  }

  if (sceneCacheDirty) {
    const cacheCtx = sceneCacheCanvas.getContext('2d', { alpha: false })
    if (cacheCtx) {
      cacheCtx.setTransform(1, 0, 0, 1, 0, 0)
      cacheCtx.clearRect(0, 0, targetW, targetH)
      cacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
      renderHandwritingScene(
        cacheCtx,
        {
          canvasWidth: canvasWidth.value,
          canvasHeight: canvasHeight.value,
          imageLayers: imageLayers.value,
          strokes: strokes.value
        },
        {
          loadedImages,
          selectedLayerId: null,
          marqueeRect: null,
          paperBackground: '#FFFFFF',
          showGrid: true
        }
      )
      sceneCacheDirty = false
    }
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, targetW, targetH)
  ctx.drawImage(sceneCacheCanvas, 0, 0)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  if (activeStroke.value) drawHandwritingStroke(ctx, activeStroke.value)

  const marquee = marqueeRect.value
  if (marquee) {
    ctx.save()
    ctx.fillStyle = 'rgba(2, 163, 254, 0.09)'
    ctx.fillRect(marquee.x, marquee.y, marquee.width, marquee.height)
    ctx.strokeStyle = '#02A3FE'
    ctx.lineWidth = 2.5
    ctx.setLineDash([8, 5])
    ctx.strokeRect(marquee.x, marquee.y, marquee.width, marquee.height)
    ctx.restore()
  }
}

function commitHistorySnapshot() {
  historyState.value = pushHandwritingSnapshot(historyState.value, {
    strokes: strokes.value,
    imageLayers: imageLayers.value
  })
}

function applySnapshot(snapshot: { strokes: HandwritingStroke[]; imageLayers: HandwritingImageLayer[] }) {
  const cloned = cloneDocumentSnapshot(snapshot)
  strokes.value = cloned.strokes
  imageLayers.value = cloned.imageLayers
  if (selectedLayerId.value && !cloned.imageLayers.some((l) => l.id === selectedLayerId.value)) {
    selectedLayerId.value = null
    isCroppingLayer.value = false
  }
  void preloadHandwritingImages(imageLayers.value, loadedImages).then(scheduleCanvasRender)
  scheduleCanvasRender()
}

function undo() {
  if (!canUndo.value) return
  historyState.value = undoHandwritingHistory(historyState.value)
  applySnapshot(historyState.value.present)
}

function redo() {
  if (!canRedo.value) return
  historyState.value = redoHandwritingHistory(historyState.value)
  applySnapshot(historyState.value.present)
}

async function initFromCard(card: CanvasCard | null) {
  if (!card) return
  const data = normalizeHandwritingData(card.handwritingData ?? createEmptyHandwritingData())
  titleDraft.value = card.title
  canvasWidth.value = data.canvasWidth
  canvasHeight.value = data.canvasHeight
  strokes.value = data.strokes
  imageLayers.value = data.imageLayers
  excerpts.value = data.excerpts
  historyState.value = createHandwritingHistory(data)
  activeTool.value = 'ballpoint'
  activeStroke.value = null
  marqueeStart.value = null
  marqueeRect.value = null
  selectedLayerId.value = null
  isCroppingLayer.value = false
  showImageMenu.value = false
  showExcerptsPopover.value = false
  kuborOverlay.value = { visible: false, loading: false, error: '', result: null, saved: false }

  await nextTick()
  updateStageSize()
  fitSheetToStage()
  await preloadHandwritingImages(imageLayers.value, loadedImages)
  scheduleCanvasRender()
}

watch(() => props.card?.id, () => {
  void initFromCard(props.card)
}, { immediate: true })

function updateStageSize() {
  const el = stageRef.value
  if (!el) return
  if (el.clientWidth > 0 && el.clientHeight > 0) {
    stageWidth.value = el.clientWidth
    stageHeight.value = el.clientHeight
  }
}

function clientToCanvasPoint(clientX: number, clientY: number): { x: number; y: number } {
  const el = stageRef.value
  if (!el) return { x: 0, y: 0 }
  const rect = el.getBoundingClientRect()
  return {
    x: (clientX - rect.left - viewPanX.value) / viewZoom.value,
    y: (clientY - rect.top - viewPanY.value) / viewZoom.value
  }
}

function selectTool(tool: HandwritingToolType) {
  activeTool.value = tool
  showImageMenu.value = false
  if (tool !== 'select') {
    marqueeStart.value = null
    marqueeRect.value = null
  }
  if (tool !== 'eraser') eraserCursor.value = null
  isImageEditMode.value = false
  selectedLayerId.value = null
  isCroppingLayer.value = false
  scheduleCanvasRender()
}

function updateEraserCursor(event: PointerEvent) {
  if (activeTool.value !== 'eraser') return
  const stage = stageRef.value
  if (!stage) return
  const rect = stage.getBoundingClientRect()
  eraserCursor.value = {
    left: event.clientX - rect.left,
    top: event.clientY - rect.top,
    size: 32 * viewZoom.value
  }
}

function clearEraserCursor() {
  eraserCursor.value = null
}

function toggleImageMenu() {
  showImageMenu.value = !showImageMenu.value
  if (!showImageMenu.value) return
  isImageEditMode.value = true
  selectedLayerId.value = null
  isCroppingLayer.value = false
  scheduleCanvasRender()
}

function getSelectedLayerOverlayStyle() {
  const layer = selectedLayer.value
  if (!layer) return {}
  return {
    left: `${viewPanX.value + layer.x * viewZoom.value}px`,
    top: `${viewPanY.value + layer.y * viewZoom.value}px`,
    width: `${layer.width * viewZoom.value}px`,
    height: `${layer.height * viewZoom.value}px`
  }
}

function startLayerDrag(mode: LayerDragMode, event: PointerEvent) {
  if (!selectedLayer.value) return
  event.preventDefault()
  event.stopPropagation()
  const pt = clientToCanvasPoint(event.clientX, event.clientY)
  layerDragState = {
    mode,
    pointerId: event.pointerId,
    startCanvasX: pt.x,
    startCanvasY: pt.y,
    initialLayer: {
      ...selectedLayer.value,
      crop: selectedLayer.value.crop ? { ...selectedLayer.value.crop } : { x: 0, y: 0, width: 1, height: 1 }
    }
  }
  try {
    ;(event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId)
  } catch {
    // Ignore when pointerId is synthetic or already released
  }
}

function handleLayerPointerMove(event: PointerEvent) {
  if (!layerDragState || event.pointerId !== layerDragState.pointerId) return
  const pt = clientToCanvasPoint(event.clientX, event.clientY)
  const dx = pt.x - layerDragState.startCanvasX
  const dy = pt.y - layerDragState.startCanvasY
  const init = layerDragState.initialLayer

  imageLayers.value = imageLayers.value.map((layer) => {
    if (layer.id !== init.id) return layer
    if (layerDragState!.mode === 'move') {
      return {
        ...layer,
        x: Math.round(Math.max(-init.width * 0.5, Math.min(canvasWidth.value - init.width * 0.5, init.x + dx))),
        y: Math.round(Math.max(-init.height * 0.5, Math.min(canvasHeight.value - init.height * 0.5, init.y + dy)))
      }
    }
    if (layerDragState!.mode === 'resize') {
      const aspect = init.width / Math.max(1, init.height)
      const nextWidth = Math.max(64, Math.min(canvasWidth.value, Math.round(init.width + dx)))
      const nextHeight = Math.max(48, Math.round(nextWidth / aspect))
      return {
        ...layer,
        width: nextWidth,
        height: nextHeight
      }
    }
    const baseCrop = init.crop ?? { x: 0, y: 0, width: 1, height: 1 }
    const cropDx = dx / Math.max(1, init.width)
    const cropDy = dy / Math.max(1, init.height)
    let nextCrop = { ...baseCrop }
    if (layerDragState!.mode === 'crop-left') {
      const clampedX = Math.max(0, Math.min(baseCrop.x + baseCrop.width - 0.15, baseCrop.x + cropDx))
      nextCrop.width = baseCrop.width - (clampedX - baseCrop.x)
      nextCrop.x = clampedX
    } else if (layerDragState!.mode === 'crop-right') {
      nextCrop.width = Math.max(0.15, Math.min(1 - baseCrop.x, baseCrop.width + cropDx))
    } else if (layerDragState!.mode === 'crop-top') {
      const clampedY = Math.max(0, Math.min(baseCrop.y + baseCrop.height - 0.15, baseCrop.y + cropDy))
      nextCrop.height = baseCrop.height - (clampedY - baseCrop.y)
      nextCrop.y = clampedY
    } else if (layerDragState!.mode === 'crop-bottom') {
      nextCrop.height = Math.max(0.15, Math.min(1 - baseCrop.y, baseCrop.height + cropDy))
    }
    return {
      ...layer,
      crop: normalizeImageCrop(nextCrop)
    }
  })
  scheduleCanvasRender()
}

function endLayerDrag(event: PointerEvent) {
  if (!layerDragState || event.pointerId !== layerDragState.pointerId) return
  layerDragState = null
  commitHistorySnapshot()
}

function removeSelectedLayer() {
  if (!selectedLayerId.value) return
  imageLayers.value = imageLayers.value.filter((layer) => layer.id !== selectedLayerId.value)
  selectedLayerId.value = null
  isCroppingLayer.value = false
  if (imageLayers.value.length === 0) isImageEditMode.value = false
  commitHistorySnapshot()
  scheduleCanvasRender()
}

function finishLayerEditing() {
  isImageEditMode.value = false
  selectedLayerId.value = null
  isCroppingLayer.value = false
  scheduleCanvasRender()
}

function findImageLayerAtPoint(pt: { x: number; y: number }): HandwritingImageLayer | null {
  for (let index = imageLayers.value.length - 1; index >= 0; index -= 1) {
    const layer = imageLayers.value[index]!
    if (pt.x >= layer.x && pt.x <= layer.x + layer.width && pt.y >= layer.y && pt.y <= layer.y + layer.height) {
      return layer
    }
  }
  return null
}

function handleCanvasPointerDown(event: PointerEvent) {
  showImageMenu.value = false
  showExcerptsPopover.value = false

  const pointerPoint = clientToCanvasPoint(event.clientX, event.clientY)
  if (isImageEditMode.value) {
    const layer = findImageLayerAtPoint(pointerPoint)
    if (layer) {
      selectedLayerId.value = layer.id
      isCroppingLayer.value = false
      startLayerDrag('move', event)
      scheduleCanvasRender()
      return
    }
    isImageEditMode.value = false
    selectedLayerId.value = null
    isCroppingLayer.value = false
  }

  if (event.pointerType === 'pen') {
    sawPenInput.value = true
    activePenPointerId.value = event.pointerId
    if (selectedLayerId.value) {
      finishLayerEditing()
    }
  } else if (event.pointerType === 'touch') {
    activeTouchPointers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY })
  }

  if (activeTool.value === 'eraser') updateEraserCursor(event)

  const role = classifyHandwritingPointer({
    pointerType: event.pointerType,
    activePenDown: activePenPointerId.value !== null,
    sawPenInput: sawPenInput.value,
    activeTouchCount: activeTouchPointers.size,
    tool: activeTool.value
  })

  if (role === 'ignore-palm') {
    return
  }

  if (role === 'pan-zoom') {
    // Cancel an accidentally started 1-finger touch stroke when a second finger touches down
    if (drawingAction && drawingPointerId !== null && drawingPointerId !== event.pointerId) {
      activeStroke.value = null
      marqueeStart.value = null
      marqueeRect.value = null
      drawingAction = null
      drawingPointerId = null
      scheduleCanvasRender()
    }
    updatePanPinchReference()
    return
  }

  if (selectedLayerId.value && event.pointerType !== 'pen') {
    finishLayerEditing()
  }

  event.preventDefault()
  try {
    ;(event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId)
  } catch {
    // Ignore when pointerId is synthetic or already released
  }

  const pt = clientToCanvasPoint(event.clientX, event.clientY)
  if (pt.x < 0 || pt.y < 0 || pt.x > canvasWidth.value || pt.y > canvasHeight.value) {
    return
  }

  drawingPointerId = event.pointerId
  drawingAction = role

  if (role === 'draw') {
    const pen = activeTool.value === 'fountain' || activeTool.value === 'pencil' ? activeTool.value : 'ballpoint'
    activeStroke.value = {
      id: `stroke-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
      tool: pen,
      color: activeColor.value,
      size: HANDWRITING_PEN_PRESETS[pen].defaultSize,
      points: [{
        x: pt.x,
        y: pt.y,
        p: event.pressure > 0 ? event.pressure : 0.5,
        t: Date.now()
      }]
    }
    scheduleCanvasRender()
  } else if (role === 'erase') {
    const remaining = eraseStrokesAtPoint(strokes.value, pt, 16)
    eraseChangedDuringDrag = remaining.length !== strokes.value.length
    if (eraseChangedDuringDrag) {
      strokes.value = remaining
      scheduleCanvasRender()
    }
  } else if (role === 'marquee') {
    marqueeStart.value = pt
    marqueeRect.value = null
    scheduleCanvasRender()
  }
}

function updatePanPinchReference() {
  const touches = Array.from(activeTouchPointers.values())
  if (touches.length >= 2) {
    const a = touches[0]!
    const b = touches[1]!
    panPinchLastCenter = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }
    panPinchLastDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY)
  } else if (touches.length === 1) {
    panPinchLastCenter = { x: touches[0]!.clientX, y: touches[0]!.clientY }
    panPinchLastDist = 0
  } else {
    panPinchLastCenter = null
    panPinchLastDist = 0
  }
}

function handleCanvasPointerMove(event: PointerEvent) {
  if (activeTool.value === 'eraser') updateEraserCursor(event)

  if (layerDragState) {
    handleLayerPointerMove(event)
    return
  }

  if (event.pointerType === 'touch' && activeTouchPointers.has(event.pointerId)) {
    activeTouchPointers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY })
  }

  if (event.pointerId !== drawingPointerId) {
    const role = classifyHandwritingPointer({
      pointerType: event.pointerType,
      activePenDown: activePenPointerId.value !== null,
      sawPenInput: sawPenInput.value,
      activeTouchCount: activeTouchPointers.size,
      tool: activeTool.value
    })
    if (role === 'pan-zoom' && panPinchLastCenter) {
      const touches = Array.from(activeTouchPointers.values())
      if (touches.length >= 2) {
        const a = touches[0]!
        const b = touches[1]!
        const nextCenter = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }
        const nextDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY)
        const stageEl = stageRef.value
        const stageBox = stageEl?.getBoundingClientRect()
        if (panPinchLastDist > 0 && nextDist > 0 && stageBox) {
          const prevZoom = viewZoom.value
          const nextZoom = Math.max(0.45, Math.min(2.5, prevZoom * (nextDist / panPinchLastDist)))
          const localCenterX = nextCenter.x - stageBox.left
          const localCenterY = nextCenter.y - stageBox.top
          viewPanX.value = localCenterX - ((localCenterX - viewPanX.value) / prevZoom) * nextZoom + (nextCenter.x - panPinchLastCenter.x)
          viewPanY.value = localCenterY - ((localCenterY - viewPanY.value) / prevZoom) * nextZoom + (nextCenter.y - panPinchLastCenter.y)
          viewZoom.value = nextZoom
        }
        panPinchLastCenter = nextCenter
        panPinchLastDist = nextDist
      } else if (touches.length === 1) {
        const cur = touches[0]!
        viewPanX.value += cur.clientX - panPinchLastCenter.x
        viewPanY.value += cur.clientY - panPinchLastCenter.y
        panPinchLastCenter = { x: cur.clientX, y: cur.clientY }
      }
    }
    return
  }

  if (drawingAction === 'draw' && activeStroke.value) {
    const rawCoalesced = event.getCoalescedEvents?.()
    const coalesced = rawCoalesced && rawCoalesced.length > 0 ? rawCoalesced : [event]
    for (const ev of coalesced) {
      const pt = clientToCanvasPoint(ev.clientX, ev.clientY)
      activeStroke.value.points.push({
        x: Math.max(0, Math.min(canvasWidth.value, pt.x)),
        y: Math.max(0, Math.min(canvasHeight.value, pt.y)),
        p: ev.pressure > 0 ? ev.pressure : 0.5,
        t: Date.now()
      })
    }
    scheduleCanvasRender()
  } else if (drawingAction === 'erase') {
    const pt = clientToCanvasPoint(event.clientX, event.clientY)
    const remaining = eraseStrokesAtPoint(strokes.value, pt, 16)
    if (remaining.length !== strokes.value.length) {
      eraseChangedDuringDrag = true
      strokes.value = remaining
      scheduleCanvasRender()
    }
  } else if (drawingAction === 'marquee' && marqueeStart.value) {
    const pt = clientToCanvasPoint(event.clientX, event.clientY)
    marqueeRect.value = normalizeMarqueeRect(marqueeStart.value, pt, canvasWidth.value, canvasHeight.value) ?? {
      x: Math.max(0, Math.min(canvasWidth.value, Math.min(marqueeStart.value.x, pt.x))),
      y: Math.max(0, Math.min(canvasHeight.value, Math.min(marqueeStart.value.y, pt.y))),
      width: Math.abs(pt.x - marqueeStart.value.x),
      height: Math.abs(pt.y - marqueeStart.value.y)
    }
    scheduleCanvasRender()
  }
}

async function recognizeMarqueeSelection(rect: HandwritingRect) {
  const imagePayload = compositeMarqueeToPng(
    {
      canvasWidth: canvasWidth.value,
      canvasHeight: canvasHeight.value,
      imageLayers: imageLayers.value,
      strokes: strokes.value
    },
    rect,
    loadedImages
  )
  if (!imagePayload) return

  kuborOverlay.value = {
    visible: true,
    loading: true,
    error: '',
    result: null,
    saved: false
  }
  try {
    const result = await props.analyzeImage(imagePayload)
    kuborOverlay.value = {
      visible: true,
      loading: false,
      error: '',
      result,
      saved: false
    }
  } catch (error) {
    kuborOverlay.value = {
      visible: true,
      loading: false,
      error: error instanceof Error && error.message.trim() ? error.message : t('handwriting.recognizeFailed'),
      result: null,
      saved: false
    }
  }
}

function handleCanvasPointerUp(event: PointerEvent) {
  clearEraserCursor()
  if (layerDragState) {
    endLayerDrag(event)
  }

  if (event.pointerId === activePenPointerId.value) {
    activePenPointerId.value = null
  }
  if (activeTouchPointers.has(event.pointerId)) {
    activeTouchPointers.delete(event.pointerId)
    updatePanPinchReference()
  }

  if (event.pointerId !== drawingPointerId) return

  const action = drawingAction
  drawingPointerId = null
  drawingAction = null

  if (action === 'draw' && activeStroke.value) {
    const finished = activeStroke.value
    activeStroke.value = null
    if (finished.points.length > 0) {
      strokes.value = [...strokes.value, finished]
      commitHistorySnapshot()
    }
    scheduleCanvasRender()
  } else if (action === 'erase') {
    if (eraseChangedDuringDrag) {
      commitHistorySnapshot()
    }
    eraseChangedDuringDrag = false
  } else if (action === 'marquee') {
    const start = marqueeStart.value
    const pt = clientToCanvasPoint(event.clientX, event.clientY)
    marqueeStart.value = null
    const validRect = start
      ? normalizeMarqueeRect(start, pt, canvasWidth.value, canvasHeight.value)
      : null
    if (validRect) {
      marqueeRect.value = validRect
      scheduleCanvasRender()
      void recognizeMarqueeSelection(validRect)
    } else {
      marqueeRect.value = null
      scheduleCanvasRender()
    }
  }
}

async function addImageLayerFromDataUrl(dataUrl: string) {
  if (!dataUrl.startsWith('data:image/')) return
  try {
    const img = await loadHandwritingHtmlImage(dataUrl)
    loadedImages.set(dataUrl, img)
    const layer = createInitialImageLayerPlacement(
      img.naturalWidth || 800,
      img.naturalHeight || 600,
      canvasWidth.value,
      canvasHeight.value,
      `img-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
      dataUrl
    )
    imageLayers.value = [...imageLayers.value, layer]
    isImageEditMode.value = true
    selectedLayerId.value = layer.id
    isCroppingLayer.value = false
    commitHistorySnapshot()
    scheduleCanvasRender()
  } catch {
    return
  }
}

async function triggerTakePhoto() {
  showImageMenu.value = false
  if (!Capacitor.isNativePlatform()) {
    cameraInputRef.value?.click()
    return
  }
  try {
    const photo = await Camera.getPhoto({
      source: CameraSource.Camera,
      resultType: CameraResultType.DataUrl,
      quality: 85,
      allowEditing: false,
      saveToGallery: false
    })
    if (photo.dataUrl) {
      await addImageLayerFromDataUrl(photo.dataUrl)
    }
  } catch {
    // Ignore cancelled camera capture cleanly
  }
}

function triggerPickGalleryPhoto() {
  showImageMenu.value = false
  fileInputRef.value?.click()
}

async function handleImageInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !file.type.startsWith('image/')) return
  const dataUrl = await optimizeImageFile(file)
  await addImageLayerFromDataUrl(dataUrl)
}

function saveExcerptFromOverlay() {
  const result = kuborOverlay.value.result
  if (!result || kuborOverlay.value.saved) return
  const summary = result.summary.trim() || result.translation.trim() || result.originalText.trim()
  if (!summary) return
  excerpts.value = [
    ...excerpts.value,
    {
      id: `excerpt-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      text: summary,
      ...(result.originalText.trim() ? { originalText: result.originalText.trim() } : {}),
      ...(result.translation.trim() ? { translation: result.translation.trim() } : {}),
      createdAt: new Date().toISOString()
    }
  ]
  kuborOverlay.value.saved = true
}

function closeKuborOverlay() {
  kuborOverlay.value.visible = false
  marqueeRect.value = null
  scheduleCanvasRender()
}

function removeExcerpt(id: string) {
  excerpts.value = excerpts.value.filter((ex) => ex.id !== id)
}

function saveAndClose() {
  if (!props.card) return
  const cleanDoc = {
    canvasWidth: canvasWidth.value,
    canvasHeight: canvasHeight.value,
    strokes: strokes.value,
    imageLayers: imageLayers.value,
    excerpts: excerpts.value
  }
  const thumbnailDataUrl = renderHandwritingThumbnail(cleanDoc, loadedImages)
  const handwritingData: HandwritingData = {
    ...cleanDoc,
    ...(thumbnailDataUrl ? { thumbnailDataUrl } : {})
  }
  emit('save', {
    ...props.card,
    title: titleDraft.value.trim() || t('card.handwriting'),
    handwritingData,
    updatedAt: new Date().toISOString()
  })
}

function handleEscape(event: KeyboardEvent) {
  if (!props.card || event.key !== 'Escape' || event.isComposing) return
  if (kuborOverlay.value.visible) {
    closeKuborOverlay()
    return
  }
  emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', handleEscape)
  if (typeof ResizeObserver !== 'undefined' && stageRef.value) {
    stageObserver = new ResizeObserver(() => {
      updateStageSize()
      scheduleCanvasRender()
    })
    stageObserver.observe(stageRef.value)
  }
})

watch(stageRef, (el) => {
  stageObserver?.disconnect()
  if (el && typeof ResizeObserver !== 'undefined') {
    updateStageSize()
    fitSheetToStage()
    stageObserver = new ResizeObserver(() => {
      updateStageSize()
      scheduleCanvasRender()
    })
    stageObserver.observe(el)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleEscape)
  stageObserver?.disconnect()
  if (renderFrameId !== undefined) window.cancelAnimationFrame(renderFrameId)
})
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-240 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 scale-[0.98]"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-160 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-[0.98]"
    >
      <div
        v-if="card"
        data-testid="handwriting-studio-modal"
        class="fixed inset-0 z-[90] flex flex-col bg-kubo-bg text-zinc-900 dark:text-zinc-100"
      >
        <!-- Compact Studio Top Bar -->
        <header class="z-20 flex shrink-0 items-center justify-between gap-3 border-b border-zinc-900/8 bg-white/75 px-4 py-2.5 backdrop-blur-xl dark:border-white/10 dark:bg-kubo-surface/85">
          <div class="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              data-testid="handwriting-cancel-btn"
              class="flex h-9 items-center justify-center rounded-full px-3 text-xs font-medium text-zinc-600 transition hover:bg-zinc-900/6 dark:text-zinc-300 dark:hover:bg-white/10"
              @click="emit('close')"
            >
              {{ t('common.cancel') }}
            </button>
            <input
              v-model="titleDraft"
              type="text"
              data-testid="handwriting-title-input"
              :placeholder="t('handwriting.titlePlaceholder')"
              class="min-w-0 max-w-sm flex-1 rounded-xl bg-zinc-900/5 px-3 py-1.5 text-sm font-semibold text-zinc-900 outline-none focus:ring-2 focus:ring-kubo-accent/35 dark:bg-white/8 dark:text-white"
            />
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <!-- Excerpts Pill Counter -->
            <div v-if="excerpts.length > 0" class="relative">
              <button
                type="button"
                data-testid="handwriting-excerpts-toggle"
                class="flex h-9 items-center gap-1.5 rounded-full bg-kubo-accent/10 px-3 text-xs font-semibold text-kubo-accent-ink transition hover:bg-kubo-accent/15"
                @click="showExcerptsPopover = !showExcerptsPopover"
              >
                <span>{{ t('handwriting.excerptCount', { count: excerpts.length }) }}</span>
              </button>

              <div
                v-if="showExcerptsPopover"
                data-testid="handwriting-excerpts-popover"
                class="kubo-glass absolute top-full right-0 z-40 mt-2 w-80 max-w-[85vw] rounded-2xl p-3 shadow-xl"
              >
                <div class="mb-2 flex items-center justify-between">
                  <span class="text-xs font-semibold text-zinc-700 dark:text-zinc-200">{{ t('handwriting.excerptsTitle') }}</span>
                  <button
                    type="button"
                    class="rounded-full p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
                    @click="showExcerptsPopover = false"
                  >
                    <X class="h-3.5 w-3.5" />
                  </button>
                </div>
                <ul class="max-h-60 space-y-2 overflow-y-auto">
                  <li
                    v-for="item in excerpts"
                    :key="item.id"
                    class="flex items-start justify-between gap-2 rounded-xl bg-white/80 p-2.5 text-xs text-zinc-700 dark:bg-white/8 dark:text-zinc-200"
                  >
                    <div class="min-w-0 flex-1 space-y-0.5">
                      <p class="leading-relaxed">{{ item.text }}</p>
                      <p v-if="item.translation && item.translation !== item.text" class="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {{ item.translation }}
                      </p>
                    </div>
                    <button
                      type="button"
                      class="shrink-0 rounded-lg p-1 text-zinc-400 hover:text-red-500"
                      @click="removeExcerpt(item.id)"
                    >
                      <Trash2 class="h-3.5 w-3.5" />
                    </button>
                  </li>
                </ul>
              </div>
            </div>

            <button
              type="button"
              data-testid="handwriting-done-btn"
              class="flex h-9 items-center gap-1.5 rounded-full bg-kubo-accent-solid px-4 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(2,163,254,0.3)] transition hover:bg-kubo-accent-hover active:scale-95"
              @click="saveAndClose"
            >
              <Check class="h-3.5 w-3.5" />
              <span>{{ t('canvas.finish') }}</span>
            </button>
          </div>
        </header>

        <!-- Main Handwriting Paper Stage -->
        <div
          ref="stageRef"
          data-testid="handwriting-stage"
          class="relative min-h-0 flex-1 overflow-hidden select-none"
          style="touch-action: none"
          @pointerdown="handleCanvasPointerDown"
          @pointermove="handleCanvasPointerMove"
          @pointerup="handleCanvasPointerUp"
          @pointercancel="handleCanvasPointerUp"
          @pointerleave="clearEraserCursor"
        >
          <!-- Transformed Paper Sheet -->
          <div
            class="absolute top-0 left-0 origin-top-left rounded-2xl shadow-[0_18px_50px_rgba(24,24,27,0.14)] dark:shadow-[0_18px_56px_rgba(0,0,0,0.55)]"
            :style="{
              width: `${canvasWidth}px`,
              height: `${canvasHeight}px`,
              transform: `translate(${viewPanX}px, ${viewPanY}px) scale(${viewZoom})`
            }"
          >
            <canvas
              ref="canvasRef"
              data-testid="handwriting-canvas"
              class="block h-full w-full rounded-2xl"
              style="touch-action: none"
            />
          </div>

          <!-- Eraser cursor at the pen tip -->
          <div
            v-if="activeTool === 'eraser' && eraserCursor"
            data-testid="handwriting-eraser-cursor"
            class="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-kubo-accent bg-kubo-accent/10"
            :style="{
              left: `${eraserCursor.left}px`,
              top: `${eraserCursor.top}px`,
              width: `${eraserCursor.size}px`,
              height: `${eraserCursor.size}px`
            }"
          />

          <!-- Interactive Image Layer Transform & Crop Overlay (Displayed only while adjusting an inserted image) -->
          <div
            v-if="selectedLayer"
            data-testid="handwriting-layer-overlay"
            class="absolute z-20 border-2 border-kubo-accent bg-kubo-accent/[0.04]"
            :style="getSelectedLayerOverlayStyle()"
            @pointerdown="startLayerDrag('move', $event)"
            @pointermove="handleLayerPointerMove"
            @pointerup="endLayerDrag"
            @pointercancel="endLayerDrag"
          >
            <!-- Floating Layer Actions Above Selected Image -->
            <div
              class="absolute -top-11 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-zinc-900/90 px-2 py-1 text-[11px] font-medium text-white shadow-lg"
              @pointerdown.stop
            >
              <span class="inline-flex items-center gap-1 px-1.5 text-zinc-300">
                <Move class="h-3 w-3" />
              </span>
              <button
                type="button"
                data-testid="handwriting-layer-crop-btn"
                class="flex items-center gap-1 rounded-full px-2 py-1 transition"
                :class="isCroppingLayer ? 'bg-kubo-accent text-white' : 'hover:bg-white/15'"
                @click="isCroppingLayer = !isCroppingLayer"
              >
                <Crop class="h-3 w-3" />
                <span>{{ isCroppingLayer ? t('handwriting.cropDone') : t('handwriting.crop') }}</span>
              </button>
              <button
                type="button"
                data-testid="handwriting-layer-delete-btn"
                class="rounded-full p-1 text-zinc-300 hover:bg-red-500 hover:text-white"
                :aria-label="t('handwriting.deleteLayer')"
                @click="removeSelectedLayer"
              >
                <Trash2 class="h-3 w-3" />
              </button>
              <button
                type="button"
                data-testid="handwriting-layer-done-btn"
                class="rounded-full bg-white/15 px-2.5 py-1 font-semibold hover:bg-white/25"
                @click="finishLayerEditing"
              >
                {{ t('handwriting.layerDone') }}
              </button>
            </div>

            <!-- Proportional Corner Resize Handle -->
            <button
              v-if="!isCroppingLayer"
              type="button"
              data-testid="handwriting-layer-resize-handle"
              class="absolute -right-2.5 -bottom-2.5 h-5 w-5 rounded-full border-2 border-white bg-kubo-accent shadow-md cursor-nwse-resize"
              @pointerdown.stop="startLayerDrag('resize', $event)"
            />

            <!-- 4-Edge Crop Handles when Cropping -->
            <template v-if="isCroppingLayer">
              <button
                type="button"
                data-testid="handwriting-crop-left"
                class="absolute top-1/2 -left-2 h-7 w-3 -translate-y-1/2 rounded-full border border-white bg-kubo-accent shadow cursor-ew-resize"
                @pointerdown.stop="startLayerDrag('crop-left', $event)"
              />
              <button
                type="button"
                data-testid="handwriting-crop-right"
                class="absolute top-1/2 -right-2 h-7 w-3 -translate-y-1/2 rounded-full border border-white bg-kubo-accent shadow cursor-ew-resize"
                @pointerdown.stop="startLayerDrag('crop-right', $event)"
              />
              <button
                type="button"
                data-testid="handwriting-crop-top"
                class="absolute -top-2 left-1/2 h-3 w-7 -translate-x-1/2 rounded-full border border-white bg-kubo-accent shadow cursor-ns-resize"
                @pointerdown.stop="startLayerDrag('crop-top', $event)"
              />
              <button
                type="button"
                data-testid="handwriting-crop-bottom"
                class="absolute -bottom-2 left-1/2 h-3 w-7 -translate-x-1/2 rounded-full border border-white bg-kubo-accent shadow cursor-ns-resize"
                @pointerdown.stop="startLayerDrag('crop-bottom', $event)"
              />
            </template>
          </div>

          <!-- Lightweight Non-Fullscreen Kubor Floating Overlay -->
          <Transition
            enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
            enter-from-class="opacity-0 translate-y-3 scale-95"
            enter-to-class="opacity-100 translate-y-0 scale-100"
            leave-active-class="transition duration-150 ease-in"
            leave-from-class="opacity-100 translate-y-0 scale-100"
            leave-to-class="opacity-0 translate-y-2 scale-95"
          >
            <aside
              v-if="kuborOverlay.visible"
              data-testid="handwriting-kubor-overlay"
              class="kubo-glass pointer-events-auto absolute right-4 bottom-24 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-3xl p-4 shadow-[0_18px_48px_rgba(24,24,27,0.2)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.55)]"
              @pointerdown.stop
            >
              <div class="flex items-start gap-3">
                <img
                  :src="effectiveAgentAvatar"
                  :alt="agentName"
                  class="h-9 w-9 shrink-0 rounded-full bg-white object-cover ring-1 ring-zinc-900/10 dark:bg-kubo-surface-raised dark:ring-white/15"
                />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold text-zinc-900 dark:text-white">{{ agentName }}</span>
                    <button
                      type="button"
                      data-testid="handwriting-close-overlay"
                      class="rounded-full p-1 text-zinc-400 transition hover:bg-zinc-900/6 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-white"
                      :aria-label="t('common.close')"
                      @click="closeKuborOverlay"
                    >
                      <X class="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p v-if="kuborOverlay.loading" class="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {{ t('handwriting.recognizing') }}
                  </p>
                  <p v-else-if="kuborOverlay.error" class="mt-2 text-xs text-red-500">
                    {{ kuborOverlay.error }}
                  </p>
                  <div v-else-if="kuborOverlay.result" class="mt-1.5 space-y-1.5">
                    <p class="max-h-36 overflow-y-auto text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
                      {{ kuborOverlay.result.summary || kuborOverlay.result.translation || kuborOverlay.result.originalText }}
                    </p>
                    <p
                      v-if="kuborOverlay.result.translation && kuborOverlay.result.translation !== kuborOverlay.result.summary"
                      class="max-h-24 overflow-y-auto rounded-xl bg-white/60 px-2.5 py-1.5 text-[11px] leading-relaxed text-zinc-600 dark:bg-white/8 dark:text-zinc-300"
                    >
                      {{ kuborOverlay.result.translation }}
                    </p>
                  </div>
                </div>
              </div>

              <div v-if="!kuborOverlay.loading" class="mt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  data-testid="handwriting-close-overlay-btn"
                  class="rounded-full px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-900/6 dark:text-zinc-300 dark:hover:bg-white/10"
                  @click="closeKuborOverlay"
                >
                  {{ t('common.close') }}
                </button>
                <button
                  v-if="kuborOverlay.result"
                  type="button"
                  data-testid="handwriting-save-excerpt"
                  :disabled="kuborOverlay.saved"
                  class="flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition"
                  :class="kuborOverlay.saved
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-kubo-accent text-white hover:bg-kubo-accent-hover active:scale-95'"
                  @click="saveExcerptFromOverlay"
                >
                  <BookmarkPlus class="h-3.5 w-3.5" />
                  <span>{{ kuborOverlay.saved ? t('handwriting.excerptSaved') : t('handwriting.saveExcerpt') }}</span>
                </button>
              </div>
            </aside>
          </Transition>

          <!-- Floating Bottom V1 Tool Dock (No Pressure Switch, No Pen/Finger Switch) -->
          <div
            data-testid="handwriting-toolbar"
            class="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-3"
          >
            <div
              class="kubo-glass pointer-events-auto relative flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full px-2.5 py-1.5 shadow-[0_14px_38px_rgba(24,24,27,0.16)] dark:shadow-[0_14px_42px_rgba(0,0,0,0.5)]"
              @pointerdown.stop
            >
              <!-- Ballpoint (Default) -->
              <button
                type="button"
                data-testid="handwriting-tool-ballpoint"
                :aria-pressed="activeTool === 'ballpoint'"
                class="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition"
                :class="activeTool === 'ballpoint' ? 'bg-kubo-accent text-white' : 'text-zinc-600 hover:bg-zinc-900/6 dark:text-zinc-300 dark:hover:bg-white/10'"
                @click="selectTool('ballpoint')"
              >
                <PenTool class="h-3.5 w-3.5" />
                <span>{{ t('handwriting.ballpoint') }}</span>
              </button>

              <!-- Fountain Pen -->
              <button
                type="button"
                data-testid="handwriting-tool-fountain"
                :aria-pressed="activeTool === 'fountain'"
                class="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition"
                :class="activeTool === 'fountain' ? 'bg-kubo-accent text-white' : 'text-zinc-600 hover:bg-zinc-900/6 dark:text-zinc-300 dark:hover:bg-white/10'"
                @click="selectTool('fountain')"
              >
                <Feather class="h-3.5 w-3.5" />
                <span>{{ t('handwriting.fountain') }}</span>
              </button>

              <!-- Pencil -->
              <button
                type="button"
                data-testid="handwriting-tool-pencil"
                :aria-pressed="activeTool === 'pencil'"
                class="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition"
                :class="activeTool === 'pencil' ? 'bg-kubo-accent text-white' : 'text-zinc-600 hover:bg-zinc-900/6 dark:text-zinc-300 dark:hover:bg-white/10'"
                @click="selectTool('pencil')"
              >
                <Pencil class="h-3.5 w-3.5" />
                <span>{{ t('handwriting.pencil') }}</span>
              </button>

              <!-- Compact Ink Color Dots -->
              <div v-if="showInkColors" class="mx-1 flex items-center gap-1.5 border-x border-zinc-900/10 px-2 dark:border-white/10">
                <button
                  v-for="color in HANDWRITING_INK_COLORS"
                  :key="color"
                  type="button"
                  :data-testid="`handwriting-color-${color}`"
                  class="h-4.5 w-4.5 rounded-full transition-transform"
                  :class="activeColor === color ? 'scale-115 ring-2 ring-kubo-accent ring-offset-2 dark:ring-offset-kubo-surface' : 'opacity-80 hover:opacity-100'"
                  :style="{ backgroundColor: color }"
                  @click="activeColor = color"
                />
              </div>

              <!-- Eraser -->
              <button
                type="button"
                data-testid="handwriting-tool-eraser"
                :aria-pressed="activeTool === 'eraser'"
                class="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition"
                :class="activeTool === 'eraser' ? 'bg-kubo-accent text-white' : 'text-zinc-600 hover:bg-zinc-900/6 dark:text-zinc-300 dark:hover:bg-white/10'"
                @click="selectTool('eraser')"
              >
                <Eraser class="h-3.5 w-3.5" />
                <span>{{ t('handwriting.eraser') }}</span>
              </button>

              <!-- Undo / Redo -->
              <button
                type="button"
                data-testid="handwriting-undo-btn"
                :disabled="!canUndo"
                :aria-label="t('handwriting.undo')"
                class="flex h-9 w-9 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-900/6 disabled:opacity-35 dark:text-zinc-300 dark:hover:bg-white/10"
                @click="undo"
              >
                <Undo2 class="h-4 w-4" />
              </button>
              <button
                type="button"
                data-testid="handwriting-redo-btn"
                :disabled="!canRedo"
                :aria-label="t('handwriting.redo')"
                class="flex h-9 w-9 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-900/6 disabled:opacity-35 dark:text-zinc-300 dark:hover:bg-white/10"
                @click="redo"
              >
                <Redo2 class="h-4 w-4" />
              </button>

              <!-- Photo / Insert Image -->
              <div class="relative">
                <button
                  type="button"
                  data-testid="handwriting-insert-image-btn"
                  class="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition"
                  :class="isImageEditMode ? 'bg-kubo-accent text-white' : 'text-zinc-600 hover:bg-zinc-900/6 dark:text-zinc-300 dark:hover:bg-white/10'"
                  @click="toggleImageMenu"
                >
                  <ImagePlus class="h-3.5 w-3.5" />
                  <span>{{ t('handwriting.insertImage') }}</span>
                </button>

                <div
                  v-if="showImageMenu"
                  data-testid="handwriting-image-menu"
                  class="kubo-glass absolute bottom-full left-1/2 mb-2 flex w-36 -translate-x-1/2 flex-col gap-1 rounded-2xl p-1.5 shadow-xl"
                >
                  <button
                    type="button"
                    data-testid="handwriting-camera-btn"
                    class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-white/80 dark:text-zinc-200 dark:hover:bg-white/10"
                    @click="triggerTakePhoto"
                  >
                    <CameraIcon class="h-3.5 w-3.5 text-kubo-accent-ink" />
                    <span>{{ t('handwriting.takePhoto') }}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="handwriting-gallery-btn"
                    class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-white/80 dark:text-zinc-200 dark:hover:bg-white/10"
                    @click="triggerPickGalleryPhoto"
                  >
                    <ImageIcon class="h-3.5 w-3.5 text-kubo-accent-ink" />
                    <span>{{ t('handwriting.pickPhoto') }}</span>
                  </button>
                </div>
              </div>

              <!-- Rectangular Circle-Select -->
              <button
                type="button"
                data-testid="handwriting-tool-select"
                :aria-pressed="activeTool === 'select'"
                class="flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition"
                :class="activeTool === 'select' ? 'bg-kubo-accent text-white' : 'text-zinc-600 hover:bg-zinc-900/6 dark:text-zinc-300 dark:hover:bg-white/10'"
                @click="selectTool('select')"
              >
                <Scan class="h-3.5 w-3.5" />
                <span>{{ t('handwriting.selectRecognize') }}</span>
              </button>
            </div>
          </div>
        </div>

        <input
          ref="fileInputRef"
          data-testid="handwriting-file-input"
          type="file"
          accept="image/*"
          class="hidden"
          @change="handleImageInputChange"
        />
        <input
          ref="cameraInputRef"
          type="file"
          accept="image/*"
          capture="environment"
          class="hidden"
          @change="handleImageInputChange"
        />
      </div>
    </Transition>
  </Teleport>
</template>
