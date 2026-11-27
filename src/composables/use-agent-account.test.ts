import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { AgentApiError, type AgentClient } from '../core/agent-client'
import type { AuthTokenStorage } from '../core/auth-client'
import { createDefaultAgentState } from '../core/agent-store'
import type { AgentState } from '../core/agent-types'
import { useAgentAccount } from './use-agent-account'

const createdAt = '2026-11-25T12:00:00.000Z'

function stateWithMessage(id: string, content: string): AgentState {
  return {
    ...createDefaultAgentState(),
    messages: [{ id, role: 'user', content, createdAt }]
  }
}

function setup() {
  const local = stateWithMessage('local', 'Local work')
  const remote = stateWithMessage('remote', 'Remote work')
  const agentState = ref(local)
  let token: string | null = 'session-token'
  const tokenStorage: AuthTokenStorage = {
    get: () => token,
    set: (value) => { token = value },
    clear: () => { token = null }
  }
  const client = {
    getRemoteStateWithRevision: vi.fn(),
    saveRemoteStateWithRevision: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined)
  }
  const onRemoteState = vi.fn()
  const account = useAgentAccount(
    agentState,
    client as unknown as AgentClient,
    tokenStorage,
    onRemoteState
  )
  return { account, agentState, client, local, onRemoteState, remote, tokenStorage }
}

describe('useAgentAccount revision synchronization', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value) }
    })
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('tracks refresh and save revisions and sends the last observed revision', async () => {
    const { account, agentState, client, remote, local } = setup()
    client.getRemoteStateWithRevision.mockResolvedValue({ state: remote, revision: 7 })
    client.saveRemoteStateWithRevision
      .mockResolvedValueOnce({ updatedAt: createdAt, revision: 8 })
      .mockResolvedValueOnce({ updatedAt: createdAt, revision: 9 })

    await expect(account.refreshRemoteState()).resolves.toBe(true)
    expect(account.remoteRevision.value).toBe(7)
    expect(agentState.value).toEqual(remote)

    const firstEdit = stateWithMessage('edit-1', 'First local edit')
    await account.replaceAgentState(firstEdit)
    await vi.advanceTimersByTimeAsync(800)
    expect(client.saveRemoteStateWithRevision).toHaveBeenNthCalledWith(1, firstEdit, 7)
    expect(account.remoteRevision.value).toBe(8)
    expect(account.accountSyncStatus.value).toBe('synced')

    const secondEdit = stateWithMessage('edit-2', 'Second local edit')
    await account.replaceAgentState(secondEdit)
    await vi.advanceTimersByTimeAsync(800)
    expect(client.saveRemoteStateWithRevision).toHaveBeenNthCalledWith(2, secondEdit, 8)
    expect(account.remoteRevision.value).toBe(9)
    expect(agentState.value).toEqual(secondEdit)
    expect(agentState.value).not.toEqual(local)
  })

  it('creates absent remote state from revision zero and adopts the returned revision', async () => {
    const { account, agentState, client, local } = setup()
    client.getRemoteStateWithRevision.mockResolvedValue({ state: null, revision: 0 })
    client.saveRemoteStateWithRevision.mockResolvedValue({ updatedAt: createdAt, revision: 1 })

    await expect(account.refreshRemoteState()).resolves.toBe(true)
    expect(client.saveRemoteStateWithRevision).toHaveBeenCalledWith(local, 0)
    expect(account.remoteRevision.value).toBe(1)
    expect(agentState.value).toEqual(local)
  })

  it('surfaces 409, preserves local state and stops automatic overwrite retries', async () => {
    const { account, agentState, client, remote } = setup()
    client.getRemoteStateWithRevision.mockResolvedValue({ state: remote, revision: 7 })
    client.saveRemoteStateWithRevision.mockRejectedValue(new AgentApiError('state_conflict', 409))
    await account.refreshRemoteState()

    const localEdit = stateWithMessage('local-edit', 'Do not discard this work')
    await account.replaceAgentState(localEdit)
    await vi.advanceTimersByTimeAsync(800)

    expect(agentState.value).toEqual(localEdit)
    expect(account.remoteRevision.value).toBe(7)
    expect(account.hasRemoteConflict.value).toBe(true)
    expect(account.accountSyncStatus.value).toBe('error')
    expect(account.accountError.value).toContain('其他设备')
    expect(client.saveRemoteStateWithRevision).toHaveBeenCalledOnce()

    await account.replaceAgentState(stateWithMessage('local-edit-2', 'Still local'))
    await vi.advanceTimersByTimeAsync(800)
    account.handleWindowFocus()
    await vi.advanceTimersByTimeAsync(0)
    expect(client.saveRemoteStateWithRevision).toHaveBeenCalledOnce()
    expect(client.getRemoteStateWithRevision).toHaveBeenCalledOnce()
    expect(account.remoteRevision.value).toBe(7)
    expect(agentState.value.messages[0]?.content).toBe('Still local')
  })
})
