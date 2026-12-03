import { describe, expect, it } from 'vitest'
import {
  VOICE_CANCEL_DRAG_PX,
  VOICE_TAP_SLOP_PX,
  detectVoiceEngineAvailability,
  formatVoiceDuration,
  mapLocaleToSpeechLang,
  mergeTranscriptIntoDraft,
  shouldAbortHoldBeforeActivate,
  shouldCancelVoiceDrag
} from './voice-input'

describe('voice-input core helpers', () => {
  it('prefers native Android when running on Android with plugin', () => {
    expect(
      detectVoiceEngineAvailability({ isAndroidNative: true, hasNativePlugin: true, hasWebSpeech: true })
    ).toBe('native-android')
    expect(
      detectVoiceEngineAvailability({ isAndroidNative: true, hasNativePlugin: false, hasWebSpeech: true })
    ).toBe('unavailable')
    expect(
      detectVoiceEngineAvailability({ isAndroidNative: false, hasNativePlugin: true, hasWebSpeech: true })
    ).toBe('web-speech')
    expect(
      detectVoiceEngineAvailability({ isAndroidNative: false, hasNativePlugin: false, hasWebSpeech: false })
    ).toBe('unavailable')
  })

  it('detects finger movement beyond tap slop before hold activates', () => {
    expect(shouldAbortHoldBeforeActivate(100, 100, 104, 105)).toBe(false)
    expect(shouldAbortHoldBeforeActivate(100, 100, 100 + VOICE_TAP_SLOP_PX + 2, 100)).toBe(true)
  })

  it('detects upward slide past cancel threshold', () => {
    expect(shouldCancelVoiceDrag(400, 380)).toBe(false)
    expect(shouldCancelVoiceDrag(400, 400 - VOICE_CANCEL_DRAG_PX)).toBe(true)
    expect(shouldCancelVoiceDrag(400, 300)).toBe(true)
  })

  it('joins CJK cleanly and adds space between Latin words', () => {
    expect(mergeTranscriptIntoDraft('', '  明天上午九点有高数课  ')).toBe('明天上午九点有高数课')
    expect(mergeTranscriptIntoDraft('帮我记一下', '下周交实验报告')).toBe('帮我记一下下周交实验报告')
    expect(mergeTranscriptIntoDraft('Schedule review', 'for Friday')).toBe('Schedule review for Friday')
    expect(mergeTranscriptIntoDraft('保留原文', '   ')).toBe('保留原文')
  })

  it('formats elapsed seconds and speech locales cleanly', () => {
    expect(formatVoiceDuration(-200)).toBe('0:00')
    expect(formatVoiceDuration(4200)).toBe('0:04')
    expect(formatVoiceDuration(65000)).toBe('1:05')
    expect(mapLocaleToSpeechLang('zh-CN')).toBe('zh-CN')
    expect(mapLocaleToSpeechLang('en')).toBe('en-US')
  })
})
