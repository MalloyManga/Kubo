<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowLeft, Check, Copy, Globe, Layers, Mail, Sparkles } from 'lucide-vue-next'
import helpSupportFamily from '../../assets/kubo-help-support-family.png'
import { KUBO_APP_VERSION } from '../../core/kubo-username'

const props = defineProps<{
  open: boolean
  userId: string
  spaceId: string
}>()

const emit = defineEmits<{
  close: []
}>()

const copied = ref<'userId' | 'spaceId' | null>(null)

async function copyValue(key: 'userId' | 'spaceId', value: string) {
  try {
    await navigator.clipboard?.writeText(value)
    copied.value = key
    window.setTimeout(() => {
      if (copied.value === key) copied.value = null
    }, 1600)
  } catch {
    return
  }
}

function handleEscape(event: KeyboardEvent) {
  if (props.open && event.key === 'Escape' && !event.isComposing) {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleEscape)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleEscape)
})
</script>

<template>
  <Teleport to="body">
    <Transition enter-active-class="transition duration-240 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 translate-y-4 scale-[0.98]" enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-160 ease-in" leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 translate-y-3 scale-[0.98]">
      <section v-if="open" data-testid="kubo-help-support-page" aria-label="Help & Support"
        class="fixed inset-0 z-50 overflow-y-auto bg-[#f5f5f2] text-zinc-900 dark:bg-[#111214] dark:text-zinc-100">
        <!-- Top-Left Return Button -->
        <header class="sticky top-0 z-10 flex items-center justify-between px-5 py-4">
          <button type="button" data-testid="support-back-button" aria-label="返回画布"
            class="kubo-glass inline-flex h-11 items-center gap-2 rounded-full pr-4 pl-3 text-sm font-medium text-zinc-800 transition hover:scale-[1.02] active:scale-95 dark:text-zinc-100"
            @click="emit('close')">
            <ArrowLeft class="h-4.5 w-4.5" />
            <span>返回</span>
          </button>
          <span class="font-mono-tabular text-xs font-medium text-zinc-400">v{{ KUBO_APP_VERSION }}</span>
        </header>

        <div class="mx-auto max-w-2xl px-6 pt-4 pb-16">
          <!-- Team Hero -->
          <div class="pb-8 border-b border-zinc-900/8 dark:border-white/10">
            <p class="text-xs font-medium tracking-wide text-[#02A3FE]">Kubo Team</p>
            <h1 class="mt-2 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
              关于我们与使用支持
            </h1>
            <p class="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Kubo 由热爱自由探索与知识工具的一支独立学生团队打造。我们相信个人学习工具不该是被塞满按钮的后台，而是一块由你自己布置的安静画布——Kubor 只是住在角落里陪你整理思路、守望时间的朋友。
            </p>
          </div>

          <!-- Product Philosophy Pillars -->
          <div class="divide-y divide-zinc-900/8 dark:divide-white/10">
            <div class="flex items-start gap-4 py-6">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE] dark:bg-[#02A3FE]/15">
                <Layers class="h-5 w-5" />
              </div>
              <div>
                <h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">以画布为中心，而非聊天窗口</h2>
                <p class="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  桌面端默认自由摆布与 24px 网格吸附；移动端使用直观的四格子模块化卡片，支持长按拖放换位与预设尺寸切换。
                </p>
              </div>
            </div>

            <div class="flex items-start gap-4 py-6">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE] dark:bg-[#02A3FE]/15">
                <Sparkles class="h-5 w-5" />
              </div>
              <div>
                <h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">可塑造的伙伴人格（IDENTITY &amp; SOUL）</h2>
                <p class="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  在 Settings 页面中，你可以上传专属头像、修改名字，并随时编辑 IDENTITY.md 与 SOUL.md，决定助手的形象、气质和说话方式。
                </p>
              </div>
            </div>

            <div class="flex items-start gap-4 py-6">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE] dark:bg-[#02A3FE]/15">
                <Globe class="h-5 w-5" />
              </div>
              <div>
                <h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">团队与反馈渠道</h2>
                <p class="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  如果你在使用中遇到同步、截屏识图或画布排版建议，欢迎带着下方空间识别码联系 Kubo 开发团队。
                </p>
                <div class="mt-3 inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                  <Mail class="h-3.5 w-3.5 text-zinc-400" />
                  <span>github.com/MalloyManga/Kubo</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Support Identifiers -->
          <div class="mt-4 pt-6 border-t border-zinc-900/8 dark:border-white/10 space-y-3">
            <h3 class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">支持诊断信息</h3>
            <div class="flex items-center justify-between py-2 text-xs">
              <span class="text-zinc-500 dark:text-zinc-400">User ID</span>
              <button type="button"
                class="inline-flex items-center gap-2 font-mono-tabular font-medium text-zinc-800 hover:text-[#02A3FE] dark:text-zinc-200"
                @click="copyValue('userId', userId)">
                <span>{{ userId }}</span>
                <Check v-if="copied === 'userId'" class="h-3.5 w-3.5 text-[#02A3FE]" />
                <Copy v-else class="h-3.5 w-3.5 text-zinc-400" />
              </button>
            </div>
            <div class="flex items-center justify-between py-2 text-xs">
              <span class="text-zinc-500 dark:text-zinc-400">Workspace ID</span>
              <button type="button"
                class="inline-flex items-center gap-2 font-mono-tabular font-medium text-zinc-800 hover:text-[#02A3FE] dark:text-zinc-200"
                @click="copyValue('spaceId', spaceId)">
                <span>{{ spaceId }}</span>
                <Check v-if="copied === 'spaceId'" class="h-3.5 w-3.5 text-[#02A3FE]" />
                <Copy v-else class="h-3.5 w-3.5 text-zinc-400" />
              </button>
            </div>
          </div>

          <img :src="helpSupportFamily" alt="Kubo 与 Kubor 伙伴插画" class="mx-auto -mt-35 block h-auto w-full max-w-2xl" />
        </div>
      </section>
    </Transition>
  </Teleport>
</template>
