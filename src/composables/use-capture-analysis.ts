import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import type { AnalysisService } from '../core/analysis-service'
import type { AnalysisResult, CaptureRect, ImagePayload, UserProfile } from '../core/types'

export type ViewMode = 'idle' | 'selecting' | 'loading' | 'result' | 'error'

export function useCaptureAnalysis(
  service: ComputedRef<AnalysisService>,
  profile: ComputedRef<UserProfile>,
  result: Ref<AnalysisResult | null>
) {
  const isAndroid = computed(() => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')
  const mode = ref<ViewMode>('idle')
  const selectionRect = ref<CaptureRect | null>(null)
  const androidImage = ref('')
  const isCropping = ref(false)
  const fromCache = ref(false)
  const errorMessage = ref('')
  const activeResultTab = ref<'concepts' | 'rules'>('concepts')

  async function startCapture() {
    if (mode.value === 'loading') return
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
        errorMessage.value = '无法启动屏幕截取，请重启 StudyLens 后重试。'
      }
    }
  }

  async function pickAndroidPhoto() {
    try {
      const photo = await Camera.getPhoto({
        source: CameraSource.Photos,
        resultType: CameraResultType.DataUrl,
        quality: 85
      })
      if (!photo.dataUrl) return

      androidImage.value = photo.dataUrl
      isCropping.value = true
      errorMessage.value = ''
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return
      errorMessage.value = error instanceof Error ? error.message : '无法读取图片。'
      mode.value = 'error'
    }
  }

  async function handleCapture(rect: CaptureRect) {
    if (!window.studyLens) {
      errorMessage.value = '浏览器预览不支持真实截屏，请使用 Electron 桌面端。'
      mode.value = 'error'
      return
    }

    selectionRect.value = rect
    mode.value = 'loading'
    errorMessage.value = ''

    try {
      await analyzeImage(await window.studyLens.captureScreen(rect))
    } catch {
      errorMessage.value = '屏幕截取失败，请检查系统屏幕录制权限后重试。'
      mode.value = 'error'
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
    errorMessage.value = ''

    try {
      const outcome = await service.value.analyze(image, profile.value)
      result.value = outcome.result
      fromCache.value = outcome.fromCache
      activeResultTab.value = 'concepts'
      mode.value = 'result'
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : '分析失败，请重试。'
      mode.value = 'error'
    }
  }

  function handleCancel() {
    mode.value = 'idle'
    if (window.studyLens) void window.studyLens.hideCapture()
  }

  function closeResult() {
    result.value = null
    selectionRect.value = null
    mode.value = 'idle'
    if (window.studyLens) void window.studyLens.hideCapture()
  }

  return {
    activeResultTab,
    androidImage,
    cancelAndroidCrop,
    closeResult,
    errorMessage,
    fromCache,
    handleAndroidCrop,
    handleCancel,
    handleCapture,
    isAndroid,
    isCropping,
    mode,
    result,
    selectionRect,
    startCapture
  }
}
