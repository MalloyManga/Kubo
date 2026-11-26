<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { ArrowLeft, Camera, Layers, MessageCircle, RefreshCw } from 'lucide-vue-next'
import { KUBO_APP_VERSION } from '../../core/kubo-username'
import { t } from '../../core/i18n'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

function handleEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.isComposing) emit('close')
}

onMounted(() => window.addEventListener('keydown', handleEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', handleEscape))
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-240 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 translate-y-4 scale-[0.98]"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-160 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 translate-y-3 scale-[0.98]"
    >
      <section
        v-if="open"
        data-testid="kubo-help-support-page"
        :aria-label="t('help.title')"
        class="fixed inset-0 z-50 overflow-y-auto bg-[#f5f5f2] text-zinc-900 dark:bg-[#111214] dark:text-zinc-100"
      >
        <header class="sticky top-0 z-10 flex items-center justify-between px-5 py-4">
          <button
            type="button"
            data-testid="support-back-button"
            :aria-label="t('help.back')"
            class="kubo-glass inline-flex h-11 items-center gap-2 rounded-full pr-4 pl-3 text-sm font-medium text-zinc-800 transition hover:scale-[1.02] active:scale-95 dark:text-zinc-100"
            @click="emit('close')"
          >
            <ArrowLeft class="h-4.5 w-4.5" />
            <span>{{ t('help.back') }}</span>
          </button>
          <span class="font-mono-tabular text-xs font-medium text-zinc-400">v{{ KUBO_APP_VERSION }}</span>
        </header>

        <div class="mx-auto max-w-2xl px-6 pt-4 pb-16">
          <div class="border-b border-zinc-900/8 pb-8 dark:border-white/10">
            <p class="text-xs font-medium tracking-wide text-[#02A3FE]">Kubo</p>
            <h1 class="mt-2 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">{{ t('help.title') }}</h1>
            <p class="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{{ t('help.intro') }}</p>
          </div>

          <div class="divide-y divide-zinc-900/8 dark:divide-white/10">
            <article class="flex items-start gap-4 py-6">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE] dark:bg-[#02A3FE]/15"><Layers class="h-5 w-5" /></div>
              <div><h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{{ t('help.widgets.title') }}</h2><p class="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{{ t('help.widgets.body') }}</p></div>
            </article>
            <article class="flex items-start gap-4 py-6">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE] dark:bg-[#02A3FE]/15"><MessageCircle class="h-5 w-5" /></div>
              <div><h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{{ t('help.chat.title') }}</h2><p class="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{{ t('help.chat.body') }}</p></div>
            </article>
            <article class="flex items-start gap-4 py-6">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE] dark:bg-[#02A3FE]/15"><RefreshCw class="h-5 w-5" /></div>
              <div><h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{{ t('help.sync.title') }}</h2><p class="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{{ t('help.sync.body') }}</p></div>
            </article>
            <article class="flex items-start gap-4 py-6">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE] dark:bg-[#02A3FE]/15"><Camera class="h-5 w-5" /></div>
              <div><h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{{ t('help.capture.title') }}</h2><p class="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{{ t('help.capture.body') }}</p></div>
            </article>
          </div>
        </div>
      </section>
    </Transition>
  </Teleport>
</template>
