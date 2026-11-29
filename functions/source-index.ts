import { createEmailProvider } from './email-provider.mjs'
import { createDemoRepositories } from './demo-repositories.mjs'
import { createStorageDemoRepositories } from './storage-repositories.mjs'
import { createHandler } from './handler.mjs'

export function createFunctionHandler(env: Record<string, string | undefined>, options: Record<string, unknown> = {}) {
  const demoMode = !env.QODER_DATABASE
  const repositories = demoMode
    ? options.storage
      ? createStorageDemoRepositories(options.storage)
      : createDemoRepositories()
    : {}
  const sendCode = env.RESEND_API_KEY?.trim() && env.EMAIL_FROM?.trim()
    ? createEmailProvider({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM })
    : undefined
  return createHandler(env, { ...repositories, ...options, demoMode, sendCode })
}
