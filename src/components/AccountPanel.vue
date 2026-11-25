<script setup lang="ts">
import AppButton from './ui/AppButton.vue'
import PanelHeader from './ui/PanelHeader.vue'

defineProps<{
  authenticated: boolean
  email: string
  code: string
  busy: boolean
  restoring: boolean
  sendingCode: boolean
  signingIn: boolean
  syncing: boolean
  signingOut: boolean
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error'
  error: string
  notice: string
}>()

const emit = defineEmits<{
  close: []
  'update:email': [value: string]
  'update:code': [value: string]
  'send-code': []
  'sign-in': []
  sync: []
  'sign-out': []
}>()
</script>

<template>
  <section id="account" class="mx-auto mt-4 w-full max-w-[1080px] overflow-hidden rounded-xl border border-line bg-surface" aria-label="账号与同步">
    <PanelHeader title="账号与同步" description="登录后可在电脑与 Android 设备之间同步学习数据。" close-label="关闭账号面板" @close="emit('close')" />
    <form v-if="!authenticated" class="grid gap-3.5 p-4" @submit.prevent="emit('sign-in')">
      <p v-if="restoring" class="m-0 text-xs text-muted" role="status">正在恢复登录状态…</p>
      <label class="flex min-w-0 flex-col gap-2">
        <span class="text-xs font-semibold text-muted">邮箱</span>
        <input :value="email" type="email" autocomplete="email" :disabled="busy" placeholder="name@example.com" class="min-h-11 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-content" @input="emit('update:email', ($event.target as HTMLInputElement).value)" />
      </label>
      <div class="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-end">
        <label class="flex min-w-0 flex-1 flex-col gap-2">
          <span class="text-xs font-semibold text-muted">验证码</span>
          <input :value="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" :disabled="busy" placeholder="6 位验证码" class="min-h-11 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-content" @input="emit('update:code', ($event.target as HTMLInputElement).value)" />
        </label>
        <AppButton :disabled="busy || !email.trim()" @click="emit('send-code')">{{ sendingCode ? '发送中…' : '发送验证码' }}</AppButton>
      </div>
      <div class="flex flex-wrap gap-2">
        <AppButton type="submit" variant="primary" :disabled="busy || !email.trim() || code.length !== 6">{{ signingIn ? '登录中…' : '登录' }}</AppButton>
      </div>
    </form>

    <div v-else class="grid gap-3.5 p-4">
      <p class="m-0 break-words text-sm font-bold">已登录{{ email ? ` · ${email}` : '' }}</p>
      <p class="m-0 text-xs text-muted" role="status">
        {{ syncing ? '正在同步…' : syncStatus === 'synced' ? '学习数据已同步' : syncStatus === 'error' ? '同步失败，本地使用不受影响' : '本地数据已保留' }}
      </p>
      <div class="flex flex-wrap gap-2">
        <AppButton :disabled="busy" @click="emit('sync')">立即同步</AppButton>
        <AppButton :disabled="busy" @click="emit('sign-out')">{{ signingOut ? '退出中…' : '退出登录' }}</AppButton>
      </div>
    </div>

    <p v-if="error" class="m-0 px-4 pb-4 text-xs leading-relaxed text-danger" role="alert">{{ error }}</p>
    <p v-if="notice" class="m-0 px-4 pb-4 text-xs leading-relaxed text-success" role="status">{{ notice }}</p>
  </section>
</template>
