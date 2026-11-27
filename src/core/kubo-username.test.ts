import { describe, expect, it } from 'vitest'
import { createDefaultIdentity, loadKuboIdentity, saveKuboIdentity } from './kubo-username'

function createMemoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  }
}

describe('Kubo identity avatar persistence', () => {
  it('keeps the bundled static avatar across reloads', () => {
    const storage = createMemoryStorage()
    const identity = createDefaultIdentity()

    expect(saveKuboIdentity(identity, storage)).toBe(true)
    expect(loadKuboIdentity(storage).agentAvatarUrl).toBe(identity.agentAvatarUrl)
  })

  it('keeps the dynamic Orb choice across repeated reloads', () => {
    const storage = createMemoryStorage()
    const identity = { ...createDefaultIdentity(), agentAvatarUrl: '' }

    expect(saveKuboIdentity(identity, storage)).toBe(true)
    expect(loadKuboIdentity(storage).agentAvatarUrl).toBe('')

    const reloaded = loadKuboIdentity(storage)
    expect(saveKuboIdentity(reloaded, storage)).toBe(true)
    expect(loadKuboIdentity(storage).agentAvatarUrl).toBe('')
  })
})
