<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { Check, Inbox } from 'lucide-vue-next'
import type { AgentNotification } from '../../core/agent-types'

const props = defineProps<{
  notifications: AgentNotification[]
}>()

const emit = defineEmits<{
  'mark-read': [id: string]
  'mark-all-read': []
}>()

const sortedNotifications = computed(() => (
  [...props.notifications].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
))

const hasUnread = computed(() => props.notifications.some((n) => !n.read))

function formatTime(iso: string): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  return new Date(t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
const { t } = useI18n()
</script>

<template>
  <section
    data-testid="mobile-inbox-page"
    :aria-label="t('inbox.label')"
    class="h-dvh w-full overflow-y-auto bg-kubo-bg px-5 pt-20 pb-28 text-zinc-900 dark:text-zinc-100"
  >
    <div class="mx-auto max-w-xl">
      <div class="flex items-end justify-between border-b border-zinc-900/8 pb-3 dark:border-white/10">
        <div>
          <h2 class="text-lg font-semibold tracking-tight text-zinc-900 dark:text-white">Inbox</h2>
          <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('inbox.mobileSubtitle') }}</p>
        </div>
        <button
          v-if="hasUnread"
          type="button"
          class="text-xs font-medium text-kubo-accent-ink hover:underline"
          @click="emit('mark-all-read')"
        >
          {{ t('inbox.markAllRead') }}
        </button>
      </div>

      <div v-if="sortedNotifications.length === 0" class="py-20 text-center">
        <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-kubo-surface text-zinc-400 shadow-xs dark:text-zinc-500">
          <Inbox class="h-5 w-5" />
        </div>
        <p class="mt-3 text-sm font-medium text-zinc-700 dark:text-zinc-200">{{ t('inbox.mobileEmpty') }}</p>
        <p class="mt-1 text-xs text-zinc-400">{{ t('inbox.mobileEmptyHint') }}</p>
      </div>

      <div v-else class="divide-y divide-zinc-900/6 dark:divide-white/8">
        <article
          v-for="note in sortedNotifications"
          :key="note.id"
          class="cursor-pointer py-4 transition-opacity"
          :class="note.read ? 'opacity-65' : ''"
          @click="emit('mark-read', note.id)"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2">
              <span v-if="!note.read" class="h-2 w-2 shrink-0 rounded-full bg-kubo-accent"></span>
              <h3 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{{ note.title }}</h3>
            </div>
            <time class="shrink-0 font-mono-tabular text-[11px] text-zinc-400">
              {{ formatTime(note.createdAt) }}
            </time>
          </div>
          <p class="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">{{ note.body }}</p>
          <div v-if="note.read" class="mt-1.5 inline-flex items-center gap-1 text-[11px] text-zinc-400">
            <Check class="h-3 w-3" /> {{ t('inbox.read') }}
          </div>
        </article>
      </div>
    </div>
  </section>
</template>
