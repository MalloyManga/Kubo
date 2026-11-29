import {
  createKuboWorkspaceRegion,
  normalizeKuboWorkspaceRegion
} from './kubo-workspace'
import type {
  CanvasCard,
  KuboCardActivityState,
  KuboShowcaseWorkspace,
  KuboWorkspaceState
} from './kubo-canvas-types'

export const KUBO_SHOWCASE_TEMPLATE_STORAGE_KEY = 'kubo.showcase-template.v1'

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
}

export function normalizeShowcaseWorkspaces(
  value: unknown,
  cards: CanvasCard[] = []
): KuboShowcaseWorkspace[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 20).flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const candidate = item as Partial<KuboShowcaseWorkspace>
    if (typeof candidate.id !== 'string' || !candidate.id
      || typeof candidate.name !== 'string' || !candidate.name
      || !isHexColor(candidate.color)) return []
    const region = normalizeKuboWorkspaceRegion(candidate.region, cards)
    return region ? [{ id: candidate.id, name: candidate.name.slice(0, 80), color: candidate.color, region }] : []
  })
}

export function createShowcaseWorkspace(
  cards: CanvasCard[],
  index: number,
  name: string,
  color: string
): KuboShowcaseWorkspace {
  const region = createKuboWorkspaceRegion(cards)
  const offset = index * 24
  return {
    id: `showcase-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${index}`}`,
    name: name.trim().slice(0, 80) || `Workspace ${index + 1}`,
    color,
    region: {
      ...region,
      x: region.x + offset,
      y: region.y + offset
    }
  }
}

export function applyCardActivity(
  cards: CanvasCard[],
  cardIds: ReadonlySet<string>,
  state: KuboCardActivityState,
  agentId: string,
  color: string,
  now = new Date().toISOString()
): CanvasCard[] {
  return cards.map((card) => {
    if (!cardIds.has(card.id)) return card
    return {
      ...card,
      agentState: state,
      agentId: state === 'idle' ? undefined : agentId,
      agentColor: state === 'idle' ? undefined : color,
      updatedAt: now
    }
  })
}

export function saveShowcaseTemplate(workspace: KuboWorkspaceState, storage?: StorageLike): boolean {
  const target = storage ?? globalThis.localStorage
  try {
    if (!target) return false
    target.setItem(KUBO_SHOWCASE_TEMPLATE_STORAGE_KEY, JSON.stringify({
      workspace,
      savedAt: new Date().toISOString()
    }))
    return true
  } catch {
    return false
  }
}

export function loadShowcaseTemplate(storage?: StorageLike): KuboWorkspaceState | null {
  const target = storage ?? globalThis.localStorage
  try {
    const raw = target?.getItem(KUBO_SHOWCASE_TEMPLATE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { workspace?: KuboWorkspaceState }
    if (!parsed.workspace || !Array.isArray(parsed.workspace.cards)) return null
    return parsed.workspace
  } catch {
    return null
  }
}
