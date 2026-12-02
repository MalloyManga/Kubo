import { describe, expect, it } from 'vitest'
import { createDefaultWorkspace } from './kubo-canvas'
import type { CanvasCard } from './kubo-canvas-types'
import {
  createWorkspaceSyncSnapshot,
  hashKuboWorkspace,
  hashWorkspaceSyncSnapshot,
  mergeWorkspaceCards,
  mergeWorkspaceSnapshot
} from './kubo-workspace-sync'

function card(id: string, updatedAt: string, title = id): CanvasCard {
  return {
    id,
    type: 'note',
    title,
    x: 0,
    y: 0,
    width: 288,
    height: 264,
    createdAt: '2026-11-27T08:00:00.000Z',
    updatedAt
  }
}

describe('workspace sync merge', () => {
  it('keeps cards from both devices and chooses the newer card by id', () => {
    const local = [
      card('shared', '2026-11-27T09:00:00.000Z', 'local shared'),
      card('local-only', '2026-11-27T09:00:00.000Z')
    ]
    const remote = [
      card('shared', '2026-11-27T10:00:00.000Z', 'remote shared'),
      card('remote-only', '2026-11-27T09:00:00.000Z')
    ]

    const merged = mergeWorkspaceCards(local, remote)

    expect(merged.map((item) => item.id)).toEqual(['shared', 'local-only', 'remote-only'])
    expect(merged[0]?.title).toBe('remote shared')
  })

  it('keeps the local card when it is newer than the remote copy', () => {
    const local = [card('shared', '2026-11-27T11:00:00.000Z', 'local shared')]
    const remote = [card('shared', '2026-11-27T10:00:00.000Z', 'remote shared')]

    expect(mergeWorkspaceCards(local, remote)[0]?.title).toBe('local shared')
  })

  it('prefers the local workspace region and falls back to the remote region', () => {
    const local = { cards: [], kuborWorkspace: { x: 1, y: 2, width: 300, height: 400 } }
    const remote = { cards: [], kuborWorkspace: { x: 5, y: 6, width: 500, height: 600 } }

    expect(mergeWorkspaceSnapshot(local, remote).kuborWorkspace).toEqual(local.kuborWorkspace)
    expect(mergeWorkspaceSnapshot({ cards: [], kuborWorkspace: null }, remote).kuborWorkspace).toEqual(remote.kuborWorkspace)
  })
})

describe('workspace sync hash', () => {
  it('ignores device-only settings and changes with cards or the workspace region', () => {
    const workspace = createDefaultWorkspace()
    const initial = hashKuboWorkspace(workspace)
    workspace.settings.themeMode = 'dark'
    expect(hashKuboWorkspace(workspace)).toBe(initial)

    workspace.cards = [card('card-1', '2026-11-27T09:00:00.000Z')]
    expect(hashKuboWorkspace(workspace)).not.toBe(initial)

    const snapshot = createWorkspaceSyncSnapshot(workspace)
    expect(hashWorkspaceSyncSnapshot(snapshot)).toBe(hashKuboWorkspace(workspace))
  })
})
