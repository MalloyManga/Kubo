<script setup lang="ts">
import { computed } from 'vue'
import { Github, RefreshCw } from 'lucide-vue-next'
import type { CanvasCard, GitHubContributionDay } from '../../core/kubo-canvas-types'

const props = defineProps<{ card: CanvasCard }>()
const emit = defineEmits<{ connect: []; refresh: [] }>()

const variant = computed(() => props.card.githubVariant ?? 'contributions-small')
const days = computed(() => props.card.githubContributionDays ?? [])
const calendarDays = computed(() => {
  const first = days.value[0]
  if (!first) return [] as Array<GitHubContributionDay | null>
  const firstDate = new Date(`${first.date}T00:00:00Z`)
  const leadingEmptyDays = Number.isNaN(firstDate.getTime()) ? 0 : firstDate.getUTCDay()
  const cells: Array<GitHubContributionDay | null> = [
    ...Array.from({ length: leadingEmptyDays }, () => null),
    ...days.value
  ]
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
})
const pullRequests = computed(() => props.card.githubPullRequests ?? [])
const connected = computed(() => Boolean(props.card.githubConnected))
const heatmapCellSize = computed(() => variant.value === 'contributions-large' ? 9 : 7)
const heatmapGap = computed(() => variant.value === 'contributions-large' ? 2 : 1)
const heatmapWeekCount = computed(() => variant.value === 'contributions-large' ? 34 : 24)
const visibleCalendarDays = computed(() => calendarDays.value.slice(-heatmapWeekCount.value * 7))

function level(count: number) {
  if (count <= 0) return 0
  if (count < 4) return 1
  if (count < 8) return 2
  if (count < 13) return 3
  return 4
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col text-zinc-900 dark:text-zinc-100">
    <template v-if="!connected">
      <div class="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <Github class="h-8 w-8 text-zinc-800 dark:text-white" />
        <div>
          <p class="text-sm font-semibold">@{{ card.githubUsername || 'MalloyManga' }}</p>
          <p class="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">Connect GitHub to display live contributions and pull requests.</p>
        </div>
        <button
          type="button"
          class="rounded-full bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          @click="emit('connect')"
        >
          Connect GitHub
        </button>
      </div>
    </template>

    <template v-else>
      <div class="flex items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <Github class="h-4 w-4 shrink-0" />
          <span class="truncate text-xs font-semibold">@{{ card.githubUsername }}</span>
        </div>
        <button
          type="button"
          aria-label="Refresh GitHub"
          class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-white/10 dark:hover:text-white"
          @click="emit('refresh')"
        >
          <RefreshCw class="h-3.5 w-3.5" />
        </button>
      </div>

      <template v-if="variant === 'pr-count'">
        <div class="flex flex-1 flex-col justify-center">
          <p class="font-mono-tabular text-5xl font-bold tracking-tight">{{ card.githubPullRequestCount ?? 0 }}</p>
          <p class="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">Pull Requests</p>
        </div>
      </template>

      <template v-else-if="variant === 'pr-list-medium' || variant === 'pr-list-large'">
        <div class="mt-3 min-h-0 flex-1 space-y-2 overflow-hidden">
          <div
            v-for="pullRequest in pullRequests.slice(0, variant === 'pr-list-large' ? 4 : 2)"
            :key="pullRequest.id"
            class="rounded-xl bg-zinc-50 p-2.5 dark:bg-white/5"
          >
            <div class="flex items-center gap-2">
              <span
                class="h-2 w-2 shrink-0 rounded-full"
                :class="pullRequest.state === 'merged' ? 'bg-purple-500' : pullRequest.state === 'open' ? 'bg-emerald-500' : 'bg-red-500'"
              ></span>
              <a
                :href="pullRequest.url"
                target="_blank"
                rel="noreferrer"
                class="line-clamp-2 text-xs font-semibold text-zinc-800 hover:underline dark:text-zinc-100"
              >{{ pullRequest.title }}</a>
            </div>
            <p class="mt-1 truncate text-[10px] text-zinc-400">{{ pullRequest.repository }}</p>
          </div>
          <p v-if="pullRequests.length === 0" class="pt-8 text-center text-xs text-zinc-400">No pull requests</p>
        </div>
      </template>

      <template v-else>
        <div class="mt-3 flex min-h-0 flex-1 flex-col">
          <p class="text-xs text-zinc-500 dark:text-zinc-400">
            <span class="font-semibold text-zinc-900 dark:text-white">{{ card.githubContributionCount ?? 0 }}</span> contributions
          </p>
          <div class="mt-3 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-zinc-50 p-2 dark:bg-kubo-inset">
            <div
              class="grid w-max grid-flow-col"
              :style="{
                gridTemplateRows: `repeat(7, ${heatmapCellSize}px)`,
                gridAutoColumns: `${heatmapCellSize}px`,
                gap: `${heatmapGap}px`
              }"
            >
              <template v-for="(day, index) in visibleCalendarDays" :key="day?.date ?? `empty-${index}`">
                <span
                  v-if="day"
                  class="rounded-[1px]"
                  :class="[
                    level(day.count) === 0 ? 'bg-[#ebedf0] dark:bg-[#161b22]' : '',
                    level(day.count) === 1 ? 'bg-[#9be9a8] dark:bg-[#0e4429]' : '',
                    level(day.count) === 2 ? 'bg-[#40c463] dark:bg-[#006d32]' : '',
                    level(day.count) === 3 ? 'bg-[#30a14e] dark:bg-[#26a641]' : '',
                    level(day.count) === 4 ? 'bg-[#216e39] dark:bg-[#39d353]' : ''
                  ]"
                  :title="`${day.date}: ${day.count}`"
                ></span>
                <span v-else></span>
              </template>
            </div>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>
