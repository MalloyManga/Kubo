<script setup lang="ts">
import type { ReviewItem } from '../core/types'
import ReviewList from './ReviewList.vue'

defineProps<{
  items: ReviewItem[]
  count: number
}>()

const emit = defineEmits<{
  'mastery-change': [payload: { id: string; mastered: boolean }]
  remove: [id: string]
  'open-source': [item: ReviewItem]
}>()
</script>

<template>
  <section class="mx-auto mt-[18px] w-full max-w-[1080px] rounded-[14px] border border-line bg-surface p-4 sm:p-[22px]">
    <div class="flex items-center justify-between gap-4">
      <div>
        <p class="mb-1.5 text-[11px] font-semibold tracking-[0.08em] text-muted">个人知识库</p>
        <h2 class="m-0 text-lg font-semibold tracking-[-0.01em]">收藏与复习</h2>
      </div>
      <span class="whitespace-nowrap rounded-md border border-line bg-raised px-2.5 py-1.5 text-[11px] text-muted">{{ count }} 项</span>
    </div>
    <ReviewList :items="items" @mastery-change="emit('mastery-change', $event)" @remove="emit('remove', $event)" @open-source="emit('open-source', $event)" />
  </section>
</template>
