import test from 'node:test'
import assert from 'node:assert/strict'
import {
  handleDemoWorkspaceGet,
  handleDemoWorkspacePut,
  validateDemoWorkspace
} from '../functions/demo-workspace-handler.mjs'

function createStorage() {
  const files = new Map()
  return {
    files,
    async download(path) {
      const value = files.get(path)
      return value === undefined
        ? new Response(null, { status: 404 })
        : new Response(value, { status: 200 })
    },
    async upload(path, bytes) {
      files.set(path, new TextDecoder().decode(bytes))
    }
  }
}

function workspace() {
  return {
    cards: [{
      id: 'note-1',
      type: 'note',
      title: 'Demo note',
      x: 24,
      y: 24,
      width: 288,
      height: 264,
      sizePreset: 'sm',
      noteText: '# Hello',
      agentState: 'attention',
      agentColor: '#8B5CF6',
      agentId: 'kumo'
    }],
    settings: {
      gridSnap: true,
      layoutMode: 'freeform',
      zoom: 1,
      panX: 0,
      panY: 0,
      onboardingDismissed: true,
      swapMobileActions: false,
      showWindowsSearch: true,
      desktopChatMode: 'sidebar',
      themeMode: 'light',
      language: 'auto',
      personality: 'kubor'
    },
    kuborWorkspace: null,
    showcaseWorkspaces: [{
      id: 'showcase-kumo',
      name: 'Kumo',
      color: '#8B5CF6',
      region: { x: 0, y: 0, width: 720, height: 480 }
    }]
  }
}

test('demo workspace validates cards and settings', () => {
  const validated = validateDemoWorkspace(workspace())
  assert.equal(validated.cards[0].id, 'note-1')
  assert.equal(validated.cards[0].agentState, 'attention')
  assert.equal(validated.showcaseWorkspaces[0].name, 'Kumo')
  assert.equal(validated.settings.layoutMode, 'freeform')
  assert.throws(() => validateDemoWorkspace({ ...workspace(), cards: [{ ...workspace().cards[0], type: 'unknown' }] }))
  assert.throws(() => validateDemoWorkspace({
    ...workspace(),
    showcaseWorkspaces: [{ ...workspace().showcaseWorkspaces[0], color: 'red' }]
  }))
})

test('demo workspace get returns null before first save', async () => {
  const result = await handleDemoWorkspaceGet({ storage: createStorage() })
  assert.deepEqual(result, { workspace: null, updatedAt: null })
})

test('demo workspace put rejects non-owner and persists owner snapshot', async () => {
  const storage = createStorage()
  await assert.rejects(() => handleDemoWorkspacePut({ payload: { workspace: workspace() }, storage, isOwner: false }), { status: 403 })
  const saved = await handleDemoWorkspacePut({ payload: { workspace: workspace() }, storage, isOwner: true })
  assert.equal(saved.workspace.cards[0].title, 'Demo note')
  const loaded = await handleDemoWorkspaceGet({ storage })
  assert.equal(loaded.workspace.cards[0].noteText, '# Hello')
  assert.equal(loaded.workspace.cards[0].agentColor, '#8B5CF6')
  assert.equal(loaded.workspace.showcaseWorkspaces[0].id, 'showcase-kumo')
  assert.equal(loaded.updatedAt, saved.updatedAt)
})
