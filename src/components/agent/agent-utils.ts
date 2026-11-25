const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
})

export function parseHttpUrl(value: string | undefined): URL | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) return null
    if (url.username || url.password) return null
    return url
  } catch {
    return null
  }
}

export function safeHttpUrl(value: string | undefined): string | null {
  return parseHttpUrl(value)?.toString() ?? null
}

export function formatTimestamp(value: string | null): string {
  if (!value) return ''
  const timestamp = Date.parse(value)
  return Number.isNaN(timestamp) ? '' : dateFormatter.format(timestamp)
}
