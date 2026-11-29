import { computed, ref, type ComputedRef } from 'vue'
import type { AgentClient } from '../core/agent-client'
import type { AgentNotification } from '../core/agent-types'
import {
  getNotificationPermission,
  isWebPushSupported,
  requestNotificationPermission,
  sendNotification,
  subscribeWebPush,
  unsubscribeWebPush
} from '../core/notifications'
import { NativeNotifications } from '../core/native-notifications'
import { ANDROID_PUSH_TOKEN_STORAGE_KEY, PUSH_ENDPOINT_STORAGE_KEY } from '../core/storage-keys'

const VAPID_PUBLIC_KEY = String(import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim()

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function usePushNotifications(
  agentClient: AgentClient,
  isAndroid: ComputedRef<boolean>,
  hasToken: () => boolean,
  onNotice: (message: string) => void
) {
  const pushEnabled = ref(false)
  const pushBusy = ref(false)
  const canConfigurePush = computed(() => isAndroid.value || (isWebPushSupported() && Boolean(VAPID_PUBLIC_KEY)))

  function savePushPreference(key: string, value: string | null) {
    try {
      if (value) localStorage.setItem(key, value)
      else localStorage.removeItem(key)
    } catch {
      onNotice('通知设置无法保存，本次使用不受影响。')
    }
  }

  async function requestAgentNotifications() {
    try {
      if (isAndroid.value) await NativeNotifications.requestPermission()
      else await requestNotificationPermission()
    } catch {
      onNotice('通知权限未开启，主动动态仍会显示在 Agent 中。')
    }
  }

  async function enablePushNotifications() {
    if (pushBusy.value || pushEnabled.value) return
    if (!canConfigurePush.value) {
      onNotice('当前环境暂不支持后台通知。')
      return
    }
    if (!hasToken()) {
      onNotice('请先登录后再开启后台通知。')
      return
    }

    pushBusy.value = true
    try {
      if (isAndroid.value) {
        const permission = await NativeNotifications.requestPermission()
        if (!permission.granted) {
          onNotice('通知权限未开启，请在系统设置中允许通知。')
          return
        }
        const result = await NativeNotifications.getToken()
        if (!result.supported || !result.token) {
          onNotice('当前设备暂不支持 FCM 后台通知。')
          return
        }
        await agentClient.registerAndroidToken(result.token)
        savePushPreference(ANDROID_PUSH_TOKEN_STORAGE_KEY, result.token)
      } else {
        const subscription = await subscribeWebPush(VAPID_PUBLIC_KEY)
        if (!subscription) {
          onNotice(!VAPID_PUBLIC_KEY
            ? '当前站点暂未配置后台通知。'
            : getNotificationPermission() === 'denied'
              ? '通知权限被拒绝，请在浏览器设置中允许通知。'
              : '后台通知订阅失败，请稍后重试。')
          return
        }
        const subscriptionJson = subscription.toJSON()
        const endpoint = subscriptionJson.endpoint
        const p256dh = subscriptionJson.keys?.p256dh
        const auth = subscriptionJson.keys?.auth
        if (!endpoint || !p256dh || !auth) {
          await unsubscribeWebPush()
          onNotice('后台通知订阅信息不完整，请重试。')
          return
        }
        await agentClient.registerWebPushSubscription({
          endpoint,
          expirationTime: subscriptionJson.expirationTime ?? null,
          keys: { p256dh, auth }
        })
        savePushPreference(PUSH_ENDPOINT_STORAGE_KEY, endpoint)
      }
      pushEnabled.value = true
      onNotice('后台通知已开启，重要动态会及时送达。')
    } catch (error) {
      if (!isAndroid.value) await unsubscribeWebPush()
      onNotice(error instanceof Error ? error.message : '后台通知开启失败，请稍后重试。')
    } finally {
      pushBusy.value = false
    }
  }

  async function disablePushNotifications() {
    if (pushBusy.value) return
    if (!hasToken()) {
      onNotice('请先登录后再管理后台通知。')
      return
    }

    pushBusy.value = true
    let localSubscriptionRemoved = true
    try {
      if (isAndroid.value) {
        const token = readPreference(ANDROID_PUSH_TOKEN_STORAGE_KEY)
        if (token) await agentClient.removeAndroidToken(token)
        savePushPreference(ANDROID_PUSH_TOKEN_STORAGE_KEY, null)
      } else {
        const endpoint = readPreference(PUSH_ENDPOINT_STORAGE_KEY)
        if (endpoint) await agentClient.removeWebPushSubscription(endpoint)
        localSubscriptionRemoved = await unsubscribeWebPush()
        savePushPreference(PUSH_ENDPOINT_STORAGE_KEY, null)
      }
      pushEnabled.value = false
      onNotice(localSubscriptionRemoved
        ? '后台通知已关闭，站内主动动态仍会保留。'
        : '账号后台订阅已关闭，本机浏览器订阅可能仍保留。')
    } catch (error) {
      onNotice(error instanceof Error ? error.message : '后台通知关闭失败，请稍后重试。')
    } finally {
      pushBusy.value = false
    }
  }

  function togglePushNotifications() {
    if (pushEnabled.value) void disablePushNotifications()
    else void enablePushNotifications()
  }

  async function syncPushRegistration() {
    pushEnabled.value = Boolean(readPreference(isAndroid.value ? ANDROID_PUSH_TOKEN_STORAGE_KEY : PUSH_ENDPOINT_STORAGE_KEY))
    if (!isAndroid.value || !hasToken()) return
    if (!(await NativeNotifications.areEnabled())) {
      pushEnabled.value = false
      return
    }

    try {
      const result = await NativeNotifications.getToken()
      if (!result.supported || !result.token) return
      const previousToken = readPreference(ANDROID_PUSH_TOKEN_STORAGE_KEY)
      if (previousToken && previousToken !== result.token) await agentClient.removeAndroidToken(previousToken)
      if (previousToken !== result.token) await agentClient.registerAndroidToken(result.token)
      savePushPreference(ANDROID_PUSH_TOKEN_STORAGE_KEY, result.token)
      pushEnabled.value = true
    } catch {
      pushEnabled.value = false
    }
  }

  async function deliverAgentNotification(notification: AgentNotification) {
    try {
      if (isAndroid.value) {
        if (!(await NativeNotifications.areEnabled())) await NativeNotifications.requestPermission()
        await NativeNotifications.show(notification.title, notification.body)
      } else {
        await requestNotificationPermission()
        await sendNotification(notification.title, notification.body)
      }
    } catch {
      onNotice('主动动态已保存，但系统通知暂时无法显示。')
    }
  }

  return {
    canConfigurePush,
    deliverAgentNotification,
    pushBusy,
    pushEnabled,
    requestAgentNotifications,
    syncPushRegistration,
    togglePushNotifications
  }
}
