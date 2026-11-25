import { OpenAICompatibleProvider } from './openai-compatible-provider'

export interface DeepSeekProviderConfig {
  baseUrl?: string
  model?: string
  apiKey?: string
  timeoutMs?: number
}

export class DeepSeekProvider extends OpenAICompatibleProvider {
  constructor(config: DeepSeekProviderConfig = {}) {
    super({
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      responseFormat: 'json_object',
      ...config,
      providerName: 'deepseek'
    })
  }
}
