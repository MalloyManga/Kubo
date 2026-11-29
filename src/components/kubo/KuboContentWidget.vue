<script setup lang="ts">
import { computed } from 'vue'
import { ExternalLink } from 'lucide-vue-next'
import type { CanvasCard, CardSizePresetId } from '../../core/kubo-canvas'

const props = defineProps<{ card: CanvasCard; presetId: CardSizePresetId; isEditing: boolean }>()

const isCompactRow = computed(() => props.presetId === 'xs' || props.presetId === 'strip')
const isTallOrLarge = computed(() => props.presetId === 'tall' || props.presetId === 'lg')
const displayText = computed(() => (
  props.card.type === 'note' ? props.card.noteText ?? '' : props.card.summary ?? ''
))

interface TextSegment {
  text: string
  isLink: boolean
}

function splitHttpsLinks(value: string): TextSegment[] {
  const segments: TextSegment[] = []
  const matcher = /https:\/\/[^\s<>"']+/gi
  let cursor = 0
  for (const match of value.matchAll(matcher)) {
    const index = match.index ?? 0
    const text = match[0]
    try {
      if (new URL(text).protocol !== 'https:') continue
    } catch {
      continue
    }
    if (index > cursor) segments.push({ text: value.slice(cursor, index), isLink: false })
    segments.push({ text, isLink: true })
    cursor = index + text.length
  }
  if (cursor < value.length) segments.push({ text: value.slice(cursor), isLink: false })
  return segments.length > 0 ? segments : [{ text: value, isLink: false }]
}

const displaySegments = computed(() => splitHttpsLinks(displayText.value))
const compactSegments = computed(() => splitHttpsLinks(displayText.value || props.card.linkUrl || ''))
</script>

<template>
  <template v-if="isCompactRow">
    <div class="flex items-center gap-2">
      <img
        v-if="card.type === 'image' && card.imageDataUrl"
        :src="card.imageDataUrl"
        :alt="card.title"
        class="h-9 w-9 shrink-0 rounded-lg object-cover"
      />
      <p class="min-w-0 flex-1 truncate text-xs text-zinc-600 dark:text-zinc-300">
        <template v-for="(segment, index) in compactSegments" :key="index">
          <span v-if="segment.isLink" class="font-medium text-[#02A3FE]">{{ segment.text }}</span>
          <template v-else>{{ segment.text }}</template>
        </template>
      </p>
    </div>
  </template>

  <template v-else-if="presetId === 'sm'">
    <div class="min-h-0 flex-1 space-y-2 overflow-hidden">
      <img
        v-if="card.type === 'image' && card.imageDataUrl"
        :src="card.imageDataUrl"
        :alt="card.title"
        class="h-20 w-full rounded-xl object-cover"
      />
      <div v-else-if="card.type === 'link' && card.linkUrl" class="flex items-center gap-1.5 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]">
        <ExternalLink class="h-3 w-3 shrink-0 text-[#02A3FE]" />
        <span class="truncate text-xs font-medium text-[#02A3FE]">{{ card.linkUrl }}</span>
      </div>
      <p class="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
        <template v-for="(segment, index) in displaySegments" :key="index">
          <span v-if="segment.isLink" class="font-medium text-[#02A3FE]">{{ segment.text }}</span>
          <template v-else>{{ segment.text }}</template>
        </template>
      </p>
    </div>
  </template>

  <template v-else>
    <div class="min-h-0 flex-1 space-y-2 overflow-hidden">
      <div v-if="card.type === 'image' && card.imageDataUrl" class="overflow-hidden rounded-xl bg-zinc-50 dark:bg-[#27282e]">
        <img
          :src="card.imageDataUrl"
          :alt="card.title"
          class="w-full object-cover"
          :class="isTallOrLarge ? 'h-32' : 'h-24'"
        />
      </div>

      <div v-if="card.type === 'link' && card.linkUrl" class="flex items-center gap-1.5 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]">
        <ExternalLink class="h-3 w-3 shrink-0 text-[#02A3FE]" />
        <span class="truncate text-xs font-medium text-[#02A3FE]">{{ card.linkUrl }}</span>
      </div>

      <p class="whitespace-pre-line text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
        <template v-for="(segment, index) in displaySegments" :key="index">
          <span v-if="segment.isLink" class="font-medium text-[#02A3FE]">{{ segment.text }}</span>
          <template v-else>{{ segment.text }}</template>
        </template>
      </p>
    </div>
  </template>
</template>
