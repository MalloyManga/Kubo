// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import KuboToolActivity from './KuboToolActivity.vue'
import KuboMobileInboxPage from './KuboMobileInboxPage.vue'
import KuboDesktopInbox from './KuboDesktopInbox.vue'
import type { AgentNotification, AgentToolEvent } from '../../core/agent-types'
import { cleanupMounted, mountComponent, setLocale } from './test-harness'

beforeEach(() => setLocale('en'))
afterEach(cleanupMounted)

const toolEvent: AgentToolEvent = {
  id: 'e1',
  name: 'read_card_image',
  status: 'done',
  summary: 'ok'
}

const notification: AgentNotification = {
  id: 'n1',
  title: 'Reminder',
  body: 'Body',
  createdAt: '2026-12-08T09:00:00.000Z',
  read: false
}

describe('KuboToolActivity', () => {
  it('renders tool labels in English', () => {
    const { el } = mountComponent(KuboToolActivity, { events: [toolEvent] })
    expect(el.textContent).toContain('Read image')
  })

  it('renders tool labels in Chinese', () => {
    setLocale('zh-CN')
    const { el } = mountComponent(KuboToolActivity, { events: [toolEvent] })
    expect(el.textContent).toContain('读取图片')
  })

  it('renders nothing without events', () => {
    const { el } = mountComponent(KuboToolActivity, { events: [] })
    expect(el.querySelector('[data-testid="agent-tool-events"]')).toBeNull()
  })
})

describe('KuboMobileInboxPage', () => {
  it('shows localized chrome and no Chinese in English locale', () => {
    const { el } = mountComponent(KuboMobileInboxPage, { notifications: [notification] })
    expect(el.textContent).toContain('Mark all read')
    expect(el.textContent).not.toMatch(/[一-龥]/)
    expect(el.querySelector('section')?.getAttribute('aria-label')).toBe('Kubor inbox')
  })

  it('shows Chinese copy in the Chinese locale', () => {
    setLocale('zh-CN')
    const { el } = mountComponent(KuboMobileInboxPage, { notifications: [notification] })
    expect(el.textContent).toContain('全部已读')
    expect(el.querySelector('section')?.getAttribute('aria-label')).toBe('Kubor 收件箱')
  })

  it('shows the empty hint when there are no notifications', () => {
    const { el } = mountComponent(KuboMobileInboxPage, { notifications: [] })
    expect(el.textContent).toContain('No proactive messages from Kubor')
  })
})

describe('KuboDesktopInbox', () => {
  it('exposes a localized trigger label and empty state', async () => {
    const { el } = mountComponent(KuboDesktopInbox, { notifications: [], unreadCount: 0 })
    const trigger = el.querySelector('[data-testid="desktop-inbox-trigger"]')
    expect(trigger?.getAttribute('aria-label')).toBe('Open inbox')
    trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await Promise.resolve()
    expect(document.body.textContent).toContain('No proactive reminders')
  })
})
