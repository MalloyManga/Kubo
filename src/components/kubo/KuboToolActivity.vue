<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Loader2, Wrench } from 'lucide-vue-next'
import type { AgentToolEvent } from '../../core/agent-types'

const { t } = useI18n()

defineProps<{
  events: AgentToolEvent[]
}>()

const labels = computed<Record<AgentToolEvent['name'], string>>(() => ({
  get_workspace_card_ids: t('tools.get_workspace_card_ids'),
  read_card_content: t('tools.read_card_content'),
  read_card_image: t('tools.read_card_image'),
  monitor_link: t('tools.monitor_link'),
  create_card: t('tools.create_card'),
  update_card: t('tools.update_card')
}))
</script>

<template>
  <div v-if="events.length" class="space-y-1.5" data-testid="agent-tool-events">
    <div
      v-for="(event, index) in events"
      :key="event.id"
      class="tool-activity-item flex items-start gap-2 rounded-xl bg-kubo-accent/[0.06] px-3 py-2 text-xs dark:bg-kubo-accent/10"
      :style="{ animationDelay: `${index * 45}ms` }"
    >
      <Loader2 v-if="event.status === 'running'" class="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-kubo-accent-ink" />
      <Check v-else class="mt-0.5 h-3.5 w-3.5 shrink-0 text-kubo-accent-ink" />
      <div class="min-w-0 flex-1">
        <p class="font-semibold text-zinc-700 dark:text-zinc-200">{{ labels[event.name] }}</p>
        <p class="mt-0.5 leading-relaxed text-zinc-500 dark:text-zinc-400">{{ event.summary }}</p>
      </div>
      <Wrench class="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-300 dark:text-zinc-600" />
    </div>
  </div>
</template>

<style scoped>
.tool-activity-item {
  animation: tool-activity-in 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes tool-activity-in {
  from {
    opacity: 0;
    transform: translate3d(0, 16px, 0);
  }

  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tool-activity-item {
    animation: none;
  }
}
</style>
