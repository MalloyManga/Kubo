<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { cropImageDataUrl, normalizeCropRect } from '../core/image-crop'
import type { CaptureRect } from '../core/types'
import AppButton from './ui/AppButton.vue'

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
  return rect ? { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` } : {}
})
const selectionSize = computed<Size>(() => {
  const rect = selection.value
  if (!rect || imageSize.value.width === 0 || imageSize.value.height === 0) return { width: 0, height: 0 }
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
  if (bounds) imageSize.value = { width: bounds.width, height: bounds.height }
}

function resetSelection() {
  cropRequestId += 1
  drag.value = null
  selection.value = null
  isCropping.value = false
  errorMessage.value = ''
}

function handleImageLoad() {
  naturalSize.value = { width: image.value?.naturalWidth ?? 0, height: image.value?.naturalHeight ?? 0 }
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
  drag.value = { pointerId: event.pointerId, startX, startY, currentX: startX, currentY: startY }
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
  if (stage.value?.hasPointerCapture(event.pointerId)) stage.value.releasePointerCapture(event.pointerId)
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
  <div class="fixed inset-0 z-[110] flex flex-col bg-[rgb(5_9_18/96%)] p-[max(16px,env(safe-area-inset-top))] text-[#edf2ff]" role="dialog" aria-modal="true" aria-label="裁剪图片">
    <header class="flex items-center justify-between gap-4">
      <div>
        <h2 class="m-0 text-xl font-semibold">裁剪图片</h2>
        <p class="mb-0 mt-1.5 text-[13px] text-[#aab7d3]">拖动框选需要识别的区域</p>
      </div>
      <AppButton class="min-w-24 border-white/15 bg-white/5 text-[#edf2ff] hover:bg-white/10" @click="cancelCrop">取消</AppButton>
    </header>

    <div class="relative my-4 flex min-h-0 flex-1 items-center justify-center overflow-hidden">
      <div ref="stage" class="relative inline-block max-h-full max-w-full cursor-crosshair leading-none touch-none select-none" @pointerdown="handlePointerDown" @pointermove="handlePointerMove" @pointerup="finishPointer" @pointercancel="handlePointerCancel">
        <img ref="image" :src="props.src" alt="待裁剪图片" draggable="false" class="pointer-events-none block h-auto max-h-[calc(100dvh-190px)] w-auto max-w-full" @load="handleImageLoad" @error="handleImageError" />
        <div v-if="selection" class="pointer-events-none absolute border-2 border-[#8cb4ff] bg-[rgb(108_151_255/16%)] shadow-[0_0_0_1px_rgb(5_9_18/70%)]" :style="selectionStyle">
          <span class="absolute -left-0.5 -top-[29px] whitespace-nowrap rounded bg-[#8cb4ff] px-[7px] py-1 text-xs font-bold leading-none text-[#071022]" :class="selection.y < 30 && 'top-1'">{{ selectionSize.width }} × {{ selectionSize.height }}</span>
        </div>
      </div>
      <div v-if="!naturalSize.width && !errorMessage" class="absolute text-sm text-[#aab7d3]">正在加载图片…</div>
    </div>

    <footer class="flex min-h-12 items-center justify-between gap-4">
      <div class="text-[13px] text-[#aab7d3]">
        <span v-if="errorMessage" class="text-[#ff9b9b]" role="alert">{{ errorMessage }}</span>
        <span v-else-if="hasSelection">{{ selectionSize.width }} × {{ selectionSize.height }} 像素</span>
        <span v-else>请框选区域 · Esc 取消</span>
      </div>
      <AppButton variant="primary" class="min-w-24 border-[#8cb4ff] bg-[#8cb4ff] text-[#071022] hover:border-[#8cb4ff] hover:bg-[#8cb4ff]" :disabled="!canConfirm" @click="confirmCrop">{{ isCropping ? '裁剪中…' : '确认裁剪' }}</AppButton>
    </footer>
  </div>
</template>
