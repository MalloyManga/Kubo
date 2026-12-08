<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronUp, Search, X } from 'lucide-vue-next'

const props = defineProps<{
  query: string
  matchCount: number
  activeMatchIndex: number
}>()

const emit = defineEmits<{
  'update:query': [value: string]
  'step-match': [delta: -1 | 1]
}>()

const { t } = useI18n()
const expanded = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const hasQuery = computed(() => props.query.trim().length > 0)
const hasMatches = computed(() => props.matchCount > 0)
const displayIndex = computed(() => (
  hasMatches.value ? Math.min(props.activeMatchIndex + 1, props.matchCount) : 0
))
const capsuleStateClass = computed(() => {
  if (hasQuery.value && !hasMatches.value) {
    return 'text-zinc-500 ring-1 ring-zinc-300/80 dark:text-zinc-400 dark:ring-white/15'
  }
  if (expanded.value || hasQuery.value) {
    return 'text-zinc-900 ring-2 ring-kubo-accent/45 dark:text-white'
  }
  return 'text-zinc-700 dark:text-zinc-200'
})
async function openSearch() {
  expanded.value = true
  await nextTick()
  inputRef.value?.focus()
}

function closeSearch() {
  expanded.value = false
  inputRef.value?.blur()
}

function clearSearch() {
  emit('update:query', '')
  void nextTick(() => inputRef.value?.focus())
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeSearch()
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    emit('step-match', event.shiftKey ? -1 : 1)
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    emit('step-match', 1)
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    emit('step-match', -1)
  }
}

function handleDocumentClick(event: MouseEvent) {
  if (expanded.value && rootRef.value && !event.composedPath().includes(rootRef.value)) {
    closeSearch()
  }
}

onMounted(() => document.addEventListener('click', handleDocumentClick))
onBeforeUnmount(() => document.removeEventListener('click', handleDocumentClick))
</script>

<template>
  <div ref="rootRef" role="search" data-testid="windows-search" class="w-[240px] max-w-[calc(100vw-2rem)] min-w-0">
    <div
      class="kubo-capsule-glass relative flex h-[42px] items-center overflow-hidden rounded-full transition-[width,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      :class="[expanded ? 'w-[240px]' : 'w-[42px]', capsuleStateClass]"
    >
      <button
        v-if="!expanded"
        type="button"
        data-testid="windows-search-trigger"
        :aria-label="t('nav.searchCanvas')"
        class="flex h-full w-full items-center justify-center rounded-full transition hover:scale-[1.04] active:scale-[0.97]"
        @click="openSearch"
      >
        <Search class="h-4.5 w-4.5" />
        <span
          v-if="hasQuery"
          class="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-kubo-accent"
          aria-hidden="true"
        />
      </button>

      <template v-else>
        <input
          ref="inputRef"
          :value="query"
          type="search"
          :aria-label="t('nav.searchCanvas')"
          :placeholder="t('nav.searchPlaceholder')"
          autocomplete="off"
          spellcheck="false"
          data-testid="windows-search-input"
          class="min-w-0 flex-1 bg-transparent pl-3 text-xs text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white"
          @input="emit('update:query', ($event.target as HTMLInputElement).value)"
          @keydown="handleKeydown"
        />
        <span
          v-if="hasMatches"
          class="shrink-0 px-0.5 text-center font-mono-tabular text-[10px] font-medium text-zinc-500 dark:text-zinc-400"
          data-testid="windows-search-count"
          aria-live="polite"
        >{{ displayIndex }}/{{ matchCount }}</span>
        <div
          v-if="hasMatches"
          class="mr-0.5 flex h-8 w-5 shrink-0 flex-col overflow-hidden rounded-full bg-white/55 dark:bg-white/10"
        >
          <button
            type="button"
            :aria-label="t('nav.previous')"
            :disabled="matchCount <= 1"
            data-testid="windows-search-previous"
            class="flex h-4 w-5 items-center justify-center text-zinc-500 transition hover:bg-white/80 hover:text-zinc-900 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
            @click="emit('step-match', -1)"
          >
            <ChevronUp class="h-3 w-3" />
          </button>
          <button
            type="button"
            :aria-label="t('nav.next')"
            :disabled="matchCount <= 1"
            data-testid="windows-search-next"
            class="flex h-4 w-5 items-center justify-center text-zinc-500 transition hover:bg-white/80 hover:text-zinc-900 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
            @click="emit('step-match', 1)"
          >
            <ChevronDown class="h-3 w-3" />
          </button>
        </div>
        <button
          type="button"
          :aria-label="hasQuery ? t('nav.clearSearch') : t('common.close')"
          :data-testid="hasQuery ? 'windows-search-clear' : 'windows-search-close'"
          class="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/75 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
          @click="hasQuery ? clearSearch() : closeSearch()"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </template>
    </div>
  </div>
</template>
