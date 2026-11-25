<script setup lang="ts">
import type { ProviderChoice } from '../composables/use-analysis-preferences'
import PanelHeader from './ui/PanelHeader.vue'

const modelId = defineModel<string>('modelId', { required: true })
const baseUrl = defineModel<string>('baseUrl', { required: true })
const apiKey = defineModel<string>('apiKey', { required: true })

defineProps<{ provider: ProviderChoice }>()
const emit = defineEmits<{
  close: []
  'provider-change': [event: Event]
}>()
</script>

<template>
  <section id="developer-debug" class="mx-auto mt-4 w-full max-w-[1080px] overflow-hidden rounded-xl border border-line bg-surface" aria-label="开发者调试">
    <PanelHeader title="开发者调试" description="模型与服务地址保存在本机，API Key 仅保存在当前标签页。" close-label="关闭开发者调试" @close="emit('close')" />
    <div class="grid gap-3.5 p-4 sm:grid-cols-2">
      <label class="flex min-w-0 flex-col gap-2">
        <span class="text-xs font-semibold text-muted">推理 Provider</span>
        <select :value="provider" class="min-h-11 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-content" @change="emit('provider-change', $event)">
          <option value="lm-studio">LM Studio（本地调试）</option>
          <option value="deepseek">DeepSeek（云端）</option>
        </select>
      </label>
      <label class="flex min-w-0 flex-col gap-2">
        <span class="text-xs font-semibold text-muted">模型 ID</span>
        <input v-model="modelId" autocomplete="off" placeholder="local-model" class="min-h-11 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-content" />
      </label>
      <label class="flex min-w-0 flex-col gap-2">
        <span class="text-xs font-semibold text-muted">服务地址</span>
        <input v-model="baseUrl" autocomplete="off" spellcheck="false" placeholder="http://127.0.0.1:1234/v1" class="min-h-11 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-content" />
      </label>
      <label class="flex min-w-0 flex-col gap-2">
        <span class="text-xs font-semibold text-muted">API Key（DeepSeek，可选）</span>
        <input v-model="apiKey" type="password" autocomplete="off" spellcheck="false" placeholder="仅当前标签页保存" class="min-h-11 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-content" />
      </label>
    </div>
  </section>
</template>
