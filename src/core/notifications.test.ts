import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getEmailNotificationsEnabled,
  getNotificationPermission,
  requestNotificationPermission,
  sendNotification,
  setEmailNotificationsEnabled
} from './notifications'
import { NativeNotifications } from './native-notifications'

const nativeMocks = vi.hoisted(() => {
  const plugin = {
    requestPermission: vi.fn(),
    areEnabled: vi.fn(),
    show: vi.fn()
  }

  return {
    platform: 'web',
    plugin,
    registerPlugin: vi.fn(() => plugin)
  }
})

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => nativeMocks.platform },
  registerPlugin: nativeMocks.registerPlugin
}))

function installNotification(permission: NotificationPermission = 'default') {
  const constructor = vi.fn(function (this: object) {})
  const requestPermission = vi.fn<() => Promise<NotificationPermission>>()
  Object.defineProperty(constructor, 'permission', { value: permission, configurable: true })
  Object.assign(constructor, { requestPermission })
  vi.stubGlobal('Notification', constructor)
  return { constructor, requestPermission }
}

function installLocalStorage() {
  const values = new Map<string, string>()
  const storage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value))
  }
  vi.stubGlobal('localStorage', storage)
  return storage
}

beforeEach(() => {
  nativeMocks.platform = 'web'
  nativeMocks.plugin.requestPermission.mockReset()
  nativeMocks.plugin.areEnabled.mockReset()
  nativeMocks.plugin.show.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Web notifications', () => {
  it('degrades safely when notifications are unsupported', async () => {
    vi.stubGlobal('Notification', undefined)

    expect(getNotificationPermission()).toBe('unsupported')
    await expect(requestNotificationPermission()).resolves.toBe('unsupported')
    await expect(sendNotification('Study update')).resolves.toBe(false)
  })

  it('does not send when permission is denied by default', async () => {
    const notification = installNotification('default')
    notification.requestPermission.mockResolvedValue('denied')

    expect(getNotificationPermission()).toBe('default')
    await expect(requestNotificationPermission()).resolves.toBe('denied')
    await expect(sendNotification('Study update')).resolves.toBe(false)
    expect(notification.constructor).not.toHaveBeenCalled()
  })

  it('sends when permission is granted', async () => {
    const notification = installNotification('granted')

    await expect(requestNotificationPermission()).resolves.toBe('granted')
    await expect(sendNotification('Study update', 'A new task is ready.')).resolves.toBe(true)
    expect(notification.constructor).toHaveBeenCalledWith('Study update', { body: 'A new task is ready.' })
  })

  it('returns false when sending fails', async () => {
    const notification = installNotification('granted')
    notification.constructor.mockImplementation(function (this: object) {
      throw new Error('Notification unavailable')
    })

    await expect(sendNotification('Study update')).resolves.toBe(false)
  })
})

describe('email notification setting', () => {
  it('defaults to disabled and persists explicit changes', () => {
    installLocalStorage()

    expect(getEmailNotificationsEnabled()).toBe(false)
    expect(setEmailNotificationsEnabled(true)).toBe(true)
    expect(getEmailNotificationsEnabled()).toBe(true)
    expect(setEmailNotificationsEnabled(false)).toBe(true)
    expect(getEmailNotificationsEnabled()).toBe(false)
  })
})

describe('native notifications', () => {
  it('degrades safely outside Android', async () => {
    await expect(NativeNotifications.requestPermission()).resolves.toEqual({ supported: false, granted: false })
    await expect(NativeNotifications.areEnabled()).resolves.toBe(false)
    await expect(NativeNotifications.show('Study update')).resolves.toBe(false)
    expect(nativeMocks.plugin.requestPermission).not.toHaveBeenCalled()
    expect(nativeMocks.plugin.areEnabled).not.toHaveBeenCalled()
    expect(nativeMocks.plugin.show).not.toHaveBeenCalled()
  })

  it('uses the Android bridge for permission, status and display', async () => {
    nativeMocks.platform = 'android'
    nativeMocks.plugin.requestPermission.mockResolvedValue({ notification: 'granted' })
    nativeMocks.plugin.areEnabled.mockResolvedValue({ enabled: true })
    nativeMocks.plugin.show.mockResolvedValue(undefined)

    await expect(NativeNotifications.requestPermission()).resolves.toEqual({ supported: true, granted: true })
    await expect(NativeNotifications.areEnabled()).resolves.toBe(true)
    await expect(NativeNotifications.show('Study update', 'A new task is ready.')).resolves.toBe(true)
    expect(nativeMocks.plugin.show).toHaveBeenCalledWith({
      title: 'Study update',
      body: 'A new task is ready.'
    })
  })

  it('returns safe values when the Android bridge rejects calls', async () => {
    nativeMocks.platform = 'android'
    nativeMocks.plugin.requestPermission.mockRejectedValue(new Error('Permission unavailable'))
    nativeMocks.plugin.areEnabled.mockRejectedValue(new Error('Status unavailable'))
    nativeMocks.plugin.show.mockRejectedValue(new Error('Display unavailable'))

    await expect(NativeNotifications.requestPermission()).resolves.toEqual({ supported: true, granted: false })
    await expect(NativeNotifications.areEnabled()).resolves.toBe(false)
    await expect(NativeNotifications.show('Study update')).resolves.toBe(false)
  })
})
