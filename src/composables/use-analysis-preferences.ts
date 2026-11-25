import { computed, ref, watch } from 'vue'
import { AnalysisService } from '../core/analysis-service'
import { MemoryAnalysisCache } from '../core/cache'
import { DeepSeekProvider } from '../core/deepseek-provider'
import { HostedAnalysisProvider } from '../core/hosted-analysis-provider'
import { LMStudioProvider } from '../core/lm-studio-provider'

export type ProviderChoice = 'lm-studio' | 'deepseek'

const MODEL_KEY = 'studylens.model'
const BASE_URL_KEY = 'studylens.baseUrl'
const API_KEY_KEY = 'studylens.apiKey'
const PROVIDER_KEY = 'studylens.provider'
const LOCAL_MODEL = 'local-model'
const LOCAL_BASE_URL = 'http://127.0.0.1:1234/v1'
const DEEPSEEK_MODEL = 'deepseek-flash'
const DEEPSEEK_BASE_URL = 'https://api.deepseek.com'
const HOSTED_API_URL = import.meta.env.DEV ? 'http://127.0.0.1:8000/functions/v1/app' : '/functions/v1/app'
const DEBUG_CLICK_WINDOW_MS = 1200

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function useAnalysisPreferences(onNotice: (message: string) => void) {
  const isElectron = computed(() => Boolean(window.studyLens))
  const defaultProvider: ProviderChoice = import.meta.env.DEV ? 'lm-studio' : 'deepseek'
  const storedProvider = readPreference(PROVIDER_KEY)
  const initialProvider = storedProvider === 'deepseek' || storedProvider === 'lm-studio'
    ? storedProvider
    : defaultProvider
  const defaultModel = initialProvider === 'deepseek' ? DEEPSEEK_MODEL : LOCAL_MODEL
  const defaultBaseUrl = initialProvider === 'deepseek' ? DEEPSEEK_BASE_URL : LOCAL_BASE_URL
  const storedModel = readPreference(MODEL_KEY)
  const storedBaseUrl = readPreference(BASE_URL_KEY)
  const modelId = ref(isElectron.value
    ? DEEPSEEK_MODEL
    : storedModel && !(initialProvider === 'deepseek' && storedModel === LOCAL_MODEL)
      ? storedModel
      : defaultModel)
  const baseUrl = ref(isElectron.value
    ? DEEPSEEK_BASE_URL
    : storedBaseUrl && !(initialProvider === 'deepseek' && storedBaseUrl === LOCAL_BASE_URL)
      ? storedBaseUrl
      : defaultBaseUrl)
  const provider = ref<ProviderChoice>(isElectron.value ? 'deepseek' : initialProvider)
  let sessionApiKey = ''
  try {
    sessionApiKey = sessionStorage.getItem(API_KEY_KEY) ?? ''
  } catch {
    sessionApiKey = ''
  }
  const apiKey = ref(sessionApiKey)
  const isPreferencesOpen = ref(false)
  const isDebugOpen = ref(false)
  const cache = new MemoryAnalysisCache()
  let brandClickCount = 0
  let brandClickStartedAt = 0

  const service = computed(() => new AnalysisService(
    provider.value === 'deepseek'
      ? apiKey.value.trim()
        ? new DeepSeekProvider({
            baseUrl: baseUrl.value.trim() || DEEPSEEK_BASE_URL,
            model: modelId.value.trim() || DEEPSEEK_MODEL,
            apiKey: apiKey.value.trim()
          })
        : new HostedAnalysisProvider({ baseUrl: HOSTED_API_URL })
      : new LMStudioProvider({
          baseUrl: baseUrl.value.trim() || LOCAL_BASE_URL,
          model: modelId.value.trim() || LOCAL_MODEL
        }),
    cache
  ))

  watch(modelId, () => {
    try {
      localStorage.setItem(MODEL_KEY, modelId.value)
    } catch {
      onNotice('设置无法保存，但不影响本次使用。')
    }
    void cache.clear()
  })

  watch(baseUrl, () => {
    try {
      localStorage.setItem(BASE_URL_KEY, baseUrl.value)
    } catch {
      onNotice('设置无法保存，但不影响本次使用。')
    }
    void cache.clear()
  })

  watch(provider, (value) => {
    try {
      localStorage.setItem(PROVIDER_KEY, value)
    } catch {
      onNotice('设置无法保存，但不影响本次使用。')
    }
  })

  watch(apiKey, (value) => {
    try {
      if (value) sessionStorage.setItem(API_KEY_KEY, value)
      else sessionStorage.removeItem(API_KEY_KEY)
    } catch {
      onNotice('API Key 无法在当前标签页保存。')
    }
    void cache.clear()
  })

  function selectProvider(event: Event) {
    const value = (event.target as HTMLSelectElement).value as ProviderChoice
    provider.value = value
    modelId.value = value === 'deepseek' ? DEEPSEEK_MODEL : LOCAL_MODEL
    baseUrl.value = value === 'deepseek' ? DEEPSEEK_BASE_URL : LOCAL_BASE_URL
    void cache.clear()
  }

  function handleBrandClick() {
    const now = Date.now()
    if (!brandClickStartedAt || now - brandClickStartedAt > DEBUG_CLICK_WINDOW_MS) {
      brandClickStartedAt = now
      brandClickCount = 1
      return
    }

    brandClickCount += 1
    if (brandClickCount === 7) {
      brandClickCount = 0
      brandClickStartedAt = 0
      isPreferencesOpen.value = false
      isDebugOpen.value = true
    }
  }

  return {
    apiKey,
    baseUrl,
    handleBrandClick,
    isDebugOpen,
    isElectron,
    isPreferencesOpen,
    modelId,
    provider,
    selectProvider,
    service
  }
}
