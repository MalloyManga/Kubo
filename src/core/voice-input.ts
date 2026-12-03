export const VOICE_HOLD_DELAY_MS = 380
export const VOICE_CANCEL_DRAG_PX = 56
export const VOICE_TAP_SLOP_PX = 10

export type VoiceEngineKind = 'native-android' | 'web-speech' | 'unavailable'

export type VoiceSessionPhase =
  | 'idle'
  | 'pressing'
  | 'listening'
  | 'canceling'
  | 'unsupported'
  | 'error'

export interface VoiceAvailabilityProbe {
  isAndroidNative: boolean
  hasNativePlugin: boolean
  hasWebSpeech: boolean
}

export function detectVoiceEngineAvailability(probe: VoiceAvailabilityProbe): VoiceEngineKind {
  if (probe.isAndroidNative) return probe.hasNativePlugin ? 'native-android' : 'unavailable'
  if (probe.hasWebSpeech) return 'web-speech'
  return 'unavailable'
}

export function shouldAbortHoldBeforeActivate(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  slopPx = VOICE_TAP_SLOP_PX
): boolean {
  const dx = currentX - startX
  const dy = currentY - startY
  return Math.hypot(dx, dy) > slopPx
}

export function shouldCancelVoiceDrag(
  startY: number,
  currentY: number,
  cancelDistancePx = VOICE_CANCEL_DRAG_PX
): boolean {
  return startY - currentY >= cancelDistancePx
}

function isCjkOrPunctuation(char: string): boolean {
  return /[\u3000-\u303F\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(char)
}

export function mergeTranscriptIntoDraft(existingDraft: string, transcript: string): string {
  const cleanTranscript = transcript.trim()
  if (!cleanTranscript) return existingDraft
  const cleanDraft = existingDraft.trimEnd()
  if (!cleanDraft) return cleanTranscript

  const lastChar = cleanDraft.slice(-1)
  const firstChar = cleanTranscript[0] ?? ''
  if (isCjkOrPunctuation(lastChar) || isCjkOrPunctuation(firstChar)) {
    return `${cleanDraft}${cleanTranscript}`
  }
  return `${cleanDraft} ${cleanTranscript}`
}

export function formatVoiceDuration(durationMs: number): string {
  const safeSeconds = Math.max(0, Math.floor(durationMs / 1000))
  const minutes = Math.floor(safeSeconds / 60)
  const seconds = safeSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function mapLocaleToSpeechLang(locale: string): string {
  return locale.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US'
}
