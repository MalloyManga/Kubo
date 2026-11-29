import { HttpError } from './agent-handler.mjs'
import { isPublicIp } from './scan-handler.mjs'

const MAX_BODY_CHARS = 512 * 1024
const MAX_REDIRECTS = 4

function decodeEntities(value) {
  return value
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (entity, code) => {
      const point = code[0].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code, 10)
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity
    })
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/gi, (entity, name) => ({
      amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' '
    })[name.toLowerCase()] ?? entity)
}

function cleanText(value, maxLength) {
  return decodeEntities(String(value ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

function parseAttributes(tag) {
  const attributes = {}
  const matcher = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g
  for (const match of tag.matchAll(matcher)) {
    attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? ''
  }
  return attributes
}

function extractMetadata(html, pageUrl) {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  const metaTags = html.match(/<meta\s+[^>]*>/gi) ?? []
  const meta = metaTags.map((tag) => parseAttributes(tag))
  const read = (...keys) => {
    for (const key of keys) {
      const found = meta.find((item) => (item.property ?? item.name ?? '').toLowerCase() === key)
      if (found?.content) return found.content
    }
    return ''
  }
  const title = cleanText(read('og:title', 'twitter:title') || titleMatch?.[1] || pageUrl.hostname, 300)
  const description = cleanText(read('og:description', 'twitter:description', 'description'), 600)
  const siteName = cleanText(read('og:site_name'), 120)
  const rawImage = read('og:image', 'twitter:image', 'og:image:url', 'twitter:image:src')
  let imageUrl = ''
  if (rawImage) {
    try {
      const image = new URL(rawImage, pageUrl)
      if (image.protocol === 'http:' || image.protocol === 'https:') imageUrl = image.href
    } catch {
      imageUrl = ''
    }
  }
  return { title, description, siteName, imageUrl }
}

function isIpLiteral(hostname) {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')
}

async function assertPublicUrl(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new HttpError('invalid_input', 400)
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new HttpError('invalid_input', 400)
  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')
    || hostname.endsWith('.internal') || hostname.endsWith('.home') || hostname.endsWith('.lan') || !hostname.includes('.')) {
    throw new HttpError('invalid_input', 400)
  }
  if (isIpLiteral(hostname) && !isPublicIp(hostname)) throw new HttpError('invalid_input', 400)
  if (!isIpLiteral(hostname) && typeof Deno !== 'undefined' && typeof Deno.resolveDns === 'function') {
    try {
      const records = await Deno.resolveDns(hostname, 'A')
      if (!Array.isArray(records) || records.length === 0 || records.some((address) => !isPublicIp(address))) {
        throw new HttpError('invalid_input', 400)
      }
    } catch (error) {
      if (error instanceof HttpError) throw error
      throw new HttpError('upstream_error', 502)
    }
  }
  return url
}

export async function handleBookmarkPreview({ rawUrl, fetchImpl = globalThis.fetch }) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim() || rawUrl.length > 2_000) throw new HttpError('invalid_input', 400)
  let current = await assertPublicUrl(rawUrl.trim())
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    let response
    try {
      response = await fetchImpl(current.href, {
        redirect: 'manual',
        signal: AbortSignal.timeout(12_000),
        headers: {
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'User-Agent': 'Kubo-Bookmark/1.0'
        }
      })
    } catch (error) {
      if (error?.name === 'TimeoutError') throw new HttpError('upstream_timeout', 504)
      throw new HttpError('upstream_error', 502)
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location')
      if (!location || redirects === MAX_REDIRECTS) throw new HttpError('upstream_error', 502)
      current = await assertPublicUrl(new URL(location, current).href)
      continue
    }
    if (!response.ok) throw new HttpError('upstream_error', 502)
    const contentType = response.headers.get('content-type') ?? ''
    const html = await response.text()
    if (html.length > MAX_BODY_CHARS) throw new HttpError('payload_too_large', 413)
    const metadata = /html|xml/i.test(contentType) || /<(?:!doctype|html|body|title)\b/i.test(html)
      ? extractMetadata(html, current)
      : { title: current.hostname, description: '', siteName: '', imageUrl: '' }
    return {
      url: current.href,
      title: metadata.title || current.hostname,
      description: metadata.description,
      siteName: metadata.siteName,
      imageUrl: metadata.imageUrl,
      faviconUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(current.hostname)}&sz=64`
    }
  }
  throw new HttpError('upstream_error', 502)
}
