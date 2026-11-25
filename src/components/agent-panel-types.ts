export type AgentPanelMessageRole = 'user' | 'agent'

export interface AgentPanelMessage {
  id: string
  role: AgentPanelMessageRole
  content: string
  createdAt: string
}

export interface AgentPanelMemory {
  id: string
  content: string
  source: 'user' | 'inferred'
  confirmed: boolean
  createdAt: string
}

export interface AgentPanelGoal {
  id: string
  title: string
  status: 'active' | 'paused' | 'done'
  createdAt: string
}

export interface AgentPanelTask {
  id: string
  title: string
  dueAt: string | null
  status: 'open' | 'done'
  sourceId?: string
  createdAt: string
}

export interface AgentPanelSource {
  id: string
  url: string
  title: string
  keywords: string[]
  enabled: boolean
  lastCheckedAt: string | null
  contentHash: string | null
}

export interface AgentPanelNotification {
  id: string
  title: string
  body: string
  sourceUrl?: string
  createdAt: string
  read: boolean
}

export interface AgentPanelState {
  messages: AgentPanelMessage[]
  memories: AgentPanelMemory[]
  goals: AgentPanelGoal[]
  tasks: AgentPanelTask[]
  sources: AgentPanelSource[]
  notifications: AgentPanelNotification[]
  emailNotificationsEnabled: boolean
}
