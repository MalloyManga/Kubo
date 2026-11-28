<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  modelValue: number
  label: string
  description?: string
  options: readonly string[]
  testId?: string
  color?: string
  avatarUrl?: string
  disabled?: boolean
}>(), {
  description: '',
  testId: undefined,
  color: '#02A3FE',
  avatarUrl: '',
  disabled: false
})

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const trackRef = ref<HTMLElement | null>(null)
const displayRatio = ref(0)
const isDragging = ref(false)
const isSnapping = ref(false)
let snapTimer: number | undefined

const maxStep = computed(() => Math.max(1, props.options.length - 1))
const previewStep = computed(() => Math.round(displayRatio.value * maxStep.value))

watch(() => props.modelValue, (value) => {
  if (!isDragging.value) animateTo(value / maxStep.value)
}, { immediate: true })

function animateTo(ratio: number) {
  displayRatio.value = Math.max(0, Math.min(1, ratio))
  isSnapping.value = true
  if (snapTimer !== undefined) window.clearTimeout(snapTimer)
  snapTimer = window.setTimeout(() => {
    isSnapping.value = false
    snapTimer = undefined
  }, 350)
}

function ratioFromEvent(event: PointerEvent): number {
  const rect = trackRef.value?.getBoundingClientRect()
  if (!rect || rect.width <= 0) return displayRatio.value
  return Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
}

function startDrag(event: PointerEvent) {
  if (props.disabled) return
  event.preventDefault()
  isDragging.value = true
  isSnapping.value = false
  displayRatio.value = ratioFromEvent(event)
  window.addEventListener('pointermove', moveDrag)
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)
}

function moveDrag(event: PointerEvent) {
  if (!isDragging.value) return
  displayRatio.value = ratioFromEvent(event)
}

function endDrag() {
  if (!isDragging.value) return
  isDragging.value = false
  window.removeEventListener('pointermove', moveDrag)
  window.removeEventListener('pointerup', endDrag)
  window.removeEventListener('pointercancel', endDrag)
  const step = Math.round(displayRatio.value * maxStep.value)
  emit('update:modelValue', step)
  animateTo(step / maxStep.value)
}

function snapTo(step: number) {
  if (props.disabled) return
  const next = Math.max(0, Math.min(maxStep.value, step))
  emit('update:modelValue', next)
  animateTo(next / maxStep.value)
}

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', moveDrag)
  window.removeEventListener('pointerup', endDrag)
  window.removeEventListener('pointercancel', endDrag)
  if (snapTimer !== undefined) window.clearTimeout(snapTimer)
})
</script>

<template>
  <div class="py-4" :data-testid="testId" :style="{ '--slider-color': props.color }">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ label }}</p>
        <p v-if="description" class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ description }}</p>
      </div>
      <span class="rounded-full px-3 py-1 text-xs font-semibold" :style="{ color: props.color, backgroundColor: `${props.color}18` }">
        {{ options[modelValue] }}
      </span>
    </div>

    <div class="mt-4 px-1">
      <div
        ref="trackRef"
        role="slider"
        :aria-label="label"
        :aria-valuemin="0"
        :aria-valuemax="maxStep"
        :aria-valuenow="modelValue"
        :aria-valuetext="options[modelValue]"
        :aria-disabled="disabled"
        :tabindex="disabled ? -1 : 0"
        class="relative h-3 w-full select-none rounded-full bg-zinc-200/90 dark:bg-white/12"
        :class="disabled ? 'cursor-default opacity-55' : 'cursor-pointer touch-none'"
        @pointerdown="startDrag"
        @keydown.left.prevent="snapTo(modelValue - 1)"
        @keydown.right.prevent="snapTo(modelValue + 1)"
      >
        <div
          class="absolute inset-y-0 left-0 rounded-full"
          :class="isSnapping ? 'transition-[width] duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)]' : ''"
          :style="{ width: `${displayRatio * 100}%`, backgroundColor: props.color }"
        ></div>

        <div class="pointer-events-none absolute inset-0 flex items-center justify-between px-1.5">
          <span
            v-for="(option, index) in options"
            :key="option"
            class="h-1.5 w-1.5 rounded-full transition-colors duration-200"
            :class="index <= previewStep ? 'bg-white' : 'bg-zinc-400/60 dark:bg-zinc-500/70'"
          ></span>
        </div>

        <div
          class="pointer-events-none absolute top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-full border-[3.5px] bg-white"
          :class="[
            isDragging ? 'scale-125' : '',
            isSnapping ? 'transition-[left,transform] duration-[350ms] ease-[cubic-bezier(0.34,1.56,0.64,1)]' : ''
          ]"
          :style="{ left: `${displayRatio * 100}%`, borderColor: props.color, boxShadow: `0 4px 14px ${props.color}55` }"
        >
          <img v-if="avatarUrl" :src="avatarUrl" alt="" class="h-full w-full object-cover" />
          <span v-else class="h-2 w-2 rounded-full" :style="{ backgroundColor: props.color }"></span>
        </div>
      </div>

      <div class="mt-3 flex justify-between">
        <button
          v-for="(option, index) in options"
          :key="option"
          type="button"
          :disabled="disabled"
          class="text-xs font-medium transition-colors disabled:cursor-default"
          :class="index === modelValue ? '' : 'text-zinc-400 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300'"
          :style="index === modelValue ? { color: props.color } : undefined"
          @click="snapTo(index)"
        >
          {{ option }}
        </button>
      </div>
    </div>
  </div>
</template>
