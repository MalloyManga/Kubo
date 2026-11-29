import { z } from 'zod'
import type {
  AgentMemory,
  AgentMessage,
  AgentMessageRole,
  AgentNotification,
  AgentReply,
  AgentSource,
  AgentState,
  AgentTask
} from './agent-types'

export const AGENT_STORAGE_KEY = 'studylens.agent.v1'
export const AGENT_STATE_EVENT = 'studylens:agent-state'

type AgentStorage = Pick<Storage, 'getItem' | 'setItem'>

export const agentStateSchema = z.object({
  messages: z.array(z.object({
    id: z.string().min(1),
    role: z.enum(['user', 'agent']),
    content: z.string(),
    createdAt: z.string().min(1)
  })),
  memories: z.array(z.object({
    id: z.string().min(1),
    content: z.string().min(1),
    source: z.enum(['user', 'inferred']),
    confirmed: z.boolean(),
    createdAt: z.string().min(1)
  })),
  goals: z.array(z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    status: z.enum(['active', 'paused', 'done']),
    createdAt: z.string().min(1)
  })),
  tasks: z.array(z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    dueAt: z.string().nullable(),
    status: z.enum(['open', 'done']),
    sourceId: z.string().min(1).optional(),
    createdAt: z.string().min(1)
  })),
  sources: z.array(z.object({
    id: z.string().min(1),
    url: z.string().min(1),
    title: z.string().min(1),
    keywords: z.array(z.string()),
    enabled: z.boolean(),
    lastCheckedAt: z.string().nullable(),
    contentHash: z.string().nullable()
  })),
  notifications: z.array(z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    body: z.string(),
    sourceUrl: z.string().min(1).optional(),
    createdAt: z.string().min(1),
    read: z.boolean()
  })),
  emailNotificationsEnabled: z.boolean()
})

function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

