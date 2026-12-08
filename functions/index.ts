import { storage } from './_qoder/storage.mjs'
import { createFunctionHandler } from './source-index.mjs'

const env = Object.fromEntries([
  'QODER_DATABASE',
  'APP_ORIGIN',
  'APP_AUTH_SECRET',
  'DEEPSEEK_API_KEY',
  'GITHUB_OAUTH_CLIENT_ID',
  'GITHUB_OAUTH_CLIENT_SECRET',
  'MODEL_PROVIDER',
  'LM_STUDIO_BASE_URL',
  'LM_STUDIO_MODEL',
  'LM_STUDIO_API_KEY',
  'SCAN_CRON_SECRET',
  'RESEND_API_KEY',
  'EMAIL_FROM'
].map((name) => [name, Deno.env.get(name)]))
env.APP_ORIGIN = env.APP_ORIGIN || 'https://kubo-i68p2x8jx2u.qoder.zone'

Deno.serve(createFunctionHandler(env, { storage }))
