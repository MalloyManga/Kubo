import { describe, expect, it } from 'vitest'
import {
  createActivityFromReply,
  createFailedActivity,
  createRunningActivity,
  markActivityRetry,
  sanitizeDeveloperArgs
} from './activity'
import type { AgentReply } from './agent-types'

const context = { contextChars: 120, goals: 2, memories: 1, tasks: 1 }
const reply: AgentReply = {
  reply: 'Done',
  memories: [{ content: 'User is learning TypeScript', confidence: 0.9 }],
  tasks: [{ title: 'Build the prototype', dueAt: null }],
  notification: { title: 'Competition updated', body: 'A new template is available' }
}

describe('chat Activity Group', () => {
  it('starts one real running action without simulated progress', () => {
    const group = createRunningActivity('Help me plan', 'en', context)
    expect(group.status).toBe('running')
    expect(group.items).toHaveLength(1)
    expect(group.items[0].tool).toBe('agent.chat')
    expect(group.items[0].attempts).toHaveLength(1)
  })

  it('derives evidence and outcome counts from actual reply metadata', () => {
    const running = createRunningActivity('Help me plan', 'en', context)
    const group = createActivityFromReply(running, reply, 840, context)
    expect(group.status).toBe('succeeded')
    expect(group.items[0].evidence.map((item) => item.key)).toEqual([
      'activity.evidence.context',
      'activity.evidence.memories',
      'activity.evidence.tasks',
      'activity.evidence.notification'
    ])
    expect(group.items[0].result).toMatchObject({ memories: 1, tasks: 1, notifications: 1 })
  })

  it('keeps retry attempts under the same logical action', () => {
    const running = createRunningActivity('Help me plan', 'en', context)
    const failed = createFailedActivity(running, 'Network unavailable', 500)
    const retry = markActivityRetry(failed)
    expect(retry.id).toBe(failed.id)
    expect(retry.status).toBe('running')
    expect(retry.items[0].attempts.map((attempt) => attempt.number)).toEqual([1, 2])
  })

  it('removes sensitive developer arguments', () => {
    expect(sanitizeDeveloperArgs({
      locale: 'en',
      token: 'secret',
      apiKey: 'secret',
      contextChars: 120
    })).toEqual({ locale: 'en', contextChars: 120 })
  })
})
