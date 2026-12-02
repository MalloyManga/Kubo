import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export interface NativeSpeechAvailability {
  available: boolean
  onDeviceAvailable: boolean
}

export interface NativeSpeechPlugin {
  isAvailable(): Promise<NativeSpeechAvailability>
  requestPermission(): Promise<{ granted: boolean }>
  start(options: { lang: string }): Promise<{ started: boolean; onDevice?: boolean }>
  stop(): Promise<void>
  cancel(): Promise<void>
  addListener(
    eventName: 'speechPartial' | 'speechResult',
    listenerFunc: (event: { text: string }) => void
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'speechRms',
    listenerFunc: (event: { level: number }) => void
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'speechState',
    listenerFunc: (event: { state: 'ready' | 'speaking' | 'processing' | 'ended' | 'canceled' }) => void
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'speechError',
    listenerFunc: (event: { code: string }) => void
  ): Promise<PluginListenerHandle>
}

const plugin = registerPlugin<NativeSpeechPlugin>('SpeechInput')

export const NativeSpeech = {
  isAndroidNative(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  },

  hasPlugin(): boolean {
    return Capacitor.isPluginAvailable('SpeechInput')
  },

  async isAvailable(): Promise<NativeSpeechAvailability> {
    if (!this.isAndroidNative() || !this.hasPlugin()) {
      return { available: false, onDeviceAvailable: false }
    }
    try {
      return await plugin.isAvailable()
    } catch {
      return { available: false, onDeviceAvailable: false }
    }
  },

  async requestPermission(): Promise<boolean> {
    if (!this.isAndroidNative() || !this.hasPlugin()) return false
    try {
      return Boolean((await plugin.requestPermission()).granted)
    } catch {
      return false
    }
  },

  async start(lang: string): Promise<{ started: boolean; onDevice?: boolean }> {
    return plugin.start({ lang })
  },

  async stop(): Promise<void> {
    if (!this.isAndroidNative() || !this.hasPlugin()) return
    await plugin.stop()
  },

  async cancel(): Promise<void> {
    if (!this.isAndroidNative() || !this.hasPlugin()) return
    await plugin.cancel()
  },

  addListener: plugin.addListener.bind(plugin)
}
