import { describe, expect, it } from 'vitest'
import { createDefaultAgentState } from './agent-store'
import { createDefaultWorkspace } from './kubo-canvas'
import {
  createDefaultKuboAgentPresets,
  focusKuboAgentPreset,
  getActiveKuboAgentPreset,
  getFocusedKuboAgentPreset,
  getKuboAgentPresetAvatarUrl,
  isKuboAgentPresetLocked,
  KUBO_AGENT_PRESET_DEFINITIONS,
  KUBO_AGENT_PRESET_IDS,
  KUBO_AGENT_PRESETS_STORAGE_KEY,
  loadKuboAgentPresets,
  mapKuboAgentPresetToIdentity,
  migrateKuboAgentPresets,
  normalizeKuboAgentPresets,
  saveKuboAgentPresets,
  updateKuboAgentPreset
} from './kubo-agent-presets'
import { createDefaultIdentity } from './kubo-username'

function createMemoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  }
}

const nowIso = '2026-11-28T00:00:00.000Z'

describe('Kubo agent presets', () => {
  it('creates the five fixed presets with Kubor active', () => {
    const state = createDefaultKuboAgentPresets(nowIso)

    expect(KUBO_AGENT_PRESET_DEFINITIONS.map((definition) => definition.name)).toEqual([
      'Kubor', 'Kubi', 'Kubo?', 'Kube', 'Kumo'
    ])
    expect(Object.keys(state.presets)).toEqual([...KUBO_AGENT_PRESET_IDS])
    expect(state.activePresetId).toBe('kubor')
    expect(state.presets.kubor.agentAvatarUrl).toBe(KUBO_AGENT_PRESET_DEFINITIONS[0].avatarUrl)
    expect(state.presets.kumo.personality.energy).toBe(0)
  })

  it('migrates existing Kubor identity and personality without replacing shared fields', () => {
    const identity = {
      ...createDefaultIdentity(),
      displayName: 'Shared workspace',
      userName: 'Malloy',
      userAvatarUrl: 'data:image/png;base64,user',
      avatarTone: '#123456',
      userId: 'usr_existing',
      spaceId: 'spc_existing',
      agentName: 'My Kubor',
      agentEmoji: '🫧',
      agentAvatarUrl: '',
      identityMd: '# IDENTITY.md\n\nCustom identity',
      soulMd: '# SOUL.md\n\nCustom soul',
      identityUpdatedAt: '2026-11-01T00:00:00.000Z',
      soulUpdatedAt: '2026-11-02T00:00:00.000Z'
    }

    const state = migrateKuboAgentPresets(identity, { energy: 3 }, nowIso)

    expect(state.presets.kubor).toMatchObject({
      agentName: 'My Kubor',
      agentEmoji: '🫧',
      agentAvatarUrl: '',
      identityMd: identity.identityMd,
      soulMd: identity.soulMd,
      identityUpdatedAt: identity.identityUpdatedAt,
      soulUpdatedAt: identity.soulUpdatedAt,
      personality: { energy: 3 }
    })
    expect(state.presets.kubor).not.toHaveProperty('displayName')
    expect(state.presets.kubor).not.toHaveProperty('userId')
    expect(state.presets.kubi.agentName).toBe('Kubi')
  })

  it('loads, migrates, and persists the preset store on first use', () => {
    const storage = createMemoryStorage()
    const identity = createDefaultIdentity()
    const first = loadKuboAgentPresets(identity, { energy: 2 }, storage)
    const second = loadKuboAgentPresets(identity, { energy: 0 }, storage)

    expect(first.presets.kubor.personality.energy).toBe(2)
    expect(second).toEqual(first)
    expect(storage.getItem(KUBO_AGENT_PRESETS_STORAGE_KEY)).not.toBeNull()
  })

  it('focuses locked previews without changing the active preset or shared identity fields', () => {
    const initial = createDefaultKuboAgentPresets(nowIso)
    const sharedIdentity = {
      ...createDefaultIdentity(),
      displayName: 'Shared workspace',
      userName: 'Malloy',
      userAvatarUrl: 'data:image/png;base64,user',
      avatarTone: '#123456',
      userId: 'usr_existing',
      spaceId: 'spc_existing'
    }
    const focused = focusKuboAgentPreset(initial, 'kumo')
    const mapped = mapKuboAgentPresetToIdentity(sharedIdentity, getFocusedKuboAgentPreset(focused))

    expect(initial.focusedPresetId).toBe('kubor')
    expect(focused.activePresetId).toBe('kubor')
    expect(focused.focusedPresetId).toBe('kumo')
    expect(focused.presets).toBe(initial.presets)
    expect(getActiveKuboAgentPreset(focused).agentName).toBe('Kubor')
    expect(mapped).toMatchObject({
      displayName: sharedIdentity.displayName,
      userName: sharedIdentity.userName,
      userAvatarUrl: sharedIdentity.userAvatarUrl,
      avatarTone: sharedIdentity.avatarTone,
      userId: sharedIdentity.userId,
      spaceId: sharedIdentity.spaceId,
      agentName: 'Kumo',
      agentEmoji: '☁️'
    })
  })

  it('edits and persists one preset independently', () => {
    const storage = createMemoryStorage()
    const identity = createDefaultIdentity()
    let state = loadKuboAgentPresets(identity, { energy: 1 }, storage)
    state = updateKuboAgentPreset(state, 'kubor', {
      agentName: 'Kubor Pro',
      agentEmoji: '🫧',
      agentAvatarUrl: 'data:image/png;base64,custom',
      identityMd: '# IDENTITY.md\n\nKubor custom identity',
      soulMd: '# SOUL.md\n\nKubor custom soul',
      personality: { energy: 2 }
    })

    expect(saveKuboAgentPresets(state, storage)).toBe(true)
    const reloaded = loadKuboAgentPresets(identity, { energy: 3 }, storage)

    expect(reloaded.presets.kubor).toMatchObject({
      agentName: 'Kubor Pro',
      agentAvatarUrl: 'data:image/png;base64,custom',
      identityMd: '# IDENTITY.md\n\nKubor custom identity',
      soulMd: '# SOUL.md\n\nKubor custom soul',
      personality: { energy: 2 }
    })
    expect(reloaded.presets.kubi.personality.energy).toBe(2)
  })

  it('falls back to migrated legacy data when stored JSON is corrupt', () => {
    const storage = createMemoryStorage()
    const identity = { ...createDefaultIdentity(), agentName: 'Legacy Kubor', soulMd: '# SOUL.md\n\nLegacy soul' }
    storage.setItem(KUBO_AGENT_PRESETS_STORAGE_KEY, '{not-json')

    const state = loadKuboAgentPresets(identity, { energy: 3 }, storage)

    expect(state.activePresetId).toBe('kubor')
    expect(state.presets.kubor.agentName).toBe('Legacy Kubor')
    expect(state.presets.kubor.soulMd).toBe('# SOUL.md\n\nLegacy soul')
    expect(state.presets.kubor.personality.energy).toBe(3)
    expect(loadKuboAgentPresets(identity, { energy: 0 }, storage)).toEqual(state)
  })

  it('normalizes damaged fields without discarding valid presets', () => {
    const state = createDefaultKuboAgentPresets(nowIso)
    state.activePresetId = 'kubi'
    state.focusedPresetId = 'kube'
    state.presets.kubi.agentName = 'Custom Kubi'
    state.presets.kube.agentAvatarUrl = 'data:image/png;base64,custom'

    const normalized = normalizeKuboAgentPresets({
      ...state,
      activePresetId: 'missing',
      presets: {
        ...state.presets,
        kubi: { ...state.presets.kubi, agentName: '', personality: { energy: 99 } },
        kube: { ...state.presets.kube, agentAvatarUrl: 'javascript:alert(1)' }
      }
    }, state)

    expect(normalized.activePresetId).toBe('kubor')
    expect(normalized.focusedPresetId).toBe('kube')
    expect(normalized.presets.kubi.agentName).toBe('Kubi')
    expect(normalized.presets.kubi.personality.energy).toBe(3)
    expect(normalized.presets.kube.agentAvatarUrl).toBe(KUBO_AGENT_PRESET_DEFINITIONS[3].avatarUrl)
    expect(normalizeKuboAgentPresets({ version: 99 }, state)).toBe(state)
  })

  it('keeps Kubor as the only active preset when loading legacy scaffold state', () => {
    const legacy = createDefaultKuboAgentPresets(nowIso)
    legacy.activePresetId = 'kumo'
    legacy.focusedPresetId = 'kube'

    const normalized = normalizeKuboAgentPresets(legacy)

    expect(normalized.activePresetId).toBe('kubor')
    expect(normalized.focusedPresetId).toBe('kube')
    expect(getActiveKuboAgentPreset(normalized).agentName).toBe('Kubor')
  })

  it('rejects every update to locked presets', () => {
    const state = createDefaultKuboAgentPresets(nowIso)
    const snapshot = structuredClone(state)

    for (const id of ['kubi', 'kubo-circle', 'kube', 'kumo'] as const) {
      expect(isKuboAgentPresetLocked(id)).toBe(true)
      expect(updateKuboAgentPreset(state, id, {
        agentName: 'Changed',
        soulMd: '# SOUL.md\n\nChanged',
        personality: { energy: 3 },
        agentAvatarUrl: '',
        avatarMode: 'orb'
      })).toBe(state)
    }

    expect(state).toEqual(snapshot)
  })

  it('persists focused preview and Kubor avatar mode independently', () => {
    const storage = createMemoryStorage()
    const identity = createDefaultIdentity()
    let state = loadKuboAgentPresets(identity, { energy: 1 }, storage)
    state = focusKuboAgentPreset(state, 'kubi')
    state = updateKuboAgentPreset(state, 'kubor', {
      agentAvatarUrl: 'data:image/png;base64,kubor',
      avatarMode: 'image'
    })
    state = updateKuboAgentPreset(state, 'kubor', { agentAvatarUrl: '', avatarMode: 'orb' })
    saveKuboAgentPresets(state, storage)

    const reloaded = loadKuboAgentPresets(identity, { energy: 3 }, storage)
    expect(reloaded.activePresetId).toBe('kubor')
    expect(reloaded.focusedPresetId).toBe('kubi')
    expect(reloaded.presets.kubor.avatarMode).toBe('orb')
    expect(reloaded.presets.kubor.agentAvatarUrl).toBe('data:image/png;base64,kubor')
    expect(getKuboAgentPresetAvatarUrl('kubor', reloaded.presets.kubor)).toBe('')
    expect(reloaded.presets.kubor.personality.energy).toBe(1)
  })

  it('defines a distinct color, vibe, status, and four energy labels for every character', () => {
    expect(KUBO_AGENT_PRESET_DEFINITIONS.map((definition) => definition.color)).toEqual([
      '#02A3FE', '#22A06B', '#EAB308', '#EC4899', '#8B5CF6'
    ])
    expect(new Set(KUBO_AGENT_PRESET_DEFINITIONS.map((definition) => definition.vibeKey)).size).toBe(5)
    expect(new Set(KUBO_AGENT_PRESET_DEFINITIONS.map((definition) => definition.statusKey)).size).toBe(5)
    for (const definition of KUBO_AGENT_PRESET_DEFINITIONS) {
      expect(definition.energyKeys).toHaveLength(4)
      expect(definition.identityMd).toContain(definition.name)
      expect(definition.soulMd).toContain(definition.name)
    }
  })

  it('does not mutate shared workspace, memory, or account state when switching', () => {
    const workspace = createDefaultWorkspace()
    workspace.cards = [{ id: 'shared-card' } as typeof workspace.cards[number]]
    workspace.settings.language = 'zh'
    workspace.settings.themeMode = 'dark'
    const agentState = createDefaultAgentState()
    agentState.memories = [{ id: 'memory-1', content: 'Shared memory', source: 'user', confirmed: true, createdAt: nowIso }]
    const account = { token: 'session-token', email: 'malloy@example.com' }
    const workspaceSnapshot = structuredClone(workspace)
    const agentSnapshot = structuredClone(agentState)
    const accountSnapshot = { ...account }

    const focused = focusKuboAgentPreset(createDefaultKuboAgentPresets(nowIso), 'kubo-circle')

    expect(getActiveKuboAgentPreset(focused).agentName).toBe('Kubor')
    expect(workspace).toEqual(workspaceSnapshot)
    expect(agentState).toEqual(agentSnapshot)
    expect(account).toEqual(accountSnapshot)
  })
})
