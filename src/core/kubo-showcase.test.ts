import { describe, expect, it } from 'vitest'
import {
  applyCardActivity,
  createShowcaseWorkspace,
  loadShowcaseTemplate,
  normalizeShowcaseWorkspaces,
  saveShowcaseTemplate
} from './kubo-showcase'
import { createDefaultWorkspace, createCanvasCard } from './kubo-canvas'

function createMemoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) }
  }
}

describe('kubo-showcase', () => {
  it('creates overlapping colored workspaces around the same cards', () => {
    const card = createCanvasCard('note', { title: 'Shared card' })
    const first = createShowcaseWorkspace([card], 0, 'Kubo', '#02A3FE')
    const second = createShowcaseWorkspace([card], 1, 'Kumo', '#8B5CF6')
    expect(first.region.width).toBe(second.region.width)
    expect(first.region.height).toBe(second.region.height)
    expect(second.region.x).toBe(first.region.x + 24)
    expect(second.color).toBe('#8B5CF6')
  })

  it('normalizes only valid showcase workspaces', () => {
    const card = createCanvasCard('note', { title: 'Shared card' })
    const valid = createShowcaseWorkspace([card], 0, 'Kubo', '#02A3FE')
    const normalized = normalizeShowcaseWorkspaces([
      valid,
      { id: 'bad', name: 'Bad', color: 'red', region: valid.region }
    ], [card])
    expect(normalized).toHaveLength(1)
    expect(normalized[0].id).toBe(valid.id)
    expect(normalized[0].color).toBe(valid.color)
  })

  it('applies one Agent activity state to selected cards', () => {
    const first = createCanvasCard('note', { title: 'First' })
    const second = createCanvasCard('note', { title: 'Second' })
    const cards = applyCardActivity([first, second], new Set([first.id]), 'attention', 'kumo', '#8B5CF6')
    expect(cards[0].agentState).toBe('attention')
    expect(cards[0].agentColor).toBe('#8B5CF6')
    expect(cards[1].agentState).toBeUndefined()
  })

  it('saves and loads a local template without publishing it', () => {
    const storage = createMemoryStorage()
    const workspace = createDefaultWorkspace()
    expect(saveShowcaseTemplate(workspace, storage)).toBe(true)
    expect(loadShowcaseTemplate(storage)).toEqual(workspace)
  })
})
