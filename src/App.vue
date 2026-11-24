<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Capacitor } from '@capacitor/core'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import CaptureOverlay from './components/CaptureOverlay.vue'
import ImageCropOverlay from './components/ImageCropOverlay.vue'
import ResultPanel from './components/ResultPanel.vue'
import ReviewList from './components/ReviewList.vue'
import { AnalysisService } from './core/analysis-service'
import { MemoryAnalysisCache } from './core/cache'
import { filterAnalysis } from './core/filter'
import { LMStudioProvider } from './core/lm-studio-provider'
import {
  addWordToReview,
  createDefaultProfile,
  markWordKnown,
  removeReviewItem,
  setReviewMastered
} from './core/profile'
import type {
  AnalysisResult,
  CaptureRect,
  ImagePayload,
  JapaneseLevel,
  UserProfile,
  WordAnalysis
} from './core/types'

type ViewMode = 'idle' | 'selecting' | 'loading' | 'result' | 'error'

const PROFILE_KEY = 'studylens.profile'
const MODEL_KEY = 'studylens.model'
const BASE_URL_KEY = 'studylens.baseUrl'

const mode = ref<ViewMode>('idle')
const result = ref<AnalysisResult | null>(null)
const selectionRect = ref<CaptureRect | null>(null)
const androidImage = ref('')
const isCropping = ref(false)
const fromCache = ref(false)
const errorMessage = ref('')
const notice = ref('')
const modelId = ref(localStorage.getItem(MODEL_KEY) ?? 'local-model')
const baseUrl = ref(localStorage.getItem(BASE_URL_KEY) ?? 'http://127.0.0.1:1234/v1')
const level = ref<JapaneseLevel>('N5')
const profile = ref<UserProfile>(loadProfile())
const isElectron = computed(() => Boolean(window.studyLens))
const isAndroid = computed(() => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')
const cache = new MemoryAnalysisCache()

const service = computed(() => new AnalysisService(
  new LMStudioProvider({
    baseUrl: baseUrl.value.trim() || 'http://127.0.0.1:1234/v1',
    model: modelId.value.trim() || 'local-model'
  }),
  cache
))

const unknownWordCount = computed(() => result.value?.words.filter((word) => !word.isKnown).length ?? 0)
const reviewCount = computed(() => profile.value.reviewItems.length)

function loadProfile(): UserProfile {
  try {
    const stored = localStorage.getItem(PROFILE_KEY)
    return stored ? { ...createDefaultProfile(), ...JSON.parse(stored) as Partial<UserProfile> } : createDefaultProfile()
  } catch {
    return createDefaultProfile()
  }
}

watch(profile, (value) => {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(value))
}, { deep: true })

watch(modelId, () => {
  localStorage.setItem(MODEL_KEY, modelId.value)
  void cache.clear()
})

watch(baseUrl, () => {
  localStorage.setItem(BASE_URL_KEY, baseUrl.value)
  void cache.clear()
})

watch(level, (value) => {
  profile.value = { ...profile.value, level: value }
})

let unsubscribeCapture: (() => void) | undefined

onMounted(() => {
  document.body.classList.toggle('is-electron', isElectron.value)
  unsubscribeCapture = window.studyLens?.onCaptureTriggered(() => void startCapture())
})

onBeforeUnmount(() => unsubscribeCapture?.())

async function startCapture() {
  if (isAndroid.value) {
    await pickAndroidPhoto()
    return
  }

  errorMessage.value = ''
  notice.value = ''
  result.value = null
  selectionRect.value = null
  mode.value = 'selecting'

  if (window.studyLens) {
    await window.studyLens.setInteractive(true)
    await window.studyLens.showCapture()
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
  await analyzeImage(await window.studyLens.captureScreen(rect))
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
    mode.value = 'result'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '分析失败，请重试。'
    mode.value = 'error'
  }
}

function handleCancel() {
  mode.value = 'idle'
  if (window.studyLens) {
    void window.studyLens.hideCapture()
  }
}

function markKnown(word: WordAnalysis) {
  profile.value = markWordKnown(profile.value, word)
  if (result.value) {
    result.value = filterAnalysis(result.value, profile.value)
  }
  notice.value = `已掌握：${word.surface}`
}

function addReview(word: WordAnalysis) {
  if (!result.value) return
  profile.value = addWordToReview(profile.value, word, result.value.originalText)
  notice.value = `已加入复习：${word.surface}`
}

function handleMasteryChange(payload: { id: string; mastered: boolean }) {
  profile.value = setReviewMastered(profile.value, payload.id, payload.mastered)
}

