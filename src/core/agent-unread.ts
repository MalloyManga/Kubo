import type { AgentMessage, AgentState } from './agent-types'

export const AGENT_READ_AT_STORAGE_KEY = 'kubo.agent.read-at.v1'

export function getLatestAgentMessageAt(state: AgentState): string | null {
  for (let index = state.messages.length - 1; index >= 0; index -= 1) {
    const message = state.messages[index]
    if (message.role === 'agent') return message.createdAt
  }
  return null
}

export function getUnreadAgentMessages(state: AgentState, readAt: string | null): AgentMessage[] {
  const threshold = readAt ? Date.parse(readAt) : Number.NaN
  if (Number.isNaN(threshold)) return []
  return state.messages.filter((message) => (
    message.role === 'agent' && Date.parse(message.createdAt) > threshold
  ))
}

export function loadAgentReadAt(): string | null {
  try {
    return localStorage.getItem(AGENT_READ_AT_STORAGE_KEY)
  } catch {
    return null
  }
}

export function saveAgentReadAt(value: string): void {
  try {
    localStorage.setItem(AGENT_READ_AT_STORAGE_KEY, value)
  } catch {
    // storage is optional
  }
}

export function resolveAgentReadAt(state: AgentState): string {
  const stored = loadAgentReadAt()
  if (stored) return stored
  const initial = getLatestAgentMessageAt(state) ?? new Date().toISOString()
  saveAgentReadAt(initial)
  return initial
}

export function markAgentMessagesRead(state: AgentState, currentReadAt: string): string {
  const latest = getLatestAgentMessageAt(state)
  if (!latest || Date.parse(latest) <= Date.parse(currentReadAt)) return currentReadAt
  saveAgentReadAt(latest)
  return latest
}
