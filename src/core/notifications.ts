export type NotificationPermissionState = NotificationPermission | 'unsupported'

const EMAIL_NOTIFICATIONS_KEY = 'studylens.agent.emailNotificationsEnabled'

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

function getLocalStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function getEmailNotificationsEnabled(): boolean {
  try {
    return getLocalStorage()?.getItem(EMAIL_NOTIFICATIONS_KEY) === 'true'
  } catch {
    return false
  }
}

export function setEmailNotificationsEnabled(enabled: boolean): boolean {
  const storage = getLocalStorage()
  if (!storage) return false

  try {
    storage.setItem(EMAIL_NOTIFICATIONS_KEY, String(enabled))
    return true
  } catch {
    return false
  }
}