function handleRemoveReview(id: string) {
  profile.value = removeReviewItem(profile.value, id)
}

function handleOpenSource(item: UserProfile['reviewItems'][number]) {
  notice.value = `来源：${item.originalText}`
}

function closeResult() {
  result.value = null
  selectionRect.value = null
  mode.value = 'idle'
  if (window.studyLens) {
    void window.studyLens.hideCapture()
  }
}
</script>

<template>
  <CaptureOverlay v-if="mode === 'selecting'" @capture-complete="handleCapture" @cancel="handleCancel" />
  <ImageCropOverlay
    v-if="isCropping && androidImage"
    :src="androidImage"
    @confirm="handleAndroidCrop"
    @cancel="cancelAndroidCrop"
  />

  <main v-if="!isElectron" class="app-shell">
    <header class="hero">
      <div>
        <p class="eyebrow">AI LEARNING LENS</p>
        <h1>StudyLens</h1>
        <p class="subtitle">框选日文，只看仍需学习的内容。</p>
      </div>
      <button class="primary-button" type="button" @click="startCapture">{{ isAndroid ? '从相册选择' : '开始框选' }}</button>
    </header>

    <section class="settings-grid" aria-label="学习设置">
      <label class="field">
        <span>日语水平</span>
        <select v-model="level">
          <option value="N5">N5</option>
          <option value="N4">N4</option>
          <option value="N3">N3</option>
        </select>
      </label>
      <label class="field">
        <span>LM Studio 模型 ID</span>
        <input v-model="modelId" autocomplete="off" placeholder="local-model" />
      </label>
      <label class="field">
        <span>LM Studio 地址</span>
        <input v-model="baseUrl" autocomplete="off" spellcheck="false" placeholder="http://127.0.0.1:1234/v1" />
      </label>
      <div class="metric">
        <span>待学习</span>
        <strong>{{ unknownWordCount }}</strong>
      </div>
      <div class="metric">
        <span>复习项</span>
        <strong>{{ reviewCount }}</strong>
      </div>
    </section>

    <section class="status-card">
      <template v-if="mode === 'idle'">
        <h2>核心闭环已就绪</h2>
        <p>截图分析、个人水平过滤、缓存和复习记录已接入共享核心。</p>
      </template>
      <template v-else-if="mode === 'loading'">
        <h2>正在分析截图</h2>
        <p>请求本机 LM Studio，结构化解析日语内容。</p>
      </template>
      <template v-else-if="mode === 'error'">
        <h2>分析未完成</h2>
        <p class="error-text">{{ errorMessage }}</p>
      </template>
      <template v-else-if="mode === 'result' && result">
        <div class="result-heading">
          <h2>{{ fromCache ? '命中缓存 · 已重新过滤' : '分析完成' }}</h2>
          <span>{{ unknownWordCount }} 个待学词</span>
        </div>
        <p class="original-text">{{ result.originalText }}</p>
        <p class="translation">{{ result.translation }}</p>
        <div class="word-list">
          <article v-for="(word, index) in result.words" :key="`${word.surface}-${index}`" :class="{ known: word.isKnown }">
            <div>
              <strong>{{ word.surface }}</strong>
              <span v-if="word.reading">{{ word.reading }}</span>
              <p>{{ word.meaning }}</p>
            </div>
            <div class="word-actions">
              <button type="button" :disabled="word.isKnown" @click="markKnown(word)">{{ word.isKnown ? '已掌握' : '标记掌握' }}</button>
              <button type="button" @click="addReview(word)">加入复习</button>
            </div>
          </article>
        </div>
      </template>
      <p v-if="notice" class="notice">{{ notice }}</p>
    </section>

    <section class="review-card">
      <div class="result-heading">
        <h2>复习列表</h2>
        <span>{{ reviewCount }} 项</span>
      </div>
      <ReviewList
        :items="profile.reviewItems"
        @mastery-change="handleMasteryChange"
        @remove="handleRemoveReview"
        @open-source="handleOpenSource"
      />
    </section>
  </main>

  <ResultPanel
    v-else-if="mode === 'result' && result && selectionRect"
    :result="result"
    :rect="selectionRect"
    :from-cache="fromCache"
    :review-count="reviewCount"
    :notice="notice"
    @close="closeResult"
    @mark-known="markKnown"
    @add-review="addReview"
  />

  <aside v-else-if="mode === 'loading' || mode === 'error'" class="result-panel">
    <div class="panel-header">
      <div>
        <p class="eyebrow">STUDYLENS</p>
        <h2 v-if="mode === 'loading'">正在分析</h2>
        <h2 v-else>分析失败</h2>
      </div>
      <button class="icon-button" type="button" aria-label="关闭" @click="closeResult">×</button>
    </div>

    <p v-if="mode === 'error'" class="error-text">{{ errorMessage }}</p>
    <p v-else class="muted">正在请求本机 LM Studio…</p>
  </aside>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  padding: 56px max(24px, calc((100vw - 1040px) / 2));
  background:
    radial-gradient(circle at 12% 8%, rgb(78 119 255 / 22%), transparent 34%),
    radial-gradient(circle at 88% 20%, rgb(72 211 176 / 12%), transparent 30%),
    #0b1020;
  color: #edf2ff;
}

.hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 42px;
}

.eyebrow {
  margin: 0 0 8px;
  color: #8cb4ff;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.18em;
}

h1 {
  margin: 0;
  font-size: clamp(44px, 7vw, 76px);
  line-height: 1;
  letter-spacing: -0.05em;
}

h2 {
  margin: 0;
  font-size: 22px;
}

.subtitle,
.muted {
  color: #aab6d3;
}

.primary-button {
  border: 0;
  border-radius: 12px;
  padding: 14px 22px;
  background: #8cb4ff;
  color: #071022;
  font-size: 15px;
  font-weight: 800;
  cursor: pointer;
}

.settings-grid {
  display: grid;
  grid-template-columns: 0.8fr 1.2fr 1.8fr 0.6fr 0.6fr;
  gap: 14px;
  margin-bottom: 18px;
}

.field,
.metric,
.status-card,
.review-card,
.result-panel {
  border: 1px solid rgb(255 255 255 / 10%);
  background: rgb(19 27 48 / 82%);
  box-shadow: 0 18px 50px rgb(0 0 0 / 14%);
}

.field,
.metric {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: 14px;
}

.field span,
.metric span {
  color: #9faccc;
  font-size: 13px;
}

.field select,
.field input {
  width: 100%;
  border: 1px solid rgb(255 255 255 / 12%);
  border-radius: 8px;
  padding: 9px 10px;
  background: #0d1528;
  color: #edf2ff;
  outline: none;
}

.metric strong {
  font-size: 28px;
}

.status-card,
.review-card {
  min-height: 260px;
  padding: 26px;
  border-radius: 18px;
}

.review-card {
  margin-top: 18px;
}

.result-heading,
.panel-header,
.panel-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.result-heading span,
.panel-summary {
  color: #9faccc;
  font-size: 13px;
}

.original-text {
  margin: 24px 0 8px;
  color: #f5f7ff;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.6;
}

.translation {
  margin: 0 0 20px;
  color: #b8c4df;
  line-height: 1.7;
}

.word-list {
  display: grid;
  gap: 10px;
}

.word-list article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px;
  border: 1px solid rgb(140 180 255 / 18%);
  border-radius: 12px;
  background: rgb(140 180 255 / 7%);
}

.word-list article.known {
  opacity: 0.48;
  border-style: dashed;
}

.word-list strong {
  margin-right: 10px;
  font-size: 17px;
}

.word-list span {
  color: #8cb4ff;
  font-size: 13px;
}

.word-list p {
  margin: 6px 0 0;
  color: #b8c4df;
  font-size: 14px;
}

.word-actions {
  display: flex;
  flex-shrink: 0;
  gap: 8px;
}

.word-actions button,
.icon-button {
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 8px;
  padding: 7px 10px;
  background: transparent;
  color: #dfe7fa;
  cursor: pointer;
}

.word-actions button:disabled {
  cursor: default;
  opacity: 0.6;
}

.notice {
  margin: 18px 0 0;
  color: #7ee2bd;
  font-size: 14px;
}

.error-text {
  color: #ff9f9f;
  line-height: 1.6;
}

.result-panel {
  position: fixed;
  top: 24px;
  right: 24px;
  z-index: 90;
  width: min(420px, calc(100vw - 48px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 22px;
  border-radius: 18px;
  color: #edf2ff;
  backdrop-filter: blur(18px);
}

.icon-button {
  width: 34px;
  height: 34px;
  padding: 0;
  font-size: 22px;
  line-height: 1;
}

@media (max-width: 760px) {
  .app-shell {
    padding: 28px 18px;
  }

  .hero,
  .word-list article {
    align-items: flex-start;
    flex-direction: column;
  }

  .settings-grid {
    grid-template-columns: 1fr 1fr;
  }

  .result-panel {
    top: 12px;
    right: 12px;
    width: calc(100vw - 24px);
    max-height: calc(100vh - 24px);
  }
}
</style>
