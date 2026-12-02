<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  ArrowRight,
  Bot,
  Check,
  Download,
  Globe,
  Laptop,
  Layers,
  Menu,
  Moon,
  Smartphone,
  Sun,
  X
} from 'lucide-vue-next'
import kuboLogo from '../assets/kubo-logo.png'
import {
  PROMO_BANNER_SRC,
  PROMO_FEATURES,
  PROMO_KUBORS,
  PROMO_PLATFORMS,
  PROMO_PRICING_PLANS,
  getDownloadPreviewMessage,
  getPromoCopy,
  type PromoFeatureId,
  type PromoKuborProfile,
  type PromoLocale,
  type PromoPlanId,
  type PromoPlatformId,
  type PromoStageMode
} from './promo-data'

const locale = ref<PromoLocale>('zh')
const isDark = ref(false)
const mobileNavOpen = ref(false)
const activeStageMode = ref<PromoStageMode>('workspace')
const activeFeatureId = ref<PromoFeatureId>('sources')
const activeKuborId = ref<PromoKuborProfile['id']>('kubor')
const selectedPlan = ref<PromoPlanId>('chunk')
const downloadNotice = ref('')
const bannerFailed = ref(false)

const copy = computed(() => getPromoCopy(locale.value))

const activeKubor = computed(
  () => PROMO_KUBORS.find((item) => item.id === activeKuborId.value) ?? PROMO_KUBORS[0]
)

function toggleLocale() {
  locale.value = locale.value === 'zh' ? 'en' : 'zh'
  document.documentElement.lang = locale.value === 'zh' ? 'zh-CN' : 'en'
}

function toggleTheme() {
  isDark.value = !isDark.value
  document.documentElement.classList.toggle('dark', isDark.value)
}

function triggerDownloadPreview(platform: PromoPlatformId) {
  downloadNotice.value = getDownloadPreviewMessage(platform, locale.value)
}

