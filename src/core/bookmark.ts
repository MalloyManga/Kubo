export interface BookmarkPresentation {
  url: string
  hostname: string
  faviconUrl: string
}

export function getBookmarkPresentation(rawUrl?: string | null): BookmarkPresentation | null {
  const value = rawUrl?.trim()
  if (!value) return null
  try {
    const normalized = /^https?:\/\//i.test(value) ? value : `https://${value}`
    const url = new URL(normalized)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return {
      url: url.href,
      hostname: url.hostname.replace(/^www\./, ''),
      faviconUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(url.hostname)}&sz=64`
    }
  } catch {
    return null
  }
}
