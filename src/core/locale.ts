import type { AppLocale } from './agent-client'

export type LanguagePreference = 'auto' | AppLocale
export const LANGUAGE_STORAGE_KEY = 'kubo.language.v1'

export function normalizeLanguagePreference(value: unknown): LanguagePreference {
  return value === 'en' || value === 'zh' ? value : 'auto'
}

export function resolveSystemLocale(languages: readonly string[] = []): AppLocale {
  return languages.some((language) => language.toLowerCase().startsWith('zh')) ? 'zh' : 'en'
}

export function resolveAppLocale(
  preference: LanguagePreference,
  languages: readonly string[] = []
): AppLocale {
  return preference === 'auto' ? resolveSystemLocale(languages) : preference
}

export function readLanguagePreference(storage?: Pick<Storage, 'getItem'>): LanguagePreference {
  try {
    return normalizeLanguagePreference((storage ?? globalThis.localStorage)?.getItem(LANGUAGE_STORAGE_KEY))
  } catch {
    return 'auto'
  }
}

export function saveLanguagePreference(
  preference: LanguagePreference,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    (storage ?? globalThis.localStorage)?.setItem(LANGUAGE_STORAGE_KEY, preference)
  } catch {
    // Storage can be unavailable in private or embedded webviews.
  }
}