function scrollToSection(href: string) {
  mobileNavOpen.value = false
  const target = document.querySelector(href)
  target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

onMounted(() => {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  isDark.value = prefersDark
  document.documentElement.classList.toggle('dark', prefersDark)
})
</script>

<template>
  <div class="min-h-screen bg-[#f5f5f2] text-zinc-900 transition-colors dark:bg-[#111214] dark:text-zinc-100">
    <!-- Top Navigation Bar: 3-Zone Single-Line Contract -->
    <header class="sticky top-0 z-40 border-b border-zinc-900/[0.06] bg-[#f5f5f2]/88 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#111214]/88">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <a
          href="#overview"
          class="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-base font-bold tracking-tight text-zinc-950 dark:text-white"
          @click.prevent="scrollToSection('#overview')"
        >
          <img :src="kuboLogo" alt="Kubo" class="h-8 w-8 rounded-xl object-contain" />
          <span>Kubo</span>
        </a>

        <nav class="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
          <a
            v-for="item in copy.nav"
            :key="item.href"
            :href="item.href"
            class="relative shrink-0 whitespace-nowrap py-1 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            @click.prevent="scrollToSection(item.href)"
          >
            {{ item.label }}
          </a>
        </nav>

        <div class="flex shrink-0 items-center gap-2">
          <button
            type="button"
            data-testid="promo-lang-toggle"
            class="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-900/[0.06] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
            @click="toggleLocale"
          >
            <Globe class="h-3.5 w-3.5 text-[#02A3FE]" />
            <span>{{ locale === 'zh' ? 'EN' : '中文' }}</span>
          </button>

          <button
            type="button"
            data-testid="promo-theme-toggle"
            :aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
            class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-700 transition hover:bg-zinc-900/[0.06] dark:text-zinc-200 dark:hover:bg-white/[0.08]"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" class="h-4 w-4" />
            <Moon v-else class="h-4 w-4" />
          </button>

          <a
            href="#download"
            class="hidden h-9 shrink-0 items-center whitespace-nowrap rounded-full bg-[#02A3FE] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0091e4] sm:inline-flex"
            @click.prevent="scrollToSection('#download')"
          >
            {{ copy.headerCta }}
          </a>

          <button
            type="button"
            class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-700 transition hover:bg-zinc-900/[0.06] md:hidden dark:text-zinc-200 dark:hover:bg-white/[0.08]"
            :aria-expanded="mobileNavOpen"
            aria-label="Toggle navigation menu"
            @click="mobileNavOpen = !mobileNavOpen"
          >
            <X v-if="mobileNavOpen" class="h-4 w-4" />
            <Menu v-else class="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        v-if="mobileNavOpen"
        class="border-t border-zinc-900/[0.06] bg-[#f5f5f2] px-5 py-3 md:hidden dark:border-white/[0.08] dark:bg-[#111214]"
      >
        <div class="flex flex-col gap-1">
          <a
            v-for="item in copy.nav"
            :key="item.href"
            :href="item.href"
            class="rounded-xl px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-white dark:text-zinc-200 dark:hover:bg-white/10"
            @click.prevent="scrollToSection(item.href)"
          >
            {{ item.label }}
          </a>
        </div>
      </div>
    </header>

    <main>
      <!-- Hero Section: Personalized Free Workstation & Personal Agent -->
      <section id="overview" class="kubo-dot-grid relative scroll-mt-16 overflow-hidden border-b border-zinc-900/[0.06] dark:border-white/[0.08]">
        <div class="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-12 pb-16 sm:px-8 lg:grid-cols-[0.88fr_1.12fr] lg:gap-14 lg:pt-18 lg:pb-22">
          <div class="max-w-lg">
            <h1 class="text-balance text-[clamp(2.5rem,5vw,4.25rem)] font-extrabold leading-[1.05] tracking-tight text-zinc-950 dark:text-white">
              {{ copy.heroSlogan }}
            </h1>
            <p class="mt-5 text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-300">
              {{ copy.heroSubtitle }}
            </p>
            <div class="mt-8 flex flex-wrap items-center gap-5">
              <a
                href="#workstation"
                class="inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-zinc-950 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-[#02A3FE] dark:bg-[#02A3FE] dark:hover:bg-[#0091e4]"
                @click.prevent="scrollToSection('#workstation')"
              >
                <span>{{ copy.heroPrimary }}</span>
                <ArrowRight class="h-4 w-4" />
              </a>
              <a
                href="#kubors"
                class="inline-flex h-12 shrink-0 items-center whitespace-nowrap text-sm font-semibold text-zinc-700 underline decoration-zinc-400/60 underline-offset-4 transition hover:text-[#02A3FE] hover:decoration-[#02A3FE] dark:text-zinc-200"
                @click.prevent="scrollToSection('#kubors')"
              >
                {{ copy.heroSecondary }}
              </a>
            </div>
          </div>

          <!-- Interactive Workstation / Personal Agent Stage -->
          <div class="mx-auto w-full max-w-[590px]">
            <div class="mb-3 flex items-center justify-between gap-3">
              <div
                class="inline-flex rounded-xl border border-zinc-900/[0.08] bg-white/85 p-1 shadow-2xs dark:border-white/[0.1] dark:bg-[#1b1c20]/90"
                role="tablist"
                aria-label="Workstation and agent showcase"
              >
                <button
                  v-for="tab in copy.stageTabs"
                  :key="tab.id"
                  type="button"
                  role="tab"
                  :aria-selected="activeStageMode === tab.id"
                  :data-testid="`promo-stage-tab-${tab.id}`"
                  class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
                  :class="
                    activeStageMode === tab.id
                      ? 'bg-[#02A3FE] text-white shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white'
                  "
                  @click="activeStageMode = tab.id"
                >
                  <Layers v-if="tab.id === 'workspace'" class="h-3.5 w-3.5" />
                  <Bot v-else class="h-3.5 w-3.5" />
                  <span>{{ tab.label }}</span>
                </button>
              </div>
              <span class="hidden text-xs font-medium text-zinc-500 sm:inline dark:text-zinc-400">
                {{ copy.stageSpaceLabel }}
              </span>
            </div>

            <div
              data-testid="promo-stage-panel"
              class="kubo-glass overflow-hidden rounded-[28px] border border-white/80 p-4 shadow-[0_24px_60px_rgba(24,24,27,0.10)] dark:border-white/10 dark:shadow-[0_28px_70px_rgba(0,0,0,0.48)]"
            >
              <!-- Unified Free Workstation View -->
              <div
                v-if="activeStageMode === 'workspace'"
                class="kubo-soft-grid rounded-[20px] border border-zinc-900/[0.06] p-4 sm:p-5 dark:border-white/[0.08]"
              >
                <div class="grid gap-3 sm:grid-cols-2">
                  <div class="rounded-2xl bg-white p-4 shadow-xs dark:bg-[#1b1c20]">
                    <span class="text-xs font-bold text-zinc-900 dark:text-zinc-100">{{ copy.stageScheduleTitle }}</span>
                    <p class="mt-2.5 font-mono text-xs font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                      {{ copy.stageScheduleNow }}
                    </p>
                    <p class="mt-1 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {{ copy.stageScheduleNext }}
                    </p>
                  </div>

                  <div class="rounded-2xl bg-white p-4 shadow-xs dark:bg-[#1b1c20]">
                    <span class="text-xs font-bold text-zinc-900 dark:text-zinc-100">{{ copy.stageFocusTitle }}</span>
                    <ul class="mt-2.5 space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                      <li class="flex items-center gap-2">
                        <span class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border border-[#02A3FE] bg-[#02A3FE]/15 text-[#02A3FE]">
                          <Check class="h-2.5 w-2.5" />
                        </span>
                        <span class="truncate">{{ copy.stageFocusItemA }}</span>
                      </li>
                      <li class="flex items-center gap-2">
                        <span class="h-3.5 w-3.5 shrink-0 rounded border border-zinc-300 dark:border-zinc-600"></span>
                        <span class="truncate">{{ copy.stageFocusItemB }}</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div class="mt-3 rounded-2xl bg-white/95 p-4 shadow-xs dark:bg-[#1b1c20]/95">
                  <span class="text-xs font-bold text-zinc-900 dark:text-zinc-100">{{ copy.stageNoteTitle }}</span>
                  <p class="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {{ copy.stageNoteBody }}
                  </p>
                </div>

                <div class="kubo-capsule-glass mt-4 ml-auto flex max-w-[400px] items-start gap-3 rounded-2xl p-3">
                  <img
                    :src="PROMO_KUBORS[0].avatar"
                    alt="Kubor"
                    class="h-9 w-9 shrink-0 rounded-full bg-white object-contain p-0.5 shadow-xs dark:bg-[#1b1c20]"
                  />
                  <div class="min-w-0">
                    <p class="text-[11px] font-bold text-[#02A3FE]">{{ copy.stageAgentHeader }}</p>
                    <p class="mt-0.5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
                      {{ copy.stageAgentSpaceLine }}
                    </p>
                  </div>
                </div>
              </div>

              <!-- Personal Agent In Context View -->
              <div
                v-else
                class="kubo-soft-grid rounded-[20px] border border-zinc-900/[0.06] p-4 sm:p-5 dark:border-white/[0.08]"
              >
                <div class="rounded-2xl bg-white p-4 shadow-xs dark:bg-[#1b1c20]">
                  <div class="flex items-center gap-3">
                    <img
                      :src="PROMO_KUBORS[0].avatar"
                      alt="Kubor"
                      class="h-10 w-10 shrink-0 rounded-xl bg-[#f5f5f2] object-contain p-1 dark:bg-[#111214]"
                    />
                    <div class="min-w-0">
                      <p class="text-xs font-bold text-zinc-950 dark:text-white">{{ copy.stageAgentHeader }}</p>
                      <p class="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {{ copy.stageAgentMemoryNote }}
                      </p>
                    </div>
                  </div>

                  <div class="mt-4 space-y-2.5 rounded-2xl bg-[#f5f5f2] p-3.5 dark:bg-[#111214]">
                    <div class="flex justify-end">
                      <div class="max-w-[85%] rounded-2xl bg-zinc-900 px-3.5 py-2 text-xs leading-relaxed text-white dark:bg-[#02A3FE]">
                        {{ copy.stageAgentPrompt }}
                      </div>
                    </div>
                    <div class="flex items-start gap-2.5">
                      <img
                        :src="PROMO_KUBORS[0].avatar"
                        alt="Kubor"
                        class="h-6 w-6 shrink-0 rounded-full bg-white object-contain p-0.5 dark:bg-[#1b1c20]"
                      />
                      <div class="rounded-2xl bg-white px-3.5 py-2 text-xs leading-relaxed text-zinc-800 shadow-xs dark:bg-[#1b1c20] dark:text-zinc-200">
                        {{ copy.stageAgentReply }}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Workstation Core Vision: One Space for Full Focus -->
      <section id="workstation" class="mx-auto max-w-6xl scroll-mt-16 px-5 py-20 sm:px-8">
        <div class="max-w-2xl">
          <p class="text-xs font-semibold tracking-wide text-[#02A3FE]">
            {{ copy.workstationEyebrow }}
          </p>
          <h2 class="mt-2 text-balance text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
            {{ copy.workstationTitle }}
          </h2>
          <p class="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-300">
            {{ copy.workstationSubtitle }}
          </p>
        </div>

        <div class="mt-12 grid gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
          <!-- Editorial Numbered Pillars (01 - 04) -->
          <div class="divide-y divide-zinc-900/[0.08] border-y border-zinc-900/[0.08] dark:divide-white/[0.08] dark:border-white/[0.08]">
            <button
              v-for="feature in PROMO_FEATURES"
              :key="feature.id"
              type="button"
              :data-testid="`promo-feature-${feature.id}`"
              class="flex w-full items-start gap-5 py-5 text-left transition-colors"
              @click="activeFeatureId = feature.id"
            >
              <span
                class="mt-0.5 shrink-0 font-mono text-sm font-bold tabular-nums transition-colors"
                :class="activeFeatureId === feature.id ? 'text-[#02A3FE]' : 'text-zinc-400 dark:text-zinc-500'"
              >
                {{ feature.index }}
              </span>
              <div class="min-w-0 flex-1">
                <h3
                  class="text-base font-bold transition-colors"
                  :class="activeFeatureId === feature.id ? 'text-zinc-950 dark:text-white' : 'text-zinc-800 dark:text-zinc-200'"
                >
                  {{ feature.title[locale] }}
                </h3>
                <p class="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {{ feature.description[locale] }}
                </p>
                <p
                  v-if="activeFeatureId === feature.id"
                  class="mt-2.5 text-xs font-medium leading-relaxed text-[#02A3FE]"
                >
                  {{ feature.detail[locale] }}
                </p>
              </div>
            </button>
          </div>

          <!-- Multi-Platform Experience Summary -->
          <div class="rounded-[28px] border border-zinc-900/[0.08] bg-white p-6 shadow-[0_12px_36px_rgba(24,24,27,0.05)] sm:p-7 dark:border-white/[0.08] dark:bg-[#1b1c20]">
            <p class="text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">
              {{ copy.clientsHeading }}
            </p>

            <div class="mt-5 divide-y divide-zinc-900/[0.08] dark:divide-white/[0.08]">
              <div
                v-for="platform in PROMO_PLATFORMS"
                :key="platform.id"
                class="py-5 first:pt-0 last:pb-0"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2.5">
                    <Laptop v-if="platform.id === 'windows'" class="h-4 w-4 text-[#02A3FE]" />
                    <Smartphone v-else class="h-4 w-4 text-[#02A3FE]" />
                    <h3 class="text-base font-bold text-zinc-950 dark:text-white">
                      {{ platform.name[locale] }}
                    </h3>
                  </div>
                  <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {{ platform.tagline[locale] }}
                  </span>
                </div>

                <ul class="mt-3 space-y-2">
                  <li
                    v-for="(item, idx) in platform.highlights"
                    :key="idx"
                    class="flex items-start gap-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300"
                  >
                    <Check class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#02A3FE]" />
                    <span>{{ item[locale] }}</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Kubor World Panorama + Five Personal Agents -->
      <section id="kubors" class="scroll-mt-16 border-y border-zinc-900/[0.06] bg-white/55 py-20 dark:border-white/[0.08] dark:bg-[#16171b]">
        <div class="mx-auto max-w-6xl px-5 sm:px-8">
          <div class="max-w-2xl">
            <p class="text-xs font-semibold tracking-wide text-[#02A3FE]">
              {{ copy.kuborsEyebrow }}
            </p>
            <h2 class="mt-2 text-balance text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
              {{ copy.kuborsTitle }}
            </h2>
            <p class="mt-2.5 text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-300">
              {{ copy.kuborsSubtitle }}
            </p>
          </div>

          <!-- Full-Proportion 16:9 Kubo World Panorama -->
          <figure class="mt-8 overflow-hidden rounded-[28px] border border-zinc-900/[0.08] bg-[#e9eff6] shadow-[0_18px_48px_rgba(24,24,27,0.08)] dark:border-white/[0.1] dark:bg-[#1b1c20]">
            <div class="relative aspect-[16/9] w-full overflow-hidden">
              <img
                v-if="!bannerFailed"
                :src="PROMO_BANNER_SRC"
                :alt="copy.bannerCaption"
                data-testid="promo-world-banner"
                referrerpolicy="no-referrer"
                class="h-full w-full object-contain object-center transition duration-300 dark:brightness-95 dark:contrast-105"
                @error="bannerFailed = true"
              />
              <div
                v-else
                class="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#02A3FE]/15 via-[#f5f5f2] to-[#8B5CF6]/15 p-8 text-center dark:from-[#02A3FE]/20 dark:via-[#1b1c20] dark:to-[#8B5CF6]/20"
              >
                <p class="text-lg font-bold text-zinc-900 dark:text-white">{{ copy.bannerFallbackTitle }}</p>
                <p class="mt-2 text-xs text-zinc-600 dark:text-zinc-300">{{ copy.bannerCaption }}</p>
              </div>
            </div>
            <figcaption class="border-t border-zinc-900/[0.06] bg-white/90 px-5 py-3 text-xs text-zinc-600 dark:border-white/[0.08] dark:bg-[#1b1c20]/95 dark:text-zinc-300">
              {{ copy.bannerCaption }}
            </figcaption>
          </figure>

          <!-- Interactive 5-Kubor Selector -->
          <div class="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-5" role="tablist" aria-label="Kubor companions">
            <button
              v-for="item in PROMO_KUBORS"
              :key="item.id"
              type="button"
              role="tab"
              :aria-selected="activeKubor.id === item.id"
              :data-testid="`promo-kubor-tab-${item.id}`"
              class="flex items-center gap-3 rounded-2xl border p-3 text-left transition"
              :class="
                activeKubor.id === item.id
                  ? 'border-transparent bg-white shadow-[0_12px_32px_rgba(24,24,27,0.09)] dark:bg-[#1b1c20] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)]'
                  : 'border-zinc-900/[0.08] bg-white/75 hover:bg-white dark:border-white/[0.08] dark:bg-white/[0.03] dark:hover:bg-[#1b1c20]'
              "
              :style="activeKubor.id === item.id ? { boxShadow: `0 0 0 2px ${item.color}` } : undefined"
              @click="activeKuborId = item.id"
            >
              <img
                :src="item.avatar"
                :alt="item.name"
                class="h-11 w-11 shrink-0 rounded-xl bg-[#f5f5f2] object-contain p-1 dark:bg-[#111214]"
              />
              <div class="min-w-0">
                <div class="truncate text-sm font-bold text-zinc-950 dark:text-white">
                  {{ item.name }}
                </div>
                <div class="truncate text-xs text-zinc-500 dark:text-zinc-400">
                  {{ item.role[locale] }}
                </div>
              </div>
            </button>
          </div>

          <div
            data-testid="promo-kubor-stage"
            class="relative mt-6 overflow-hidden rounded-[32px] border border-zinc-900/[0.08] bg-white p-6 shadow-[0_18px_50px_rgba(24,24,27,0.06)] sm:p-10 dark:border-white/[0.08] dark:bg-[#1b1c20]"
          >
            <div class="grid items-center gap-8 md:grid-cols-[240px_1fr]">
              <div class="relative mx-auto flex h-52 w-52 items-center justify-center rounded-[32px] bg-[#f5f5f2] dark:bg-[#111214]">
                <svg viewBox="0 0 160 160" class="absolute inset-0 h-full w-full opacity-22" aria-hidden="true">
                  <ellipse v-if="activeKubor.shape === 'oval'" cx="80" cy="80" rx="58" ry="48" :fill="activeKubor.color" />
                  <path
                    v-else-if="activeKubor.shape === 'triangle'"
                    d="M 71 42 Q 80 25 89 42 L 128 112 Q 137 128 119 128 L 41 128 Q 23 128 32 112 Z"
                    :fill="activeKubor.color"
                  />
                  <circle v-else-if="activeKubor.shape === 'circle'" cx="80" cy="80" r="54" :fill="activeKubor.color" />
                  <rect v-else-if="activeKubor.shape === 'rectangle'" x="26" y="34" width="108" height="92" rx="22" :fill="activeKubor.color" />
                  <path
                    v-else
                    d="M46 118h66a24 24 0 0 0 4-47 32 32 0 0 0-62-7 22 22 0 0 0-8 54Z"
                    :fill="activeKubor.color"
                  />
                </svg>
                <img
                  :src="activeKubor.avatar"
                  :alt="activeKubor.name"
                  class="relative z-10 h-36 w-36 object-contain drop-shadow-sm"
                />
              </div>

              <div>
                <div class="flex flex-wrap items-baseline gap-3">
                  <h3 class="text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
                    {{ activeKubor.name }}
                  </h3>
                  <span
                    class="text-xs font-semibold tracking-wide"
                    :style="{ color: activeKubor.color }"
                  >
                    {{ activeKubor.shapeLabel[locale] }} · {{ activeKubor.role[locale] }}
                  </span>
                </div>

                <p class="mt-3 text-base leading-relaxed text-zinc-700 dark:text-zinc-200">
                  {{ activeKubor.tagline[locale] }}
                </p>

                <p class="mt-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {{ activeKubor.trait[locale] }}
                </p>

                <div class="mt-6 space-y-2.5 rounded-2xl bg-[#f5f5f2] p-4 dark:bg-[#111214]">
                  <div class="flex justify-end">
                    <div class="rounded-2xl bg-zinc-900 px-3.5 py-2 text-xs text-white dark:bg-[#02A3FE]">
                      {{ activeKubor.samplePrompt[locale] }}
                    </div>
                  </div>
                  <div class="flex items-start gap-2.5">
                    <img
                      :src="activeKubor.avatar"
                      :alt="activeKubor.name"
                      class="h-7 w-7 shrink-0 rounded-full bg-white object-contain p-0.5 dark:bg-[#1b1c20]"
                    />
                    <div class="rounded-2xl bg-white px-3.5 py-2 text-xs leading-relaxed text-zinc-800 shadow-xs dark:bg-[#1b1c20] dark:text-zinc-200">
                      {{ activeKubor.sampleLine[locale] }}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Pricing Section (Grow your Kubo World) -->
      <section id="pricing" data-testid="promo-pricing-section" class="mx-auto max-w-6xl scroll-mt-16 px-5 py-20 sm:px-8">
        <div class="mx-auto max-w-2xl text-center">
          <p class="text-xs font-semibold tracking-wide text-[#02A3FE]">
            {{ copy.pricingEyebrow }}
          </p>
          <h2 class="mt-2 text-balance text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
            {{ copy.pricingTitle }}
          </h2>
          <p class="mt-3 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            {{ copy.pricingSubtitle }}
          </p>
        </div>

        <div class="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article
            v-for="plan in PROMO_PRICING_PLANS"
            :key="plan.id"
            :data-testid="`promo-pricing-plan-${plan.id}`"
            class="relative flex cursor-pointer flex-col overflow-hidden rounded-[28px] border bg-white p-5 shadow-[0_2px_12px_rgba(24,24,27,0.05)] transition duration-200 dark:bg-[#1b1c20]"
            :class="selectedPlan === plan.id
              ? 'border-[#02A3FE] ring-2 ring-[#02A3FE]/25'
              : 'border-zinc-900/8 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(24,24,27,0.10)] dark:border-white/10'"
            @click="selectedPlan = plan.id"
          >
            <span
              v-if="plan.featured"
              class="absolute top-4 right-5 text-[11px] font-bold tracking-wide text-[#02A3FE]"
            >
              {{ copy.pricingPopular }}
            </span>

            <div class="mx-auto h-36 w-36 sm:h-40 sm:w-40">
              <img :src="plan.image" :alt="plan.name" class="h-full w-full object-contain" />
            </div>

            <div class="mt-4 flex items-end justify-between gap-3">
              <h3 class="text-xl font-bold tracking-tight text-zinc-950 dark:text-white">
                {{ plan.name }}
              </h3>
              <div class="text-right tabular-nums">
                <span class="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">{{ plan.price }}</span>
                <span class="ml-1 text-xs text-zinc-400">{{ copy.pricingPerMonth }}</span>
              </div>
            </div>

            <p class="mt-2 min-h-10 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {{ plan.tagline[locale] }}
            </p>

            <ul class="mt-5 flex-1 space-y-2.5">
              <li
                v-for="(feature, idx) in plan.features"
                :key="idx"
                class="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300"
              >
                <Check class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#02A3FE]" />
                <span>{{ feature[locale] }}</span>
              </li>
            </ul>

            <button
              type="button"
              :data-testid="`promo-pricing-select-${plan.id}`"
              class="mt-6 flex h-10 w-full items-center justify-center rounded-full text-xs font-semibold transition active:scale-[0.98]"
              :class="selectedPlan === plan.id
                ? 'bg-[#02A3FE] text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15'"
              @click.stop="selectedPlan = plan.id"
            >
              {{ selectedPlan === plan.id ? copy.pricingSelected : copy.pricingChoose }}
            </button>
          </article>
        </div>

        <p class="mt-8 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
          {{ copy.pricingNotice }}
        </p>
      </section>

      <!-- Client Download Section (Placeholder Buttons Without External Links) -->
      <section id="download" class="scroll-mt-16 border-t border-zinc-900/[0.06] bg-white/55 py-16 dark:border-white/[0.08] dark:bg-[#16171b]">
        <div class="mx-auto max-w-6xl px-5 sm:px-8">
          <div class="rounded-[32px] border border-zinc-900/[0.08] bg-white p-6 shadow-[0_18px_48px_rgba(24,24,27,0.06)] sm:p-10 dark:border-white/[0.08] dark:bg-[#1b1c20]">
            <div class="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div>
                <p class="text-xs font-semibold tracking-wide text-[#02A3FE]">
                  {{ copy.downloadEyebrow }}
                </p>
                <h2 class="mt-2 text-balance text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
                  {{ copy.downloadTitle }}
                </h2>
                <p class="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
                  {{ copy.downloadSubtitle }}
                </p>
              </div>

              <div class="flex flex-wrap gap-3">
                <button
                  v-for="platform in PROMO_PLATFORMS"
                  :key="platform.id"
                  type="button"
                  :data-testid="`promo-download-${platform.id}`"
                  class="inline-flex h-12 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full px-6 text-sm font-semibold transition active:scale-[0.99]"
                  :class="
                    platform.id === 'windows'
                      ? 'bg-zinc-950 text-white hover:bg-[#02A3FE] dark:bg-[#02A3FE] dark:hover:bg-[#0091e4]'
                      : 'border border-zinc-900/15 bg-[#f5f5f2] text-zinc-900 hover:border-[#02A3FE] hover:text-[#02A3FE] dark:border-white/15 dark:bg-[#111214] dark:text-white dark:hover:border-[#02A3FE]'
                  "
                  @click="triggerDownloadPreview(platform.id)"
                >
                  <Laptop v-if="platform.id === 'windows'" class="h-4 w-4" />
                  <Smartphone v-else class="h-4 w-4" />
                  <span>{{ platform.buttonLabel[locale] }}</span>
                  <Download class="h-3.5 w-3.5 opacity-75" />
                </button>
              </div>
            </div>

            <div
              v-if="downloadNotice"
              data-testid="promo-download-notice"
              role="status"
              aria-live="polite"
              class="kubo-glass mt-5 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-medium text-zinc-800 dark:text-zinc-100"
            >
              <span>{{ downloadNotice }}</span>
              <button
                type="button"
                aria-label="Close notice"
                class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900/10 hover:text-zinc-800 dark:hover:bg-white/10 dark:hover:text-white"
                @click="downloadNotice = ''"
              >
                <X class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer class="border-t border-zinc-900/[0.06] py-10 dark:border-white/[0.08]">
      <div class="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-5 sm:flex-row sm:items-center sm:px-8">
        <div class="flex items-center gap-2.5">
          <img :src="kuboLogo" alt="Kubo" class="h-6 w-6 rounded-lg object-contain" />
          <span class="text-sm font-bold text-zinc-900 dark:text-white">Kubo</span>
          <span class="text-xs text-zinc-500 dark:text-zinc-400">{{ copy.footerTagline }}</span>
        </div>
        <div class="flex flex-wrap items-center gap-5 text-xs text-zinc-500 dark:text-zinc-400">
          <a
            v-for="item in copy.nav"
            :key="item.href"
            :href="item.href"
            class="hover:text-zinc-900 dark:hover:text-white"
            @click.prevent="scrollToSection(item.href)"
          >
            {{ item.label }}
          </a>
        </div>
      </div>
    </footer>
  </div>
</template>
