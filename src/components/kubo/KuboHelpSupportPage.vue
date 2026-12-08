<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, Check, Copy, Layers, Sparkles } from 'lucide-vue-next'
import helpSupportFamily from '../../assets/kubo-help-support-family.png'
import { KUBO_APP_VERSION } from '../../core/kubo-username'

const { t } = useI18n()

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
      <section v-if="open" data-testid="kubo-help-support-page" :aria-label="t('help.title')"
        class="fixed inset-0 z-50 overflow-y-auto bg-kubo-bg text-zinc-900 dark:text-zinc-100">
        <!-- Top-Left Return Button -->
        <header class="sticky top-0 z-10 flex items-center justify-between px-5 py-4">
          <button type="button" data-testid="support-back-button" :aria-label="t('help.back')"
            class="kubo-glass inline-flex h-11 items-center gap-2 rounded-full pr-4 pl-3 text-sm font-medium text-zinc-800 transition hover:scale-[1.02] active:scale-95 dark:text-zinc-100"
            @click="emit('close')">
            <ArrowLeft class="h-4.5 w-4.5" />
            <span>{{ t('help.back') }}</span>
          </button>
          <span class="font-mono-tabular text-xs font-medium text-zinc-400">v{{ KUBO_APP_VERSION }}</span>
        </header>

        <div class="mx-auto max-w-2xl px-6 pt-4 pb-16">
          <!-- Help Hero -->
          <div class="pb-8 border-b border-zinc-900/8 dark:border-white/10">
            <p class="text-xs font-medium tracking-wide text-kubo-accent-ink">Kubo</p>
            <h1 class="mt-2 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
              {{ t('help.title') }}
            </h1>
            <p class="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {{ t('help.intro') }}
            </p>
          </div>

          <!-- Product Philosophy Pillars -->
          <div class="divide-y divide-zinc-900/8 dark:divide-white/10">
            <div class="flex items-start gap-4 py-6">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-kubo-accent/10 text-kubo-accent-ink dark:bg-kubo-accent/15">
                <Layers class="h-5 w-5" />
              </div>
              <div>
                <h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{{ t('help.canvasTitle') }}</h2>
                <p class="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {{ t('help.canvasBody') }}
                </p>
              </div>
            </div>

            <div class="flex items-start gap-4 py-6">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-kubo-accent/10 text-kubo-accent-ink dark:bg-kubo-accent/15">
                <Sparkles class="h-5 w-5" />
              </div>
              <div>
                <h2 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{{ t('help.personaTitle') }}</h2>
                <p class="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {{ t('help.personaBody') }}
                </p>
              </div>
            </div>

          </div>

          <!-- Support Identifiers -->
          <div class="mt-4 pt-6 border-t border-zinc-900/8 dark:border-white/10 space-y-3">
            <h3 class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{{ t('help.diagnostics') }}</h3>
            <div class="flex items-center justify-between py-2 text-xs">
              <span class="text-zinc-500 dark:text-zinc-400">User ID</span>
              <button type="button"
                class="inline-flex items-center gap-2 font-mono-tabular font-medium text-zinc-800 hover:text-kubo-accent-ink dark:text-zinc-200"
                @click="copyValue('userId', userId)">
                <span>{{ userId }}</span>
                <Check v-if="copied === 'userId'" class="h-3.5 w-3.5 text-kubo-accent-ink" />
                <Copy v-else class="h-3.5 w-3.5 text-zinc-400" />
              </button>
            </div>
            <div class="flex items-center justify-between py-2 text-xs">
              <span class="text-zinc-500 dark:text-zinc-400">Workspace ID</span>
              <button type="button"
                class="inline-flex items-center gap-2 font-mono-tabular font-medium text-zinc-800 hover:text-kubo-accent-ink dark:text-zinc-200"
                @click="copyValue('spaceId', spaceId)">
                <span>{{ spaceId }}</span>
                <Check v-if="copied === 'spaceId'" class="h-3.5 w-3.5 text-kubo-accent-ink" />
                <Copy v-else class="h-3.5 w-3.5 text-zinc-400" />
              </button>
            </div>
          </div>

          <img :src="helpSupportFamily" :alt="t('help.familyAlt')" class="mx-auto -mt-35 block h-auto w-full max-w-2xl" />
        </div>
      </section>
    </Transition>
  </Teleport>
</template>
