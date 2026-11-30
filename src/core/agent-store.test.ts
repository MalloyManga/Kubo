import { describe, expect, it, vi } from 'vitest'
import type { AgentState } from './agent-types'
import {
  AGENT_STORAGE_KEY,
  addAgentSource,
  appendAgentMessage,
  createDefaultAgentState,
  deleteAgentMemory,
  getUnreadNotificationCount,
  loadAgentState,
  markAgentNotificationRead,
  mergeAgentReply,
  removeAgentSource,
  saveAgentState,
  setAgentTaskDone,
  updateAgentMemory,
  updateAgentSourceHash
} from './agent-store'

const now = new Date('2026-11-25T12:00:00.000Z')

function createStorage() {
  const values = new Map<string, string>()
  const storage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value) })
  }
  return { storage, values }
}

function populatedState(): AgentState {
  return {
    ...createDefaultAgentState(),
    memories: [{
      id: 'memory-existing',
      content: 'User is learning TypeScript',
      source: 'user',
      confirmed: true,
      createdAt: now.toISOString()
    }],
    tasks: [{
      id: 'task-existing',
      title: 'Build the prototype',
      dueAt: null,
      status: 'done',
      createdAt: now.toISOString()
    }],
    notifications: [{
      id: 'notification-existing',
      title: 'Competition updated',
      body: 'A new template is available',
      createdAt: now.toISOString(),
      read: false
    }]
  }
}

describe('agent state persistence', () => {
  it('saves and loads state under the versioned localStorage key', () => {
    const { storage, values } = createStorage()
    const state = populatedState()

    expect(saveAgentState(state, storage)).toBe(true)
    expect(values.get(AGENT_STORAGE_KEY)).toBe(JSON.stringify(state))
    expect(loadAgentState(storage)).toEqual(state)
  })

  it('returns a fresh default state for missing, corrupt, or malformed data', () => {
    const { storage, values } = createStorage()

    expect(loadAgentState(storage)).toEqual(createDefaultAgentState())
    values.set(AGENT_STORAGE_KEY, '{broken')
    expect(loadAgentState(storage)).toEqual(createDefaultAgentState())
    values.set(AGENT_STORAGE_KEY, JSON.stringify({ ...createDefaultAgentState(), tasks: null }))
    expect(loadAgentState(storage)).toEqual(createDefaultAgentState())

    const first = loadAgentState(storage)
    const second = loadAgentState(storage)
    expect(first).not.toBe(second)
    expect(first.tasks).not.toBe(second.tasks)
  })

  it('does not throw when storage is unavailable or rejects invalid state', () => {
    const unavailable = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('denied') }
    }

    expect(loadAgentState(unavailable)).toEqual(createDefaultAgentState())
    expect(saveAgentState(createDefaultAgentState(), unavailable)).toBe(false)

    const { storage } = createStorage()
    const invalid = { ...createDefaultAgentState(), memories: null } as unknown as AgentState
    expect(saveAgentState(invalid, storage)).toBe(false)
    expect(storage.setItem).not.toHaveBeenCalled()
  })
})

