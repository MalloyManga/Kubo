<script setup lang="ts">
import type { ReviewItem } from '../core/types'
import AppButton from './ui/AppButton.vue'

defineProps<{ items: ReviewItem[] }>()
const emit = defineEmits<{
  'mastery-change': [payload: { id: string; mastered: boolean }]
  remove: [id: string]
  'open-source': [item: ReviewItem]
}>()

function toggleMastered(item: ReviewItem): void {
  emit('mastery-change', { id: item.id, mastered: !item.mastered })
}
</script>

<template>
  <section class="flex flex-col gap-2.5">
    <p v-if="items.length === 0" class="mb-0 mt-2 rounded-[9px] border border-dashed border-line-strong px-4 py-6 text-center text-[13px] text-muted">截取或选择一段内容，开始分析。</p>
    <ul v-else class="m-0 flex list-none flex-col gap-2 p-0 pt-3.5">
      <li
        v-for="item in items"
        :key="item.id"
        class="grid grid-cols-1 gap-1 rounded-[9px] border border-line bg-raised px-3 py-2.5 transition-opacity min-[681px]:grid-cols-[minmax(0,1fr)_auto]"
        :class="item.mastered && 'border-dashed bg-transparent opacity-50'"
      >
        <div class="flex flex-wrap items-baseline gap-2 max-[680px]:col-span-1 min-[681px]:col-span-1">
          <span class="break-words text-sm font-bold text-content">{{ item.surface }}</span>
          <span v-if="item.reading" class="text-[11px] text-accent">{{ item.reading }}</span>
          <span class="ml-auto whitespace-nowrap text-[10px] text-muted">{{ item.mastered ? '已掌握' : '仍需学习' }}</span>
        </div>
        <p class="m-0 break-words text-xs leading-relaxed text-muted max-[680px]:col-span-1">{{ item.meaning }}</p>
        <button type="button" class="col-span-1 line-clamp-2 min-h-11 min-w-0 cursor-pointer break-words p-1.5 text-left text-[11px] leading-relaxed text-accent hover:underline" :aria-label="`查看来源句子：${item.originalText}`" @click="emit('open-source', item)">{{ item.originalText }}</button>
        <div class="col-span-1 mt-1 flex flex-wrap gap-1.5 min-[681px]:col-[2] min-[681px]:row-[1/4] min-[681px]:mt-0">
          <AppButton size="sm" class="max-[680px]:flex-1" @click="toggleMastered(item)">{{ item.mastered ? '重新学习' : '标为已掌握' }}</AppButton>
          <AppButton size="sm" variant="danger" class="max-[680px]:flex-1" :aria-label="`删除 ${item.surface}`" @click="emit('remove', item.id)">删除</AppButton>
        </div>
      </li>
    </ul>
  </section>
</template>
