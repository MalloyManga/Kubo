<script setup lang="ts">
import type { JapaneseLevel } from '../core/types'
import AppButton from './ui/AppButton.vue'
import PanelHeader from './ui/PanelHeader.vue'

const level = defineModel<JapaneseLevel>('level', { required: true })

defineProps<{
  pushBusy: boolean
  pushEnabled: boolean
  canConfigurePush: boolean
}>()

const emit = defineEmits<{
  close: []
  'toggle-push': []
}>()
</script>

<template>
  <section id="preferences" class="mx-auto mt-4 w-full max-w-[1080px] overflow-hidden rounded-xl border border-line bg-surface" aria-label="偏好">
    <PanelHeader title="偏好" close-label="关闭偏好" @close="emit('close')" />
    <div class="grid gap-3.5 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,280px)]">
      <label class="flex min-w-0 flex-col gap-2">
        <span class="text-xs font-semibold text-muted">分析深度</span>
        <select v-model="level" class="min-h-11 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-content">
          <option value="N5">基础</option>
          <option value="N4">标准</option>
          <option value="N3">进阶</option>
        </select>
      </label>
      <div class="flex flex-col gap-2">
        <span class="text-xs font-semibold text-muted">后台通知</span>
        <AppButton :disabled="pushBusy || !canConfigurePush" @click="emit('toggle-push')">
          {{ pushBusy ? '处理中…' : pushEnabled ? '关闭后台通知' : '开启后台通知' }}
        </AppButton>
        <small class="text-[11px] leading-relaxed text-muted">
          {{ canConfigurePush ? '用于页面关闭后接收重要学习动态。' : '当前环境暂未配置后台通知。' }}
        </small>
      </div>
    </div>
  </section>
</template>
