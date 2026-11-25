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
  'capture-complete': [rect: CaptureRect]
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
  selection.value = { startX: event.clientX, startY: event.clientY, endX: event.clientX, endY: event.clientY }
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
  if (normalized.value.width >= 8 && normalized.value.height >= 8) emit('capture-complete', normalized.value)
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('cancel')
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <div ref="overlay" class="fixed inset-0 z-[100] cursor-crosshair touch-none select-none bg-[rgb(5_9_18/58%)]" @pointerdown="handlePointerDown" @pointermove="handlePointerMove" @pointerup="handlePointerUp" @pointercancel="emit('cancel')">
    <div class="pointer-events-none absolute left-1/2 top-6 -translate-x-1/2 rounded-full border border-white/15 bg-[rgb(11_16_32/88%)] px-4 py-2.5 text-sm tracking-[0.02em] text-[#e8eefc]">拖动框选日文区域 · Esc 取消</div>
    <div v-if="isSelecting" class="pointer-events-none absolute border-2 border-[#8cb4ff] bg-[rgb(108_151_255/16%)] shadow-[0_0_0_1px_rgb(5_9_18/70%),0_12px_40px_rgb(0_0_0/24%)]" :style="selectionStyle">
      <span class="absolute -top-7 left-0 rounded bg-[#8cb4ff] px-[7px] py-[3px] text-xs font-bold text-[#071022]">{{ normalized.width }} × {{ normalized.height }}</span>
    </div>
  </div>
</template>
