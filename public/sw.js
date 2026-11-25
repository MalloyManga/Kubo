self.addEventListener('push', (event) => {
  if (!event.data) return

  let payload = {}
  try {
    const value = event.data.json()
    if (value && typeof value === 'object') payload = value
  } catch {
    payload = { body: event.data.text() }
  }

  const title = typeof payload.title === 'string' && payload.title.trim()
    ? payload.title
    : 'StudyLens'
  const body = typeof payload.body === 'string' ? payload.body : ''
  const sourceUrl = typeof payload.url === 'string'
    ? payload.url
    : payload.data && typeof payload.data.url === 'string'
      ? payload.data.url
      : ''
  const options = { body, data: { url: sourceUrl } }

  if (typeof payload.tag === 'string' && payload.tag.trim()) options.tag = payload.tag

  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const fallback = new URL('/', self.location.origin).href
  let destination = fallback
  const sourceUrl = event.notification.data && event.notification.data.url

  if (typeof sourceUrl === 'string' && sourceUrl) {
    try {
      const url = new URL(sourceUrl, self.location.origin)
      const sameOrigin = url.origin === self.location.origin
      if (url.protocol === 'https:' || (url.protocol === 'http:' && sameOrigin)) destination = url.href
    } catch {
      destination = fallback
    }
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      const existing = clients.find((client) => new URL(client.url).origin === self.location.origin)
      if (existing) {
        if ('navigate' in existing) await existing.navigate(destination)
        return existing.focus()
      }
      if (self.clients.openWindow) await self.clients.openWindow(destination)
    })
  )
})
