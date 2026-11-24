<script setup lang="ts">
import type { ReviewItem } from '../core/types'

defineProps<{ items: ReviewItem[] }>()

const emit = defineEmits<{
  (e: 'mastery-change', payload: { id: string; mastered: boolean }): void
  (e: 'remove', id: string): void
  (e: 'open-source', item: ReviewItem): void
}>()

function toggleMastered(item: ReviewItem): void {
  emit('mastery-change', { id: item.id, mastered: !item.mastered })
}

function removeItem(item: ReviewItem): void {
  emit('remove', item.id)
}

function openSource(item: ReviewItem): void {
  emit('open-source', item)
}
</script>

<template>
  <section class="review-list">
    <p v-if="items.length === 0" class="empty">
      还没有复习内容，去框选一段日文吧。
    </p>

    <ul v-else class="list">
      <li
        v-for="item in items"
        :key="item.id"
        class="item"
        :class="{ 'is-mastered': item.mastered }"
      >
        <div class="head">
          <span class="surface">{{ item.surface }}</span>
          <span v-if="item.reading" class="reading">{{ item.reading }}</span>
          <span class="badge">{{ item.mastered ? '已掌握' : '仍需学习' }}</span>
        </div>

        <p class="meaning">{{ item.meaning }}</p>

        <button
          type="button"
          class="source"
          :aria-label="`查看来源句子：${item.originalText}`"
          @click="openSource(item)"
        >
          {{ item.originalText }}
        </button>

        <div class="actions">
          <button type="button" @click="toggleMastered(item)">
            {{ item.mastered ? '仍需学习' : '已掌握' }}
          </button>
          <button
            type="button"
            class="danger"
            :aria-label="`删除 ${item.surface}`"
            @click="removeItem(item)"
          >
            删除
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.review-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.empty {
  margin: 0;
  padding: 24px 0;
  color: #6b7280;
  text-align: center;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  padding: 12px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #ffffff;
  transition: opacity 0.15s ease;
}

.item.is-mastered {
  opacity: 0.55;
  background: #f9fafb;
}

.head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.surface {
  font-size: 1.05rem;
  font-weight: 600;
  color: #111827;
}

.reading {
  font-size: 0.85rem;
  color: #6b7280;
}

.badge {
  margin-left: auto;
  font-size: 0.75rem;
  color: #6b7280;
}

.meaning {
  margin: 6px 0;
  color: #1f2937;
}

.source {
  padding: 0;
  border: none;
  background: none;
  color: #2563eb;
  font: inherit;
  text-align: left;
  text-decoration: underline;
  cursor: pointer;
}

.source:hover {
  color: #1d4ed8;
}

.actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.actions button {
  padding: 4px 10px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background: #ffffff;
  color: #374151;
  font: inherit;
  cursor: pointer;
}

.actions button:hover {
  background: #f3f4f6;
}

.actions .danger {
  border-color: #fecaca;
  color: #b91c1c;
}

.actions .danger:hover {
  background: #fef2f2;
}
</style>
