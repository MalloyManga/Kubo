<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  isCardFullyInsideWorkspace,
  moveKuboWorkspaceRegion,
  resizeKuboWorkspaceRegion
} from '../../core/kubo-workspace'
import type { CanvasCard, KuboWorkspaceRegion } from '../../core/kubo-canvas-types'
import { KUBO_TEST_IDS } from '../../core/kubo-test-ids'

const props = withDefaults(defineProps<{
  region: KuboWorkspaceRegion
  cards: CanvasCard[]
  zoom: number
  color?: string
  label?: string
  handleAvatarUrl?: string
  moveCards?: boolean
  interactive?: boolean
  readLockedCardIds?: ReadonlySet<string>
}>(), {
  moveCards: true,
  interactive: true
})

const emit = defineEmits<{
  'update:region': [region: KuboWorkspaceRegion]
  'update:cards': [cards: CanvasCard[]]
  'move-change': [moving: boolean]
}>()

const dragging = ref(false)
const resizing = ref(false)
const workspaceColor = computed(() => props.color ?? '#02A3FE')
const workspaceStyle = computed(() => ({
  borderColor: `${workspaceColor.value}b3`,
  backgroundColor: `${workspaceColor.value}0d`,
  boxShadow: `0 0 0 1px ${workspaceColor.value}14`
}))
const moveOrigin = ref<{
  pointerX: number
  pointerY: number
  region: KuboWorkspaceRegion
  cards: CanvasCard[]
} | null>(null)
const resizeOrigin = ref<{
  pointerX: number
  pointerY: number
  region: KuboWorkspaceRegion
  cards: CanvasCard[]
} | null>(null)

const hasLockedInsideCard = computed(() => {
  const locked = props.readLockedCardIds
  if (!locked || locked.size === 0) return false
  return props.cards.some((card) => locked.has(card.id) && isCardFullyInsideWorkspace(card, props.region))
})

function startMove(event: PointerEvent) {
  if (hasLockedInsideCard.value) return
  event.preventDefault()
  event.stopPropagation()
  dragging.value = true
  moveOrigin.value = {
    pointerX: event.clientX,
    pointerY: event.clientY,
    region: { ...props.region },
    cards: props.cards.map((card) => ({ ...card }))
  }
  emit('move-change', true)
  window.addEventListener('pointermove', handleMove)
  window.addEventListener('pointerup', stopMove, { once: true })
  window.addEventListener('pointercancel', stopMove, { once: true })
}

function handleMove(event: PointerEvent) {
  const origin = moveOrigin.value
  if (!origin) return
  const zoom = props.zoom || 1
  const moved = moveKuboWorkspaceRegion(
    origin.region,
    props.moveCards === false ? [] : origin.cards,
    (event.clientX - origin.pointerX) / zoom,
    (event.clientY - origin.pointerY) / zoom
  )
  emit('update:region', moved.region)
  if (props.moveCards !== false) emit('update:cards', moved.cards)
}

function stopMove() {
  dragging.value = false
  moveOrigin.value = null
  emit('move-change', false)
  window.removeEventListener('pointermove', handleMove)
  window.removeEventListener('pointerup', stopMove)
  window.removeEventListener('pointercancel', stopMove)
}

function startResize(event: PointerEvent) {
  if (hasLockedInsideCard.value) return
  event.preventDefault()
  event.stopPropagation()
  resizing.value = true
  resizeOrigin.value = {
    pointerX: event.clientX,
    pointerY: event.clientY,
    region: { ...props.region },
    cards: props.cards.map((card) => ({ ...card }))
  }
  window.addEventListener('pointermove', handleResize)
  window.addEventListener('pointerup', stopResize, { once: true })
  window.addEventListener('pointercancel', stopResize, { once: true })
}

function handleResize(event: PointerEvent) {
  const origin = resizeOrigin.value
  if (!origin) return
  const zoom = props.zoom || 1
  const next = resizeKuboWorkspaceRegion(
    origin.region,
    origin.cards,
    origin.region.width + (event.clientX - origin.pointerX) / zoom,
    origin.region.height + (event.clientY - origin.pointerY) / zoom
  )
  emit('update:region', next)
}

function stopResize() {
  resizing.value = false
  resizeOrigin.value = null
  window.removeEventListener('pointermove', handleResize)
  window.removeEventListener('pointerup', stopResize)
  window.removeEventListener('pointercancel', stopResize)
}

onBeforeUnmount(() => {
  stopMove()
  stopResize()
})
</script>

<template>
  <div
    :data-testid="KUBO_TEST_IDS.workspaceRegion"
    data-no-pan
    class="absolute rounded-[20px] border-2"
    :class="interactive === false ? 'pointer-events-none' : 'pointer-events-auto cursor-grab active:cursor-grabbing'"
    :style="{
      left: `${region.x}px`,
      top: `${region.y}px`,
      width: `${region.width}px`,
      height: `${region.height}px`,
      ...workspaceStyle
    }"
    @pointerdown="startMove"
  >
    <div
      v-if="label"
      class="pointer-events-none absolute -top-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded-full px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm"
      :style="{ backgroundColor: workspaceColor }"
    >{{ label }}</div>
    <div
      v-if="interactive !== false"
      data-testid="kubo-workspace-move-top"
      data-no-pan
      class="pointer-events-auto absolute -top-1.5 right-0 left-0 h-3 cursor-grab active:cursor-grabbing"
      :class="hasLockedInsideCard ? 'cursor-default' : ''"
      @pointerdown="startMove"
    />
    <div
      v-if="interactive !== false"
      data-no-pan
      class="pointer-events-auto absolute -bottom-1.5 right-0 left-0 h-3 cursor-grab active:cursor-grabbing"
      :class="hasLockedInsideCard ? 'cursor-default' : ''"
      @pointerdown="startMove"
    />
    <div
      v-if="interactive !== false"
      data-no-pan
      class="pointer-events-auto absolute -left-1.5 top-0 bottom-0 w-3 cursor-grab active:cursor-grabbing"
      :class="hasLockedInsideCard ? 'cursor-default' : ''"
      @pointerdown="startMove"
    />
    <div
      v-if="interactive !== false"
      data-no-pan
      class="pointer-events-auto absolute -right-1.5 top-0 bottom-0 w-3 cursor-grab active:cursor-grabbing"
      :class="hasLockedInsideCard ? 'cursor-default' : ''"
      @pointerdown="startMove"
    />
    <div
      v-if="interactive !== false"
      data-testid="kubo-workspace-resize-handle"
      data-no-pan
      class="pointer-events-auto absolute -right-2 -bottom-2 z-20 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white shadow-[0_3px_10px_rgba(2,163,254,0.35)] transition-transform hover:scale-110 active:scale-95"
      :style="{ backgroundColor: workspaceColor }"
      :class="hasLockedInsideCard ? 'cursor-default' : 'cursor-nwse-resize'"
      @pointerdown="startResize"
    >
      <img
        v-if="handleAvatarUrl"
        :src="handleAvatarUrl"
        alt=""
        class="h-full w-full rounded-full object-cover"
      />
      <span v-else class="h-1.5 w-1.5 rounded-full bg-white/90" aria-hidden="true" />
    </div>
  </div>
</template>
