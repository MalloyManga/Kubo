<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, Check, Sparkles } from 'lucide-vue-next'
import seedImage from '../../assets/pricing/seed.png'
import blockImage from '../../assets/pricing/block.png'
import chunkImage from '../../assets/pricing/chunk.png'
import worldImage from '../../assets/pricing/world.png'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

type PlanId = 'seed' | 'block' | 'chunk' | 'world'

const plans = computed(() => [
  {
    id: 'seed' as const,
    name: 'Seed',
    price: '$0',
    tagline: t('pricing.plans.seed.tagline'),
    features: [
      t('pricing.plans.seed.features.chat'),
      t('pricing.plans.seed.features.memory'),
      t('pricing.plans.seed.features.tasks')
    ],
    image: seedImage
  },
  {
    id: 'block' as const,
    name: 'Block',
    price: '$5',
    tagline: t('pricing.plans.block.tagline'),
    features: [
      t('pricing.plans.block.features.tasks'),
      t('pricing.plans.block.features.memory'),
      t('pricing.plans.block.features.tools')
    ],
    image: blockImage
  },
  {
    id: 'chunk' as const,
    name: 'Chunk',
    price: '$12',
    tagline: t('pricing.plans.chunk.tagline'),
    features: [
      t('pricing.plans.chunk.features.tasks'),
      t('pricing.plans.chunk.features.models'),
      t('pricing.plans.chunk.features.multitasking')
    ],
    image: chunkImage,
    featured: true
  },
  {
    id: 'world' as const,
    name: 'World',
    price: '$25',
    tagline: t('pricing.plans.world.tagline'),
    features: [
      t('pricing.plans.world.features.capabilities'),
      t('pricing.plans.world.features.automation'),
      t('pricing.plans.world.features.space')
    ],
    image: worldImage
  }
])

const selectedPlan = ref<PlanId>('chunk')

function handleEscape(event: KeyboardEvent) {
  if (props.open && event.key === 'Escape' && !event.isComposing) emit('close')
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
        data-testid="kubo-pricing-page"
        :aria-label="t('nav.pricing')"
        class="fixed inset-0 z-50 overflow-y-auto bg-[#f5f5f2] text-zinc-900 dark:bg-[#111214] dark:text-zinc-100"
      >
        <header class="sticky top-0 z-10 flex items-center justify-between px-5 py-4">
          <button
            type="button"
            data-testid="pricing-back-button"
            :aria-label="t('pricing.backToCanvas')"
            class="kubo-glass inline-flex h-11 items-center gap-2 rounded-full pr-4 pl-3 text-sm font-medium text-zinc-800 transition hover:scale-[1.02] active:scale-95 dark:text-zinc-100"
            @click="emit('close')"
          >
            <ArrowLeft class="h-4.5 w-4.5" />
            <span>{{ t('common.back') }}</span>
          </button>
          <span class="text-xs font-semibold tracking-wide text-zinc-400">{{ t('nav.pricing') }}</span>
        </header>

        <div class="mx-auto max-w-7xl px-5 pt-6 pb-20 sm:px-8">
          <div class="mx-auto max-w-2xl text-center">
            <div class="inline-flex items-center gap-1.5 rounded-full bg-[#02A3FE]/10 px-3 py-1 text-xs font-semibold text-[#02A3FE] dark:bg-[#02A3FE]/15">
              <Sparkles class="h-3.5 w-3.5" />
              {{ t('pricing.eyebrow') }}
            </div>
            <h1 class="mt-4 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
              {{ t('pricing.heading') }}
            </h1>
            <p class="mt-3 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              {{ t('pricing.description') }}
            </p>
          </div>

          <div class="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article
              v-for="plan in plans"
              :key="plan.id"
              :data-testid="`pricing-plan-${plan.id}`"
              class="relative flex flex-col overflow-hidden rounded-[28px] border bg-white p-5 shadow-[0_2px_12px_rgba(24,24,27,0.05)] transition duration-200 dark:bg-[#1b1c20]"
              :class="selectedPlan === plan.id
                ? 'border-[#02A3FE] ring-2 ring-[#02A3FE]/25'
                : 'border-zinc-900/8 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(24,24,27,0.10)] dark:border-white/10'"
              @click="selectedPlan = plan.id"
            >
              <span
                v-if="plan.featured"
                class="absolute top-4 right-4 rounded-full bg-[#02A3FE] px-2.5 py-1 text-[10px] font-bold text-white"
              >
                {{ t('pricing.popular') }}
              </span>

              <div class="mx-auto h-36 w-36 sm:h-40 sm:w-40">
                <img :src="plan.image" :alt="t('pricing.illustrationAlt', { name: plan.name })" class="h-full w-full object-contain" />
              </div>

              <div class="mt-4 flex items-end justify-between gap-3">
                <h2 class="text-xl font-bold tracking-tight text-zinc-950 dark:text-white">{{ plan.name }}</h2>
                <div class="text-right">
                  <span class="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">{{ plan.price }}</span>
                  <span class="ml-1 text-xs text-zinc-400">{{ t('pricing.perMonth') }}</span>
                </div>
              </div>

              <p class="mt-2 min-h-10 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{{ plan.tagline }}</p>

              <ul class="mt-5 flex-1 space-y-2.5">
                <li v-for="feature in plan.features" :key="feature" class="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                  <Check class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#02A3FE]" />
                  <span>{{ feature }}</span>
                </li>
              </ul>

              <button
                type="button"
                :data-testid="`pricing-select-${plan.id}`"
                class="mt-6 flex h-10 w-full items-center justify-center rounded-full text-xs font-semibold transition active:scale-[0.98]"
                :class="selectedPlan === plan.id
                  ? 'bg-[#02A3FE] text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15'"
                @click.stop="selectedPlan = plan.id"
              >
                {{ selectedPlan === plan.id ? t('pricing.selected') : t('pricing.choose') }}
              </button>
            </article>
          </div>

          <p class="mt-8 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
            {{ t('pricing.previewNotice') }}
          </p>
        </div>
      </section>
    </Transition>
  </Teleport>
</template>
