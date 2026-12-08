<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Calendar,
  Clock,
  FileText,
  Frame,
  Github,
  Image as ImageIcon,
  Link2,
  ListChecks,
  PenTool
} from 'lucide-vue-next'
import { createCanvasCard, type CanvasCardType } from '../../core/kubo-canvas'
import {
  CARD_SIZE_PRESETS,
  GITHUB_WIDGET_VARIANTS
} from '../../core/kubo-card-presets'
import type { CardSizePresetId, GitHubWidgetVariant } from '../../core/kubo-canvas-types'
import KuboWidgetPreview from './KuboWidgetPreview.vue'

const { t } = useI18n()
const props = withDefaults(defineProps<{
  open?: boolean
  showWorkspace?: boolean
  workspaceActive?: boolean
  isTablet?: boolean
}>(), {
  open: false,
  showWorkspace: false,
  workspaceActive: false,
  isTablet: false
})
const emit = defineEmits<{
  close: []
  select: [payload: { type: CanvasCardType; overrides?: Record<string, unknown> }]
  'toggle-workspace': []
}>()

const selectedType = ref<CanvasCardType>('schedule')
const searchQuery = ref('')

const allTypes = computed(() => [
  { type: 'schedule' as const, label: t('canvas.scheduleCard'), icon: Calendar },
  { type: 'clock-course' as const, label: t('card.currentCourse'), icon: Clock },
  { type: 'todo' as const, label: t('canvas.todoCard'), icon: ListChecks },
  { type: 'note' as const, label: t('canvas.noteCard'), icon: FileText },
  { type: 'link' as const, label: t('canvas.addLink'), icon: Link2 },
  { type: 'image' as const, label: t('canvas.addImage'), icon: ImageIcon },
  { type: 'github' as const, label: 'GitHub', icon: Github },
  ...(props.isTablet
    ? [{ type: 'handwriting' as const, label: t('canvas.handwritingCard'), icon: PenTool }]
    : [])
])

const types = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  return query ? allTypes.value.filter((item) => item.label.toLowerCase().includes(query) || item.type.includes(query)) : allTypes.value
})

const selectedLabel = computed(() => allTypes.value.find((item) => item.type === selectedType.value)?.label ?? '')

watch(types, (items) => {
  if (searchQuery.value.trim() && items.length === 1) selectedType.value = items[0].type
})

function sampleCard(type: CanvasCardType, presetId?: CardSizePresetId, variant?: GitHubWidgetVariant) {
  const overrides: Record<string, unknown> = {
    id: `preview-${type}-${presetId ?? variant ?? 'default'}`,
    x: 0,
    y: 0
  }
  if (presetId) overrides.sizePreset = presetId
  if (type === 'note') {
    overrides.title = t('card.note')
    overrides.noteText = t('picker.sampleNoteText')
  }
  if (type === 'link') {
    overrides.title = t('picker.sampleLinkTitle')
    overrides.linkUrl = 'https://example.com'
  }
  if (type === 'image') overrides.title = t('picker.sampleImageTitle')
  if (type === 'handwriting') {
    overrides.title = t('cardDefault.handwriting')
    overrides.handwritingData = {
      version: 1,
      width: 1200,
      height: 840,
      strokes: [],
      imageLayers: [],
      excerpts: []
    }
  }
  if (type === 'github') {
    overrides.title = 'GitHub'
    overrides.githubVariant = variant
    overrides.githubUsername = 'MalloyManga'
    overrides.githubConnected = true
    overrides.githubContributionCount = 128
    overrides.githubContributionDays = Array.from({ length: 364 }, (_, index) => ({
      date: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
      count: (index * 7 + 3) % 17
    }))
    overrides.githubPullRequestCount = 3
    overrides.githubPullRequests = [
      { id: 'preview-1', title: 'Improve widget layout', url: 'https://github.com/MalloyManga/Kubo/pull/1', repository: 'MalloyManga/Kubo', state: 'open', updatedAt: '2026-11-29T00:00:00Z' },
      { id: 'preview-2', title: 'Fix mobile gestures', url: 'https://github.com/MalloyManga/Kubo/pull/2', repository: 'MalloyManga/Kubo', state: 'merged', updatedAt: '2026-11-28T00:00:00Z' }
    ]
  }
  overrides.title ??= t(`cardDefault.${
    type === 'clock-course' ? 'clockCourse' : type
  }`)
  return createCanvasCard(type, overrides)
}

const previews = computed(() => {
  if (selectedType.value === 'github') {
    return Object.entries(GITHUB_WIDGET_VARIANTS).map(([variant, size]) => ({
      key: variant,
      label: t({
        'contributions-small': 'picker.contributionsSmall',
        'contributions-large': 'picker.contributionsLarge',
        'pr-count': 'picker.prCount',
        'pr-list-medium': 'picker.prListMedium',
        'pr-list-large': 'picker.prListLarge'
      }[variant] ?? 'picker.prListLarge'),
      card: sampleCard('github', undefined, variant as GitHubWidgetVariant),
      size
    }))
  }
  return CARD_SIZE_PRESETS.map((preset) => ({
    key: preset.id,
    label: t(preset.labelKey),
    card: sampleCard(selectedType.value, preset.id),
    size: preset
  }))
})

