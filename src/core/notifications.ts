import { EMAIL_NOTIFICATIONS_STORAGE_KEY } from './storage-keys'

export type NotificationPermissionState = NotificationPermission | 'unsupported'

export function isNotificationSupported(): boolean {
  return typeof globalThis.Notification === 'function'
}

export function getNotificationPermission(): NotificationPermissionState {
  return isNotificationSupported() ? globalThis.Notification.permission : 'unsupported'
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported'
  if (globalThis.Notification.permission !== 'default') return globalThis.Notification.permission

  try {
    return await globalThis.Notification.requestPermission()
  } catch {
    return 'denied'
  }
}

export async function sendNotification(title: string, body = ''): Promise<boolean> {
  if (!isNotificationSupported() || globalThis.Notification.permission !== 'granted' || !title.trim()) {
    return false
  }

  try {
    new globalThis.Notification(title, { body })
    return true
  } catch {
    return false
  }
}

export function isWebPushSupported(): boolean {
  return isNotificationSupported() &&
    typeof globalThis.PushManager === 'function' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.serviceWorker !== 'undefined' &&
    typeof navigator.serviceWorker.register === 'function'
}

function decodeApplicationServerKey(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  const binary = globalThis.atob(base64)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isWebPushSupported()) return null

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    await navigator.serviceWorker.ready
    return registration
  } catch {
    return null
  }
}

export async function subscribeWebPush(vapidPublicKey: string): Promise<PushSubscription | null> {
  const applicationServerKey = vapidPublicKey.trim()
  if (!isWebPushSupported() || !applicationServerKey) return null

  const permission = await requestNotificationPermission()
  if (permission !== 'granted') return null

  try {
    const registration = await registerNotificationServiceWorker()
    if (!registration) return null
    const existing = await registration.pushManager.getSubscription()
    return existing ?? await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeApplicationServerKey(applicationServerKey)
    })
  } catch {
    return null
  }
}

export async function unsubscribeWebPush(): Promise<boolean> {
  if (!isWebPushSupported()) return false

  try {
    const registration = await navigator.serviceWorker.getRegistration('/')
    if (!registration) return true
    const subscription = await registration.pushManager.getSubscription()
    return !subscription || subscription.unsubscribe()
  } catch {
    return false
  }
}

function getLocalStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function getEmailNotificationsEnabled(): boolean {
  try {
    return getLocalStorage()?.getItem(EMAIL_NOTIFICATIONS_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function setEmailNotificationsEnabled(enabled: boolean): boolean {
  const storage = getLocalStorage()
  if (!storage) return false

  try {
    storage.setItem(EMAIL_NOTIFICATIONS_STORAGE_KEY, String(enabled))
    return true
  } catch {
    return false
  }
}
