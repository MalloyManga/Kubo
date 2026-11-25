import { OpenAICompatibleProvider } from './openai-compatible-provider'

export interface LMStudioProviderConfig {
  baseUrl: string
  model: string
  timeoutMs?: number
}

export class LMStudioProvider extends OpenAICompatibleProvider {
  constructor(config: LMStudioProviderConfig) {
    super({ ...config, providerName: 'lm-studio' })
  }
}
