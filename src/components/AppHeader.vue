<script setup lang="ts">
import AppButton from './ui/AppButton.vue'
import Icon from './icons/Icon.vue'

defineProps<{
  authenticated: boolean
  android: boolean
  loading: boolean
  unreadCount: number
  accountOpen: boolean
  preferencesOpen: boolean
}>()

const emit = defineEmits<{
  brand: []
  'toggle-account': []
  'toggle-preferences': []
  capture: []
  agent: []
}>()
</script>

<template>
  <header class="sticky top-0 z-20 mx-auto flex min-h-[66px] w-full max-w-[1080px] flex-wrap items-center gap-2 border-b border-line bg-canvas/90 py-2.5 backdrop-blur-xl">
    <button type="button" class="inline-flex cursor-pointer items-center gap-2.5 p-0 text-[17px] font-bold tracking-[-0.02em] text-content" aria-label="StudyLens" @click="emit('brand')">
      <span class="grid grid-cols-2 grid-rows-2 gap-[3px] rounded-[7px] border border-accent/25 bg-accent-soft p-[5px]" aria-hidden="true">
        <i class="size-2 rounded-[2px] bg-accent" />
        <i class="size-2 rounded-[2px] bg-accent" />
        <i class="size-2 rounded-[2px] bg-accent" />
        <i class="size-2 rounded-[2px] bg-accent opacity-35" />
      </span>
      <span>StudyLens</span>
    </button>

    <span class="order-3 inline-flex w-full items-center gap-2 text-xs text-muted min-[541px]:order-none min-[541px]:ml-5 min-[541px]:w-auto">
      <i class="size-1.5 rounded-full bg-success shadow-[0_0_0_3px_rgb(114_211_172/10%)]" aria-hidden="true" />
      自动识别语言
    </span>

    <div class="ml-auto flex flex-wrap justify-end gap-2">
      <AppButton :aria-expanded="accountOpen" aria-controls="account" @click="emit('toggle-account')">
        {{ authenticated ? '已登录' : '登录' }}
      </AppButton>
      <AppButton class="relative" aria-controls="learning-agent" @click="emit('agent')">
        <Icon name="agent" />
        Agent
        <span v-if="unreadCount" class="inline-grid min-w-[18px] place-items-center rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-extrabold text-on-accent">{{ unreadCount }}</span>
      </AppButton>
      <AppButton :aria-expanded="preferencesOpen" aria-controls="preferences" @click="emit('toggle-preferences')">偏好</AppButton>
      <AppButton variant="primary" :disabled="loading" @click="emit('capture')">
        <Icon name="camera" />
        {{ android ? '选择内容' : '截取内容' }}
      </AppButton>
    </div>
  </header>
</template>
