<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertTriangle, Check, ChevronDown, Clock3, LoaderCircle, ShieldQuestion, X } from 'lucide-vue-next'
import {
  completionSummaryKey,
  sanitizeDeveloperArgs,
  type ActivityGroup,
  type ActivityItem,
  type ActivityStatus
} from '../../core/activity'
import { t } from '../../core/i18n'

const props = defineProps<{ group: ActivityGroup }>()
const emit = defineEmits<{
  retry: [groupId: string]
  approve: [groupId: string]
  deny: [groupId: string]
}>()

const expanded = ref(false)
const developerExpanded = ref(false)
const contentId = computed(() => `activity-${props.group.id.replace(/[^a-zA-Z0-9_-]/g, '')}`)
const doneCount = computed(() => props.group.items.filter((item) => item.status === 'succeeded').length)
const totalCount = computed(() => props.group.items.length)
const summary = computed(() => {
  if (props.group.status === 'running') return t('activity.running')
  if (props.group.status === 'failed') return t('activity.failed')
  if (props.group.status === 'cancelled') return t('activity.cancelled')
  if (props.group.status === 'queued') return t('activity.queued')
  if (props.group.status === 'awaiting_approval') return t('activity.awaiting')
  return t(completionSummaryKey(props.group))
})
const StatusIcon = computed(() => {
  const status = props.group.status
  if (status === 'succeeded') return Check
  if (status === 'failed') return AlertTriangle
  if (status === 'awaiting_approval') return ShieldQuestion
  if (status === 'cancelled') return X
  if (status === 'queued') return Clock3
  return LoaderCircle
})
const statusLabel = computed(() => t(`activity.status.${props.group.status}`))
const primaryItem = computed<ActivityItem | null>(() => props.group.items[0] ?? null)
const developerArgs = computed(() => sanitizeDeveloperArgs(primaryItem.value?.args ?? {}))
const developerResult = computed(() => sanitizeDeveloperArgs(primaryItem.value?.result ?? {}))

function formatDuration(value?: number): string {
  if (value === undefined) return '—'
  if (value < 1000) return `${Math.round(value)} ms`
  return `${(value / 1000).toFixed(1)} s`
}
function formatValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}
function toggleExpanded() { expanded.value = !expanded.value }
function toggleDeveloper() { developerExpanded.value = !developerExpanded.value }
function statusText(status: ActivityStatus) { return t(`activity.status.${status}`) }
</script>

