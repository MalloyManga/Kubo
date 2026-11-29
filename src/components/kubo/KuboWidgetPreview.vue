<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { CanvasCard } from '../../core/kubo-canvas-types'
import KuboCard from './KuboCard.vue'

const props = defineProps<{ card: CanvasCard }>()
const containerRef = ref<HTMLElement | null>(null)
const containerWidth = ref(0)
let observer: ResizeObserver | undefined

const scale = computed(() => Math.min(1, (containerWidth.value || props.card.width) / props.card.width))
const previewHeight = computed(() => props.card.height ?? 264)

onMounted(() => {
  if (!containerRef.value || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(([entry]) => {
    containerWidth.value = entry.contentRect.width
  })
  observer.observe(containerRef.value)
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div
    ref="containerRef"
    class="relative w-full overflow-hidden rounded-[20px]"
    :style="{ height: `${previewHeight * scale}px` }"
  >
    <div
      aria-hidden="true"
      inert
      class="pointer-events-none absolute top-0 left-0 origin-top-left"
      :style="{ width: `${card.width}px`, transform: `scale(${scale})` }"
    >
      <KuboCard
        :card="card"
        :all-cards="[card]"
        layout="freeform"
        :is-editing="false"
      />
    </div>
  </div>
</template>
