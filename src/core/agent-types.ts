import type { CanvasCard, GitHubContributionDay, GitHubPullRequest, KuboWorkspaceRegion } from './kubo-canvas-types'

export type AgentMessageRole = 'user' | 'agent'
export type AccountSyncStatus = 'idle' | 'syncing' | 'synced' | 'error'

export interface AgentMessage {
  id: string
  role: AgentMessageRole
  content: string
  createdAt: string
}

export interface AgentMemory {
  id: string
  content: string
  source: 'user' | 'inferred'
  confirmed: boolean
  createdAt: string
}

export interface AgentGoal {
  id: string
  title: string
  status: 'active' | 'paused' | 'done'
  createdAt: string
}

export interface AgentTask {
  id: string
  title: string
  dueAt: string | null
  status: 'open' | 'done'
  sourceId?: string
  createdAt: string
}

export interface AgentSource {
  id: string
  url: string
  title: string
  keywords: string[]
  enabled: boolean
  lastCheckedAt: string | null
  contentHash: string | null
}

export interface AgentNotification {
  id: string
  title: string
  body: string
  sourceUrl?: string
  createdAt: string
  read: boolean
}

export interface AgentState {
  messages: AgentMessage[]
  memories: AgentMemory[]
  goals: AgentGoal[]
  tasks: AgentTask[]
  sources: AgentSource[]
  notifications: AgentNotification[]
  emailNotificationsEnabled: boolean
}

export interface AgentContext {
  originalText?: string
  summary?: string
  translation?: string
}

export interface AgentWorkspace {
  cards: CanvasCard[]
  region: KuboWorkspaceRegion | null
}

export interface AgentToolEvent {
  id: string
  name: 'get_workspace_card_ids' | 'read_card_content' | 'read_card_image' | 'monitor_link' | 'create_card' | 'update_card'
  status: 'running' | 'done'
  summary: string
  cardId?: string
  url?: string
}

export interface GitHubIntegrationData {
  githubConnected: boolean
  githubUsername: string
  githubContributionDays: GitHubContributionDay[]
  githubContributionCount: number
  githubPullRequestCount: number
  githubPullRequests: GitHubPullRequest[]
  githubUpdatedAt?: string
}

export interface AgentReply {
  reply: string
  memories: Array<{ content: string; confidence: number }>
  tasks: Array<{ title: string; dueAt: string | null }>
  notification: { title: string; body: string } | null
  toolEvents?: AgentToolEvent[]
  workspaceCards?: CanvasCard[]
}

export interface ScanSourceInput {
  id: string
  url: string
  keywords: string[]
  previousHash: string | null
}

export interface ScanSourceResult {
  id: string
  url: string
  title: string
  changed: boolean
  hash: string
}

export interface ScanResponse {
  result: AgentReply
  sources: ScanSourceResult[]
}

export interface WebPushSubscriptionInput {
  endpoint: string
  expirationTime?: number | null
  keys: {
    p256dh: string
    auth: string
  }
}
