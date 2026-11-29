<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RotateCcw, Save, Trash2 } from 'lucide-vue-next'
import { clampZoom, KUBO_MAX_ZOOM, KUBO_MIN_ZOOM, type CanvasLayoutPreference, type CanvasSettings, type ThemeMode } from '../../core/kubo-canvas'

const props = withDefaults(defineProps<{
  canvasSettings: CanvasSettings
  cardCount: number
  isDesktop?: boolean
  savingDemoLayout?: boolean
}>(), {
  isDesktop: false,
  savingDemoLayout: false
})
const emit = defineEmits<{
  'update:canvasSettings': [CanvasSettings]
  'reset-view': []
  'clear-canvas': []
  'save-demo-layout': []
}>()
const { t } = useI18n()
const confirmClear = ref(false)
const zoomPercent = computed(() => Math.round((props.canvasSettings.zoom || 1) * 100))

function setThemeMode(themeMode: ThemeMode) {
  emit('update:canvasSettings', { ...props.canvasSettings, themeMode })
}
function setLayoutMode(layoutMode: CanvasLayoutPreference) {
  emit('update:canvasSettings', { ...props.canvasSettings, layoutMode })
}
function stepZoom(delta: number) {
  emit('update:canvasSettings', { ...props.canvasSettings, zoom: clampZoom((props.canvasSettings.zoom || 1) + delta) })
}
function handleConfirmClear() {
  if (!confirmClear.value) {
    confirmClear.value = true
    return
  }
  emit('clear-canvas')
  confirmClear.value = false
}
</script>

