<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { HandwritingData, HandwritingPage } from '../../core/kubo-canvas-types'
import { preloadHandwritingImages, renderHandwritingScene } from '../../core/handwriting-renderer'

const props = defineProps<{ data: HandwritingData; page?: HandwritingPage }>()
const source = () => props.page ?? props.data

const canvasRef = ref<HTMLCanvasElement | null>(null)
const imageCache = new Map<string, HTMLImageElement>()
let renderToken = 0

async function render() {
  const canvas = canvasRef.value
  if (!canvas) return
  const token = ++renderToken
  const current = source()
  const width = current.canvasWidth || 1200
  const height = current.canvasHeight || 840
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height

  await preloadHandwritingImages(current.imageLayers, imageCache)
  if (token !== renderToken) return

  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true })
  if (!ctx) return
  renderHandwritingScene(ctx, current, {
    loadedImages: imageCache,
    paperBackground: '#FFFFFF',
    showGrid: true
  })
}

onMounted(render)
watch(() => [props.data, props.page], render, { deep: true })
onBeforeUnmount(() => {
  renderToken += 1
})
</script>

<template>
  <canvas
    ref="canvasRef"
    data-testid="handwriting-full-preview"
    class="block h-auto w-auto max-h-full max-w-full rounded-xl object-contain"
  />
</template>
