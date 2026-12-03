import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import type { PluginListenerHandle } from '@capacitor/core'
import { NativeSpeech } from '../core/native-speech'
import {
  VOICE_HOLD_DELAY_MS,
  type VoiceEngineKind,
  type VoiceSessionPhase,
  detectVoiceEngineAvailability,
  formatVoiceDuration,
  mapLocaleToSpeechLang,
  mergeTranscriptIntoDraft,
  shouldAbortHoldBeforeActivate,
  shouldCancelVoiceDrag
} from '../core/voice-input'

interface BrowserSpeechRecognitionAlternative {
  transcript: string
}

interface BrowserSpeechRecognitionResult {
  readonly isFinal: boolean
  readonly length: number
  [index: number]: BrowserSpeechRecognitionAlternative
}

interface BrowserSpeechRecognitionResultList {
  readonly length: number
  [index: number]: BrowserSpeechRecognitionResult
}

interface BrowserSpeechRecognitionEvent extends Event {
  readonly resultIndex: number
  readonly results: BrowserSpeechRecognitionResultList
}

interface BrowserSpeechRecognitionErrorEvent extends Event {
  readonly error: string
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onstart: ((ev: Event) => void) | null
  onsoundstart: ((ev: Event) => void) | null
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null
  onerror: ((ev: BrowserSpeechRecognitionErrorEvent) => void) | null
  onend: ((ev: Event) => void) | null
  start(): void
  stop(): void
  abort(): void
}

type BrowserSpeechConstructor = new () => BrowserSpeechRecognition

function getBrowserSpeechConstructor(): BrowserSpeechConstructor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechConstructor
    webkitSpeechRecognition?: BrowserSpeechConstructor
  }
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null
}

async function triggerHapticPulse(style: ImpactStyle) {
  try {
    await Haptics.impact({ style })
  } catch {
    // Web or unsupported platform — ignore cleanly
  }
}

export interface UseVoiceInputOptions {
  enabled: Ref<boolean>
  locale: Ref<string>
  onTranscript: (mergedText: string) => void
  onFocusInput?: () => void
}

