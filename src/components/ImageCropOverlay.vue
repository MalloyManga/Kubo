<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { cropImageDataUrl, normalizeCropRect } from '../core/image-crop'
import type { CaptureRect } from '../core/types'

interface DragSelection {
  pointerId: number
  startX: number
  startY: number
  currentX: number
  currentY: number
}

interface Size {
  width: number
  height: number
}

const props = defineProps<{ src: string }>()
const emit = defineEmits<{
  confirm: [payload: { dataUrl: string; rect: CaptureRect }]
  cancel: []
}>()

const MIN_SELECTION_SIZE = 8
const stage = ref<HTMLDivElement | null>(null)
const image = ref<HTMLImageElement | null>(null)
const imageSize = ref<Size>({ width: 0, height: 0 })
const naturalSize = ref<Size>({ width: 0, height: 0 })
const selection = ref<CaptureRect | null>(null)
const drag = ref<DragSelection | null>(null)
const isCropping = ref(false)
const errorMessage = ref('')
let resizeObserver: ResizeObserver | undefined
let cropRequestId = 0

const hasSelection = computed(() => {
  const rect = selection.value
  return rect !== null && rect.width >= MIN_SELECTION_SIZE && rect.height >= MIN_SELECTION_SIZE
})
const canConfirm = computed(() => hasSelection.value && !isCropping.value && naturalSize.value.width > 0 && naturalSize.value.height > 0)
const selectionStyle = computed(() => {
  const rect = selection.value
  if (!rect) return {}
  return {
    left: `${rect.x}px`,
    top: `${rect.y}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`
  }
})
const selectionSize = computed<Size>(() => {
  const rect = selection.value
  if (!rect || imageSize.value.width === 0 || imageSize.value.height === 0) {
    return { width: 0, height: 0 }
  }
  return {
    width: Math.max(1, Math.round(rect.width * naturalSize.value.width / imageSize.value.width)),
    height: Math.max(1, Math.round(rect.height * naturalSize.value.height / imageSize.value.height))
  }
})

function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, 0), max)
}

function rectFromDrag(current: DragSelection): CaptureRect {
  return {
    x: Math.min(current.startX, current.currentX),
    y: Math.min(current.startY, current.currentY),
    width: Math.abs(current.currentX - current.startX),
    height: Math.abs(current.currentY - current.startY)
  }
}

function updateImageSize() {
  const bounds = stage.value?.getBoundingClientRect()
  if (!bounds) return
  imageSize.value = { width: bounds.width, height: bounds.height }
}

function resetSelection() {
  cropRequestId += 1
  drag.value = null
  selection.value = null
  isCropping.value = false
  errorMessage.value = ''
}

function handleImageLoad() {
  naturalSize.value = {
    width: image.value?.naturalWidth ?? 0,
    height: image.value?.naturalHeight ?? 0
  }
  errorMessage.value = ''
  updateImageSize()
}

function handleImageError() {
  naturalSize.value = { width: 0, height: 0 }
  selection.value = null
  errorMessage.value = '图片加载失败，请返回重试'
}

function handlePointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  if (drag.value || !naturalSize.value.width || !naturalSize.value.height) return

  const bounds = stage.value?.getBoundingClientRect()
  if (!bounds) return
  event.preventDefault()
  errorMessage.value = ''

  const startX = clamp(event.clientX - bounds.left, bounds.width)
  const startY = clamp(event.clientY - bounds.top, bounds.height)
  drag.value = {
    pointerId: event.pointerId,
    startX,
    startY,
    currentX: startX,
    currentY: startY
  }
  selection.value = rectFromDrag(drag.value)
  stage.value?.setPointerCapture(event.pointerId)
}

function handlePointerMove(event: PointerEvent) {
  const current = drag.value
  const bounds = stage.value?.getBoundingClientRect()
  if (!current || current.pointerId !== event.pointerId || !bounds) return

  current.currentX = clamp(event.clientX - bounds.left, bounds.width)
  current.currentY = clamp(event.clientY - bounds.top, bounds.height)
  selection.value = rectFromDrag(current)
}

function finishPointer(event: PointerEvent) {
  const current = drag.value
  if (!current || current.pointerId !== event.pointerId) return

  const bounds = stage.value?.getBoundingClientRect()
  if (bounds) {
    current.currentX = clamp(event.clientX - bounds.left, bounds.width)
    current.currentY = clamp(event.clientY - bounds.top, bounds.height)
  }
  selection.value = rectFromDrag(current)
  drag.value = null

  if (stage.value?.hasPointerCapture(event.pointerId)) {
    stage.value.releasePointerCapture(event.pointerId)
  }
  if (!hasSelection.value) selection.value = null
}

function handlePointerCancel(event: PointerEvent) {
  if (drag.value?.pointerId !== event.pointerId) return
  drag.value = null
  selection.value = null
}

