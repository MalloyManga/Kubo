<script setup lang="ts">
import AppButton from './AppButton.vue'
import Icon from '../icons/Icon.vue'

defineProps<{
  title: string
  kicker?: string
  description?: string
  closeLabel?: string
}>()

const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <header class="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
    <div class="min-w-0">
      <p v-if="kicker" class="mb-1 text-[10px] font-bold tracking-[0.12em] text-accent">{{ kicker }}</p>
      <h2 class="truncate text-[15px] font-semibold text-content">{{ title }}</h2>
      <p v-if="description" class="mt-1 text-xs leading-relaxed text-muted">{{ description }}</p>
    </div>
    <AppButton v-if="closeLabel" variant="ghost" size="icon" :aria-label="closeLabel" @click="emit('close')">
      <Icon name="close" class="size-5" />
    </AppButton>
  </header>
</template>
