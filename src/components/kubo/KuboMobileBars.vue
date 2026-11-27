<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  Calendar,
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  HelpCircle,
  Home,
  ImagePlus,
  Inbox,
  Link2,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  X
} from 'lucide-vue-next'
import type { CanvasCardType } from '../../core/kubo-canvas'
import type { KuboOrbState } from '../../core/kubo-lottie'
import KuboOrb from './KuboOrb.vue'
import KuboTopLeftProfile from './KuboTopLeftProfile.vue'

type SettingsJumpSection = 'persona' | 'support'

const props = withDefaults(defineProps<{
  displayName: string
  userName?: string
  agentName?: string
  avatarTone: string
  userAvatarUrl?: string
  isAuthenticated: boolean
  orbMood: KuboOrbState
  unreadCount: number
  searchQuery: string
  matchCount?: number
  activeMatchIndex?: number
  isEditing: boolean
  swapActions: boolean
  activePage: 'home' | 'inbox'
  canScreenCapture?: boolean
}>(), {
  agentName: 'Kubor',
  matchCount: 0,
  activeMatchIndex: 0,
  canScreenCapture: false
})

const emit = defineEmits<{
  'open-hub': [section?: SettingsJumpSection]
  'open-pricing': []
  'open-chat': []
  'update:searchQuery': [value: string]
  'step-match': [delta: -1 | 1]
  'update:isEditing': [value: boolean]
  'update:activePage': [page: 'home' | 'inbox']
  'add-card': [payload: { type: CanvasCardType; overrides?: Record<string, unknown> }]
  'add-link': []
  'add-image': []
  'trigger-capture': []
}>()

const searchOpen = ref(false)
const addSheetOpen = ref(false)
const profileMenuOpen = ref(false)
const searchInputRef = ref<HTMLInputElement | null>(null)
const profileMenuRef = ref<HTMLElement | null>(null)
const bottomBarWrapRef = ref<HTMLElement | null>(null)

const displayMatchPosition = computed(() => {
  if (props.matchCount <= 1) return ''
  return `${props.activeMatchIndex + 1}/${props.matchCount}`
})

async function openSearchMode() {
  addSheetOpen.value = false
  profileMenuOpen.value = false
  if (props.activePage !== 'home') {
    emit('update:activePage', 'home')
  }
  searchOpen.value = true
  await nextTick()
  searchInputRef.value?.focus()
}

function closeSearch() {
  searchOpen.value = false
  emit('update:searchQuery', '')
}

function toggleAddSheet() {
  searchOpen.value = false
  profileMenuOpen.value = false
  if (props.activePage !== 'home') {
    emit('update:activePage', 'home')
  }
  addSheetOpen.value = !addSheetOpen.value
}

function triggerAdd(type: CanvasCardType, overrides?: Record<string, unknown>) {
  emit('add-card', { type, overrides })
  addSheetOpen.value = false
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node | null
  if (!target) return
  if (profileMenuOpen.value && profileMenuRef.value && !profileMenuRef.value.contains(target)) {
    profileMenuOpen.value = false
  }
  if (bottomBarWrapRef.value && !bottomBarWrapRef.value.contains(target)) {
    if (addSheetOpen.value) addSheetOpen.value = false
    if (searchOpen.value) closeSearch()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
})
</script>

