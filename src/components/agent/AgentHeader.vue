<script setup lang="ts">
import type { JapaneseLevel } from '../../core/types'
import Icon from '../icons/Icon.vue'
import IconButton from '../ui/IconButton.vue'

defineProps<{ level: JapaneseLevel }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <header class="flex min-h-[74px] shrink-0 items-center justify-between gap-4 border-b border-line bg-[#141a22]/95 px-[18px] pb-3 pt-[max(12px,env(safe-area-inset-top))]">
    <div class="flex min-w-0 items-center gap-2.5">
      <span class="grid size-[38px] shrink-0 place-items-center rounded-[11px] border border-accent/25 bg-accent-soft text-accent">
        <Icon name="sparkles" />
      </span>
      <div class="min-w-0">
        <p class="mb-1 text-[9px] font-bold tracking-[0.13em] text-accent">STUDYLENS AGENT</p>
        <h2 id="agent-panel-title" class="m-0 truncate text-base font-semibold tracking-[-0.01em]">N{{ level.slice(1) }} · 学习助手</h2>
      </div>
    </div>
    <IconButton label="关闭学习助手" @click="emit('close')" />
  </header>
</template>