function choose(type: CanvasCardType, overrides?: Record<string, unknown>) {
  emit('select', { type, overrides })
}
</script>

<template>
  <Teleport to="body">
    <div
      data-testid="widget-picker-overlay"
      :aria-hidden="!open"
      :inert="!open"
      class="fixed inset-0 z-[80] flex items-end justify-center"
      :class="open ? 'pointer-events-auto' : 'pointer-events-none'"
    >
      <div
        class="widget-picker-backdrop absolute inset-0 bg-zinc-950/20 transition-opacity duration-300 ease-out"
        :class="open ? 'opacity-100' : 'opacity-0'"
        :style="{
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)'
        }"
        @click="emit('close')"
      ></div>
      <section
        class="kubo-glass relative z-10 mx-auto flex h-[76dvh] min-h-[480px] max-h-[820px] w-[82vw] max-w-[1600px] flex-col overflow-hidden rounded-t-[32px] border-x border-t border-white/70 shadow-[0_-20px_70px_rgba(24,24,27,0.18)] transition-[translate,opacity] duration-300 ease-out dark:border-white/10 dark:shadow-[0_-24px_80px_rgba(0,0,0,0.5)]"
        :class="open ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'"
      >
      <header class="flex shrink-0 items-center justify-center px-4 pt-3 pb-2">
        <div class="h-1 w-10 rounded-full bg-zinc-300 dark:bg-white/20"></div>
      </header>

      <div class="flex min-h-0 flex-1">
        <nav class="flex w-[124px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-zinc-900/8 px-2 py-2 sm:w-[168px] dark:border-white/10" :aria-label="t('picker.cardTypes')">
          <div class="relative mb-1">
            <input
              v-model="searchQuery"
              type="search"
              data-testid="widget-search"
              :aria-label="t('picker.searchTypes')"
              :placeholder="t('picker.search')"
              class="h-9 w-full rounded-xl bg-white/70 pr-2 pl-7 text-xs text-zinc-900 outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-kubo-accent/30 dark:bg-white/8 dark:text-zinc-100"
            />
            <svg class="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="7"></circle>
              <path d="m20 20-3.5-3.5"></path>
            </svg>
          </div>
          <button
            v-for="item in types"
            :key="item.type"
            type="button"
            :data-testid="`widget-type-${item.type}`"
            class="flex min-h-10 items-center gap-2 rounded-2xl px-2.5 text-left text-xs font-medium transition"
            :class="selectedType === item.type ? 'bg-kubo-accent/12 text-kubo-accent-ink' : 'text-zinc-600 hover:bg-white/60 dark:text-zinc-300 dark:hover:bg-white/8'"
            @click="selectedType = item.type"
          >
            <component :is="item.icon" class="h-4 w-4 shrink-0" />
            <span class="truncate">{{ item.label }}</span>
          </button>
          <template v-if="showWorkspace">
            <div class="my-1 border-t border-zinc-900/8 dark:border-white/10"></div>
            <button
              type="button"
              data-testid="toggle-kubo-workspace"
              :aria-pressed="workspaceActive"
              class="flex min-h-10 items-center gap-2 rounded-2xl px-2.5 text-left text-xs font-semibold transition"
              :class="workspaceActive ? 'bg-kubo-accent text-white' : 'text-zinc-600 hover:bg-white/60 dark:text-zinc-300 dark:hover:bg-white/8'"
              @click="emit('toggle-workspace')"
            >
              <Frame class="h-4 w-4 shrink-0" />
              <span class="truncate">Kubor Workspace</span>
            </button>
          </template>
        </nav>

        <div class="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-3">
          <p class="mb-3 text-xs font-semibold text-zinc-500 dark:text-zinc-400">{{ selectedLabel }}</p>
          <div class="grid grid-cols-1 items-start gap-5 pb-3 sm:grid-cols-2">
            <div
              v-for="preview in previews"
              :key="preview.key"
              role="button"
              tabindex="0"
              :data-testid="`widget-preset-${preview.key}`"
              class="group flex w-full max-w-[420px] flex-col items-center gap-2 rounded-2xl p-1.5 transition hover:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kubo-accent dark:hover:bg-white/8"
              @click="choose(selectedType, selectedType === 'github' ? { githubVariant: preview.key } : { sizePreset: preview.key })"
              @keydown.enter.prevent="choose(selectedType, selectedType === 'github' ? { githubVariant: preview.key } : { sizePreset: preview.key })"
              @keydown.space.prevent="choose(selectedType, selectedType === 'github' ? { githubVariant: preview.key } : { sizePreset: preview.key })"
            >
              <KuboWidgetPreview :card="preview.card" />
              <span class="text-center text-[11px] font-medium text-zinc-500 group-hover:text-zinc-900 dark:text-zinc-400 dark:group-hover:text-white">{{ preview.label }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
  </Teleport>
</template>
