import { createServer } from 'node:http'
import { createHandler } from '../functions/handler.mjs'
import {
  createLocalAuthRepository,
  createLocalNotificationRepository,
  createLocalScanRepository,
  createLocalStateRepository,
  createLocalWorkspaceRepository
} from '../functions/demo-repositories.mjs'

const modelProvider = process.env.MODEL_PROVIDER ?? (process.env.DEEPSEEK_API_KEY ? 'deepseek' : 'lm-studio')
const env = {
  ...process.env,
  APP_ORIGIN: process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173',
  APP_AUTH_SECRET: process.env.APP_AUTH_SECRET ?? 'kubo-local-only-secret',
  RATE_LIMIT: process.env.RATE_LIMIT ?? '1000',
  MODEL_PROVIDER: modelProvider,
  LM_STUDIO_BASE_URL: modelProvider === 'lm-studio'
    ? process.env.LM_STUDIO_BASE_URL ?? 'http://127.0.0.1:1234/v1'
    : '',
  LM_STUDIO_MODEL: process.env.LM_STUDIO_MODEL ?? 'qwen/qwen3-vl-8b'
}
const authRepository = createLocalAuthRepository()
const stateRepository = createLocalStateRepository()
const handler = createHandler(env, {
  localMode: true,
  authRepository,
  stateRepository,
  workspaceRepository: createLocalWorkspaceRepository(),
  scanRepository: createLocalScanRepository(stateRepository),
  notificationRepository: createLocalNotificationRepository(),
  sendCode: async ({ email, code }) => {
    console.log(`[Kubo local auth] ${email} code: ${code}`)
  }
})
const port = Number(process.env.PORT ?? 8000)

createServer(async (request, response) => {
  try {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = chunks.length ? Buffer.concat(chunks) : undefined
    const result = await handler(new Request(`http://127.0.0.1:${port}${request.url}`, {
      method: request.method,
      headers: request.headers,
      body
    }))
    response.writeHead(result.status, Object.fromEntries(result.headers))
    response.end(Buffer.from(await result.arrayBuffer()))
  } catch (error) {
    console.error('[Kubo local function]', error)
    response.writeHead(500, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ error: 'internal_error' }))
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Kubo local function server: http://127.0.0.1:${port}`)
  console.log(modelProvider === 'lm-studio'
    ? `LM Studio: ${env.LM_STUDIO_BASE_URL} (${env.LM_STUDIO_MODEL})`
    : 'Model provider: DeepSeek API')
})
