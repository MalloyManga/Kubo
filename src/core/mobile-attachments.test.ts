import { describe, expect, it } from 'vitest'
import { getCameraErrorKind } from './mobile-attachments'

describe('mobile camera errors', () => {
  it('treats cancellation as a silent no-op', () => {
    expect(getCameraErrorKind(new Error('User cancelled'))).toBe('cancelled')
  })

  it('maps permission failures separately', () => {
    expect(getCameraErrorKind(new Error('Permission denied'))).toBe('permission')
  })

  it('maps unknown failures to a safe generic error', () => {
    expect(getCameraErrorKind(new Error('Camera unavailable'))).toBe('failed')
  })
})
