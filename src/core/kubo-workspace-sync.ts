import type { CanvasCard, KuboWorkspaceRegion, KuboWorkspaceState } from './kubo-canvas-types'

export interface WorkspaceSyncSnapshot {
  cards: CanvasCard[]
  kuborWorkspace: KuboWorkspaceRegion | null
}

export function createWorkspaceSyncSnapshot(state: KuboWorkspaceState): WorkspaceSyncSnapshot {
  return {
    cards: state.cards,
    kuborWorkspace: state.kuborWorkspace
  }
}

function fnv1a(value: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function hashWorkspaceSyncSnapshot(snapshot: WorkspaceSyncSnapshot): string {
  return fnv1a(JSON.stringify({
    cards: snapshot.cards,
    kuborWorkspace: snapshot.kuborWorkspace
  }))
}

export function hashKuboWorkspace(state: KuboWorkspaceState): string {
  return hashWorkspaceSyncSnapshot(createWorkspaceSyncSnapshot(state))
}

function isCardNewer(candidate: CanvasCard, current: CanvasCard): boolean {
  const candidateTime = Date.parse(candidate.updatedAt)
  const currentTime = Date.parse(current.updatedAt)
  if (Number.isFinite(candidateTime) && Number.isFinite(currentTime)) return candidateTime > currentTime
  return candidate.updatedAt > current.updatedAt
}

export function mergeWorkspaceCards(local: CanvasCard[], remote: CanvasCard[]): CanvasCard[] {
  const remoteById = new Map(remote.map((card) => [card.id, card]))
  const merged: CanvasCard[] = []
  const seen = new Set<string>()
  for (const card of local) {
    seen.add(card.id)
    const remoteCard = remoteById.get(card.id)
    merged.push(remoteCard && isCardNewer(remoteCard, card) ? remoteCard : card)
  }
  for (const card of remote) {
    if (!seen.has(card.id)) merged.push(card)
  }
  return merged
}

export function mergeWorkspaceSnapshot(
  local: WorkspaceSyncSnapshot,
  remote: WorkspaceSyncSnapshot
): WorkspaceSyncSnapshot {
  return {
    cards: mergeWorkspaceCards(local.cards, remote.cards),
    kuborWorkspace: local.kuborWorkspace ?? remote.kuborWorkspace
  }
}
