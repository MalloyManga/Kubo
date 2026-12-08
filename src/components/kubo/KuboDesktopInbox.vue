<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, Inbox } from 'lucide-vue-next'
import type { AgentNotification } from '../../core/agent-types'

const props = defineProps<{
  notifications: AgentNotification[]
  unreadCount: number
}>()

const emit = defineEmits<{
  'mark-read': [id: string]
  'mark-all-read': []
}>()

const open = ref(false)
const containerRef = ref<HTMLElement | null>(null)

const sortedNotifications = computed(() => (
  [...props.notifications].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
))

function formatTime(iso: string): string {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  return new Date(t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function handleDocumentClick(event: MouseEvent) {
  if (!open.value) return
  const target = event.target as Node | null
  if (containerRef.value && target && !containerRef.value.contains(target)) {
    open.value = false
  }
}

function handleEscape(event: KeyboardEvent) {
  if (open.value && event.key === 'Escape') {
    open.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  window.addEventListener('keydown', handleEscape)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  window.removeEventListener('keydown', handleEscape)
})
const { t } = useI18n()
</script>

<template>
  <div ref="containerRef" class="relative">
    <button
      type="button"
      data-testid="desktop-inbox-trigger"
      :aria-label="t('inbox.open')"
      :aria-expanded="open"
      class="kubo-glass relative flex h-[42px] w-[42px] items-center justify-center rounded-full text-zinc-700 transition hover:scale-[1.04] hover:text-zinc-950 active:scale-95 dark:text-zinc-200 dark:hover:text-white"
      @click="open = !open"
    >
      <Inbox class="h-4.5 w-4.5" />
      <span
        v-if="unreadCount > 0"
        class="absolute -top-0.5 -right-0.5 flex min-w-4 h-4 items-center justify-center rounded-full bg-kubo-accent-solid px-1 text-[10px] font-bold text-white tabular-nums"
      >
        {{ unreadCount > 9 ? '9+' : unreadCount }}
      </span>
    </button>

    <Transition
      enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 -translate-y-2 scale-95"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-140 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 -translate-y-1 scale-95"
    >
      <div
        v-if="open"
        data-testid="desktop-inbox-popover"
        class="kubo-glass absolute top-full left-0 z-40 mt-2.5 w-80 overflow-hidden rounded-3xl p-4 text-zinc-900 dark:text-zinc-100"
      >
        <div class="flex items-center justify-between pb-3 border-b border-zinc-900/6 dark:border-white/10">
          <div>
            <h3 class="text-sm font-semibold text-zinc-900 dark:text-white">Inbox</h3>
            <p class="text-[11px] text-zinc-500 dark:text-zinc-400">{{ t('inbox.desktopSubtitle') }}</p>
          </div>
          <button
            v-if="unreadCount > 0"
            type="button"
            class="text-xs font-medium text-kubo-accent-ink hover:underline"
            @click="emit('mark-all-read')"
          >
            {{ t('inbox.markAllRead') }}
          </button>
        </div>

        <div v-if="sortedNotifications.length === 0" class="py-10 text-center">
          <Inbox class="mx-auto h-6 w-6 text-zinc-300 dark:text-zinc-600" />
          <p class="mt-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">{{ t('inbox.desktopEmpty') }}</p>
          <p class="mt-0.5 text-[11px] text-zinc-400">{{ t('inbox.desktopEmptyHint') }}</p>
        </div>

        <div v-else class="max-h-72 overflow-y-auto divide-y divide-zinc-900/6 dark:divide-white/8">
          <article
            v-for="note in sortedNotifications"
            :key="note.id"
            class="cursor-pointer py-3 transition-opacity"
            :class="note.read ? 'opacity-60' : ''"
            @click="emit('mark-read', note.id)"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span v-if="!note.read" class="h-1.5 w-1.5 shrink-0 rounded-full bg-kubo-accent"></span>
                <h4 class="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{{ note.title }}</h4>
              </div>
              <time class="shrink-0 font-mono-tabular text-[10px] text-zinc-400">
                {{ formatTime(note.createdAt) }}
              </time>
            </div>
            <p class="mt-1 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">{{ note.body }}</p>
            <div v-if="note.read" class="mt-1 inline-flex items-center gap-1 text-[10px] text-zinc-400">
              <Check class="h-3 w-3" /> {{ t('inbox.read') }}
            </div>
          </article>
        </div>
      </div>
    </Transition>
  </div>
</template>
