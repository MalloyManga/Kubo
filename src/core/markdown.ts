import DOMPurify from 'dompurify'
import { marked } from 'marked'

const renderer = new marked.Renderer()
renderer.html = () => ''

export function renderMarkdown(source: string): string {
  const html = marked.parse(source, {
    async: false,
    gfm: true,
    breaks: true,
    renderer
  }) as string
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'iframe', 'form', 'input', 'button', 'textarea', 'select', 'option'],
    FORBID_ATTR: ['style', 'srcdoc'],
    ALLOWED_URI_REGEXP: /^(?:https?:\/\/|mailto:|\/|#)/i
  })
}
