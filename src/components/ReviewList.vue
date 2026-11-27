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
      截取或选择一段内容，开始分析。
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
            {{ item.mastered ? '重新学习' : '标为已掌握' }}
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
  gap: 10px;
}

.empty {
  margin: 2px 0 0;
  padding: 24px 16px;
  border: 1px dashed var(--line-strong);
  border-radius: 9px;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

.item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 3px 16px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--surface-raised);
  transition: opacity 0.15s ease, background 0.15s ease;
}

.item.is-mastered {
  opacity: 0.48;
  border-style: dashed;
  background: transparent;
}

.head {
  display: flex;
  grid-column: 1;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 3px 8px;
}

.surface {
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.reading {
  color: var(--accent);
  font-size: 11px;
}

.badge {
  margin-left: auto;
  color: var(--muted);
  font-size: 10px;
  white-space: nowrap;
}

.meaning {
  grid-column: 1;
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.source {
  grid-column: 1;
  min-width: 0;
  min-height: 44px;
  padding: 5px 0;
  overflow: hidden;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  font-size: 11px;
  line-height: 1.45;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.source:hover {
  color: #a8c6ff;
  text-decoration: underline;
}

.actions {
  display: flex;
  grid-column: 2;
  grid-row: 1 / 4;
  align-items: center;
  gap: 6px;
}

.actions button {
  min-height: 44px;
  padding: 0 11px;
  border: 1px solid var(--line-strong);
  border-radius: 7px;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}

.actions button:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.actions .danger {
  border-color: rgb(255 148 148 / 28%);
  color: var(--danger);
}

.actions .danger:hover {
  border-color: rgb(255 148 148 / 50%);
  background: rgb(255 148 148 / 8%);
}

@media (max-width: 680px) {
  .item {
    grid-template-columns: 1fr;
  }

  .head,
  .meaning,
  .source {
    grid-column: 1;
  }

  .actions {
    grid-column: 1;
    grid-row: auto;
    margin-top: 4px;
  }

  .actions button {
    flex: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .item,
  .source,
  .actions button {
    transition: none;
  }
}
</style>
