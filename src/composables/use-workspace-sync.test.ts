// @vitest-environment jsdom
import { effectScope, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentApiError, type AgentClient, type WorkspaceState } from '../core/agent-client'
import { createDefaultWorkspace } from '../core/kubo-canvas'
import type { CanvasCard } from '../core/kubo-canvas-types'
import { useWorkspaceSync } from './use-workspace-sync'

function card(id: string, updatedAt = '2026-11-27T09:00:00.000Z'): CanvasCard {
  return {
    id,
    type: 'note',
    title: id,
    x: 0,
    y: 0,
    width: 288,
    height: 264,
    createdAt: '2026-11-27T08:00:00.000Z',
    updatedAt
  }
}

function createRemoteClient(initial: WorkspaceState | null = null, initialRevision = 0) {
  let workspace = initial
  let revision = initialRevision
  const saves: Array<{ workspace: WorkspaceState; revision: number }> = []
  const client = {
    async getWorkspace() {
      return { workspace, revision }
    },
    async saveWorkspace(next: WorkspaceState, baseRevision: number) {
      if (baseRevision !== revision) throw new AgentApiError('workspace_conflict', 409)
      workspace = next
      revision += 1
      saves.push({ workspace: next, revision: baseRevision })
      return { updatedAt: '2026-11-27T09:00:00.000Z', revision }
    }
  }
  return { client: client as unknown as AgentClient, saves, getWorkspace: () => workspace }
}

async function waitFor(check: () => void) {
  await vi.waitFor(check, { timeout: 1500, interval: 10 })
}

beforeEach(() => {
  localStorage.clear()
})

describe('useWorkspaceSync', () => {
  it('pushes the local workspace when the account has no remote copy', async () => {
    const workspace = ref(createDefaultWorkspace())
    workspace.value.cards = [card('local-card')]
    const remote = createRemoteClient()
    const scope = effectScope()
    scope.run(() => useWorkspaceSync({
      workspace,
      agentClient: remote.client,
      accountToken: ref('session-token'),
      localWorkspaceExisted: true
    }))

    await waitFor(() => expect(remote.saves).toHaveLength(1))

    expect(remote.saves[0]?.revision).toBe(0)
    expect(remote.saves[0]?.workspace.cards.map((item) => item.id)).toEqual(['local-card'])
    scope.stop()
  })

  it('merges local and remote cards on the first sync without dropping either side', async () => {
    const remoteWorkspace = createDefaultWorkspace()
    remoteWorkspace.cards = [card('remote-card')]
    const remote = createRemoteClient(remoteWorkspace, 5)
    const onConflict = vi.fn()
    const workspace = ref(createDefaultWorkspace())
    workspace.value.cards = [card('local-card')]
    const scope = effectScope()
    scope.run(() => useWorkspaceSync({
      workspace,
      agentClient: remote.client,
      accountToken: ref('session-token'),
      localWorkspaceExisted: true,
      onConflict
    }))

    await waitFor(() => expect(remote.saves).toHaveLength(1))

    expect(remote.saves[0]?.revision).toBe(5)
    expect(remote.saves[0]?.workspace.cards.map((item) => item.id)).toEqual(['local-card', 'remote-card'])
    expect(onConflict).toHaveBeenCalledOnce()
    scope.stop()
  })

  it('debounces local edits into a single revisioned save', async () => {
    const remote = createRemoteClient()
    const workspace = ref(createDefaultWorkspace())
    workspace.value.cards = [card('local-card')]
    const scope = effectScope()
    scope.run(() => useWorkspaceSync({
      workspace,
      agentClient: remote.client,
      accountToken: ref('session-token'),
      localWorkspaceExisted: true
    }))
    await waitFor(() => expect(remote.saves).toHaveLength(1))

    vi.useFakeTimers()
    workspace.value.cards = [card('local-card'), card('second-card')]
    await nextTick()
    expect(remote.saves).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(800)
    await vi.waitFor(() => expect(remote.saves).toHaveLength(2), { timeout: 1500 })
    expect(remote.saves[1]?.revision).toBe(1)
    vi.useRealTimers()
    scope.stop()
  })
})
