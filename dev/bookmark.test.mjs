import test from 'node:test'
import assert from 'node:assert/strict'
import { handleBookmarkPreview } from '../functions/bookmark-handler.mjs'

test('bookmark preview extracts Open Graph metadata', async () => {
  const fetchImpl = async () => new Response(`<!doctype html><html><head>
    <title>Fallback title</title>
    <meta property="og:title" content="天池比赛" />
    <meta property="og:description" content="AI 学习比赛页面" />
    <meta property="og:site_name" content="天池" />
    <meta property="og:image" content="/cover.png" />
  </head><body></body></html>`, { status: 200, headers: { 'content-type': 'text/html' } })
  const preview = await handleBookmarkPreview({ rawUrl: 'https://example.com/page', fetchImpl })
  assert.equal(preview.title, '天池比赛')
  assert.equal(preview.description, 'AI 学习比赛页面')
  assert.equal(preview.siteName, '天池')
  assert.equal(preview.imageUrl, 'https://example.com/cover.png')
})

test('bookmark preview rejects local and unsafe URLs', async () => {
  await assert.rejects(() => handleBookmarkPreview({ rawUrl: 'http://localhost/admin', fetchImpl: async () => new Response('') }), { status: 400 })
  await assert.rejects(() => handleBookmarkPreview({ rawUrl: 'javascript:alert(1)', fetchImpl: async () => new Response('') }), { status: 400 })
})
