import { createEmailProvider } from './email-provider.mjs'
import { createHandler } from '../functions/handler.mjs'

const env = Deno.env.toObject()
// EMAIL_FROM must be a sender verified in Resend; never fall back to another identity.
const sendCode = env.RESEND_API_KEY?.trim() && env.EMAIL_FROM?.trim()
  ? createEmailProvider({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM })
  : undefined

Deno.serve(createHandler(env, { sendCode }))