export function useVoiceInput(options: UseVoiceInputOptions) {
  const phase = ref<VoiceSessionPhase>('idle')
  const engine = ref<VoiceEngineKind>('unavailable')
  const isSupported = ref(false)
  const liveTranscript = ref('')
  const statusNotice = ref('')
  const audioLevel = ref(0.18)
  const elapsedMs = ref(0)
  const isPointerHolding = ref(false)

  const isOverlayOpen = computed(() =>
    phase.value === 'listening'
    || phase.value === 'canceling'
    || (phase.value === 'unsupported' && isPointerHolding.value)
  )
  const formattedDuration = computed(() => formatVoiceDuration(elapsedMs.value))

  let holdTimer: number | undefined
  let durationTimer: number | undefined
  let pulseTimer: number | undefined
  let settleTimer: number | undefined
  let noticeTimer: number | undefined
  let startX = 0
  let startY = 0
  let activePointerId: number | null = null
  let sessionStartAt = 0
  let sessionCommitted = false
  let committedFinalText = ''
  let latestInterimText = ''
  let recognition: BrowserSpeechRecognition | null = null
  let nativeHandles: PluginListenerHandle[] = []
  let windowListenersAttached = false

  function detachWindowPointerListeners() {
    if (!windowListenersAttached || typeof window === 'undefined') return
    windowListenersAttached = false
    window.removeEventListener('pointermove', onWindowPointerMove)
    window.removeEventListener('pointerup', onWindowPointerUp)
    window.removeEventListener('pointercancel', onWindowPointerCancel)
  }

  function attachWindowPointerListeners() {
    if (windowListenersAttached || typeof window === 'undefined') return
    windowListenersAttached = true
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true })
    window.addEventListener('pointerup', onWindowPointerUp)
    window.addEventListener('pointercancel', onWindowPointerCancel)
  }

  function clearTimers() {
    if (holdTimer !== undefined) window.clearTimeout(holdTimer)
    if (durationTimer !== undefined) window.clearInterval(durationTimer)
    if (pulseTimer !== undefined) window.clearInterval(pulseTimer)
    if (settleTimer !== undefined) window.clearTimeout(settleTimer)
    holdTimer = undefined
    durationTimer = undefined
    pulseTimer = undefined
    settleTimer = undefined
  }

  function clearNoticeTimer() {
    if (noticeTimer !== undefined) window.clearTimeout(noticeTimer)
    noticeTimer = undefined
  }

  function showNotice(code: string, autoHideMs = 4200) {
    clearNoticeTimer()
    statusNotice.value = code
    if (autoHideMs > 0) {
      noticeTimer = window.setTimeout(() => {
        statusNotice.value = ''
        if (phase.value === 'unsupported' || phase.value === 'error') {
          phase.value = 'idle'
        }
      }, autoHideMs)
    }
  }

  function dismissNotice() {
    clearNoticeTimer()
    statusNotice.value = ''
    if (phase.value === 'unsupported' || phase.value === 'error') {
      phase.value = 'idle'
    }
  }

  async function removeNativeListeners() {
    const handles = nativeHandles
    nativeHandles = []
    await Promise.all(handles.map((handle) => handle.remove().catch(() => {})))
  }

  async function detectEngine(): Promise<VoiceEngineKind> {
    const isAndroidNative = NativeSpeech.isAndroidNative()
    const hasNativePlugin = NativeSpeech.hasPlugin()
    let nativeReady = false
    if (isAndroidNative && hasNativePlugin) {
      const availability = await NativeSpeech.isAvailable()
      nativeReady = availability.available
    }
    const resolved = detectVoiceEngineAvailability({
      isAndroidNative,
      hasNativePlugin: nativeReady,
      hasWebSpeech: getBrowserSpeechConstructor() !== null
    })
    engine.value = resolved
    isSupported.value = resolved !== 'unavailable'
    return resolved
  }

  async function refreshAvailability() {
    await detectEngine()
  }

  function commitCapturedTranscript(rawText: string) {
    if (sessionCommitted) return
    const text = rawText.trim()
    sessionCommitted = true
    if (text) {
      options.onTranscript(text)
    }
  }

  function startDurationTicker() {
    sessionStartAt = Date.now()
    elapsedMs.value = 0
    durationTimer = window.setInterval(() => {
      elapsedMs.value = Date.now() - sessionStartAt
    }, 200)
  }

  function startAmbientWaveform() {
    if (pulseTimer !== undefined) window.clearInterval(pulseTimer)
    pulseTimer = window.setInterval(() => {
      if (phase.value !== 'listening') {
        audioLevel.value = 0.16
        return
      }
      const next = 0.24 + Math.random() * 0.48
      audioLevel.value = Number(next.toFixed(2))
    }, 140)
  }

  async function teardownRecognizer(mode: 'stop' | 'cancel') {
    if (recognition) {
      const target = recognition
      recognition = null
      try {
        if (mode === 'cancel') target.abort()
        else target.stop()
      } catch {
        // Ignore recognizer teardown errors
      }
    }
    if (NativeSpeech.isAndroidNative() && NativeSpeech.hasPlugin()) {
      try {
        if (mode === 'cancel') await NativeSpeech.cancel()
        else await NativeSpeech.stop()
      } catch {
        // Ignore native teardown errors
      }
      if (mode === 'cancel') await removeNativeListeners()
    }
  }

  async function startNativeAndroidRecognition(lang: string) {
    const granted = await NativeSpeech.requestPermission()
    if (!granted) {
      phase.value = 'error'
      showNotice('permission')
      return
    }
    await removeNativeListeners()
    nativeHandles = [
      await NativeSpeech.addListener('speechPartial', ({ text }) => {
        latestInterimText = text
        liveTranscript.value = mergeTranscriptIntoDraft(committedFinalText, text)
      }),
      await NativeSpeech.addListener('speechResult', ({ text }) => {
        const merged = mergeTranscriptIntoDraft(committedFinalText, text || latestInterimText)
        committedFinalText = merged
        latestInterimText = ''
        liveTranscript.value = merged
        if (phase.value !== 'listening' && phase.value !== 'canceling') {
          commitCapturedTranscript(merged)
          void removeNativeListeners()
          phase.value = 'idle'
        }
      }),
      await NativeSpeech.addListener('speechRms', ({ level }) => {
        audioLevel.value = Math.max(0.15, Math.min(1, level))
      }),
      await NativeSpeech.addListener('speechError', ({ code }) => {
        clearTimers()
        void removeNativeListeners()
        if (phase.value === 'canceling') {
          phase.value = 'idle'
          return
        }
        const fallback = liveTranscript.value.trim()
        if (fallback) {
          commitCapturedTranscript(fallback)
          phase.value = 'idle'
          return
        }
        phase.value = 'error'
        showNotice(code === 'permission' ? 'permission' : code === 'no-match' ? 'noMatch' : 'unavailable')
      })
    ]
    await NativeSpeech.start(lang)
  }

  function startBrowserRecognition(lang: string) {
    const SpeechCtor = getBrowserSpeechConstructor()
    if (!SpeechCtor) {
      phase.value = 'unsupported'
      showNotice('unavailable')
      return
    }

    const instance = new SpeechCtor()
    instance.lang = lang
    instance.continuous = true
    instance.interimResults = true
    instance.maxAlternatives = 1

    instance.onresult = (event) => {
      let finals = ''
      let interims = ''
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i]
        const text = result?.[0]?.transcript ?? ''
        if (!text) continue
        if (result.isFinal) finals = mergeTranscriptIntoDraft(finals, text)
        else interims = mergeTranscriptIntoDraft(interims, text)
      }
      committedFinalText = finals
      latestInterimText = interims
      liveTranscript.value = mergeTranscriptIntoDraft(finals, interims)
      audioLevel.value = 0.78
    }

    instance.onsoundstart = () => {
      audioLevel.value = 0.65
    }

    instance.onerror = (event) => {
      const code = event.error
      if (code === 'aborted' || phase.value === 'canceling') return
      clearTimers()
      const currentText = liveTranscript.value.trim()
      if (currentText) {
        commitCapturedTranscript(currentText)
        phase.value = 'idle'
        return
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        phase.value = 'error'
        showNotice('permission')
      } else if (code === 'no-speech') {
        phase.value = 'error'
        showNotice('noMatch')
      } else {
        phase.value = 'unsupported'
        showNotice('unavailable')
      }
    }

    instance.onend = () => {
      if (phase.value === 'canceling') {
        phase.value = 'idle'
        return
      }
      if (phase.value === 'listening') {
        return
      }
      if (!sessionCommitted && liveTranscript.value.trim()) {
        commitCapturedTranscript(liveTranscript.value)
      }
      if (phase.value !== 'unsupported' && phase.value !== 'error') {
        phase.value = 'idle'
      }
    }

    recognition = instance
    startAmbientWaveform()
    try {
      instance.start()
    } catch {
      recognition = null
      phase.value = 'unsupported'
      showNotice('unavailable')
    }
  }

  async function activateVoiceSession() {
    if (phase.value !== 'pressing' || !isPointerHolding.value) return
    phase.value = 'listening'
    liveTranscript.value = ''
    committedFinalText = ''
    latestInterimText = ''
    sessionCommitted = false
    clearNoticeTimer()
    statusNotice.value = ''
    startDurationTicker()
    void triggerHapticPulse(ImpactStyle.Medium)

    const detected = await detectEngine()
    if (phase.value !== 'listening') return

    const lang = mapLocaleToSpeechLang(options.locale.value)
    if (detected === 'native-android') {
      try {
        await startNativeAndroidRecognition(lang)
      } catch {
        phase.value = 'unsupported'
        showNotice('unavailable')
      }
      return
    }

    if (detected === 'web-speech') {
      startBrowserRecognition(lang)
      return
    }

    phase.value = 'unsupported'
    showNotice('unavailable', 4200)
  }

  function handlePointerDown(event: PointerEvent) {
    if (!options.enabled.value || !isSupported.value || event.button === 2) return
    clearTimers()
    activePointerId = event.pointerId
    isPointerHolding.value = true
    startX = event.clientX
    startY = event.clientY
    phase.value = 'pressing'
    attachWindowPointerListeners()
    holdTimer = window.setTimeout(() => {
      holdTimer = undefined
      void activateVoiceSession()
    }, VOICE_HOLD_DELAY_MS)
  }

  function onWindowPointerMove(event: PointerEvent) {
    if (activePointerId !== null && event.pointerId !== activePointerId) return
    if (phase.value === 'pressing') {
      if (shouldAbortHoldBeforeActivate(startX, startY, event.clientX, event.clientY)) {
        clearTimers()
        detachWindowPointerListeners()
        activePointerId = null
        isPointerHolding.value = false
        phase.value = 'idle'
      }
      return
    }
    if (phase.value === 'listening' || phase.value === 'canceling') {
      phase.value = shouldCancelVoiceDrag(startY, event.clientY) ? 'canceling' : 'listening'
    }
  }

  function finishSession() {
    if (holdTimer !== undefined) {
      window.clearTimeout(holdTimer)
      holdTimer = undefined
    }
    detachWindowPointerListeners()
    activePointerId = null
    isPointerHolding.value = false

    if (phase.value === 'pressing') {
      phase.value = 'idle'
      return
    }

    if (phase.value === 'canceling') {
      clearTimers()
      void teardownRecognizer('cancel')
      liveTranscript.value = ''
      phase.value = 'idle'
      void triggerHapticPulse(ImpactStyle.Light)
      return
    }

    if (phase.value === 'listening') {
      clearTimers()
      const currentText = liveTranscript.value.trim()
      void teardownRecognizer('stop')
      if (currentText) {
        commitCapturedTranscript(currentText)
        phase.value = 'idle'
        options.onFocusInput?.()
      } else {
        settleTimer = window.setTimeout(() => {
          const settled = liveTranscript.value.trim()
          if (settled) {
            commitCapturedTranscript(settled)
            options.onFocusInput?.()
          }
          if (phase.value === 'listening') {
            phase.value = 'idle'
          }
        }, 420)
      }
      return
    }

    if (phase.value === 'unsupported') {
      clearTimers()
    }
  }

  function onWindowPointerUp(event: PointerEvent) {
    if (activePointerId !== null && event.pointerId !== activePointerId) return
    finishSession()
  }

  function cancelSession() {
    clearTimers()
    detachWindowPointerListeners()
    activePointerId = null
    isPointerHolding.value = false
    liveTranscript.value = ''
    void teardownRecognizer('cancel')
    phase.value = 'idle'
  }

  function onWindowPointerCancel(event: PointerEvent) {
    if (activePointerId !== null && event.pointerId !== activePointerId) return
    cancelSession()
  }

  function handleContextMenu(event: Event) {
    if (options.enabled.value && (phase.value === 'pressing' || isOverlayOpen.value)) {
      event.preventDefault()
    }
  }

  onMounted(() => {
    void refreshAvailability()
  })

  onBeforeUnmount(() => {
    clearTimers()
    clearNoticeTimer()
    detachWindowPointerListeners()
    void teardownRecognizer('cancel')
    void removeNativeListeners()
  })

  return {
    audioLevel,
    cancelSession,
    dismissNotice,
    engine,
    formattedDuration,
    handleContextMenu,
    handlePointerDown,
    isOverlayOpen,
    isSupported,
    liveTranscript,
    phase,
    statusNotice
  }
}
