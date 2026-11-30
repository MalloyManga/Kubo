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
  it('uses the Malloy preset identity and migrates the legacy generated name', () => {
    const identity = createDefaultIdentity()
    expect(identity.userName).toBe('Malloy')
    expect(identity.displayName).toBe('Malloy 的 Workspace')

    const storage = createMemoryStorage()
    saveKuboIdentity({ ...identity, userName: 'Kuber123', displayName: 'Kuber123' }, storage)
    const migrated = loadKuboIdentity(storage)
    expect(migrated.userName).toBe('Malloy')
    expect(migrated.displayName).toBe('Malloy 的 Workspace')
  })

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