async function confirmCrop() {
  const rect = selection.value
  if (!canConfirm.value || !rect || !naturalSize.value.width || !naturalSize.value.height) return

  const sourceWidth = naturalSize.value.width
  const sourceHeight = naturalSize.value.height
  const normalized = normalizeCropRect({
    x: rect.x * sourceWidth / imageSize.value.width,
    y: rect.y * sourceHeight / imageSize.value.height,
    width: rect.width * sourceWidth / imageSize.value.width,
    height: rect.height * sourceHeight / imageSize.value.height
  }, sourceWidth, sourceHeight)

  const requestId = ++cropRequestId
  isCropping.value = true
  errorMessage.value = ''
  try {
    const dataUrl = await cropImageDataUrl(props.src, normalized, sourceWidth, sourceHeight)
    if (requestId === cropRequestId) emit('confirm', { dataUrl, rect: normalized })
  } catch {
    if (requestId === cropRequestId) errorMessage.value = '裁剪失败，请重新框选后重试'
  } finally {
    if (requestId === cropRequestId) isCropping.value = false
  }
}

function cancelCrop() {
  resetSelection()
  emit('cancel')
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') cancelCrop()
}

watch(() => props.src, resetSelection)
onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      updateImageSize()
      drag.value = null
      selection.value = null
    })
    if (stage.value) resizeObserver.observe(stage.value)
  }
})
onUnmounted(() => {
  cropRequestId += 1
  window.removeEventListener('keydown', handleKeydown)
  resizeObserver?.disconnect()
})
</script>

<template>
  <div class="image-crop-overlay" role="dialog" aria-modal="true" aria-label="裁剪图片">
    <header class="crop-header">
      <div>
        <h2>裁剪图片</h2>
        <p>拖动框选需要识别的区域</p>
      </div>
      <button type="button" class="secondary-button" @click="cancelCrop">取消</button>
    </header>

    <div class="crop-workspace">
      <div
        ref="stage"
        class="crop-stage"
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="finishPointer"
        @pointercancel="handlePointerCancel"
      >
        <img
          ref="image"
          :src="props.src"
          alt="待裁剪图片"
          draggable="false"
          @load="handleImageLoad"
          @error="handleImageError"
        >
        <div v-if="selection" class="selection-box" :style="selectionStyle">
          <span class="selection-size" :class="{ 'is-near-top': selection.y < 30 }">
            {{ selectionSize.width }} × {{ selectionSize.height }}
          </span>
        </div>
      </div>
      <div v-if="!naturalSize.width && !errorMessage" class="loading-message">正在加载图片…</div>
    </div>

    <footer class="crop-footer">
      <div class="crop-status">
        <span v-if="errorMessage" class="error-message" role="alert">{{ errorMessage }}</span>
        <span v-else-if="hasSelection">{{ selectionSize.width }} × {{ selectionSize.height }} 像素</span>
        <span v-else>请框选区域 · Esc 取消</span>
      </div>
      <button
        type="button"
        class="primary-button"
        :disabled="!canConfirm"
        @click="confirmCrop"
      >
        {{ isCropping ? '裁剪中…' : '确认裁剪' }}
      </button>
    </footer>
  </div>
</template>

<style scoped>
.image-crop-overlay {
  position: fixed;
  inset: 0;
  z-index: 110;
  display: flex;
  flex-direction: column;
  padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  background: rgb(5 9 18 / 96%);
  color: #edf2ff;
}

.crop-header,
.crop-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.crop-header h2 {
  margin: 0;
  font-size: 20px;
}

.crop-header p {
  margin: 5px 0 0;
  color: #aab7d3;
  font-size: 13px;
}

.crop-workspace {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 0;
  margin: 16px 0;
  overflow: hidden;
}

.crop-stage {
  position: relative;
  display: inline-block;
  max-width: 100%;
  max-height: 100%;
  cursor: crosshair;
  line-height: 0;
  touch-action: none;
  user-select: none;
}

.crop-stage img {
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: calc(100dvh - 190px);
  pointer-events: none;
}

.selection-box {
  position: absolute;
  border: 2px solid #8cb4ff;
  background: rgb(108 151 255 / 16%);
  box-shadow: 0 0 0 1px rgb(5 9 18 / 70%);
  pointer-events: none;
}

.selection-size {
  position: absolute;
  top: -29px;
  left: -2px;
  padding: 4px 7px;
  border-radius: 5px;
  background: #8cb4ff;
  color: #071022;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}

.selection-size.is-near-top {
  top: 4px;
}

.crop-footer {
  min-height: 48px;
}

.crop-status {
  color: #aab7d3;
  font-size: 13px;
}

.error-message {
  color: #ff9b9b;
}

.loading-message {
  position: absolute;
  color: #aab7d3;
  font-size: 14px;
}

.primary-button,
.secondary-button {
  min-width: 96px;
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid transparent;
  border-radius: 10px;
  cursor: pointer;
  font-weight: 700;
}

.primary-button {
  background: #8cb4ff;
  color: #071022;
}

.secondary-button {
  border-color: rgb(255 255 255 / 18%);
  background: rgb(255 255 255 / 6%);
  color: #edf2ff;
}

.primary-button:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
</style>
