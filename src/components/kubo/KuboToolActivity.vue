<script setup lang="ts">
import { Check, Loader2, Wrench } from 'lucide-vue-next'
import type { AgentToolEvent } from '../../core/agent-types'

defineProps<{
  events: AgentToolEvent[]
}>()

const labels: Record<AgentToolEvent['name'], string> = {
  get_workspace_card_ids: '读取工作区',
  read_card_content: '读取卡片',
  read_card_image: '读取图片',
  monitor_link: '盯梢链接',
  create_card: '创建卡片',
  update_card: '编辑卡片'
}
</script>

<template>
  <div v-if="events.length" class="space-y-1.5" data-testid="agent-tool-events">
    <div
      v-for="(event, index) in events"
      :key="event.id"
      class="tool-activity-item flex items-start gap-2 rounded-xl bg-[#02A3FE]/[0.06] px-3 py-2 text-xs dark:bg-[#02A3FE]/10"
      :style="{ animationDelay: `${index * 45}ms` }"
    >
      <Loader2 v-if="event.status === 'running'" class="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[#02A3FE]" />
      <Check v-else class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#02A3FE]" />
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
