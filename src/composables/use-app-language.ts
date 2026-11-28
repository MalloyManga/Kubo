import { computed, onBeforeUnmount, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CanvasSettings } from '../core/kubo-canvas'
import {
  normalizeLanguagePreference,
  readLanguagePreference,
  resolveAppLocale,
  saveLanguagePreference,
  type LanguagePreference
} from '../core/locale'

export function useAppLanguage(settings: Ref<CanvasSettings>) {
  const { locale } = useI18n()
  const languagePreference = computed<LanguagePreference>({
    get: () => normalizeLanguagePreference(settings.value.language),
    set: (value) => {
      settings.value = { ...settings.value, language: value }
    }
  })

  function systemLanguages(): string[] {
    if (typeof navigator === 'undefined') return []
    return navigator.languages?.length ? [...navigator.languages] : [navigator.language]
  }

  function applyLanguage() {
    const resolved = resolveAppLocale(languagePreference.value, systemLanguages())
    locale.value = resolved === 'zh' ? 'zh-CN' : 'en'
    saveLanguagePreference(languagePreference.value)
    if (typeof document !== 'undefined') document.documentElement.lang = resolved
  }

  watch(languagePreference, applyLanguage, { immediate: true })

  // Auto mode must follow OS language changes without requiring a reload.
  if (typeof window !== 'undefined') {
    window.addEventListener('languagechange', applyLanguage)
    onBeforeUnmount(() => window.removeEventListener('languagechange', applyLanguage))
  }

  return {
    languagePreference,
    resolvedLanguage: computed(() => resolveAppLocale(languagePreference.value, systemLanguages())),
    restoreStoredLanguage: () => {
      const stored = readLanguagePreference()
      if (stored !== 'auto' && languagePreference.value === 'auto') languagePreference.value = stored
    }
  }
}
