import { afterEach, describe, expect, it, vi } from 'vitest'
import { useChatAttachments } from './use-chat-attachments'

const t = ((key: string) => key) as Parameters<typeof useChatAttachments>[0]

afterEach(() => vi.unstubAllGlobals())

describe('chat attachments', () => {
  it('serializes links and text previews without mutating attachment names', () => {
    const attachments = useChatAttachments(t)
    attachments.addLink('example.com/course')
    vi.stubGlobal('FileReader', class {
      result = '# notes'
      readAsText() {}
    })
    attachments.handleFileSelected({
      0: { name: 'notes.md', type: 'text/markdown' },
      length: 1
    } as unknown as FileList)
    attachments.pendingAttachments.value.push({ id: 'text', kind: 'file', name: 'notes.md', textPreview: '# notes' })
    attachments.pendingAttachments.value.push({ id: 'image', kind: 'image', name: 'photo.png' })
    expect(attachments.buildOutgoingMessage('  Summarize this  ')).toBe(
      'Summarize this\n[Attachment link] https://example.com/course\n[Attachment file] notes.md: # notes\n[Attachment image] photo.png'
    )
    attachments.clearAttachments()
    expect(attachments.pendingAttachments.value).toEqual([])
  })

  it('keeps user content untouched and lets callers insert normalized links into capsules', () => {
    const attachments = useChatAttachments(t)
    expect(attachments.addLink('https://example.com/a?x=1')).toBe('https://example.com/a?x=1')
    attachments.clearAttachments()
    expect(attachments.buildOutgoingMessage('  中文原文\nMarkdown  ')).toBe('中文原文\nMarkdown')
    expect(attachments.addLink('   ')).toBeNull()
    expect(attachments.addLink('啊啊 中文')).toBeNull()
    expect(attachments.addLink('不是链接')).toBeNull()
    expect(attachments.pendingAttachments.value).toEqual([])
    expect(attachments.addLink('bilibili.com')).toBe('https://bilibili.com')
    expect(attachments.pendingAttachments.value).toHaveLength(1)
  })
})
