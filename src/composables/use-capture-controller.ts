import { ref, type ComputedRef, type Ref } from 'vue'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import type { AnalysisService } from '../core/analysis-service'
import { filterAnalysis } from '../core/filter'
import { createCanvasCard, type CanvasCard, type KuboWorkspaceState } from '../core/kubo-canvas'
import { addWordToReview, markWordKnown } from '../core/profile'
import type { AnalysisResult, CaptureRect, ImagePayload, UserProfile, WordAnalysis } from '../core/types'
import type { Composer } from 'vue-i18n'

export type ViewMode = 'idle' | 'selecting' | 'loading' | 'result' | 'error'

export function useCaptureController(
  service: ComputedRef<AnalysisService>,
  profile: Ref<UserProfile>,
  workspace: Ref<KuboWorkspaceState>,
  isElectron: ComputedRef<boolean>,
  isAndroid: ComputedRef<boolean>,
  updateCards: (cards: CanvasCard[]) => void,
  showFeedback: (label: string) => void,
  clearFeedback: () => void,
  closeAgent: () => void,
  t: Composer['t']
) {
  const mode = ref<ViewMode>('idle')
  const result = ref<AnalysisResult | null>(null)
  const selectionRect = ref<CaptureRect | null>(null)
  const androidImage = ref('')
  const isCropping = ref(false)
  const fromCache = ref(false)
  const errorMessage = ref('')

  async function startCapture() {
    if (mode.value === 'loading') return
    closeAgent()
    if (isAndroid.value) {
      await pickAndroidPhoto()
      return
    }
    errorMessage.value = ''
    result.value = null
    selectionRect.value = null
    mode.value = 'selecting'
    if (window.studyLens) {
      try {
        await window.studyLens.setInteractive(true)
        await window.studyLens.showCapture()
      } catch {
        mode.value = 'error'
        errorMessage.value = t('errors.captureStartFailed')
      }
    }
  }

  async function pickAndroidPhoto() {
    try {
      const photo = await Camera.getPhoto({ source: CameraSource.Photos, resultType: CameraResultType.DataUrl, quality: 85 })
      if (!photo.dataUrl) return
      androidImage.value = photo.dataUrl
      isCropping.value = true
    } catch {
      // Cancelling the native picker is not an error state.
    }
  }

  async function handleCapture(rect: CaptureRect) {
    if (!window.studyLens) {
      mode.value = 'idle'
      return
    }
    selectionRect.value = rect
    mode.value = 'loading'
    try {
      await analyzeImage(await window.studyLens.captureScreen(rect))
    } catch {
      mode.value = 'error'
      errorMessage.value = t('errors.captureFailed')
    }
  }

  async function handleAndroidCrop(payload: { dataUrl: string; rect: CaptureRect }) {
    isCropping.value = false
    androidImage.value = ''
    await analyzeImage({
      dataUrl: payload.dataUrl,
      mimeType: 'image/png',
      width: payload.rect.width,
      height: payload.rect.height
    })
  }

  function cancelAndroidCrop() {
    isCropping.value = false
    androidImage.value = ''
  }

  async function analyzeImage(image: ImagePayload) {
    mode.value = 'loading'
    showFeedback(t('feedback.understanding'))
    try {
      const outcome = await service.value.analyze(image, profile.value)
      result.value = outcome.result
      fromCache.value = outcome.fromCache
      mode.value = 'result'
      if (!isElectron.value) {
        const card = createCanvasCard('material', {
          title: `${outcome.result.sourceLanguage}材料`,
          material: { kind: 'image', imageDataUrl: image.dataUrl, summary: `${outcome.result.summary}\n${outcome.result.translation}` }
        })
        updateCards([...workspace.value.cards, card])
        mode.value = 'idle'
        showFeedback(t('feedback.parsed'))
      } else {
        clearFeedback()
      }
    } catch (error) {
      clearFeedback()
      errorMessage.value = error instanceof Error ? error.message : t('errors.analysisFailed')
      mode.value = 'error'
    }
  }

  function handleCancel() {
    mode.value = 'idle'
    if (window.studyLens) void window.studyLens.hideCapture()
  }

  function markKnown(word: WordAnalysis) {
    profile.value = markWordKnown(profile.value, word)
    if (result.value) result.value = filterAnalysis(result.value, profile.value)
  }

  function addReview(word: WordAnalysis) {
    if (!result.value) return
    profile.value = addWordToReview(profile.value, word, result.value.originalText)
  }

  function closeResult() {
    closeAgent()
    result.value = null
    selectionRect.value = null
    mode.value = 'idle'
    if (window.studyLens) void window.studyLens.hideCapture()
  }

  return {
    addReview, androidImage, cancelAndroidCrop, closeResult, errorMessage, fromCache,
    handleAndroidCrop, handleCancel, handleCapture, isCropping, markKnown, mode, result,
    selectionRect, startCapture
  }
}
