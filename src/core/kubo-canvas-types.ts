import { CARD_SIZE_PRESETS } from './kubo-card-presets'
import type { KuboPersonality } from './kubo-personality'
import type { LanguagePreference } from './locale'

export type { LanguagePreference } from './locale'

export type CanvasCardType = 'schedule' | 'clock-course' | 'todo' | 'note' | 'link' | 'image' | 'github'
export type GitHubWidgetVariant =
  | 'contributions-small'
  | 'contributions-large'
  | 'pr-count'
  | 'pr-list-medium'
  | 'pr-list-large'

export interface GitHubContributionDay {
  date: string
  count: number
}

export interface GitHubPullRequest {
  id: string
  title: string
  url: string
  repository: string
  state: 'open' | 'closed' | 'merged'
  updatedAt: string
}

export interface BookmarkPreview {
  title: string
  description: string
  siteName: string
  imageUrl: string
  faviconUrl: string
}
export const KUBO_WORKSPACE_STORAGE_KEY = 'kubo.workspace.v1'
export const KUBO_GRID_SIZE = 24
export const KUBO_MIN_ZOOM = 0.6
export const KUBO_MAX_ZOOM = 1.6
export const KUBO_MIN_CARD_WIDTH = 240
export const KUBO_MAX_CARD_WIDTH = 640
export const KUBO_MIN_CARD_HEIGHT = 156
export const KUBO_MAX_CARD_HEIGHT = 620
export type CanvasLayoutPreference = 'auto' | 'freeform' | 'grid'
export type EffectiveCanvasLayout = 'freeform' | 'grid'
export type DesktopChatMode = 'sidebar' | 'floating' | 'fullscreen'
export type CardSizePresetId = 'xs' | 'sm' | 'strip' | 'md' | 'tall' | 'lg'

export interface CardSizePreset {
  id: CardSizePresetId
  label: string
  width: number
  height: number
  colSpan: 1 | 2
  mobileCols: 2 | 4
  mobileRows: 1 | 2 | 3 | 4
}
export type ThemeMode = 'light' | 'dark' | 'system'
export type KuboCardActivityState = 'idle' | 'working' | 'attention'

export interface ScheduleEntry {
  id: string
  dayOfWeek: number
  startTime: string
  endTime: string
  title: string
  location?: string
}

export interface TodoItem {
  id: string
  text: string
  done: boolean
  dueAt?: string | null
}

export interface CanvasCard {
  id: string
  type: CanvasCardType
  title: string
  x: number
  y: number
  width: number
  height?: number
  colSpan?: 1 | 2
  mobileColStart?: 1 | 2 | 3
  sizePreset?: CardSizePresetId
  createdAt: string
  updatedAt: string
  scheduleEntries?: ScheduleEntry[]
  todoNote?: string
  todoItems?: TodoItem[]
  noteText?: string
  linkUrl?: string
  bookmarkPreview?: BookmarkPreview
  imageDataUrl?: string
  summary?: string
  monitoringRequested?: boolean
  monitoringActive?: boolean
  githubVariant?: GitHubWidgetVariant
  githubUsername?: string
  githubConnected?: boolean
  githubContributionDays?: GitHubContributionDay[]
  githubContributionCount?: number
  githubPullRequestCount?: number
  githubPullRequests?: GitHubPullRequest[]
  githubUpdatedAt?: string
  agentState?: KuboCardActivityState
  agentColor?: string
  agentId?: string
}

export interface CanvasSettings {
  gridSnap: boolean
  layoutMode: CanvasLayoutPreference
  zoom: number
  panX: number
  panY: number
  onboardingDismissed: boolean
  swapMobileActions: boolean
  showWindowsSearch: boolean
  desktopChatMode: DesktopChatMode
  themeMode: ThemeMode
  language: LanguagePreference
  personality: KuboPersonality
}

export interface KuboWorkspaceRegion {
  x: number
  y: number
  width: number
  height: number
}

export interface KuboShowcaseWorkspace {
  id: string
  name: string
  color: string
  region: KuboWorkspaceRegion
}

export interface KuboWorkspaceState {
  cards: CanvasCard[]
  settings: CanvasSettings
  kuborWorkspace: KuboWorkspaceRegion | null
  showcaseWorkspaces?: KuboShowcaseWorkspace[]
}

export function snapCoordinate(value: number, enabled: boolean, gridSize = KUBO_GRID_SIZE): number {
  if (!Number.isFinite(value)) return 0
  if (!enabled || gridSize <= 0) return Math.round(value)
  return Math.round(value / gridSize) * gridSize
}

export function snapCardPosition(
  x: number,
  y: number,
  gridSnap: boolean,
  gridSize = KUBO_GRID_SIZE
): { x: number; y: number } {
  return {
    x: snapCoordinate(x, gridSnap, gridSize),
    y: snapCoordinate(y, gridSnap, gridSize)
  }
}

export function resolveCardSizePresetId(card: Pick<CanvasCard, 'sizePreset' | 'width' | 'height'>): CardSizePresetId {
  // Older workspaces have no sizePreset; infer it from persisted dimensions instead of discarding their layout.
  if (card.sizePreset && CARD_SIZE_PRESETS.some((preset) => preset.id === card.sizePreset)) return card.sizePreset
  let best: CardSizePreset = CARD_SIZE_PRESETS[1]
  let bestDistance = Number.POSITIVE_INFINITY
  for (const preset of CARD_SIZE_PRESETS) {
    const distance = (preset.width - card.width) ** 2 + (preset.height - (card.height ?? 264)) ** 2
    if (distance < bestDistance) {
      best = preset
      bestDistance = distance
    }
  }
  return best.id
}
