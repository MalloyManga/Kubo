import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getEmailNotificationsEnabled,
  getNotificationPermission,
  registerNotificationServiceWorker,
  requestNotificationPermission,
  sendNotification,
  setEmailNotificationsEnabled,
  subscribeWebPush,
  unsubscribeWebPush
} from './notifications'
import { NativeNotifications } from './native-notifications'

const nativeMocks = vi.hoisted(() => {
  const plugin = {
    requestPermission: vi.fn(),
    areEnabled: vi.fn(),
    show: vi.fn(),
    getToken: vi.fn()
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

const VAPID_PUBLIC_KEY = 'dGVzdC12YXBpZC1rZXk'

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

function installWebPush(options: {
  permission?: NotificationPermission
  existing?: boolean
} = {}) {
  const notification = installNotification(options.permission ?? 'granted')
  const subscriptionJson = {
    endpoint: 'https://push.example.test/subscription',
    keys: { p256dh: 'test-p256dh', auth: 'test-auth' }
  }
  const subscription = {
    toJSON: vi.fn(() => subscriptionJson),
    unsubscribe: vi.fn(async () => true)
  }
  const getSubscription = vi.fn(async () => options.existing ? subscription : null)
  const subscribe = vi.fn(async () => subscription)
  const registration = { pushManager: { getSubscription, subscribe }, scope: '/' }
  const serviceWorker = {
    register: vi.fn(async () => registration),
    ready: Promise.resolve(registration),
    getRegistration: vi.fn(async () => registration)
  }
  vi.stubGlobal('navigator', { serviceWorker })
  vi.stubGlobal('PushManager', vi.fn())

  return { notification, registration, serviceWorker, subscription, getSubscription, subscribe }
}

beforeEach(() => {
  nativeMocks.platform = 'web'
  nativeMocks.plugin.requestPermission.mockReset()
  nativeMocks.plugin.areEnabled.mockReset()
  nativeMocks.plugin.show.mockReset()
  nativeMocks.plugin.getToken.mockReset()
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

describe('Web push', () => {
  it('degrades safely when push APIs are unsupported', async () => {
    vi.stubGlobal('Notification', undefined)
    vi.stubGlobal('PushManager', undefined)
    vi.stubGlobal('navigator', undefined)

    await expect(registerNotificationServiceWorker()).resolves.toBeNull()
    await expect(subscribeWebPush(VAPID_PUBLIC_KEY)).resolves.toBeNull()
    await expect(unsubscribeWebPush()).resolves.toBe(false)
  })

  it('does not subscribe without a VAPID public key', async () => {
    const push = installWebPush()

    await expect(subscribeWebPush('')).resolves.toBeNull()
    expect(push.serviceWorker.register).not.toHaveBeenCalled()
    expect(push.subscribe).not.toHaveBeenCalled()
  })

  it('does not subscribe when notification permission is denied', async () => {
    const push = installWebPush({ permission: 'default' })
    push.notification.requestPermission.mockResolvedValue('denied')

    await expect(subscribeWebPush(VAPID_PUBLIC_KEY)).resolves.toBeNull()
    expect(push.serviceWorker.register).not.toHaveBeenCalled()
  })

  it('registers the same-origin worker and returns a push subscription', async () => {
    const push = installWebPush()

    await expect(subscribeWebPush(VAPID_PUBLIC_KEY)).resolves.toBe(push.subscription)
    expect(push.serviceWorker.register).toHaveBeenCalledWith('/sw.js', { scope: '/' })
    expect(push.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: expect.any(Uint8Array)
    })
  })

  it('reuses an existing push subscription', async () => {
    const push = installWebPush({ existing: true })

    await expect(subscribeWebPush(VAPID_PUBLIC_KEY)).resolves.toBe(push.subscription)
    expect(push.subscribe).not.toHaveBeenCalled()
  })

  it('returns null when subscription fails', async () => {
    const push = installWebPush()
    push.subscribe.mockRejectedValue(new Error('Push unavailable'))

    await expect(subscribeWebPush(VAPID_PUBLIC_KEY)).resolves.toBeNull()
  })

  it('unsubscribes through the active service worker registration', async () => {
    const push = installWebPush({ existing: true })

    await expect(unsubscribeWebPush()).resolves.toBe(true)
    expect(push.serviceWorker.getRegistration).toHaveBeenCalledWith('/')
    expect(push.subscription.unsubscribe).toHaveBeenCalled()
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
    await expect(NativeNotifications.getToken()).resolves.toEqual({ supported: false, token: null })
    expect(nativeMocks.plugin.requestPermission).not.toHaveBeenCalled()
    expect(nativeMocks.plugin.areEnabled).not.toHaveBeenCalled()
    expect(nativeMocks.plugin.show).not.toHaveBeenCalled()
    expect(nativeMocks.plugin.getToken).not.toHaveBeenCalled()
  })

  it('uses the Android bridge for permission, status and display', async () => {
    nativeMocks.platform = 'android'
    nativeMocks.plugin.requestPermission.mockResolvedValue({ notification: 'granted' })
    nativeMocks.plugin.areEnabled.mockResolvedValue({ enabled: true })
    nativeMocks.plugin.show.mockResolvedValue(undefined)
    nativeMocks.plugin.getToken.mockResolvedValue({ supported: true, token: 'fcm-token' })

    await expect(NativeNotifications.requestPermission()).resolves.toEqual({ supported: true, granted: true })
    await expect(NativeNotifications.areEnabled()).resolves.toBe(true)
    await expect(NativeNotifications.show('Study update', 'A new task is ready.')).resolves.toBe(true)
    await expect(NativeNotifications.getToken()).resolves.toEqual({ supported: true, token: 'fcm-token' })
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
    nativeMocks.plugin.getToken.mockRejectedValue(new Error('FCM unavailable'))

    await expect(NativeNotifications.requestPermission()).resolves.toEqual({ supported: true, granted: false })
    await expect(NativeNotifications.areEnabled()).resolves.toBe(false)
    await expect(NativeNotifications.show('Study update')).resolves.toBe(false)
    await expect(NativeNotifications.getToken()).resolves.toEqual({ supported: false, token: null })
  })

  it('reports FCM as unsupported when Google Play services are unavailable', async () => {
    nativeMocks.platform = 'android'
    nativeMocks.plugin.getToken.mockResolvedValue({ supported: false, token: null })

    await expect(NativeNotifications.getToken()).resolves.toEqual({ supported: false, token: null })
  })
})