describe('agent state operations', () => {
  it('appends trimmed messages without mutating the previous state', () => {
    const state = createDefaultAgentState()
    const next = appendAgentMessage(state, 'user', '  Explain this result  ', now)

    expect(state.messages).toEqual([])
    expect(next.messages).toHaveLength(1)
    expect(next.messages[0]).toMatchObject({
      role: 'user',
      content: 'Explain this result',
      createdAt: now.toISOString()
    })
    expect(appendAgentMessage(next, 'agent', '   ', now)).toBe(next)
  })

  it('merges replies, preserves existing confirmations, and deduplicates inferred items', () => {
    const state = populatedState()
    const reply = {
      reply: 'I found two next steps.',
      memories: [
        { content: '  user IS learning TypeScript ', confidence: 0.99 },
        { content: 'User is preparing for a competition', confidence: 0.9 }
      ],
      tasks: [
        { title: ' build the PROTOTYPE ', dueAt: '2026-12-01' },
        { title: 'Prepare submission materials', dueAt: null }
      ],
      notification: { title: 'Competition updated', body: 'A new template is available' }
    }

    const next = mergeAgentReply(state, reply, now)

    expect(next.memories).toHaveLength(2)
    expect(next.memories[0]).toMatchObject({ id: 'memory-existing', confirmed: true })
    expect(next.memories[1]).toMatchObject({
      content: 'User is preparing for a competition',
      source: 'inferred',
      confirmed: false
    })
    expect(next.tasks).toHaveLength(2)
    expect(next.tasks[0]).toMatchObject({ id: 'task-existing', status: 'done' })
    expect(next.tasks[1]).toMatchObject({ title: 'Prepare submission materials', status: 'open' })
    expect(next.notifications).toHaveLength(1)
    expect(next.messages).toHaveLength(1)
    expect(next.messages[0]?.content).toBe(reply.reply)

    const repeated = mergeAgentReply(next, {
      ...reply,
      notification: { title: 'Submission checklist added', body: 'Review the new checklist' }
    }, now)
    expect(repeated.memories).toHaveLength(2)
    expect(repeated.tasks).toHaveLength(2)
    expect(repeated.notifications).toHaveLength(2)
    expect(repeated.messages).toHaveLength(2)

    const duplicateNotification = mergeAgentReply(repeated, {
      ...reply,
      notification: { title: 'Submission checklist added', body: 'Review the new checklist' }
    }, now)
    expect(duplicateNotification.notifications).toHaveLength(2)
  })

  it('can merge reply metadata without appending the primary reply twice', () => {
    const state = createDefaultAgentState()
    const next = mergeAgentReply(state, {
      reply: '你好',
      memories: [],
      tasks: [],
      notification: { title: '测试', body: '内容' }
    }, now, { appendReply: false })

    expect(next.messages).toHaveLength(0)
    expect(next.notifications).toHaveLength(1)
  })

  it('adds, deduplicates, removes, and updates watched sources', () => {
    const initial = createDefaultAgentState()
    const added = addAgentSource(initial, {
      url: 'https://example.com/competition/',
      keywords: [' AI ', 'AI', 'competition']
    })

    expect(added.sources).toHaveLength(1)
    expect(added.sources[0]).toMatchObject({
      url: 'https://example.com/competition/',
      title: 'https://example.com/competition/',
      keywords: ['AI', 'competition'],
      enabled: true,
      lastCheckedAt: null,
      contentHash: null
    })
    expect(addAgentSource(added, {
      url: 'https://example.com/competition',
      keywords: ['competition']
    })).toBe(added)

    const id = added.sources[0]!.id
    const updated = updateAgentSourceHash(added, id, 'sha256-value', now)
    expect(updated.sources[0]).toMatchObject({
      contentHash: 'sha256-value',
      lastCheckedAt: now.toISOString()
    })
    expect(removeAgentSource(updated, id).sources).toEqual([])
  })

  it('updates tasks, memories, and notification read status', () => {
    const state = populatedState()
    const done = setAgentTaskDone(state, 'task-existing', false)
    expect(done.tasks[0]?.status).toBe('open')
    expect(setAgentTaskDone(done, 'task-existing', true).tasks[0]?.status).toBe('done')

    const updated = updateAgentMemory(state, 'memory-existing', '  User knows TypeScript  ')
    expect(updated.memories[0]?.content).toBe('User knows TypeScript')
    expect(deleteAgentMemory(updated, 'memory-existing').memories).toEqual([])

    expect(getUnreadNotificationCount(state)).toBe(1)
    const read = markAgentNotificationRead(state, 'notification-existing')
    expect(read.notifications[0]?.read).toBe(true)
    expect(getUnreadNotificationCount(read)).toBe(0)
  })
})
