import { Capacitor, registerPlugin } from '@capacitor/core'
import type { HandwritingData } from './kubo-canvas-types'
import { normalizeHandwritingData } from './handwriting'

interface NativeHandwritingResponse {
  status: 'saved' | 'cancelled'
  result?: string
}

interface KuboHandwritingPlugin {
  open(options: { payload: string }): Promise<NativeHandwritingResponse>
}

export interface NativeHandwritingResult {
  status: 'saved' | 'cancelled'
  title?: string
  data?: HandwritingData
}

const plugin = registerPlugin<KuboHandwritingPlugin>('KuboHandwriting')

export const NativeHandwriting = {
  isAvailable(): boolean {
    return Capacitor.getPlatform() === 'android'
  },

  async open(data: HandwritingData, title: string, language: 'zh' | 'en'): Promise<NativeHandwritingResult> {
    const response = await plugin.open({
      payload: JSON.stringify({ data, title, language })
    })
    if (response.status !== 'saved' || !response.result) return { status: 'cancelled' }
    const parsed = JSON.parse(response.result) as { title?: unknown; data?: unknown }
    return {
      status: 'saved',
      title: typeof parsed.title === 'string' ? parsed.title : title,
      data: normalizeHandwritingData(parsed.data)
    }
  }
}
