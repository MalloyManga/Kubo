<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ExternalLink } from 'lucide-vue-next'
import type { CanvasCard, CardSizePresetId } from '../../core/kubo-canvas'
const props = defineProps<{ card: CanvasCard; presetId: CardSizePresetId; isEditing: boolean }>()
const emit = defineEmits<{
  'update-card': [card: CanvasCard]
  'follow-link': [payload: { url: string; title: string }]
}>()
const { t } = useI18n()
const isCompactRow = computed(() => props.presetId === 'xs' || props.presetId === 'strip')
const isTallOrLarge = computed(() => props.presetId === 'tall' || props.presetId === 'lg')
function updateNoteSummary(value: string) {
  emit('update-card', { ...props.card, material: { ...(props.card.material ?? { kind: 'note' }), summary: value }, updatedAt: new Date().toISOString() })
}
</script>

<template>
        <template v-if="isCompactRow">
          <div class="flex items-center justify-between gap-2">
            <p class="min-w-0 flex-1 truncate text-xs text-zinc-600 dark:text-zinc-300">
              {{ card.material?.summary || card.material?.url || t('card.emptyNote') }}
            </p>
          </div>
        </template>

        <template v-else-if="presetId === 'sm'">
          <div class="min-h-0 flex-1 space-y-2 overflow-hidden">
            <img
              v-if="card.material?.imageDataUrl"
              :src="card.material.imageDataUrl"
              :alt="card.title"
              class="h-20 w-full rounded-xl object-cover"
            />
            <div v-else-if="card.material?.url" class="flex items-center gap-1.5 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]">
              <ExternalLink class="h-3 w-3 shrink-0 text-[#02A3FE]" />
              <span class="truncate text-xs font-medium text-[#02A3FE]">{{ card.material.url }}</span>
            </div>
            <p class="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              {{ card.material?.summary || t('card.noteHint') }}
            </p>
          </div>
        </template>

        <template v-else>
          <div class="min-h-0 flex-1 space-y-2 overflow-hidden">
            <div v-if="card.material?.imageDataUrl && isTallOrLarge" class="overflow-hidden rounded-xl bg-zinc-50 dark:bg-[#27282e]">
              <img :src="card.material.imageDataUrl" :alt="card.title" class="h-32 w-full object-cover" />
            </div>

            <div v-if="card.material?.url" class="flex items-center gap-1.5 rounded-xl bg-[#f7f7f5] px-2.5 py-1.5 dark:bg-[#27282e]">
              <a
                :href="card.material.url"
                target="_blank"
                rel="noopener noreferrer"
                class="flex min-w-0 items-center gap-1.5 text-xs font-medium text-[#02A3FE] hover:underline"
              >
                <ExternalLink class="h-3 w-3 shrink-0" />
                <span class="truncate">{{ card.material.url }}</span>
              </a>
            </div>

            <textarea
              :value="card.material?.summary ?? ''"
              :rows="isTallOrLarge ? 5 : 3"
              :placeholder="t('card.notePlaceholder')"
              class="w-full resize-none rounded-xl bg-[#f7f7f5] p-2.5 text-xs leading-relaxed text-zinc-700 placeholder:text-zinc-400 focus:outline-none dark:bg-[#27282e] dark:text-zinc-200 dark:placeholder:text-zinc-500"
              @input="updateNoteSummary(($event.target as HTMLTextAreaElement).value)"
            ></textarea>
          </div>

          <div class="mt-2 flex items-center justify-end gap-2 text-[11px]">
            <button
              v-if="card.material?.kind === 'link' && card.material?.url"
              type="button"
              class="font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              @click="emit('follow-link', { url: card.material.url!, title: card.title })"
            >
              {{ card.material.monitoringActive ? t('card.following') : t('card.follow') }}
            </button>
          </div>
        </template>
</template>
