<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  ArrowRight,
  Bot,
  Check,
  Download,
  Eye,
  Globe,
  Laptop,
  Layers,
  Menu,
  Moon,
  Smartphone,
  Sparkles,
  Sun,
  X
} from 'lucide-vue-next'
import kuboLogo from '../assets/kubo-logo.png'
import helpSupportFamily from '../assets/kubo-help-support-family.png'
import {
  PROMO_BANNER_SRC,
  PROMO_FEATURES,
  PROMO_KUBORS,
  PROMO_PLATFORMS,
  PROMO_PRICING_PLANS,
  PROMO_SLOGAN,
  getDownloadPreviewMessage,
  type PromoKuborProfile,
  type PromoLocale,
  type PromoPlanId,
  type PromoPlatformId
} from './promo-data'

const locale = ref<PromoLocale>('zh')
const isDark = ref(false)
const mobileNavOpen = ref(false)
const activeKuborId = ref<PromoKuborProfile['id']>('kubor')
const selectedPlan = ref<PromoPlanId>('chunk')
const downloadNotice = ref('')

const activeKubor = computed(
  () => PROMO_KUBORS.find((item) => item.id === activeKuborId.value) ?? PROMO_KUBORS[0]
)

const copy = computed(() => {
  if (locale.value === 'zh') {
    return {
      nav: [
        { href: '#overview', label: '概览' },
        { href: '#workstation', label: '学习工作站' },
        { href: '#kubors', label: 'Kubor 们' },
        { href: '#pricing', label: 'Pricing' }
      ],
      headerCta: '下载体验',
      heroSlogan: PROMO_SLOGAN,
      heroSubtitle: '自由编辑你的个人学习工作站，让 Personal Learning Agent 住进画布。',
      heroPrimary: '了解工作站与 Agent',
      heroSecondary: '查看 Pricing',
      mockScheduleTitle: '今日课表',
      mockScheduleNow: '14:00 · 高等数学与建模',
      mockScheduleNext: '16:10 · 算法设计与实践',
      mockTodoTitle: '复习推进',
      mockTodoA: '整理第三章笔记要点',
      mockTodoB: '完成实验思考题',
      mockAgentLine: '已结合今日课表与笔记，在画布旁为你排好今晚两项复习步骤。',
      workstationEyebrow: 'Personal Learning Agent · 学习工作站',
      workstationTitle: '以画布为中心的学习工作站',
      workstationSubtitle: '自由摆放课表、时间与当前课程、待办、随手笔记、网页链接、图片与 GitHub 卡片，并由住在画布里的 Personal Learning Agent 协同整理与推进。',
      canvasPreviewLabel: '自由工作站画布',
      canvasObjects: ['课表', '当前课程', '待办', '随手笔记', '网页链接', '图片材料', 'GitHub'],
      agentBubbleUser: '结合今天的课表和这页笔记，帮我列两条今晚的复习待办。',
      agentBubbleReply: '已读取你的画布课表与笔记，并在旁边生成了可勾选的「复习待办」卡片。',
      kuborsTitle: '认识不同的 Kubor 们',
      kuborsSubtitle: '每一种几何轮廓，都代表一种鲜明的性格与学习陪伴风格。',
      familyCaption: '和 Kubo 与伙伴们一起，安放课表、目标与想法。',
      pricingEyebrow: 'Grow your Kubo World',
      pricingTitle: '选择适合你的 Kubo 世界',
      pricingSubtitle: '从一颗种子到一整个宇宙，用 Kubo 开启更多可能。',
      pricingPopular: '热门',
      pricingPerMonth: '/ 月',
      pricingSelected: '已选择',
      pricingChoose: '选择此档',
      pricingNotice: '仅为产品预览，不会产生购买、订阅或套餐变更。',
      downloadEyebrow: '客户端预览',
      downloadTitle: '随时进入你的 Kubo 工作站',
      downloadSubtitle: '支持 Windows 桌面端与 Android 手机 / 平板端。',
      footerTagline: PROMO_SLOGAN
    }
  }

  return {
    nav: [
      { href: '#overview', label: 'Overview' },
      { href: '#workstation', label: 'Workstation' },
      { href: '#kubors', label: 'Kubors' },
      { href: '#pricing', label: 'Pricing' }
    ],
    headerCta: 'Download',
    heroSlogan: PROMO_SLOGAN,
    heroSubtitle: 'A freely editable personal learning workstation powered by a Personal Learning Agent inside your canvas.',
    heroPrimary: 'Explore Workstation',
    heroSecondary: 'View Pricing',
    mockScheduleTitle: 'Today',
    mockScheduleNow: '14:00 · Calculus & Modeling',
    mockScheduleNext: '16:10 · Algorithm Studio',
    mockTodoTitle: 'Focus List',
    mockTodoA: 'Distill Chapter 3 notes',
    mockTodoB: 'Wrap up lab questions',
    mockAgentLine: 'Synced today’s classes and notes—your two study steps are ready beside the schedule.',
    workstationEyebrow: 'Personal Learning Agent · Workstation',
    workstationTitle: 'A Canvas-First Learning Workstation',
    workstationSubtitle: 'Freely edit schedules, live course timers, todos, quick notes, web links, images, and GitHub cards—with a Personal Learning Agent working right beside them.',
    canvasPreviewLabel: 'Editable Canvas Objects',
    canvasObjects: ['Schedule', 'Clock Course', 'Todo', 'Quick Note', 'Web Link', 'Image', 'GitHub'],
    agentBubbleUser: 'Turn today’s schedule and these notes into two study steps for tonight.',
    agentBubbleReply: 'Read your canvas context and placed an editable Todo card right next to your notes.',
    kuborsTitle: 'Meet the Kubors',
    kuborsSubtitle: 'Each geometric companion brings a distinct personality and voice to your space.',
    familyCaption: 'Bring your schedule, goals, and ideas together with Kubo and friends.',
    pricingEyebrow: 'Grow your Kubo World',
    pricingTitle: 'Choose the Kubo World that fits you',
    pricingSubtitle: 'From a single seed to a whole universe — unlock more possibilities with Kubo.',
    pricingPopular: 'Popular',
    pricingPerMonth: '/ month',
    pricingSelected: 'Selected',
    pricingChoose: 'Choose this plan',
    pricingNotice: 'Product preview only. No purchase, subscription, or plan change will be made.',
    downloadEyebrow: 'Client Preview',
    downloadTitle: 'Bring Kubo to Your Desk and Pocket',
    downloadSubtitle: 'Available as Windows Desktop and Android builds.',
    footerTagline: PROMO_SLOGAN
  }
})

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
    <!-- Top Bar: 3-Zone Single-Line Contract -->
    <header class="sticky top-0 z-40 border-b border-zinc-900/[0.06] bg-[#f5f5f2]/85 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#111214]/85">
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
            class="whitespace-nowrap text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            @click.prevent="scrollToSection(item.href)"
          >
            {{ item.label }}
          </a>
        </nav>

        <div class="flex shrink-0 items-center gap-2">
          <button
            type="button"
            data-testid="promo-lang-toggle"
            class="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-zinc-900/10 bg-white/80 px-3 text-xs font-semibold text-zinc-700 transition hover:bg-white dark:border-white/12 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="toggleLocale"
          >
            <Globe class="h-3.5 w-3.5 text-[#02A3FE]" />
            <span>{{ locale === 'zh' ? 'EN' : '中文' }}</span>
          </button>

          <button
            type="button"
            data-testid="promo-theme-toggle"
            :aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
            class="inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-900/10 bg-white/80 text-zinc-700 transition hover:bg-white dark:border-white/12 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" class="h-4 w-4" />
            <Moon v-else class="h-4 w-4" />
          </button>

          <a
            href="#download"
            class="hidden h-9 items-center whitespace-nowrap rounded-full bg-[#02A3FE] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0091e4] sm:inline-flex"
            @click.prevent="scrollToSection('#download')"
          >
            {{ copy.headerCta }}
          </a>

          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-900/10 bg-white/80 text-zinc-700 md:hidden dark:border-white/12 dark:bg-white/5 dark:text-zinc-200"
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
      <!-- Hero: "Kubo your world" + Interactive Workstation & Personal Learning Agent Stage -->
      <section id="overview" class="kubo-dot-grid relative overflow-hidden border-b border-zinc-900/[0.06] dark:border-white/[0.08]">
        <div class="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-14 pb-20 sm:px-8 lg:grid-cols-[0.95fr_1.05fr] lg:pt-20 lg:pb-24">
          <div class="max-w-xl">
            <h1 class="text-[clamp(2.5rem,5vw,4.25rem)] font-extrabold leading-[1.08] tracking-tight text-zinc-950 dark:text-white">
              {{ copy.heroSlogan }}
            </h1>
            <p class="mt-5 text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-300">
              {{ copy.heroSubtitle }}
            </p>
            <div class="mt-8 flex flex-wrap items-center gap-3.5">
              <a
                href="#workstation"
                class="inline-flex h-12 items-center gap-2 rounded-full bg-zinc-950 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-[#02A3FE] dark:bg-[#02A3FE] dark:hover:bg-[#0091e4]"
                @click.prevent="scrollToSection('#workstation')"
              >
                <span>{{ copy.heroPrimary }}</span>
                <ArrowRight class="h-4 w-4" />
              </a>
              <a
                href="#pricing"
                class="kubo-glass inline-flex h-12 items-center rounded-full px-6 text-sm font-semibold text-zinc-800 transition hover:scale-[1.01] dark:text-zinc-100"
                @click.prevent="scrollToSection('#pricing')"
              >
                {{ copy.heroSecondary }}
              </a>
            </div>
          </div>

          <!-- Workstation + Personal Learning Agent Composition -->
          <div class="relative mx-auto w-full max-w-[560px]">
            <div class="kubo-glass overflow-hidden rounded-[28px] border border-white/80 p-4 shadow-[0_24px_60px_rgba(24,24,27,0.12)] dark:border-white/10 dark:shadow-[0_28px_70px_rgba(0,0,0,0.5)]">
              <div class="kubo-soft-grid rounded-[20px] border border-zinc-900/[0.06] p-4 dark:border-white/[0.08]">
                <div class="grid gap-3 sm:grid-cols-2">
                  <div class="rounded-2xl bg-white p-3.5 shadow-xs dark:bg-[#1b1c20]">
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-bold text-zinc-900 dark:text-zinc-100">{{ copy.mockScheduleTitle }}</span>
                      <span class="h-2 w-2 rounded-full bg-[#02A3FE]"></span>
                    </div>
                    <p class="mt-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">{{ copy.mockScheduleNow }}</p>
                    <p class="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{{ copy.mockScheduleNext }}</p>
                  </div>

                  <div class="rounded-2xl bg-white p-3.5 shadow-xs dark:bg-[#1b1c20]">
                    <span class="text-xs font-bold text-zinc-900 dark:text-zinc-100">{{ copy.mockTodoTitle }}</span>
                    <ul class="mt-2.5 space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                      <li class="flex items-center gap-2">
                        <span class="h-3.5 w-3.5 rounded-md border border-[#02A3FE] bg-[#02A3FE]/15"></span>
                        <span class="truncate">{{ copy.mockTodoA }}</span>
                      </li>
                      <li class="flex items-center gap-2">
                        <span class="h-3.5 w-3.5 rounded-md border border-zinc-300 dark:border-zinc-600"></span>
                        <span class="truncate">{{ copy.mockTodoB }}</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <!-- Decorative Canvas Visual Card -->
                <div class="mt-3 overflow-hidden rounded-2xl border border-zinc-900/[0.05] dark:border-white/[0.06]">
                  <img
                    :src="PROMO_BANNER_SRC"
                    alt="Kubo companions decorative artwork"
                    class="h-36 w-full object-cover object-center"
                  />
                </div>
              </div>
            </div>

            <!-- Floating Personal Learning Agent Capsule -->
            <div class="kubo-capsule-glass mt-4 ml-auto flex max-w-[360px] items-start gap-3 rounded-3xl p-3.5 sm:-mt-8 sm:mr-3">
              <img
                :src="PROMO_KUBORS[0].avatar"
                alt="Kubor"
                class="h-9 w-9 shrink-0 rounded-full bg-white object-contain p-0.5 shadow-xs dark:bg-[#1b1c20]"
              />
              <div class="min-w-0">
                <p class="text-[11px] font-bold text-[#02A3FE]">Kubor · Personal Learning Agent</p>
                <p class="mt-0.5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
                  {{ copy.mockAgentLine }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Core Selling Point: Freely Editable Learning Workstation & Personal Learning Agent -->
      <section id="workstation" class="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div class="max-w-2xl">
          <p class="text-xs font-semibold tracking-wide text-[#02A3FE]">
            {{ copy.workstationEyebrow }}
          </p>
          <h2 class="mt-2 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
            {{ copy.workstationTitle }}
          </h2>
          <p class="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-300">
            {{ copy.workstationSubtitle }}
          </p>
        </div>

        <div class="mt-10 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <!-- Interactive-feeling Workstation Canvas + Agent Illustration -->
          <div class="kubo-soft-grid flex flex-col justify-between rounded-[28px] border border-zinc-900/[0.08] p-6 dark:border-white/[0.08]">
            <div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {{ copy.canvasPreviewLabel }}
                </span>
                <span class="text-xs font-semibold text-[#02A3FE]">Personal Learning Agent</span>
              </div>

              <div class="mt-4 flex flex-wrap gap-2">
                <span
                  v-for="obj in copy.canvasObjects"
                  :key="obj"
                  class="rounded-xl border border-zinc-900/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 shadow-2xs dark:border-white/[0.08] dark:bg-[#1b1c20] dark:text-zinc-200"
                >
                  {{ obj }}
                </span>
              </div>
            </div>

            <div class="mt-8 space-y-3 rounded-2xl border border-zinc-900/[0.06] bg-white/95 p-4 shadow-xs dark:border-white/[0.08] dark:bg-[#1b1c20]/95">
              <div class="flex justify-end">
                <div class="max-w-[85%] rounded-2xl bg-zinc-900 px-3.5 py-2 text-xs leading-relaxed text-white dark:bg-[#02A3FE]">
                  {{ copy.agentBubbleUser }}
                </div>
              </div>
              <div class="flex items-start gap-2.5">
                <img
                  :src="PROMO_KUBORS[0].avatar"
                  alt="Kubor"
                  class="h-7 w-7 shrink-0 rounded-full bg-[#f5f5f2] object-contain p-0.5 dark:bg-[#111214]"
                />
                <div class="rounded-2xl bg-[#f5f5f2] px-3.5 py-2 text-xs leading-relaxed text-zinc-800 dark:bg-[#111214] dark:text-zinc-200">
                  {{ copy.agentBubbleReply }}
                </div>
              </div>
            </div>
          </div>

          <!-- 4 Core Capability Cards -->
          <div class="grid gap-4 sm:grid-cols-2">
            <article
              v-for="feature in PROMO_FEATURES"
              :key="feature.id"
              class="flex flex-col justify-between rounded-[24px] border border-zinc-900/[0.08] bg-white p-5 shadow-[0_6px_24px_rgba(24,24,27,0.04)] dark:border-white/[0.08] dark:bg-[#1b1c20]"
            >
              <div>
                <span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#02A3FE]/10 text-[#02A3FE] dark:bg-[#02A3FE]/15">
                  <Bot v-if="feature.id === 'agent'" class="h-5 w-5" />
                  <Layers v-else-if="feature.id === 'canvas'" class="h-5 w-5" />
                  <Sparkles v-else-if="feature.id === 'memory'" class="h-5 w-5" />
                  <Eye v-else class="h-5 w-5" />
                </span>
                <h3 class="mt-4 text-base font-bold text-zinc-950 dark:text-white">
                  {{ feature.title[locale] }}
                </h3>
                <p class="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {{ feature.description[locale] }}
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- Interactive Kubor Showcase (with Rounded-Corner Kubi Backdrop) -->
      <section id="kubors" class="border-y border-zinc-900/[0.06] bg-white/55 py-20 dark:border-white/[0.08] dark:bg-[#16171b]">
        <div class="mx-auto max-w-6xl px-5 sm:px-8">
          <div class="max-w-2xl">
            <h2 class="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
              {{ copy.kuborsTitle }}
            </h2>
            <p class="mt-2.5 text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-300">
              {{ copy.kuborsSubtitle }}
            </p>
          </div>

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
                <!-- Geometric Silhouette Backdrop with Rounded Corners for Kubi -->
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
                <div class="flex flex-wrap items-center gap-3">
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

          <!-- Support & Help Waving Companions Family Showcase -->
          <div class="mt-8 overflow-hidden rounded-[28px] border border-zinc-900/[0.08] bg-white px-6 pt-5 pb-4 text-center shadow-[0_10px_30px_rgba(24,24,27,0.04)] dark:border-white/[0.08]">
            <p class="text-xs font-medium text-zinc-500">
              {{ copy.familyCaption }}
            </p>
            <img
              :src="helpSupportFamily"
              alt="Kubo and Kubor companions waving"
              class="mx-auto mt-2 h-36 w-full max-w-2xl object-cover object-[50%_68%] sm:h-48"
            />
          </div>
        </div>
      </section>

      <!-- Pricing Section (Referenced from built-in KuboPricingPage.vue) -->
      <section id="pricing" data-testid="promo-pricing-section" class="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div class="mx-auto max-w-2xl text-center">
          <div class="inline-flex items-center gap-1.5 rounded-full bg-[#02A3FE]/10 px-3 py-1 text-xs font-semibold text-[#02A3FE] dark:bg-[#02A3FE]/15">
            <Sparkles class="h-3.5 w-3.5" />
            <span>{{ copy.pricingEyebrow }}</span>
          </div>
          <h2 class="mt-4 text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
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
              class="absolute top-4 right-4 rounded-full bg-[#02A3FE] px-2.5 py-1 text-[10px] font-bold text-white"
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
              <div class="text-right">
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

      <!-- Concise Download Showcase (Placeholder UI Only) -->
      <section id="download" class="border-t border-zinc-900/[0.06] bg-white/55 py-16 dark:border-white/[0.08] dark:bg-[#16171b]">
        <div class="mx-auto max-w-6xl px-5 sm:px-8">
          <div class="rounded-[32px] border border-zinc-900/[0.08] bg-white p-6 shadow-[0_18px_48px_rgba(24,24,27,0.06)] sm:p-10 dark:border-white/[0.08] dark:bg-[#1b1c20]">
            <div class="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div>
                <p class="text-xs font-semibold tracking-wide text-[#02A3FE]">
                  {{ copy.downloadEyebrow }}
                </p>
                <h2 class="mt-2 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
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
                  class="inline-flex h-12 items-center gap-2.5 rounded-full px-6 text-sm font-semibold transition active:scale-[0.99]"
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
