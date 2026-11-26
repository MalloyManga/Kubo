import { HttpError } from './agent-handler.mjs'

const RESEND_URL = 'https://api.resend.com/emails'
const DEFAULT_TIMEOUT_MS = 10_000

function deliveryError() {
  return new Error('email_delivery_failed')
}

function emailHtml(code) {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>StudyLens 登录验证码</title>
  </head>
  <body style="margin:0;padding:24px;background:#f4f7fb;color:#172033;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e5eaf2;border-radius:16px;">
      <tr>
        <td style="padding:32px 36px 12px;">
          <div style="font-size:22px;font-weight:700;letter-spacing:-0.3px;color:#3157d5;">StudyLens <span style="font-size:16px;font-weight:500;color:#526079;">学习助手</span></div>
        </td>
      </tr>
      <tr>
        <td style="padding:12px 36px 32px;">
          <h1 style="margin:0 0 16px;font-size:20px;line-height:1.5;font-weight:600;">登录验证码</h1>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.8;color:#526079;">您正在登录 StudyLens 学习助手，请使用以下验证码完成登录：</p>
          <div style="margin:0 0 20px;padding:18px;background:#f2f5ff;border:1px solid #dce4ff;border-radius:12px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#2447b8;">${code}</div>
          <p style="margin:0 0 16px;font-size:15px;line-height:1.8;color:#526079;">验证码 <strong style="color:#172033;">10 分钟内有效</strong>。请勿向任何人透露此验证码。</p>
          <p style="margin:0;font-size:14px;line-height:1.8;color:#7a8599;">如非本人操作，请忽略本邮件。</p>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 36px;border-top:1px solid #edf0f5;font-size:13px;color:#8a94a6;">StudyLens 学习助手</td>
      </tr>
    </table>
  </body>
</html>`
}

export function emailText(code) {
  return `您好：

您正在登录 StudyLens 学习助手，本次登录验证码为：

${code}

验证码 10 分钟内有效。请勿向任何人透露此验证码。
如非本人操作，请忽略本邮件。

StudyLens 学习助手`
}

/**
 * @param {{
 *   apiKey?: string,
 *   from?: string,
 *   fetchImpl?: typeof fetch,
 *   timeoutMs?: number
 * }} options
 */
export function createEmailProvider({
  apiKey,
  from,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS
} = {}) {
  const configured = typeof apiKey === 'string' && apiKey.trim().length > 0
    && typeof from === 'string' && from.trim().length > 0

  /** @param {{ email: string, code: string, expiresAt: Date }} message */
  return async function sendCode({ email, code }) {
    if (!configured) throw new HttpError('service_not_configured', 503)
    if (typeof email !== 'string' || typeof code !== 'string' || !/^\d{6}$/.test(code)) throw deliveryError()

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetchImpl(RESEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: from.trim(),
          to: [email],
          subject: 'StudyLens 学习助手 | 登录验证码',
          text: emailText(code),
          html: emailHtml(code)
        }),
        signal: controller.signal
      })
      if (!response.ok) throw deliveryError()
    } catch {
      throw deliveryError()
    } finally {
      clearTimeout(timeout)
    }
  }
}
