import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { resolveIsDarkTheme, type ThemeMode } from '../core/kubo-canvas'

export function useTheme(themeMode: Ref<ThemeMode>) {
  const systemPrefersDark = ref(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  )
  let colorSchemeQuery: MediaQueryList | null = null

  function handleSystemThemeChange(event: MediaQueryListEvent) {
    systemPrefersDark.value = event.matches
  }

  function applyThemeClass() {
    if (typeof document === 'undefined') return
    const dark = resolveIsDarkTheme(themeMode.value, systemPrefersDark.value)
    document.documentElement.classList.toggle('dark', dark)
  }

  onMounted(() => {
    applyThemeClass()
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)')
      colorSchemeQuery.addEventListener?.('change', handleSystemThemeChange)
    }
  })

  watch([themeMode, systemPrefersDark], applyThemeClass, { immediate: true })

  onBeforeUnmount(() => {
    colorSchemeQuery?.removeEventListener?.('change', handleSystemThemeChange)
  })
}
