import { describe, expect, it } from 'vitest'
import type { AgentState } from './agent-types'
import {
  getLatestAgentMessageAt,
  getUnreadAgentMessages,
  markAgentMessagesRead
} from './agent-unread'

function createState(messages: AgentState['messages']): AgentState {
  return {
    messages,
    memories: [],
    goals: [],
    tasks: [],
    sources: [],
    notifications: [],
    emailNotificationsEnabled: false
  }
}

const messages: AgentState['messages'] = [
  { id: 'u1', role: 'user', content: '你好', createdAt: '2026-12-01T10:00:00.000Z' },
  { id: 'a1', role: 'agent', content: 'Ready.', createdAt: '2026-12-01T10:00:01.000Z' },
  { id: 'u2', role: 'user', content: '再问一次', createdAt: '2026-12-01T10:01:00.000Z' },
  { id: 'a2', role: 'agent', content: '收到。', createdAt: '2026-12-01T10:01:01.000Z' }
]

describe('agent unread messages', () => {
  it('counts only agent messages after the read timestamp', () => {
    const state = createState(messages)
    expect(getUnreadAgentMessages(state, '2026-12-01T10:00:01.000Z').map((message) => message.id))
      .toEqual(['a2'])
    expect(getUnreadAgentMessages(state, '2026-12-01T10:01:01.000Z')).toEqual([])
  })

  it('uses the latest agent message as the read marker', () => {
    expect(getLatestAgentMessageAt(createState(messages))).toBe('2026-12-01T10:01:01.000Z')
  })

  it('never moves the read marker backwards', () => {
    const state = createState(messages)
    expect(markAgentMessagesRead(state, '2026-12-01T10:01:01.000Z')).toBe('2026-12-01T10:01:01.000Z')
    expect(markAgentMessagesRead(state, '2026-12-01T09:00:00.000Z')).toBe('2026-12-01T10:01:01.000Z')
  })
})
