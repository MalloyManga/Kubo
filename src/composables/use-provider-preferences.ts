import { computed, ref, watch } from 'vue'
import { AnalysisService } from '../core/analysis-service'
import { MemoryAnalysisCache } from '../core/cache'
import { DeepSeekProvider } from '../core/deepseek-provider'
import { HostedAnalysisProvider } from '../core/hosted-analysis-provider'
import { LMStudioProvider } from '../core/lm-studio-provider'
import type { ProviderChoice } from '../core/provider-types'
import {
  API_KEY_STORAGE_KEY,
  BASE_URL_STORAGE_KEY,
  MODEL_STORAGE_KEY,
  PROVIDER_STORAGE_KEY
} from '../core/storage-keys'

const LOCAL_MODEL = 'qwen/qwen3-vl-8b'
const LOCAL_BASE_URL = 'http://127.0.0.1:1234/v1'
const DEEPSEEK_MODEL = 'deepseek-flash'
const DEEPSEEK_BASE_URL = 'https://api.deepseek.com'
const LOCAL_FUNCTION_URL = 'http://127.0.0.1:8000/functions/v1/app'
const HOSTED_API_URL = import.meta.env.DEV ? LOCAL_FUNCTION_URL : '/functions/v1/app'

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function useProviderPreferences() {
  const useLocalBackend = import.meta.env.DEV && typeof window !== 'undefined' && window.location.hostname === '127.0.0.1'
  const defaultProvider: ProviderChoice = useLocalBackend ? 'lm-studio' : 'deepseek'
  const storedProvider = readPreference(PROVIDER_STORAGE_KEY)
  const initialProvider: ProviderChoice = storedProvider === 'deepseek' || storedProvider === 'lm-studio'
    ? storedProvider
    : defaultProvider
  const provider = ref<ProviderChoice>(useLocalBackend ? 'lm-studio' : initialProvider)
  const storedModel = readPreference(MODEL_STORAGE_KEY)
  const modelId = ref(storedModel && storedModel !== 'local-model'
    ? storedModel
    : provider.value === 'deepseek' ? DEEPSEEK_MODEL : LOCAL_MODEL)
  const baseUrl = ref(readPreference(BASE_URL_STORAGE_KEY) || (provider.value === 'deepseek' ? DEEPSEEK_BASE_URL : LOCAL_BASE_URL))
  let sessionApiKey = ''
  try {
    sessionApiKey = sessionStorage.getItem(API_KEY_STORAGE_KEY) ?? ''
  } catch {
    sessionApiKey = ''
  }
  const apiKey = ref(sessionApiKey)
  const cache = new MemoryAnalysisCache()

  const service = computed(() => new AnalysisService(
    provider.value === 'deepseek'
      ? apiKey.value.trim()
        ? new DeepSeekProvider({
            baseUrl: baseUrl.value.trim() || DEEPSEEK_BASE_URL,
            model: modelId.value.trim() || DEEPSEEK_MODEL,
            apiKey: apiKey.value.trim()
          })
        : new HostedAnalysisProvider({ baseUrl: HOSTED_API_URL, timeoutMs: import.meta.env.DEV ? 90_000 : undefined })
      : new LMStudioProvider({
          baseUrl: baseUrl.value.trim() || LOCAL_BASE_URL,
          model: modelId.value.trim() || LOCAL_MODEL
        }),
    cache
  ))

  watch(modelId, () => {
    try { localStorage.setItem(MODEL_STORAGE_KEY, modelId.value) } catch { return }
    void cache.clear()
  })

  watch(baseUrl, () => {
    try { localStorage.setItem(BASE_URL_STORAGE_KEY, baseUrl.value) } catch { return }
    void cache.clear()
  })

  watch(provider, (value) => {
    try { localStorage.setItem(PROVIDER_STORAGE_KEY, value) } catch { return }
  })

  watch(apiKey, (value) => {
    try {
      if (value) sessionStorage.setItem(API_KEY_STORAGE_KEY, value)
      else sessionStorage.removeItem(API_KEY_STORAGE_KEY)
    } catch {
      return
    }
    void cache.clear()
  })

  return {
    apiKey,
    baseUrl,
    modelId,
    provider,
    service
  }
}
