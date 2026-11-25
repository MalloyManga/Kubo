<script setup lang="ts">
import AppButton from './AppButton.vue'

defineProps<{ label: string }>()
</script>

<template>
  <AppButton variant="ghost" size="icon" :aria-label="label" class="text-[22px] leading-none">
    <slot>×</slot>
  </AppButton>
</template>
