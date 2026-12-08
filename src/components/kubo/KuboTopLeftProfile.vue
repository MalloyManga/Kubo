<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { HelpCircle, Settings, Sparkles } from 'lucide-vue-next'
import { getAvatarInitials } from '../../core/kubo-username'
const { t } = useI18n()

const props = defineProps<{
  displayName: string
  userName?: string
  avatarTone: string
  userAvatarUrl?: string
  isAuthenticated?: boolean
  compact?: boolean
}>()

const emit = defineEmits<{
  openHub: []
  openSettings: []
  openPricing: []
  openSupport: []
}>()

const menuOpen = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const initials = computed(() => getAvatarInitials(props.userName || props.displayName))

function handleClick() {
  if (props.compact) {
    emit('openHub')
    return
  }
  menuOpen.value = !menuOpen.value
}

function handleDocumentClick(event: MouseEvent) {
  if (!menuOpen.value) return
  const target = event.target as Node | null
  if (rootRef.value && target && !rootRef.value.contains(target)) {
    menuOpen.value = false
  }
}

function handleEscape(event: KeyboardEvent) {
  if (menuOpen.value && event.key === 'Escape') {
    menuOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  window.addEventListener('keydown', handleEscape)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  window.removeEventListener('keydown', handleEscape)
})
</script>

<template>
  <div ref="rootRef" class="relative">
    <button
      type="button"
      data-testid="kubo-profile-trigger"
      :aria-label="t('nav.openProfile')"
      :aria-expanded="compact ? undefined : menuOpen"
      class="kubo-capsule-glass group inline-flex min-h-[42px] items-center gap-2.5 py-1.5 pl-1.5 text-left transition-all hover:scale-[1.02] active:scale-[0.97]"
      :class="compact ? 'pr-1.5 rounded-full' : 'pr-3.5 rounded-full'"
      @click="handleClick"
    >
      <span
        class="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden text-xs font-bold tracking-tight text-white shadow-inner"
        :class="compact ? 'rounded-full' : 'rounded-xl'"
        :style="userAvatarUrl ? {} : { backgroundColor: avatarTone }"
        aria-hidden="true"
      >
        <img v-if="userAvatarUrl" :src="userAvatarUrl" :alt="t('chat.userAvatar')" class="h-full w-full object-cover" />
        <template v-else>{{ initials }}</template>
      </span>
      <span
        v-if="!compact"
        class="max-w-[140px] truncate text-sm font-semibold text-zinc-800 group-hover:text-zinc-950 dark:text-zinc-200 dark:group-hover:text-white"
      >
        {{ userName || displayName }}
      </span>
    </button>

    <!-- Desktop Top-Left Liquid Glass Popover (Settings + Help & Support) -->
    <Transition
      enter-active-class="transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
      enter-from-class="opacity-0 -translate-y-2 scale-95"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-140 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 -translate-y-1 scale-95"
    >
      <div
        v-if="!compact && menuOpen"
        data-testid="desktop-profile-popover"
        class="kubo-glass absolute top-full left-0 z-40 mt-2.5 w-52 rounded-3xl p-2 text-zinc-900 dark:text-zinc-100"
      >
        <div class="px-3 py-2">
          <p class="truncate text-sm font-semibold text-zinc-900 dark:text-white">{{ displayName }}</p>
          <p class="text-[11px] text-zinc-500 dark:text-zinc-400">{{ t('nav.personalSpace') }}</p>
        </div>
        <div class="my-1 border-t border-zinc-900/6 dark:border-white/10"></div>
        <button
          type="button"
          data-testid="desktop-popover-open-settings"
          class="flex min-h-[40px] w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
          @click="menuOpen = false; emit('openSettings')"
        >
          <Settings class="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
          <span>{{ t('nav.settings') }}</span>
        </button>
        <button
          type="button"
          data-testid="desktop-popover-open-pricing"
          class="flex min-h-[40px] w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
          @click="menuOpen = false; emit('openPricing')"
        >
          <Sparkles class="h-4 w-4 text-kubo-accent-ink" />
          <span>{{ t('nav.pricing') }}</span>
        </button>
        <button
          type="button"
          data-testid="desktop-popover-open-support"
          class="flex min-h-[40px] w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium text-zinc-800 hover:bg-white/75 dark:text-zinc-200 dark:hover:bg-white/10"
          @click="menuOpen = false; emit('openSupport')"
        >
          <HelpCircle class="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
          <span>{{ t('nav.support') }}</span>
        </button>
      </div>
    </Transition>
  </div>
</template>