<template>
  <!-- Top Progressive Edge Blur Scrim -->
  <div
    aria-hidden="true"
    class="kubo-progressive-blur-top pointer-events-none fixed inset-x-0 top-0 z-20 h-24 lg:hidden"
  ></div>

  <!-- Bottom Progressive Edge Blur Scrim -->
  <div
    aria-hidden="true"
    class="kubo-progressive-blur-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 h-28 lg:hidden"
  ></div>

  <!-- Mobile & Tablet Top Bar: Avatar Left + Animated Home ↔ Inbox Pills -->
  <header class="pointer-events-none fixed top-0 inset-x-0 z-30 flex items-center gap-2.5 px-4 pt-3 pb-2 lg:hidden">
    <!-- Top-Left Circular Avatar + Liquid Glass Popover Menu -->
    <div ref="profileMenuRef" class="pointer-events-auto relative shrink-0">
      <KuboTopLeftProfile
        :display-name="displayName"
        :user-name="userName"
        :avatar-tone="avatarTone"
        :user-avatar-url="userAvatarUrl"
        :is-authenticated="isAuthenticated"
        :compact="true"
        @open-hub="profileMenuOpen = !profileMenuOpen; addSheetOpen = false"
      />

      <Transition
        enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        enter-from-class="opacity-0 -translate-y-2 scale-95"
        enter-to-class="opacity-100 translate-y-0 scale-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-y-0 scale-100"
        leave-to-class="opacity-0 -translate-y-1 scale-95"
      >
        <div
          v-if="profileMenuOpen"
          data-testid="mobile-profile-popover"
          class="kubo-glass absolute top-full left-0 z-40 mt-2 w-52 rounded-3xl p-2 text-zinc-900 dark:text-zinc-100"
        >
          <div class="px-3 py-2">
            <p class="truncate text-sm font-semibold text-zinc-900 dark:text-white">{{ displayName }}</p>
            <p class="text-[11px] text-zinc-500 dark:text-zinc-400">Kubo 个人空间</p>
          </div>
          <div class="my-1 border-t border-zinc-900/6 dark:border-white/10"></div>
          <button
            type="button"
            data-testid="popover-open-settings"
            class="flex min-h-[42px] w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="profileMenuOpen = false; emit('open-hub', 'persona')"
          >
            <Settings class="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            <span>Settings</span>
          </button>
          <button
            type="button"
            data-testid="popover-open-pricing"
            class="flex min-h-[42px] w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="profileMenuOpen = false; emit('open-pricing')"
          >
            <Sparkles class="h-4 w-4 text-[#02A3FE]" />
            <span>Pricing</span>
          </button>
          <button
            type="button"
            data-testid="popover-open-support"
            class="flex min-h-[42px] w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="profileMenuOpen = false; emit('open-hub', 'support')"
          >
            <HelpCircle class="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            <span>Help &amp; Support</span>
          </button>
        </div>
      </Transition>
    </div>

    <!-- Full-Width Animated State Machine Pills: Home ↔ Inbox -->
    <nav aria-label="页面切换" class="pointer-events-auto flex min-w-0 flex-1 items-center gap-2">
      <button
        type="button"
        data-testid="mobile-home-tab"
        aria-label="Home"
        class="kubo-capsule-glass flex h-11 items-center justify-center rounded-full transition-[flex-grow,flex-basis,padding,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
        :class="activePage === 'home' ? 'flex-1 px-4 text-zinc-950 gap-2 dark:text-white' : 'w-11 shrink-0 px-0 text-zinc-500 dark:text-zinc-400'"
        @click="emit('update:activePage', 'home')"
      >
        <Home class="h-4 w-4 shrink-0 transition-transform duration-300" :class="activePage === 'home' ? 'scale-105' : 'scale-95'" />
        <span
          class="overflow-hidden whitespace-nowrap text-ellipsis text-sm font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-left"
          :class="activePage === 'home' ? 'max-w-[76px] opacity-100 scale-100' : 'max-w-0 opacity-0 scale-75'"
        >
          Home
        </span>
      </button>

      <button
        type="button"
        data-testid="mobile-inbox-tab"
        aria-label="Inbox"
        class="kubo-capsule-glass relative flex h-11 items-center justify-center rounded-full transition-[flex-grow,flex-basis,padding,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
        :class="activePage === 'inbox' ? 'flex-1 px-4 text-zinc-950 gap-2 dark:text-white' : 'w-11 shrink-0 px-0 text-zinc-500 dark:text-zinc-400'"
        @click="emit('update:activePage', 'inbox')"
      >
        <Inbox class="h-4 w-4 shrink-0 transition-transform duration-300" :class="activePage === 'inbox' ? 'scale-105' : 'scale-95'" />
        <span
          class="overflow-hidden whitespace-nowrap text-ellipsis text-sm font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-left"
          :class="activePage === 'inbox' ? 'max-w-[76px] opacity-100 scale-100' : 'max-w-0 opacity-0 scale-75'"
        >
          Inbox
        </span>
        <span
          v-if="unreadCount > 0"
          class="absolute -top-0.5 -right-0.5 flex min-w-4 h-4 items-center justify-center rounded-full bg-[#02A3FE] px-1 text-[10px] font-bold text-white tabular-nums"
        >
          {{ unreadCount > 9 ? '9+' : unreadCount }}
        </span>
      </button>
    </nav>
  </header>

  <!-- Mobile & Tablet Liquid Glass Bottom Bar (Inline Search Morphing State Machine) -->
  <div ref="bottomBarWrapRef" class="pointer-events-none fixed bottom-0 inset-x-0 z-30 flex flex-col gap-2.5 px-4 pb-4 pt-2 lg:hidden">
    <!-- Liquid Glass Add / Edit Action Sheet -->
    <Transition
      enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 translate-y-3 scale-95"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 translate-y-2 scale-95"
    >
      <div
        v-if="addSheetOpen"
        data-testid="mobile-add-sheet"
        class="pointer-events-auto kubo-glass mx-auto w-full max-w-sm rounded-3xl p-2"
      >
        <div class="grid grid-cols-2 gap-1">
          <button type="button" class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="triggerAdd('schedule')">
            <Calendar class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 课表卡片
          </button>
          <button type="button" class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="triggerAdd('clock-course')">
            <Clock class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 当前课程
          </button>
          <button type="button" class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="triggerAdd('goal')">
            <Target class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 学习目标
          </button>
          <button type="button" class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="triggerAdd('material', { title: '随手笔记', material: { kind: 'note', summary: '' } })">
            <FileText class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 随手笔记
          </button>
          <button type="button" class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="emit('add-link'); addSheetOpen = false">
            <Link2 class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 放入链接
          </button>
          <button type="button" class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10" @click="emit('add-image'); addSheetOpen = false">
            <ImagePlus class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 放入图片
          </button>
        </div>

        <button
          v-if="canScreenCapture"
          type="button"
          class="mt-1 flex min-h-[42px] w-full items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
          @click="emit('trigger-capture'); addSheetOpen = false"
        >
          <Camera class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> 截取或识别图片
        </button>

        <div class="my-1.5 border-t border-zinc-900/6 dark:border-white/10"></div>
        <button
          type="button"
          data-testid="mobile-toggle-edit-controls"
          class="flex min-h-[42px] w-full items-center justify-between rounded-2xl px-3 text-left text-xs font-semibold transition"
          :class="isEditing ? 'bg-[#02A3FE] text-white' : 'text-zinc-900 hover:bg-white/75 dark:text-zinc-100 dark:hover:bg-white/10'"
          @click="emit('update:isEditing', !isEditing); addSheetOpen = false"
        >
          <span class="inline-flex items-center gap-2">
            <SlidersHorizontal class="h-4 w-4" />
            {{ isEditing ? '退出调整卡片' : '调整卡片大小与删除' }}
          </span>
        </button>
      </div>
    </Transition>

    <!-- Main 3-Slot Liquid Glass Bar (Mirrors Home ↔ Inbox state machine: Search + Kubor squeeze left; right pill expands to Search Capsule) -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 translate-y-2"
    >
      <div
        v-if="!isEditing"
        data-testid="mobile-bottom-bar"
        class="pointer-events-auto mx-auto flex w-full max-w-md items-center gap-2"
      >
        <!-- Slot A (Left): Search (if !swapActions) OR Add (if swapActions) -->
        <div
          class="kubo-capsule-glass flex h-11 min-w-0 items-center overflow-hidden rounded-full transition-[flex-grow,flex-basis,padding,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="[
            'order-1',
            !swapActions && searchOpen
              ? 'grow basis-0 gap-1.5 pr-1.5 pl-3.5 text-zinc-900 dark:text-zinc-100'
              : 'grow-0 basis-11 shrink-0 justify-center px-0 text-zinc-800 dark:text-zinc-100',
            swapActions && !searchOpen && addSheetOpen ? 'ring-2 ring-[#02A3FE]/45 text-[#02A3FE]' : ''
          ]"
        >
          <template v-if="swapActions">
            <button
              type="button"
              data-testid="mobile-add-button"
              aria-label="添加对象或调整卡片"
              :aria-expanded="addSheetOpen"
              class="flex h-full w-full items-center justify-center rounded-full transition active:scale-95"
              @click="toggleAddSheet"
            >
              <Plus class="h-5 w-5 shrink-0 transition-transform duration-200" :class="addSheetOpen ? 'rotate-45' : ''" />
            </button>
          </template>
          <template v-else>
            <button
              v-if="!searchOpen"
              type="button"
              data-testid="mobile-search-button"
              aria-label="搜索画布内容"
              class="flex h-full w-full items-center justify-center rounded-full transition active:scale-95"
              @click="openSearchMode"
            >
              <Search class="h-4.5 w-4.5" />
            </button>
            <template v-else>
              <input
                ref="searchInputRef"
                :value="searchQuery"
                type="text"
                data-testid="mobile-search-input"
                placeholder="搜索课表、目标、笔记..."
                class="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
                @input="emit('update:searchQuery', ($event.target as HTMLInputElement).value)"
              />
              <template v-if="matchCount > 1">
                <span data-testid="search-match-counter" class="shrink-0 font-mono-tabular text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {{ displayMatchPosition }}
                </span>
                <button type="button" aria-label="上一个" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6" @click="emit('step-match', -1)"><ChevronUp class="h-3.5 w-3.5" /></button>
                <button type="button" aria-label="下一个" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6" @click="emit('step-match', 1)"><ChevronDown class="h-3.5 w-3.5" /></button>
              </template>
              <button type="button" aria-label="关闭" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6" @click="closeSearch"><X class="h-3.5 w-3.5" /></button>
            </template>
          </template>
        </div>

        <!-- Slot B (Middle): Ask Kubor Pill -->
        <button
          type="button"
          data-testid="mobile-ask-kubor"
          class="kubo-capsule-glass order-2 flex h-11 min-w-0 items-center overflow-hidden rounded-full text-left transition-[flex-grow,flex-basis,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
          :class="searchOpen
            ? 'grow-0 basis-11 shrink-0 justify-start pl-1.5 pr-0'
            : 'grow basis-0 gap-2.5 pr-4 pl-1.5'"
          @click="addSheetOpen = false; profileMenuOpen = false; emit('open-chat')"
        >
          <KuboOrb size="sm" :interactive="false" :mood="orbMood" class="shrink-0" />
          <span
            class="overflow-hidden whitespace-nowrap text-ellipsis text-sm font-medium text-zinc-600 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-left dark:text-zinc-300"
            :class="searchOpen ? 'max-w-0 opacity-0 scale-75' : 'max-w-[160px] opacity-100 scale-100'"
          >
            Ask {{ agentName }}...
          </span>
        </button>

        <!-- Slot C (Right): Add (if !swapActions) OR Search (if swapActions) -->
        <div
          class="kubo-capsule-glass flex h-11 min-w-0 items-center overflow-hidden rounded-full transition-[flex-grow,flex-basis,padding,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="[
            'order-3',
            swapActions && searchOpen
              ? 'grow basis-0 gap-1.5 pr-1.5 pl-3.5 text-zinc-900 dark:text-zinc-100'
              : 'grow-0 basis-11 shrink-0 justify-center px-0 text-zinc-800 dark:text-zinc-100',
            !swapActions && !searchOpen && addSheetOpen ? 'ring-2 ring-[#02A3FE]/45 text-[#02A3FE]' : ''
          ]"
        >
          <template v-if="!swapActions">
            <button
              type="button"
              data-testid="mobile-add-button"
              aria-label="添加对象或调整卡片"
              :aria-expanded="addSheetOpen"
              class="flex h-full w-full items-center justify-center rounded-full transition active:scale-95"
              @click="toggleAddSheet"
            >
              <Plus class="h-5 w-5 shrink-0 transition-transform duration-200" :class="addSheetOpen ? 'rotate-45' : ''" />
            </button>
          </template>
          <template v-else>
            <button
              v-if="!searchOpen"
              type="button"
              data-testid="mobile-search-button"
              aria-label="搜索画布内容"
              class="flex h-full w-full items-center justify-center rounded-full transition active:scale-95"
              @click="openSearchMode"
            >
              <Search class="h-4.5 w-4.5" />
            </button>
            <template v-else>
              <input
                ref="searchInputRef"
                :value="searchQuery"
                type="text"
                data-testid="mobile-search-input"
                placeholder="搜索课表、目标、笔记..."
                class="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
                @input="emit('update:searchQuery', ($event.target as HTMLInputElement).value)"
              />
              <template v-if="matchCount > 1">
                <span data-testid="search-match-counter" class="shrink-0 font-mono-tabular text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {{ displayMatchPosition }}
                </span>
                <button type="button" aria-label="上一个" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6" @click="emit('step-match', -1)"><ChevronUp class="h-3.5 w-3.5" /></button>
                <button type="button" aria-label="下一个" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6" @click="emit('step-match', 1)"><ChevronDown class="h-3.5 w-3.5" /></button>
              </template>
              <button type="button" aria-label="关闭" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6" @click="closeSearch"><X class="h-3.5 w-3.5" /></button>
            </template>
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>