<template>
  <div class="divide-y divide-zinc-900/8 dark:divide-white/10">
    <div class="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.appearanceTitle') }}</p>
        <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.appearanceDescription') }}</p>
      </div>
      <div class="inline-flex rounded-full bg-white p-1 shadow-2xs dark:bg-[#23252b]">
        <button
          v-for="opt in ([{ id: 'light', label: t('settings.light') }, { id: 'dark', label: t('settings.dark') }, { id: 'system', label: t('common.system') }] as const)"
          :key="opt.id" type="button" :data-testid="`theme-mode-${opt.id}`"
          class="rounded-full px-3 py-1 text-xs font-medium transition"
          :class="(canvasSettings.themeMode ?? 'light') === opt.id ? 'bg-zinc-900 text-white dark:bg-[#02A3FE] dark:text-white' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
          @click="setThemeMode(opt.id)"
        >{{ opt.label }}</button>
      </div>
    </div>

    <div class="flex items-center justify-between gap-4 py-4">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.gridSnap') }}</p>
        <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.gridSnapDescription') }}</p>
      </div>
      <button type="button" role="switch" data-testid="setting-grid-snap" :aria-checked="canvasSettings.gridSnap"
        class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
        :class="canvasSettings.gridSnap ? 'bg-[#02A3FE]' : 'bg-zinc-300 dark:bg-zinc-700'"
        @click="emit('update:canvasSettings', { ...canvasSettings, gridSnap: !canvasSettings.gridSnap })">
        <span class="inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform" :class="canvasSettings.gridSnap ? 'translate-x-5.5' : 'translate-x-1'"></span>
      </button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.canvasZoom') }}</p>
        <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.canvasZoomDescription') }}</p>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="button" :aria-label="t('settings.zoomOut')" :disabled="canvasSettings.zoom <= KUBO_MIN_ZOOM"
          class="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-semibold text-zinc-700 shadow-2xs hover:bg-zinc-100 disabled:opacity-40 dark:bg-[#23252b] dark:text-zinc-200 dark:hover:bg-white/10"
          @click="stepZoom(-0.1)">−</button>
        <span class="min-w-[44px] text-center font-mono-tabular text-xs font-semibold text-zinc-800 dark:text-zinc-200">{{ zoomPercent }}%</span>
        <button type="button" :aria-label="t('settings.zoomIn')" :disabled="canvasSettings.zoom >= KUBO_MAX_ZOOM"
          class="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-semibold text-zinc-700 shadow-2xs hover:bg-zinc-100 disabled:opacity-40 dark:bg-[#23252b] dark:text-zinc-200 dark:hover:bg-white/10"
          @click="stepZoom(0.1)">+</button>
        <button type="button" data-testid="setting-reset-view"
          class="ml-1 inline-flex h-8 items-center gap-1 rounded-full bg-white px-3 text-xs font-medium text-zinc-700 shadow-2xs hover:bg-zinc-100 dark:bg-[#23252b] dark:text-zinc-200 dark:hover:bg-white/10"
          @click="emit('reset-view')"><RotateCcw class="h-3.5 w-3.5" /> {{ t('settings.reset') }}</button>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.layoutMode') }}</p>
        <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.layoutDescription') }}</p>
      </div>
      <div class="inline-flex rounded-full bg-white p-1 shadow-2xs dark:bg-[#23252b]">
        <button
          v-for="opt in ([{ id: 'auto', label: t('common.auto') }, { id: 'freeform', label: t('settings.freeform') }, { id: 'grid', label: t('settings.grid') }] as const)"
          :key="opt.id" type="button"
          class="rounded-full px-3 py-1 text-xs font-medium transition"
          :class="canvasSettings.layoutMode === opt.id ? 'bg-zinc-900 text-white dark:bg-[#02A3FE]' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'"
          @click="setLayoutMode(opt.id)">{{ opt.label }}</button>
      </div>
    </div>

    <div v-if="isDesktop" class="flex items-center justify-between gap-4 py-4">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.windowsSearch') }}</p>
        <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.windowsSearchDescription') }}</p>
      </div>
      <button
        type="button"
        role="switch"
        data-testid="setting-windows-search"
        :aria-checked="canvasSettings.showWindowsSearch"
        class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
        :class="canvasSettings.showWindowsSearch ? 'bg-[#02A3FE]' : 'bg-zinc-300 dark:bg-zinc-700'"
        @click="emit('update:canvasSettings', { ...canvasSettings, showWindowsSearch: !canvasSettings.showWindowsSearch })"
      >
        <span
          class="inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform"
          :class="canvasSettings.showWindowsSearch ? 'translate-x-5.5' : 'translate-x-1'"
        />
      </button>
    </div>

    <div class="flex items-center justify-between gap-4 py-4">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.swapActions') }}</p>
        <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.swapActionsDescription') }}</p>
      </div>
      <button type="button" role="switch" data-testid="setting-swap-mobile" :aria-checked="canvasSettings.swapMobileActions"
        class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
        :class="canvasSettings.swapMobileActions ? 'bg-[#02A3FE]' : 'bg-zinc-300 dark:bg-zinc-700'"
        @click="emit('update:canvasSettings', { ...canvasSettings, swapMobileActions: !canvasSettings.swapMobileActions })">
        <span class="inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform" :class="canvasSettings.swapMobileActions ? 'translate-x-5.5' : 'translate-x-1'"></span>
      </button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.saveDemoLayout') }}</p>
        <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.demoLayoutDescription') }}</p>
      </div>
      <button
        type="button"
        data-testid="setting-save-demo-layout"
        :disabled="savingDemoLayout"
        class="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#02A3FE] px-3.5 text-xs font-semibold text-white transition hover:bg-[#0091e4] disabled:opacity-40"
        @click="emit('save-demo-layout')"
      >
        <Save class="h-3.5 w-3.5" /> {{ savingDemoLayout ? t('settings.savingDemoLayout') : t('settings.saveDemoLayout') }}
      </button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <p class="text-sm font-medium text-zinc-900 dark:text-zinc-100">{{ t('settings.clearCanvas') }}</p>
        <p class="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{{ t('settings.clearCanvasDescription', { count: cardCount }) }}</p>
      </div>
      <div class="flex items-center gap-2">
        <button v-if="confirmClear" type="button" class="h-8 rounded-full px-3 text-xs font-medium text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-white/10"
          @click="confirmClear = false">{{ t('common.cancel') }}</button>
        <button type="button" data-testid="setting-clear-canvas" :disabled="cardCount === 0"
          class="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition disabled:opacity-40"
          :class="confirmClear ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/25'"
          @click="handleConfirmClear"><Trash2 class="h-3.5 w-3.5" /> {{ confirmClear ? t('settings.clearAll') : t('settings.clearCanvas') }}</button>
      </div>
    </div>
  </div>
</template>
