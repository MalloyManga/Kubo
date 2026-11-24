<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { CaptureRect } from '../core/types'

interface Selection {
  startX: number
  startY: number
  endX: number
  endY: number
}

const emit = defineEmits<{
  captureComplete: [rect: CaptureRect]
  cancel: []
}>()

const overlay = ref<HTMLDivElement | null>(null)
const isSelecting = ref(false)
const selection = ref<Selection>({ startX: 0, startY: 0, endX: 0, endY: 0 })

const normalized = computed<CaptureRect>(() => ({
  x: Math.round(Math.min(selection.value.startX, selection.value.endX)),
  y: Math.round(Math.min(selection.value.startY, selection.value.endY)),
  width: Math.round(Math.abs(selection.value.endX - selection.value.startX)),
  height: Math.round(Math.abs(selection.value.endY - selection.value.startY))
}))

const selectionStyle = computed(() => ({
  left: `${normalized.value.x}px`,
  top: `${normalized.value.y}px`,
  width: `${normalized.value.width}px`,
  height: `${normalized.value.height}px`
}))

function handlePointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  isSelecting.value = true
  selection.value = {
    startX: event.clientX,
    startY: event.clientY,
    endX: event.clientX,
    endY: event.clientY
  }
  overlay.value?.setPointerCapture(event.pointerId)
}

function handlePointerMove(event: PointerEvent) {
  if (!isSelecting.value) return
  selection.value.endX = event.clientX
  selection.value.endY = event.clientY
}

function handlePointerUp(event: PointerEvent) {
  if (!isSelecting.value) return
  isSelecting.value = false
  selection.value.endX = event.clientX
  selection.value.endY = event.clientY

  if (normalized.value.width >= 8 && normalized.value.height >= 8) {
    emit('captureComplete', normalized.value)
  }
}

function handleCancel() {
  emit('cancel')
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') handleCancel()
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <div
    ref="overlay"
    class="capture-overlay"
    @pointerdown="handlePointerDown"
    @pointermove="handlePointerMove"
    @pointerup="handlePointerUp"
    @pointercancel="handleCancel"
  >
    <div class="capture-hint">拖动框选日文区域 · Esc 取消</div>
    <div v-if="isSelecting" class="selection-box" :style="selectionStyle">
      <span class="selection-size">{{ normalized.width }} × {{ normalized.height }}</span>
    </div>
  </div>
</template>

<style scoped>
.capture-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  cursor: crosshair;
  background: rgb(5 9 18 / 58%);
  touch-action: none;
  user-select: none;
}

.capture-hint {
  position: absolute;
  top: 24px;
  left: 50%;
  transform: translateX(-50%);
  padding: 10px 16px;
  border: 1px solid rgb(255 255 255 / 16%);
  border-radius: 999px;
  background: rgb(11 16 32 / 88%);
  color: #e8eefc;
  font-size: 14px;
  letter-spacing: 0.02em;
  pointer-events: none;
}

.selection-box {
  position: absolute;
  border: 2px solid #8cb4ff;
  background: rgb(108 151 255 / 16%);
  box-shadow: 0 0 0 1px rgb(5 9 18 / 70%), 0 12px 40px rgb(0 0 0 / 24%);
  pointer-events: none;
}

.selection-size {
  position: absolute;
  top: -28px;
  left: 0;
  padding: 3px 7px;
  border-radius: 5px;
  background: #8cb4ff;
  color: #071022;
  font-size: 12px;
  font-weight: 700;
}
</style>
