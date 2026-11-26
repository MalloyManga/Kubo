import type { AgentReply } from './agent-types'
import type { AppLocale } from './kubo-canvas'

export type ActivityStatus = 'queued' | 'running' | 'awaiting_approval' | 'succeeded' | 'failed' | 'cancelled'

export interface ActivityAttempt {
  number: number
  status: ActivityStatus
  startedAt: string
  durationMs?: number
  error?: string
}

export interface ActivityEvidence {
  key: string
  params?: Record<string, string | number>
}

export interface ActivityApproval {
  action: string
  target: string
  consequence: string
  preview: string
}

export interface ActivityItem {
  id: string
  tool: string
  status: ActivityStatus
  args: Record<string, string | number | boolean>
  result: Record<string, string | number | boolean>
  evidence: ActivityEvidence[]
  durationMs?: number
  error?: string
  attempts: ActivityAttempt[]
  approval?: ActivityApproval
}

export interface ActivityGroup {
  id: string
  status: ActivityStatus
  items: ActivityItem[]
  startedAt: string
  completedAt?: string
  error?: string
  request?: {
    message: string
    locale: AppLocale
    contextChars: number
    goals: number
    memories: number
    tasks: number
  }
}

export interface ActivityContextInfo {
  contextChars: number
  goals: number
  memories: number
  tasks: number
}

function activityId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `activity-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function createRunningActivity(
  message: string,
  locale: AppLocale,
  context: ActivityContextInfo
): ActivityGroup {
  const startedAt = new Date().toISOString()
  return {
    id: activityId(),
    status: 'running',
    startedAt,
    request: { message, locale, ...context },
    items: [{
      id: `${activityId()}-chat`,
      tool: 'agent.chat',
      status: 'running',
      args: {
        locale,
        contextChars: context.contextChars,
        goals: context.goals,
        memories: context.memories,
        tasks: context.tasks
      },
      result: {},
      evidence: [],
      attempts: [{ number: 1, status: 'running', startedAt }]
    }]
  }
}

function hashString(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0
  return hash
}

export function completionSummaryKey(group: ActivityGroup): string {
  const variants = ['activity.summary.one', 'activity.summary.two', 'activity.summary.three']
  return variants[hashString(group.id) % variants.length]
}

export function createActivityFromReply(
  group: ActivityGroup,
  reply: AgentReply,
  durationMs: number,
  context: ActivityContextInfo
): ActivityGroup {
  const evidence: ActivityEvidence[] = []
  if (context.contextChars > 0) evidence.push({ key: 'activity.evidence.context' })
  if (reply.memories.length > 0) evidence.push({ key: 'activity.evidence.memories', params: { count: reply.memories.length } })
  if (reply.tasks.length > 0) evidence.push({ key: 'activity.evidence.tasks', params: { count: reply.tasks.length } })
  if (reply.notification) evidence.push({ key: 'activity.evidence.notification', params: { count: 1 } })
  if (evidence.length === 0) evidence.push({ key: 'activity.evidence.reply' })
  const completedAt = new Date().toISOString()
  return {
    ...group,
    status: 'succeeded',
    completedAt,
    items: [{
      ...group.items[0],
      status: 'succeeded',
      durationMs,
      evidence,
      result: {
        memories: reply.memories.length,
        tasks: reply.tasks.length,
        notifications: reply.notification ? 1 : 0,
        replyChars: reply.reply.length
      },
      attempts: group.items[0]?.attempts.map((attempt) => ({
        ...attempt,
        status: 'succeeded',
        durationMs
      })) ?? [{ number: 1, status: 'succeeded', startedAt: group.startedAt, durationMs }]
    }]
  }
}

export function createFailedActivity(group: ActivityGroup, error: string, durationMs: number): ActivityGroup {
  const completedAt = new Date().toISOString()
  return {
    ...group,
    status: 'failed',
    completedAt,
    error,
    items: [{
      ...group.items[0],
      status: 'failed',
      durationMs,
      error,
      attempts: group.items[0]?.attempts.map((attempt) => ({
        ...attempt,
        status: 'failed',
        durationMs,
        error
      })) ?? [{ number: 1, status: 'failed', startedAt: group.startedAt, durationMs, error }]
    }]
  }
}

export function markActivityRetry(group: ActivityGroup): ActivityGroup {
  const startedAt = new Date().toISOString()
  const attemptNumber = (group.items[0]?.attempts.at(-1)?.number ?? 0) + 1
  return {
    ...group,
    status: 'running',
    completedAt: undefined,
    error: undefined,
    items: [{
      ...group.items[0],
      status: 'running',
      durationMs: undefined,
      error: undefined,
      evidence: [],
      result: {},
      attempts: [...group.items[0].attempts, { number: attemptNumber, status: 'running', startedAt }]
    }]
  }
}

export function sanitizeDeveloperArgs(args: Record<string, unknown>): Record<string, string | number | boolean> {
  const sensitive = /token|secret|password|authorization|api.?key|cookie|trace|chain.?of.?thought/i
  const clean: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(args)) {
    if (sensitive.test(key)) continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') clean[key] = value
  }
  return clean
}