<template>
  <section class="activity-group w-full max-w-[92%]" data-testid="chat-activity-group" :data-status="group.status">
    <button
      type="button"
      class="flex w-full items-center gap-2 rounded-2xl border border-zinc-900/6 bg-white/80 px-3 py-2 text-left text-xs text-zinc-600 shadow-sm transition-colors hover:bg-white dark:border-white/10 dark:bg-[#27282e]/80 dark:text-zinc-300 dark:hover:bg-[#27282e]"
      :aria-expanded="expanded"
      :aria-controls="contentId"
      @click="toggleExpanded"
    >
      <component :is="StatusIcon" class="h-3.5 w-3.5 shrink-0" :class="group.status === 'failed' ? 'text-red-500' : group.status === 'succeeded' ? 'text-emerald-500' : 'text-[#02A3FE]'" />
      <span class="min-w-0 flex-1" aria-live="polite">{{ summary }}</span>
      <span v-if="group.status === 'running' || group.status === 'succeeded'" class="shrink-0 font-mono-tabular text-[10px] text-zinc-400">
        {{ t('activity.progress', { done: doneCount, total: totalCount }) }}
      </span>
      <ChevronDown class="h-3.5 w-3.5 shrink-0 transition-transform motion-reduce:transition-none" :class="expanded ? 'rotate-180' : ''" />
    </button>

    <div :id="contentId" v-show="expanded" :inert="!expanded" class="mt-2 space-y-2 rounded-2xl border border-zinc-900/6 bg-white/70 p-3 text-xs dark:border-white/10 dark:bg-[#23252b]/70">
      <div class="flex items-center justify-between gap-2">
        <p class="font-semibold text-zinc-800 dark:text-zinc-100">{{ t('activity.evidence') }}</p>
        <span class="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">{{ statusLabel }}</span>
      </div>

      <ul class="space-y-1.5">
        <li v-for="(item, index) in group.items" :key="item.id" class="rounded-xl bg-zinc-50 p-2.5 dark:bg-white/5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium text-zinc-700 dark:text-zinc-200">{{ item.tool }}</span>
            <span class="text-[10px] text-zinc-400">{{ statusText(item.status) }}</span>
          </div>
          <ul v-if="item.evidence.length" class="mt-1.5 space-y-1 text-zinc-500 dark:text-zinc-400">
            <li v-for="(evidence, evidenceIndex) in item.evidence" :key="`${evidence.key}-${evidenceIndex}`" class="flex items-start gap-1.5">
              <Check class="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
              <span>{{ t(evidence.key, evidence.params) }}</span>
            </li>
          </ul>
          <p v-if="item.status === 'failed' && group.error" class="mt-1.5 text-red-500">{{ group.error }}</p>
          <div v-if="item.approval" class="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
            <p class="font-semibold">{{ t('activity.awaiting') }}</p>
            <dl class="mt-1.5 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
              <dt class="text-amber-700/70 dark:text-amber-200/70">{{ t('activity.approval.action') }}</dt><dd>{{ item.approval.action }}</dd>
              <dt class="text-amber-700/70 dark:text-amber-200/70">{{ t('activity.approval.target') }}</dt><dd>{{ item.approval.target }}</dd>
              <dt class="text-amber-700/70 dark:text-amber-200/70">{{ t('activity.approval.consequence') }}</dt><dd>{{ item.approval.consequence }}</dd>
              <dt class="text-amber-700/70 dark:text-amber-200/70">{{ t('activity.approval.preview') }}</dt><dd>{{ item.approval.preview }}</dd>
            </dl>
            <div class="mt-2 flex gap-2">
              <button type="button" class="rounded-lg bg-emerald-600 px-3 py-1 font-medium text-white" @click="emit('approve', group.id)">{{ t('activity.approve') }}</button>
              <button type="button" class="rounded-lg bg-zinc-200 px-3 py-1 font-medium text-zinc-700 dark:bg-white/10 dark:text-zinc-200" @click="emit('deny', group.id)">{{ t('activity.deny') }}</button>
            </div>
          </div>
          <button v-if="item.status === 'failed'" type="button" data-testid="activity-retry" class="mt-2 rounded-lg bg-zinc-900 px-3 py-1 font-medium text-white dark:bg-[#02A3FE]" @click="emit('retry', group.id)">{{ t('activity.retry') }}</button>
          <span v-if="index < group.items.length - 1" class="sr-only">{{ index + 1 }}</span>
        </li>
      </ul>

      <button type="button" class="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-white" :aria-expanded="developerExpanded" :aria-controls="`${contentId}-developer`" @click="toggleDeveloper">
        {{ developerExpanded ? t('activity.hideDeveloper') : t('activity.developer') }}
        <ChevronDown class="h-3 w-3 transition-transform motion-reduce:transition-none" :class="developerExpanded ? 'rotate-180' : ''" />
      </button>
      <div :id="`${contentId}-developer`" v-show="developerExpanded" :inert="!developerExpanded" class="rounded-xl bg-zinc-950 p-3 font-mono text-[10px] leading-relaxed text-zinc-300 dark:bg-black/40">
        <dl class="grid grid-cols-[90px_1fr] gap-x-3 gap-y-1">
          <dt class="text-zinc-500">{{ t('activity.dev.tool') }}</dt><dd>{{ primaryItem?.tool }}</dd>
          <dt class="text-zinc-500">{{ t('activity.dev.duration') }}</dt><dd>{{ formatDuration(primaryItem?.durationMs) }}</dd>
          <dt class="text-zinc-500">{{ t('activity.dev.status') }}</dt><dd>{{ primaryItem ? statusText(primaryItem.status) : '—' }}</dd>
        </dl>
        <p class="mt-2 text-zinc-500">{{ t('activity.dev.arguments') }}</p>
        <dl class="mt-1 grid grid-cols-[90px_1fr] gap-x-3 gap-y-1">
          <template v-for="(value, key) in developerArgs" :key="key"><dt>{{ key }}</dt><dd>{{ formatValue(value) }}</dd></template>
        </dl>
        <p class="mt-2 text-zinc-500">{{ t('activity.dev.result') }}</p>
        <dl class="mt-1 grid grid-cols-[90px_1fr] gap-x-3 gap-y-1">
          <template v-for="(value, key) in developerResult" :key="key"><dt>{{ key }}</dt><dd>{{ formatValue(value) }}</dd></template>
        </dl>
        <p class="mt-2 text-zinc-500">{{ t('activity.dev.attempts') }}</p>
        <ol class="mt-1 space-y-1">
          <li v-for="attempt in primaryItem?.attempts ?? []" :key="attempt.number">#{{ attempt.number }} · {{ statusText(attempt.status) }} · {{ formatDuration(attempt.durationMs) }}</li>
        </ol>
      </div>
    </div>
  </section>
</template>
