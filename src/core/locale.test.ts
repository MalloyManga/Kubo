import { describe, expect, it } from 'vitest'
import {
  LANGUAGE_STORAGE_KEY,
  normalizeLanguagePreference,
  readLanguagePreference,
  resolveAppLocale,
  resolveSystemLocale,
  saveLanguagePreference
} from './locale'

describe('locale preferences', () => {
  it('defaults to the system language and recognizes Chinese locales', () => {
    expect(normalizeLanguagePreference(undefined)).toBe('auto')
    expect(resolveSystemLocale(['zh-CN', 'en-US'])).toBe('zh')
    expect(resolveSystemLocale(['en-GB', 'zh-Hant'])).toBe('zh')
    expect(resolveSystemLocale(['en-US'])).toBe('en')
    expect(resolveAppLocale('auto', ['ja-JP'])).toBe('en')
    expect(resolveAppLocale('zh', ['en-US'])).toBe('zh')
  })

  it('persists only supported preferences and tolerates blocked storage', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value) }
    }
    saveLanguagePreference('zh', storage)
    expect(values.get(LANGUAGE_STORAGE_KEY)).toBe('zh')
    expect(readLanguagePreference(storage)).toBe('zh')
    values.set(LANGUAGE_STORAGE_KEY, 'fr')
    expect(readLanguagePreference(storage)).toBe('auto')
    expect(() => saveLanguagePreference('en', { setItem: () => { throw new Error('blocked') } })).not.toThrow()
  })
})
