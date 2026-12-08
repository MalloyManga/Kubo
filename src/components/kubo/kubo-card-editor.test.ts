// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import KuboCardEditorModal from './KuboCardEditorModal.vue'
import KuboWidgetPickerSheet from './KuboWidgetPickerSheet.vue'
import { createCanvasCard } from '../../core/kubo-canvas'
import { CARD_SIZE_PRESETS } from '../../core/kubo-card-presets'
import { cleanupMounted, mountComponent, setLocale } from './test-harness'

beforeEach(() => setLocale('en'))
afterEach(cleanupMounted)

describe('KuboCardEditorModal', () => {
  it('renders English labels and placeholders', () => {
    const card = createCanvasCard('todo', { x: 0, y: 0 })
    mountComponent(KuboCardEditorModal, { card })
    const dialog = document.querySelector('[data-testid="card-detail-editor"]')
    expect(dialog?.getAttribute('aria-label')).toBe('Edit card details')
    expect(document.body.textContent).toContain('Todo items (2)')
    expect(document.querySelector('[data-testid="card-editor-title-input"]')).not.toBeNull()
  })

  it('renders Chinese labels in the Chinese locale', () => {
    setLocale('zh-CN')
    const card = createCanvasCard('todo', { x: 0, y: 0 })
    mountComponent(KuboCardEditorModal, { card })
    expect(document.body.textContent).toContain('待办事项（2）')
  })

  it('adds a localized default todo item', async () => {
    const card = createCanvasCard('todo', { x: 0, y: 0 })
    mountComponent(KuboCardEditorModal, { card })
    const buttons = [...document.querySelectorAll('button')]
    const addButton = buttons.find((b) => b.textContent?.includes('Add item'))
    addButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await Promise.resolve()
    const inputs = [...document.querySelectorAll('input[type="text"]')] as HTMLInputElement[]
    expect(inputs.some((input) => input.value === 'New todo')).toBe(true)
  })

  it('renders nothing without a card', () => {
    mountComponent(KuboCardEditorModal, { card: null })
    expect(document.querySelector('[data-testid="card-detail-editor"]')).toBeNull()
  })
})

describe('KuboWidgetPickerSheet', () => {
  it('lists card types and preset labels in English', () => {
    mountComponent(KuboWidgetPickerSheet, { open: true })
    const body = document.body.textContent ?? ''
    expect(body).toContain('Schedule')
    expect(body).toContain('Quick note')
    expect(body).toContain('2×1 Small')
    const nav = document.querySelector('nav')
    expect(nav?.textContent).not.toMatch(/[一-龥]/)
  })

  it('lists card types and preset labels in Chinese', () => {
    setLocale('zh-CN')
    mountComponent(KuboWidgetPickerSheet, { open: true })
    const body = document.body.textContent ?? ''
    expect(body).toContain('课表卡片')
    expect(body).toContain('2×1 小卡')
  })

  it('exposes localized search affordances', () => {
    mountComponent(KuboWidgetPickerSheet, { open: true })
    const search = document.querySelector('[data-testid="widget-search"]')
    expect(search?.getAttribute('aria-label')).toBe('Search card types')
    expect(search?.getAttribute('placeholder')).toBe('Search')
  })
})

describe('card size presets', () => {
  it('exposes translation keys instead of hardcoded labels', () => {
    for (const preset of CARD_SIZE_PRESETS) {
      expect(preset.labelKey).toBe(`preset.${preset.id}`)
    }
  })
})
