import { describe, expect, it } from 'vitest'
import { resolveWaveBorderMode } from './kubo-wave'

describe('card border state', () => {
  it('uses the solid edit border instead of the gray wave while editing', () => {
    expect(resolveWaveBorderMode({
      isEditing: true,
      isSearchMatch: true,
      isActiveSearchMatch: false
    })).toBe('idle')
  })

  it('uses gray for matched search results and blue for the active result', () => {
    expect(resolveWaveBorderMode({
      isEditing: false,
      isSearchMatch: true,
      isActiveSearchMatch: false
    })).toBe('editing')
    expect(resolveWaveBorderMode({
      isEditing: false,
      isSearchMatch: true,
      isActiveSearchMatch: true
    })).toBe('searching')
  })

  it('keeps the border idle without a search state', () => {
    expect(resolveWaveBorderMode({
      isEditing: false,
      isSearchMatch: false,
      isActiveSearchMatch: false
    })).toBe('idle')
  })
})
