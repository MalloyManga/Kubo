import { Capacitor, registerPlugin } from '@capacitor/core'
import type { PermissionState } from '@capacitor/core'

export interface NativeNotificationOptions {
  title: string
  body?: string
}

interface NativeNotificationsPlugin {
  requestPermission(): Promise<{ notification: PermissionState }>
  areEnabled(): Promise<{ enabled: boolean }>
  show(options: NativeNotificationOptions): Promise<void>
}

export interface NativeNotificationPermissionResult {
  supported: boolean
  granted: boolean
}

const plugin = registerPlugin<NativeNotificationsPlugin>('AgentNotifications')

export const NativeNotifications = {
  async requestPermission(): Promise<NativeNotificationPermissionResult> {
    if (Capacitor.getPlatform() !== 'android') return { supported: false, granted: false }

    try {
      const result = await plugin.requestPermission()
      return { supported: true, granted: result.notification === 'granted' }
    } catch {
      return { supported: true, granted: false }
    }
  },

  async areEnabled(): Promise<boolean> {
    if (Capacitor.getPlatform() !== 'android') return false

    try {
      return Boolean((await plugin.areEnabled()).enabled)
    } catch {
      return false
    }
  },

  async show(title: string, body = ''): Promise<boolean> {
    if (Capacitor.getPlatform() !== 'android' || !title.trim()) return false

    try {
      await plugin.show({ title, body })
      return true
    } catch {
      return false
    }
  }
}
