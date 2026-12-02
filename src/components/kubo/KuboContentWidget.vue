<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ExternalLink, PenTool } from 'lucide-vue-next'
import type { CanvasCard, CardSizePresetId } from '../../core/kubo-canvas'
import { getBookmarkPresentation } from '../../core/bookmark'
import { renderMarkdown } from '../../core/markdown'

const { t } = useI18n()
const props = defineProps<{ card: CanvasCard; presetId: CardSizePresetId; isEditing: boolean }>()

const isCompactRow = computed(() => props.presetId === 'xs' || props.presetId === 'strip')
const markdownHtml = computed(() => renderMarkdown(props.card.noteText ?? ''))
const bookmark = computed(() => getBookmarkPresentation(props.card.linkUrl))
const bookmarkPreview = computed(() => props.card.bookmarkPreview ?? null)
const handwritingThumbnail = computed(() => props.card.handwritingData?.thumbnailDataUrl ?? '')
const handwritingExcerptCount = computed(() => props.card.handwritingData?.excerpts.length ?? 0)
</script>

<template>
  <div
    v-if="card.type === 'image' && card.imageDataUrl"
    class="min-h-0 flex-1 overflow-hidden rounded-xl bg-zinc-50 dark:bg-[#27282e]"
  >
    <img
      :src="card.imageDataUrl"
      :alt="card.title"
      class="h-full w-full object-contain"
    />
  </div>

  <div
    v-else-if="card.type === 'handwriting'"
    data-testid="handwriting-card-body"
    class="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-zinc-900/6 bg-[#fafaf7] dark:border-white/8 dark:bg-[#222328]"
  >
    <img
      v-if="handwritingThumbnail"
      :src="handwritingThumbnail"
      :alt="card.title"
      data-testid="handwriting-card-thumbnail"
      class="h-full w-full object-contain"
    />
    <div
      v-else
      class="flex flex-col items-center justify-center gap-1.5 px-3 text-center text-zinc-400 dark:text-zinc-500"
    >
      <PenTool class="h-4 w-4" />
      <span class="text-[11px] font-medium">{{ t('handwriting.emptyCard') }}</span>
    </div>
    <span
      v-if="handwritingExcerptCount > 0"
      data-testid="handwriting-card-excerpt-badge"
      class="pointer-events-none absolute right-2 bottom-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-[#0284C7] shadow-sm backdrop-blur-sm dark:bg-zinc-900/85 dark:text-[#52bcff]"
    >
      {{ t('handwriting.excerptCount', { count: handwritingExcerptCount }) }}
    </span>
  </div>

  <div
    v-else-if="card.type === 'note'"
    class="markdown-body min-h-0 flex-1 overflow-hidden text-xs leading-relaxed text-zinc-700 dark:text-zinc-200"
    v-html="markdownHtml"
  ></div>

  <a
    v-else-if="card.type === 'link' && bookmark"
    :href="bookmark.url"
    target="_blank"
    rel="noreferrer"
    class="flex min-h-0 flex-1 flex-col justify-center gap-2 overflow-hidden rounded-xl transition hover:bg-[#f7f7f5] dark:hover:bg-[#27282e]"
    :class="isCompactRow ? 'flex-row items-center' : 'p-2'"
  >
    <img
      v-if="bookmarkPreview?.imageUrl"
      :src="bookmarkPreview.imageUrl"
      alt=""
      referrerpolicy="no-referrer"
      class="w-full rounded-lg object-cover"
      :class="isCompactRow ? 'h-12 w-16 shrink-0' : 'h-24 shrink-0'"
      @error="($event.target as HTMLImageElement).style.display = 'none'"
    />
    <div class="flex min-w-0 flex-1 items-center gap-2.5">
      <div class="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f7f7f5] text-[#02A3FE] dark:bg-[#27282e]">
        <ExternalLink class="h-4 w-4" />
        <img
          :src="bookmarkPreview?.faviconUrl || bookmark.faviconUrl"
          alt=""
          referrerpolicy="no-referrer"
          class="absolute inset-0 h-full w-full object-contain p-1.5"
          @error="($event.target as HTMLImageElement).style.display = 'none'"
        />
      </div>
      <div class="min-w-0 flex-1">
        <p class="truncate text-[11px] font-medium text-zinc-400">
          {{ bookmarkPreview?.siteName || bookmark.hostname }}
        </p>
        <p
          v-if="bookmarkPreview?.title && bookmarkPreview.title !== card.title"
          class="mt-0.5 line-clamp-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
        >
          {{ bookmarkPreview.title }}
        </p>
        <p
          v-if="!isCompactRow && (bookmarkPreview?.description || card.summary)"
          class="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400"
        >
          {{ bookmarkPreview?.description || card.summary }}
        </p>
      </div>
    </div>
  </a>

  <p v-else-if="card.type === 'link'" class="truncate text-xs text-zinc-500 dark:text-zinc-400">
    {{ card.linkUrl }}
  </p>
</template>

<style scoped>
.markdown-body :deep(p) {
  margin: 0 0 0.5em;
}
.markdown-body :deep(p:last-child) {
  margin-bottom: 0;
}
.markdown-body :deep(h1),
.markdown-body :deep(h2),
.markdown-body :deep(h3) {
  margin: 0.4em 0 0.25em;
  font-weight: 700;
  line-height: 1.3;
}
.markdown-body :deep(h1) {
  font-size: 1.15em;
}
.markdown-body :deep(h2) {
  font-size: 1.05em;
}
.markdown-body :deep(h3) {
  font-size: 1em;
}
.markdown-body :deep(ul),
.markdown-body :deep(ol) {
  margin: 0.25em 0 0.5em;
  padding-left: 1.25em;
}
.markdown-body :deep(ul) {
  list-style: disc;
}
.markdown-body :deep(ol) {
  list-style: decimal;
}
.markdown-body :deep(li) {
  margin: 0.15em 0;
}
.markdown-body :deep(a) {
  color: #02a3fe;
  text-decoration: underline;
}
.markdown-body :deep(code) {
  border-radius: 0.25rem;
  background: rgb(0 0 0 / 5%);
  padding: 0.1em 0.3em;
  font-size: 0.92em;
}
.markdown-body :deep(pre) {
  max-width: 100%;
  overflow-x: auto;
  border-radius: 0.5rem;
  background: rgb(0 0 0 / 5%);
  padding: 0.6rem;
}
.markdown-body :deep(blockquote) {
  margin: 0.4em 0;
  border-left: 2px solid rgb(2 163 254 / 45%);
  padding-left: 0.6rem;
  color: rgb(113 113 122);
}
</style>
