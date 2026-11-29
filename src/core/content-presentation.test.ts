// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { getBookmarkPresentation } from './bookmark'
import { renderMarkdown } from './markdown'

describe('markdown rendering', () => {
  it('renders safe Markdown and removes raw HTML', () => {
    const html = renderMarkdown('# Title\n\n**bold** and [link](https://example.com)\n\n<script>alert(1)</script>')
    expect(html).toContain('<h1>Title</h1>')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('href="https://example.com"')
    expect(html).not.toContain('<script>')
  })

  it('removes unsafe link protocols', () => {
    const html = renderMarkdown('[bad](javascript:alert(1))')
    expect(html).not.toContain('javascript:')
  })
})

describe('bookmark presentation', () => {
  it('normalizes URLs and builds a favicon URL', () => {
    expect(getBookmarkPresentation('github.com/MalloyManga')).toEqual({
      url: 'https://github.com/MalloyManga',
      hostname: 'github.com',
      faviconUrl: 'https://www.google.com/s2/favicons?domain=github.com&sz=64'
    })
  })

  it('rejects unsafe or invalid URLs', () => {
    expect(getBookmarkPresentation('javascript:alert(1)')).toBeNull()
    expect(getBookmarkPresentation('')).toBeNull()
  })
})
