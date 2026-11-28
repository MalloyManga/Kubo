<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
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
  Save,
  Search,
  Settings,
  Sparkles,
  Target,
  X
} from 'lucide-vue-next'
import type { CanvasCardType } from '../../core/kubo-canvas'
import type { KuboOrbState } from '../../core/kubo-lottie'
import KuboOrb from './KuboOrb.vue'
import KuboTopLeftProfile from './KuboTopLeftProfile.vue'

type SettingsJumpSection = 'persona' | 'support'
const { t } = useI18n()

const props = withDefaults(defineProps<{
  displayName: string
  userName?: string
  agentName?: string
  agentAvatarUrl?: string
  avatarTone: string
  userAvatarUrl?: string
  isAuthenticated: boolean
  orbMood: KuboOrbState
  unreadCount: number
  searchQuery: string
  matchCount?: number
  activeMatchIndex?: number
  isEditing: boolean
  operateDirty?: boolean
  paletteCloseSignal?: number
  resizeDockOpen?: boolean
  swapActions: boolean
  activePage: 'home' | 'inbox'
  canScreenCapture?: boolean
}>(), {
  agentName: 'Kubor',
  agentAvatarUrl: undefined,
  matchCount: 0,
  activeMatchIndex: 0,
  operateDirty: false,
  paletteCloseSignal: 0,
  resizeDockOpen: false,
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

const addButtonLabel = computed(() => {
  if (!props.isEditing) return t('canvas.operateAdd')
  return props.operateDirty ? t('canvas.operateSaveExit') : t('canvas.operateExit')
})

watch(() => props.paletteCloseSignal, () => {
  addSheetOpen.value = false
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
  if (props.isEditing) {
    if (props.operateDirty || addSheetOpen.value) {
      emit('update:isEditing', false)
      addSheetOpen.value = false
    } else {
      addSheetOpen.value = true
    }
    return
  }
  emit('update:isEditing', true)
  addSheetOpen.value = true
}

function triggerAdd(type: CanvasCardType, overrides?: Record<string, unknown>) {
  emit('add-card', { type, overrides })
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
  <div aria-hidden="true"
    class="kubo-progressive-blur-top pointer-events-none fixed inset-x-0 top-0 z-20 h-24"></div>

  <!-- Bottom Progressive Edge Blur Scrim -->
  <div aria-hidden="true"
    class="kubo-progressive-blur-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 h-28"></div>

  <!-- Mobile & Tablet Top Bar: Avatar Left + Animated Home ↔ Inbox Pills -->
  <header class="pointer-events-none fixed top-0 inset-x-0 z-30 flex items-center gap-2.5 px-4 pt-3 pb-2">
    <!-- Top-Left Circular Avatar + Liquid Glass Popover Menu -->
    <div ref="profileMenuRef" class="pointer-events-auto relative shrink-0">
      <KuboTopLeftProfile :display-name="displayName" :user-name="userName" :avatar-tone="avatarTone"
        :user-avatar-url="userAvatarUrl" :is-authenticated="isAuthenticated" :compact="true"
        @open-hub="profileMenuOpen = !profileMenuOpen; addSheetOpen = false" />

      <Transition enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        enter-from-class="opacity-0 -translate-y-2 scale-95" enter-to-class="opacity-100 translate-y-0 scale-100"
        leave-active-class="transition duration-150 ease-in" leave-from-class="opacity-100 translate-y-0 scale-100"
        leave-to-class="opacity-0 -translate-y-1 scale-95">
        <div v-if="profileMenuOpen" data-testid="mobile-profile-popover"
          class="kubo-glass absolute top-full left-0 z-40 mt-2 w-52 rounded-3xl p-2 text-zinc-900 dark:text-zinc-100">
          <div class="px-3 py-2">
            <p class="truncate text-sm font-semibold text-zinc-900 dark:text-white">{{ displayName }}</p>
            <p class="text-[11px] text-zinc-500 dark:text-zinc-400">{{ t('nav.personalSpace') }}</p>
          </div>
          <div class="my-1 border-t border-zinc-900/6 dark:border-white/10"></div>
          <button type="button" data-testid="popover-open-settings"
            class="flex min-h-[42px] w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="profileMenuOpen = false; emit('open-hub', 'persona')">
            <Settings class="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            <span>{{ t('nav.settings') }}</span>
          </button>
          <button type="button" data-testid="popover-open-pricing"
            class="flex min-h-[42px] w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="profileMenuOpen = false; emit('open-pricing')">
            <Sparkles class="h-4 w-4 text-[#02A3FE]" />
            <span>{{ t('nav.pricing') }}</span>
          </button>
          <button type="button" data-testid="popover-open-support"
            class="flex min-h-[42px] w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="profileMenuOpen = false; emit('open-hub', 'support')">
            <HelpCircle class="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            <span>{{ t('nav.support') }}</span>
          </button>
        </div>
      </Transition>
    </div>

    <!-- Full-Width Animated State Machine Pills: Home ↔ Inbox -->
    <nav :aria-label="t('nav.switchPage')" class="pointer-events-auto flex min-w-0 flex-1 items-center gap-2">
      <button type="button" data-testid="mobile-home-tab" :aria-label="t('nav.home')"
        class="kubo-capsule-glass flex h-11 items-center justify-center rounded-full transition-[flex-grow,flex-basis,padding,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
        :class="activePage === 'home' ? 'flex-1 px-4 text-zinc-950 gap-2 dark:text-white' : 'w-11 shrink-0 px-0 text-zinc-500 dark:text-zinc-400'"
        @click="emit('update:activePage', 'home')">
        <Home class="h-4 w-4 shrink-0 transition-transform duration-300"
          :class="activePage === 'home' ? 'scale-105' : 'scale-95'" />
        <span
          class="overflow-hidden whitespace-nowrap text-ellipsis text-sm font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-left"
          :class="activePage === 'home' ? 'max-w-[76px] opacity-100 scale-100' : 'max-w-0 opacity-0 scale-75'">
          {{ t('nav.home') }}
        </span>
      </button>

      <button type="button" data-testid="mobile-inbox-tab" :aria-label="t('nav.inbox')"
        class="kubo-capsule-glass relative flex h-11 items-center justify-center rounded-full transition-[flex-grow,flex-basis,padding,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
        :class="activePage === 'inbox' ? 'flex-1 px-4 text-zinc-950 gap-2 dark:text-white' : 'w-11 shrink-0 px-0 text-zinc-500 dark:text-zinc-400'"
        @click="emit('update:activePage', 'inbox')">
        <Inbox class="h-4 w-4 shrink-0 transition-transform duration-300"
          :class="activePage === 'inbox' ? 'scale-105' : 'scale-95'" />
        <span
          class="overflow-hidden whitespace-nowrap text-ellipsis text-sm font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-left"
          :class="activePage === 'inbox' ? 'max-w-[76px] opacity-100 scale-100' : 'max-w-0 opacity-0 scale-75'">
          {{ t('nav.inbox') }}
        </span>
        <span v-if="unreadCount > 0"
          class="absolute -top-0.5 -right-0.5 flex min-w-4 h-4 items-center justify-center rounded-full bg-[#02A3FE] px-1 text-[10px] font-bold text-white tabular-nums">
          {{ unreadCount > 9 ? '9+' : unreadCount }}
        </span>
      </button>
    </nav>
  </header>

  <!-- Mobile & Tablet Liquid Glass Bottom Bar (Inline Search Morphing State Machine) -->
  <div ref="bottomBarWrapRef"
    class="pointer-events-none fixed bottom-0 inset-x-0 z-30 flex flex-col gap-2.5 px-4 pb-4 pt-2">
    <!-- Liquid Glass Add / Edit Action Sheet -->
    <Transition enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 translate-y-3 scale-95" enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-150 ease-in" leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 translate-y-2 scale-95">
      <div v-if="addSheetOpen" data-testid="mobile-add-sheet"
        class="pointer-events-auto kubo-glass w-56 rounded-3xl p-2"
        :class="swapActions ? 'ml-3 self-start' : 'mr-3 self-end'">
        <div class="flex flex-col gap-1">
          <button type="button"
            class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="triggerAdd('schedule')">
            <Calendar class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> {{ t('canvas.scheduleCard') }}
          </button>
          <button type="button"
            class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="triggerAdd('clock-course')">
            <Clock class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> {{ t('card.currentCourse') }}
          </button>
          <button type="button"
            class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="triggerAdd('goal')">
            <Target class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> {{ t('canvas.goalCard') }}
          </button>
          <button type="button"
            class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="triggerAdd('material', { title: '随手笔记', material: { kind: 'note', summary: '' } })">
            <FileText class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> {{ t('canvas.noteCard') }}
          </button>
          <button type="button"
            class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="emit('add-link'); addSheetOpen = false">
            <Link2 class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> {{ t('canvas.addLink') }}
          </button>
          <button type="button"
            class="flex min-h-[42px] items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
            @click="emit('add-image'); addSheetOpen = false">
            <ImagePlus class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> {{ t('canvas.addImage') }}
          </button>
        </div>

        <button v-if="canScreenCapture" type="button"
          class="mt-1 flex min-h-[42px] w-full items-center gap-2 rounded-2xl px-3 text-left text-xs font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
          @click="emit('trigger-capture'); addSheetOpen = false">
          <Camera class="h-4 w-4 text-zinc-500 dark:text-zinc-400" /> {{ t('canvas.captureImage') }}
        </button>

      </div>
    </Transition>

    <!-- Main 3-Slot Liquid Glass Bar (Mirrors Home ↔ Inbox state machine: Search + Kubor squeeze left; right pill expands to Search Capsule) -->
    <Transition enter-active-class="transition duration-200 ease-out" enter-from-class="opacity-0 translate-y-2"
      enter-to-class="opacity-100 translate-y-0" leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0" leave-to-class="opacity-0 translate-y-2">
      <div data-testid="mobile-bottom-bar"
        class="pointer-events-auto mx-auto flex w-full max-w-md items-center gap-2">
        <!-- Slot A (Left): Search (if !swapActions) OR Add (if swapActions) -->
        <div
          class="kubo-capsule-glass flex h-11 min-w-0 items-center overflow-hidden rounded-full transition-[flex-grow,flex-basis,padding,background-color,transform,translate,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="[
            'order-1',
            !swapActions && searchOpen
              ? 'grow basis-0 gap-1.5 pr-1.5 pl-3.5 text-zinc-900 dark:text-zinc-100'
              : 'grow-0 basis-11 shrink-0 justify-center px-0 text-zinc-800 dark:text-zinc-100',
            swapActions && !searchOpen && addSheetOpen ? 'ring-2 ring-[#02A3FE]/45 text-[#02A3FE]' : '',
            resizeDockOpen && !swapActions ? 'translate-y-24 opacity-0 pointer-events-none' : ''
          ]">
          <template v-if="swapActions">
            <button type="button" data-testid="mobile-add-button" :aria-label="addButtonLabel" :aria-expanded="addSheetOpen"
              class="flex h-full w-full items-center justify-center rounded-full transition active:scale-95"
              @click="toggleAddSheet">
              <Plus v-if="!isEditing" class="h-5 w-5 shrink-0 transition-transform duration-200"
                :class="addSheetOpen ? 'rotate-45' : ''" />
              <Save v-else-if="operateDirty" class="h-5 w-5 shrink-0" />
              <X v-else class="h-5 w-5 shrink-0" />
            </button>
          </template>
          <template v-else>
            <button v-if="!searchOpen" type="button" data-testid="mobile-search-button" :aria-label="t('nav.searchCanvas')"
              class="flex h-full w-full items-center justify-center rounded-full transition active:scale-95"
              @click="openSearchMode">
              <Search class="h-4.5 w-4.5" />
            </button>
            <template v-else>
              <input ref="searchInputRef" :value="searchQuery" type="text" data-testid="mobile-search-input"
                :placeholder="t('nav.searchPlaceholder')"
                class="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
                @input="emit('update:searchQuery', ($event.target as HTMLInputElement).value)" />
              <template v-if="matchCount > 1">
                <span data-testid="search-match-counter"
                  class="shrink-0 font-mono-tabular text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {{ displayMatchPosition }}
                </span>
                <button type="button" :aria-label="t('nav.previous')"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6"
                  @click="emit('step-match', -1)">
                  <ChevronUp class="h-3.5 w-3.5" />
                </button>
                <button type="button" :aria-label="t('nav.next')"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6"
                  @click="emit('step-match', 1)">
                  <ChevronDown class="h-3.5 w-3.5" />
                </button>
              </template>
              <button type="button" :aria-label="t('common.close')"
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6"
                @click="closeSearch">
                <X class="h-3.5 w-3.5" />
              </button>
            </template>
          </template>
        </div>

        <!-- Slot B (Middle): Ask Kubor Pill -->
        <button type="button" data-testid="mobile-ask-kubor"
          class="kubo-capsule-glass order-2 relative flex h-11 min-w-0 items-center overflow-hidden rounded-full text-left transition-[flex-grow,flex-basis,padding,transform,translate,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
          :class="[
            searchOpen ? 'grow-0 basis-11 shrink-0 px-0' : 'grow basis-0 pr-4',
            resizeDockOpen ? 'translate-y-24 opacity-0 pointer-events-none' : ''
          ]" @click="addSheetOpen = false; profileMenuOpen = false; emit('open-chat')">
          <img
            v-if="agentAvatarUrl"
            :src="agentAvatarUrl"
            :alt="agentName"
            class="absolute top-1/2 left-1.25 -mt-1 h-9 w-9 -translate-y-1/2 rounded-full bg-white object-cover ring-1 ring-zinc-900/6 dark:bg-[#23252b] dark:ring-white/10"
            :class="searchOpen ? '-translate-x-[2px] transition-transform duration-200 ease-out delay-300' : ''"
          />
          <KuboOrb
            v-else
            size="sm"
            :interactive="false"
            :mood="orbMood"
            :frameless="true"
            class="absolute top-1/2 left-1.25 -mt-1 -translate-y-1/2"
            :class="searchOpen ? '-translate-x-[2px] transition-transform duration-200 ease-out delay-300' : ''"
          />
          <span
            class="overflow-hidden whitespace-nowrap text-ellipsis text-sm font-medium text-zinc-600 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-left dark:text-zinc-300"
            :class="searchOpen ? 'ml-0 max-w-0 opacity-0 scale-75' : 'ml-11 max-w-[160px] opacity-100 scale-100'">
            {{ t('nav.askAgent', { name: agentName }) }}
          </span>
        </button>

        <!-- Slot C (Right): Add (if !swapActions) OR Search (if swapActions) -->
        <div
          class="kubo-capsule-glass flex h-11 min-w-0 items-center overflow-hidden rounded-full transition-[flex-grow,flex-basis,padding,background-color,transform,translate,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="[
            'order-3',
            swapActions && searchOpen
              ? 'grow basis-0 gap-1.5 pr-1.5 pl-3.5 text-zinc-900 dark:text-zinc-100'
              : 'grow-0 basis-11 shrink-0 justify-center px-0 text-zinc-800 dark:text-zinc-100',
            !swapActions && !searchOpen && addSheetOpen ? 'ring-2 ring-[#02A3FE]/45 text-[#02A3FE]' : '',
            resizeDockOpen && swapActions ? 'translate-y-24 opacity-0 pointer-events-none' : ''
          ]">
          <template v-if="!swapActions">
            <button type="button" data-testid="mobile-add-button" :aria-label="addButtonLabel" :aria-expanded="addSheetOpen"
              class="flex h-full w-full items-center justify-center rounded-full transition active:scale-95"
              @click="toggleAddSheet">
              <Plus v-if="!isEditing" class="h-5 w-5 shrink-0 transition-transform duration-200"
                :class="addSheetOpen ? 'rotate-45' : ''" />
              <Save v-else-if="operateDirty" class="h-5 w-5 shrink-0" />
              <X v-else class="h-5 w-5 shrink-0" />
            </button>
          </template>
          <template v-else>
            <button v-if="!searchOpen" type="button" data-testid="mobile-search-button" :aria-label="t('nav.searchCanvas')"
              class="flex h-full w-full items-center justify-center rounded-full transition active:scale-95"
              @click="openSearchMode">
              <Search class="h-4.5 w-4.5" />
            </button>
            <template v-else>
              <input ref="searchInputRef" :value="searchQuery" type="text" data-testid="mobile-search-input"
                :placeholder="t('nav.searchPlaceholder')"
                class="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
                @input="emit('update:searchQuery', ($event.target as HTMLInputElement).value)" />
              <template v-if="matchCount > 1">
                <span data-testid="search-match-counter"
                  class="shrink-0 font-mono-tabular text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {{ displayMatchPosition }}
                </span>
                <button type="button" :aria-label="t('nav.previous')"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6"
                  @click="emit('step-match', -1)">
                  <ChevronUp class="h-3.5 w-3.5" />
                </button>
                <button type="button" :aria-label="t('nav.next')"
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6"
                  @click="emit('step-match', 1)">
                  <ChevronDown class="h-3.5 w-3.5" />
                </button>
              </template>
              <button type="button" :aria-label="t('common.close')"
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/6"
                @click="closeSearch">
                <X class="h-3.5 w-3.5" />
              </button>
            </template>
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>