function normalizeUrl(value: string): string {
  try {
    const url = new URL(value)
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}${url.search}${url.hash}`
  } catch {
    return value.trim().replace(/\/+$/, '').toLowerCase()
  }
}

export function createDefaultAgentState(): AgentState {
  return {
    messages: [],
    memories: [],
    goals: [],
    tasks: [],
    sources: [],
    notifications: [],
    emailNotificationsEnabled: false
  }
}

export function loadAgentState(storage?: AgentStorage): AgentState {
  try {
    const target = storage ?? globalThis.localStorage
    const raw = target?.getItem(AGENT_STORAGE_KEY)
    if (!raw) return createDefaultAgentState()

    const parsed: unknown = JSON.parse(raw)
    const result = agentStateSchema.safeParse(parsed)
    return result.success ? result.data : createDefaultAgentState()
  } catch {
    return createDefaultAgentState()
  }
}

export function saveAgentState(state: AgentState, storage?: AgentStorage): boolean {
  const parsed = agentStateSchema.safeParse(state)
  if (!parsed.success) return false

  try {
    const target = storage ?? globalThis.localStorage
    if (!target) return false
    target.setItem(AGENT_STORAGE_KEY, JSON.stringify(parsed.data))
    return true
  } catch {
    return false
  }
}

export function appendAgentMessage(
  state: AgentState,
  role: AgentMessageRole,
  content: string,
  now = new Date()
): AgentState {
  const trimmed = content.trim()
  if (!trimmed) return state

  const message: AgentMessage = {
    id: createId(),
    role,
    content: trimmed,
    createdAt: now.toISOString()
  }
  return { ...state, messages: [...state.messages, message] }
}

export function appendAgentNotification(
  state: AgentState,
  title: string,
  body: string,
  now = new Date()
): AgentState {
  const normalizedTitle = title.trim()
  const normalizedBody = body.trim()
  if (!normalizedTitle || !normalizedBody) return state
  const duplicate = state.notifications.some((item) => (
    normalizeText(item.title) === normalizeText(normalizedTitle)
    && normalizeText(item.body) === normalizeText(normalizedBody)
  ))
  if (duplicate) return state
  return {
    ...state,
    notifications: [...state.notifications, {
      id: createId(),
      title: normalizedTitle,
      body: normalizedBody,
      createdAt: now.toISOString(),
      read: false
    }]
  }
}

export function mergeAgentReply(
  state: AgentState,
  reply: AgentReply,
  now = new Date(),
  options: { appendReply?: boolean } = {}
): AgentState {
  const createdAt = now.toISOString()
  const memories = [...state.memories]
  const tasks = [...state.tasks]
  const notifications = [...state.notifications]

  for (const memory of reply.memories) {
    const content = memory.content.trim()
    if (!content || memories.some(item => normalizeText(item.content) === normalizeText(content))) continue

    const item: AgentMemory = {
      id: createId(),
      content,
      source: 'inferred',
      confirmed: false,
      createdAt
    }
    memories.push(item)
  }

  for (const task of reply.tasks) {
    const title = task.title.trim()
    if (!title || tasks.some(item => normalizeText(item.title) === normalizeText(title))) continue

    const item: AgentTask = {
      id: createId(),
      title,
      dueAt: task.dueAt,
      status: 'open',
      createdAt
    }
    tasks.push(item)
  }

  if (reply.notification) {
    const title = reply.notification.title.trim()
    const body = reply.notification.body.trim()
    const duplicate = notifications.some(item =>
      normalizeText(item.title) === normalizeText(title) && normalizeText(item.body) === normalizeText(body)
    )

    if (title && body && !duplicate) {
      const notification: AgentNotification = {
        id: createId(),
        title,
        body,
        createdAt,
        read: false
      }
      notifications.push(notification)
    }
  }

  const withReply = options.appendReply === false ? state : appendAgentMessage(state, 'agent', reply.reply, now)
  return { ...withReply, memories, tasks, notifications }
}

export function addAgentSource(
  state: AgentState,
  input: { url: string; keywords: string[]; title?: string; enabled?: boolean }
): AgentState {
  const url = input.url.trim()
  if (!url || state.sources.some(source => normalizeUrl(source.url) === normalizeUrl(url))) return state

  const source: AgentSource = {
    id: createId(),
    url,
    title: input.title?.trim() || url,
    keywords: [...new Set(input.keywords.map(keyword => keyword.trim()).filter(Boolean))],
    enabled: input.enabled ?? true,
    lastCheckedAt: null,
    contentHash: null
  }
  return { ...state, sources: [...state.sources, source] }
}

export function removeAgentSource(state: AgentState, id: string): AgentState {
  return { ...state, sources: state.sources.filter(source => source.id !== id) }
}

export function updateAgentSourceHash(
  state: AgentState,
  id: string,
  contentHash: string,
  now = new Date()
): AgentState {
  return {
    ...state,
    sources: state.sources.map(source => source.id === id
      ? { ...source, contentHash, lastCheckedAt: now.toISOString() }
      : source)
  }
}

export function setAgentTaskDone(state: AgentState, id: string, done: boolean): AgentState {
  return {
    ...state,
    tasks: state.tasks.map(task => task.id === id
      ? { ...task, status: done ? 'done' : 'open' }
      : task)
  }
}

export function updateAgentMemory(state: AgentState, id: string, content: string): AgentState {
  const trimmed = content.trim()
  if (!trimmed) return state

  return {
    ...state,
    memories: state.memories.map(memory => memory.id === id ? { ...memory, content: trimmed } : memory)
  }
}

export function deleteAgentMemory(state: AgentState, id: string): AgentState {
  return { ...state, memories: state.memories.filter(memory => memory.id !== id) }
}

export function markAgentNotificationRead(state: AgentState, id: string): AgentState {
  return {
    ...state,
    notifications: state.notifications.map(notification => notification.id === id
      ? { ...notification, read: true }
      : notification)
  }
}

export function getUnreadNotificationCount(state: AgentState): number {
  return state.notifications.filter(notification => !notification.read).length
}

export function memoriesToMarkdown(memories: AgentMemory[]): string {
  return memories.map((memory) => `- ${memory.content}`).join('\n')
}

export function syncMemoriesFromMarkdown(state: AgentState, markdown: string): AgentState {
  const createdAt = new Date().toISOString()
  const lines = markdown.split(/\r?\n/).map((line) => line.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean)
  const existing = new Set(state.memories.map((memory) => normalizeText(memory.content)))
  const memories = [...state.memories]
  for (const content of lines.slice(0, 200)) {
    if (existing.has(normalizeText(content))) continue
    existing.add(normalizeText(content))
    memories.push({ id: createId(), content, source: 'user', confirmed: true, createdAt })
  }
  return { ...state, memories }
}
