import { describe, expect, it } from 'vitest'
import { formatTimestamp, parseHttpUrl, safeHttpUrl } from './agent-utils'

describe('agent-utils', () => {
  it('accepts valid HTTP URLs', () => {
    expect(parseHttpUrl('https://example.com/updates')?.hostname).toBe('example.com')
    expect(safeHttpUrl('http://example.com')).toBe('http://example.com/')
  })

  it('rejects unsafe protocols and embedded credentials', () => {
    expect(parseHttpUrl('javascript:alert(1)')).toBeNull()
    expect(parseHttpUrl('https://user:pass@example.com')).toBeNull()
    expect(parseHttpUrl('not a url')).toBeNull()
  })

  it('formats valid timestamps and ignores invalid ones', () => {
    expect(formatTimestamp(null)).toBe('')
    expect(formatTimestamp('invalid')).toBe('')
    expect(formatTimestamp('2026-11-25T08:00:00.000Z')).not.toBe('')
  })
})
