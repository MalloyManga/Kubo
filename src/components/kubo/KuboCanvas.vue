<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useCanvasGestures } from '../../composables/use-canvas-gestures'
import { Calendar, Plus, X } from 'lucide-vue-next'
import {
  CARD_SIZE_PRESETS,
  applyCardSizePreset,
  createCanvasCard,
  extractHostname,
  findCardPositionInViewport,
  findFreeCardPosition,
  getMatchingCardIds,
  packMobileGridCards,
  resolveCardSizePresetId,
  type CanvasCard,
  type CanvasCardType,
  type CanvasSettings,
  type CardSizePresetId,
  type EffectiveCanvasLayout,
  type KuboWorkspaceRegion
} from '../../core/kubo-canvas'
import { createKuboWorkspaceRegion, getKuboWorkspaceMinimumSize, isCardFullyInsideWorkspace } from '../../core/kubo-workspace'
import { GITHUB_WIDGET_VARIANTS, getCardSizePreset, getGitHubWidgetVariant } from '../../core/kubo-card-presets'
import { optimizeImageFile } from '../../core/image-upload'
import { KUBO_TEST_IDS, kuboTestIdSelector } from '../../core/kubo-test-ids'
import { createEmptyHandwritingData } from '../../core/handwriting'
import { preloadHandwritingImages, renderHandwritingThumbnail } from '../../core/handwriting-renderer'
import { NativeHandwriting } from '../../core/native-handwriting'
import type { GitHubWidgetVariant, HandwritingData } from '../../core/kubo-canvas-types'
import type { AnalysisResult, ImagePayload } from '../../core/types'
import KuboCard from './KuboCard.vue'
import KuboCardEditorModal from './KuboCardEditorModal.vue'
import KuboCardModal from './KuboCardModal.vue'
import KuboHandwritingModal from './KuboHandwritingModal.vue'
import KuboWorkspaceRegionOverlay from './KuboWorkspaceRegion.vue'
import KuboWidgetPickerSheet from './KuboWidgetPickerSheet.vue'
import KuboCanvasResizeDock from './KuboCanvasResizeDock.vue'

const { t, locale } = useI18n()

const props = withDefaults(defineProps<{
  cards: CanvasCard[]
  settings: CanvasSettings
  layout: EffectiveCanvasLayout
  isEditing?: boolean
  searchQuery?: string
  activeMatchId?: string | null
  showBottomAddButton?: boolean
  showFinishButton?: boolean
  onCardOperation?: () => void
  onResizeDockOpenChange?: (open: boolean) => void
  gridColumns?: 2 | 4 | 6 | 12
  kuborWorkspace?: KuboWorkspaceRegion | null
  workspaceLabel?: string
  workspaceAvatarUrl?: string
  isDesktop?: boolean
  isTablet?: boolean
  showWorkspaceToggle?: boolean
  readLockedCardIds?: ReadonlySet<string>
  agentName?: string
  agentAvatarUrl?: string
  analyzeHandwritingImage?: (image: ImagePayload) => Promise<AnalysisResult>
}>(), {
  isEditing: false,
  searchQuery: '',
  activeMatchId: null,
  showBottomAddButton: true,
  showFinishButton: true,
  gridColumns: 4,
  kuborWorkspace: null,
  workspaceLabel: '',
  workspaceAvatarUrl: '',
  isDesktop: false,
  isTablet: false,
  showWorkspaceToggle: false,
  readLockedCardIds: undefined,
  agentName: 'Kubor',
  agentAvatarUrl: '',
  analyzeHandwritingImage: undefined
})

const emit = defineEmits<{
  'update:cards': [cards: CanvasCard[]]
  'update:kuborWorkspace': [region: KuboWorkspaceRegion | null]
  'update:settings': [settings: CanvasSettings]
  'update:isEditing': [value: boolean]
  'update:resizeDockOpen': [value: boolean]
  'pan-change': [value: boolean]
  'operate-card': []
  'clear-search': []
  'ask-kubo': [prompt: string]
  'follow-link': [payload: { url: string; title: string }]
  'github-connect': [cardId: string]
  'github-refresh': [cardId: string]
  'bookmark-preview': [payload: { cardId: string; url: string }]
  'saved-feedback': [label?: string]
}>()

const viewportRef = ref<HTMLElement | null>(null)
const gridRef = ref<HTMLElement | null>(null)
const desktopAddAreaRef = ref<HTMLElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const showAddMenu = ref(false)
const showLinkInput = ref(false)
const linkUrlDraft = ref('')
const selectedEditCardId = ref<string | null>(null)
const editingDetailCardId = ref<string | null>(null)
const detailModalCardId = ref<string | null>(null)
const handwritingStudioCardId = ref<string | null>(null)
const gridContainerWidth = ref(358)
const showResizeDock = ref(false)
const enteringCardId = ref<string | null>(null)
const deletingCardId = ref<string | null>(null)
const workspaceMoving = ref(false)
let cardMotionTimer: number | undefined
let dockTimer: number | undefined

const isBlankState = computed(() => props.cards.length === 0)
const matchedCardIdSet = computed(() => new Set(getMatchingCardIds(props.cards, props.searchQuery)))

const packedMobileGrid = computed(() => (
  packMobileGridCards(props.cards, gridContainerWidth.value, 10, props.gridColumns)
))

const gridWorkspaceFrame = computed(() => {
  const region = props.kuborWorkspace
  if (props.layout !== 'grid' || !region || !props.showWorkspaceToggle) return null
  const slots = props.cards
    .filter((card) => isCardFullyInsideWorkspace(card, region))
    .map((card) => packedMobileGrid.value.slotsById[card.id])
    .filter(Boolean)
  if (slots.length === 0) {
    return {
      x: 16,
      y: 16,
      width: Math.max(240, Math.min(region.width, gridContainerWidth.value - 32)),
      height: Math.max(168, Math.min(region.height, 320))
    }
  }
  const left = Math.min(...slots.map((slot) => slot.x)) - 12
  const top = Math.min(...slots.map((slot) => slot.y)) - 12
  const right = Math.max(...slots.map((slot) => slot.x + slot.width)) + 12
  const bottom = Math.max(...slots.map((slot) => slot.y + slot.height)) + 12
  return { x: left, y: top, width: right - left, height: bottom - top }
})

const gestures = useCanvasGestures(props, emit, packedMobileGrid, gridContainerWidth, viewportRef)
const {
  dispose: disposeCanvasGestures, clampCurrentPanToBounds, clearBoundaryState, dragSnapTarget, dragVisualDelta, draggingCard,
  draggingCardId, freeformBoundary, freeformPreviewCards, gridDraggingCardId, gridDragVisualPos,
  gridSnapTarget, handleCanvasPointerDown, handlePointerMove, handlePointerUp, handleTouchMove,
  isPanning, isCanvasDragging, resizePreviewRect, resizeSnapPreset, resizingCard, resizingCardId, startCardDrag,
  startCardResize, startGridCardDrag
} = gestures

watch([isCanvasDragging, workspaceMoving], ([dragging, moving]) => emit('pan-change', dragging || moving), { flush: 'sync' })

const selectedEditCard = computed(() => (
  props.cards.find((c) => c.id === selectedEditCardId.value) ?? null
))

const editingDetailCard = computed(() => (
  editingDetailCardId.value ? props.cards.find((c) => c.id === editingDetailCardId.value) ?? null : null
))
const detailModalCard = computed(() => (
  detailModalCardId.value ? props.cards.find((c) => c.id === detailModalCardId.value) ?? null : null
))
const handwritingStudioCard = computed(() => (
  props.isTablet && handwritingStudioCardId.value
    ? props.cards.find((c) => c.id === handwritingStudioCardId.value) ?? null
    : null
))

const activePresetId = computed<CardSizePresetId | null>(() => {
  if (resizePreviewRect.value && resizePreviewRect.value.cardId === selectedEditCardId.value) {
    return resizePreviewRect.value.presetId
  }
  return selectedEditCard.value ? resolveCardSizePresetId(selectedEditCard.value) : null
})

const dockItems = computed(() => {
  if (selectedEditCard.value?.type !== 'github') return CARD_SIZE_PRESETS
  return Object.entries(GITHUB_WIDGET_VARIANTS).map(([id, size]) => ({
    id: id as GitHubWidgetVariant,
    labelKey: {
      'contributions-small': 'picker.contributionsSmall',
      'contributions-large': 'picker.contributionsLarge',
      'pr-count': 'picker.prCount',
      'pr-list-medium': 'picker.prListMedium',
      'pr-list-large': 'picker.prListLarge'
    }[id] ?? 'picker.prListLarge',
    ...size
  }))
})

const activeDockId = computed(() => (
  selectedEditCard.value?.type === 'github'
    ? selectedEditCard.value.githubVariant ?? 'contributions-small'
    : activePresetId.value
))

function updateMobileGridWidth() {
  if (!gridRef.value) return
  const width = gridRef.value.clientWidth
  if (width > 0) {
    gridContainerWidth.value = width
  }
}

let gridObserver: ResizeObserver | null = null
let viewportObserver: ResizeObserver | null = null

watch([() => props.cards, () => props.settings.zoom, () => props.layout], () => {
  gestures.clampCurrentPanToBounds()
}, { flush: 'post' })

watch(() => props.isEditing, (editing) => {
  closeResizeDock()
  if (editing) {
    if (!selectedEditCardId.value || !props.cards.some((c) => c.id === selectedEditCardId.value)) {
      selectedEditCardId.value = props.cards[0]?.id ?? null
    }
  } else {
    selectedEditCardId.value = null
    editingDetailCardId.value = null
  }
})

watch(() => props.cards.length, () => {
  if (props.isEditing && selectedEditCardId.value && !props.cards.some((c) => c.id === selectedEditCardId.value)) {
    selectedEditCardId.value = props.cards[0]?.id ?? null
  }
  if (editingDetailCardId.value && !props.cards.some((c) => c.id === editingDetailCardId.value)) {
    editingDetailCardId.value = null
  }
  if (detailModalCardId.value && !props.cards.some((c) => c.id === detailModalCardId.value)) {
    detailModalCardId.value = null
  }
  if (handwritingStudioCardId.value && !props.cards.some((c) => c.id === handwritingStudioCardId.value)) {
    handwritingStudioCardId.value = null
  }
})

watch(() => props.isTablet, (tablet) => {
  if (!tablet) handwritingStudioCardId.value = null
})

watch(() => props.activeMatchId, (matchId) => {
  if (!matchId || !viewportRef.value) return
  const el = viewportRef.value.querySelector(`[data-card-id="${matchId}"]`) as HTMLElement | null
  if (el && props.layout === 'grid') {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
})

async function withHandwritingThumbnail(data: HandwritingData): Promise<HandwritingData> {
  const images = new Map<string, HTMLImageElement>()
  await preloadHandwritingImages(data.imageLayers, images)
  const thumbnailDataUrl = renderHandwritingThumbnail(data, images)
  return thumbnailDataUrl ? { ...data, thumbnailDataUrl } : { ...data, thumbnailDataUrl: undefined }
}

async function openNativeHandwritingEditor(card: CanvasCard, isNew: boolean): Promise<boolean> {
  if (!props.isTablet || !NativeHandwriting.isAvailable()) return false
  try {
    const result = await NativeHandwriting.open(
      card.handwritingData ?? createEmptyHandwritingData(),
      card.title,
      locale.value.toLowerCase().startsWith('zh') ? 'zh' : 'en'
    )
    if (result.status === 'cancelled') {
      if (isNew) emit('update:cards', props.cards.filter((item) => item.id !== card.id))
      return true
    }
    if (!result.data) return false
    updateCard({
      ...card,
      title: result.title?.trim() || t('card.handwriting'),
      handwritingData: await withHandwritingThumbnail(result.data),
      updatedAt: new Date().toISOString()
    })
    emit('saved-feedback', t('canvas.cardSaved'))
    return true
  } catch {
    return false
  }
}

const DEFAULT_TITLE_KEYS: Record<CanvasCardType, string> = {
  schedule: 'cardDefault.schedule',
  'clock-course': 'cardDefault.clockCourse',
  todo: 'cardDefault.todo',
  note: 'cardDefault.note',
  link: 'cardDefault.link',
  image: 'cardDefault.image',
  github: 'cardDefault.github',
  handwriting: 'cardDefault.handwriting'
}

function addCard(type: CanvasCardType, overrides: Partial<CanvasCard> = {}) {
  const draft = createCanvasCard(type, { title: t(DEFAULT_TITLE_KEYS[type]), ...overrides, x: 0, y: 0 })
  const rect = viewportRef.value?.getBoundingClientRect()
  const zoom = props.settings.zoom || 1
  const padding = 24 / zoom
  const viewport = rect
    ? {
        left: -props.settings.panX / zoom + padding,
        top: -props.settings.panY / zoom + padding,
        right: (rect.width - props.settings.panX) / zoom - padding,
        bottom: (rect.height - props.settings.panY) / zoom - padding
      }
    : { left: 0, top: 0, right: 1200, bottom: 800 }
  const center = {
    x: (viewport.left + viewport.right - draft.width) / 2,
    y: (viewport.top + viewport.bottom - (draft.height ?? 264)) / 2
  }
  const requested = {
    x: overrides.x ?? center.x,
    y: overrides.y ?? center.y
  }
  const preferred = requested.x >= viewport.left && requested.y >= viewport.top
    && requested.x + draft.width <= viewport.right && requested.y + (draft.height ?? 264) <= viewport.bottom
    ? requested
    : center
  const visiblePosition = findCardPositionInViewport(
    props.cards,
    draft.width,
    draft.height ?? 264,
    viewport,
    preferred,
    24,
    props.settings.gridSnap
  )
  const position = visiblePosition ?? findFreeCardPosition(
    props.cards,
    draft.width,
    draft.height ?? 264,
    preferred.x,
    preferred.y,
    24,
    props.settings.gridSnap
  )
  const card = { ...draft, ...position }
  emit('update:cards', [...props.cards, card])
  if (card.type === 'link' && card.linkUrl) emit('bookmark-preview', { cardId: card.id, url: card.linkUrl })
  enteringCardId.value = card.id
  if (cardMotionTimer !== undefined) window.clearTimeout(cardMotionTimer)
  cardMotionTimer = window.setTimeout(() => {
    enteringCardId.value = null
    cardMotionTimer = undefined
  }, 360)
  emit('saved-feedback', t('canvas.addedCard', { title: card.title }))
  showAddMenu.value = false
  if (card.type === 'handwriting' && props.isTablet) {
    editingDetailCardId.value = null
    detailModalCardId.value = null
    void openNativeHandwritingEditor(card, true).then((handled) => {
      if (!handled) handwritingStudioCardId.value = card.id
    })
  }
}

function triggerLinkInput() {
  showLinkInput.value = true
  showAddMenu.value = false
}

function triggerImagePicker() {
  fileInputRef.value?.click()
  showAddMenu.value = false
}

function fitToCards(): boolean {
  const rect = viewportRef.value?.getBoundingClientRect()
  if (!rect || props.cards.length === 0) return false
  const minX = Math.min(...props.cards.map((card) => card.x))
  const minY = Math.min(...props.cards.map((card) => card.y))
  const maxX = Math.max(...props.cards.map((card) => card.x + card.width))
  const maxY = Math.max(...props.cards.map((card) => (
    card.y + (card.height ?? getCardSizePreset(resolveCardSizePresetId(card)).height)
  )))
  const contentWidth = Math.max(1, maxX - minX)
  const contentHeight = Math.max(1, maxY - minY)
  const zoom = 1
  const panX = (rect.width - contentWidth) / 2 - minX
  const panY = (rect.height - contentHeight) / 2 - minY
  emit('update:settings', { ...props.settings, zoom, panX, panY })
  return true
}

defineExpose({
  addCard,
  fitToCards,
  triggerLinkInput,
  triggerImagePicker,
  createWorkspace,
  deleteWorkspace,
  toggleWorkspace
})

function createWorkspace() {
  const rect = viewportRef.value?.getBoundingClientRect()
  const zoom = props.settings.zoom || 1
  const minimum = getKuboWorkspaceMinimumSize([])
  const centerX = rect ? (rect.width / 2 - props.settings.panX) / zoom : 480
  const centerY = rect ? (rect.height / 2 - props.settings.panY) / zoom : 320
  const region = createKuboWorkspaceRegion([], {
    x: centerX - minimum.width / 2,
    y: centerY - minimum.height / 2
  })
  emit('update:kuborWorkspace', region)
  props.onCardOperation?.()
  showAddMenu.value = false
}

function deleteWorkspace() {
  emit('update:kuborWorkspace', null)
  props.onCardOperation?.()
  showAddMenu.value = false
}

function toggleWorkspace() {
  if (props.kuborWorkspace) deleteWorkspace()
  else createWorkspace()
}

function handleStartWithSchedule() {
  const schedule = createCanvasCard('schedule', { x: 96, y: 120, title: t(DEFAULT_TITLE_KEYS.schedule) })
  const clock = createCanvasCard('clock-course', { x: 408, y: 120, title: t(DEFAULT_TITLE_KEYS['clock-course']) })
  emit('update:cards', [schedule, clock])
  emit('update:settings', { ...props.settings, onboardingDismissed: true })
  emit('saved-feedback', t('canvas.scheduleCreated'))
}

function handleSkipOnboarding() {
  emit('update:settings', { ...props.settings, onboardingDismissed: true })
}

function selectCard(cardId: string) {
  selectedEditCardId.value = cardId
  props.onCardOperation?.()
}

function updateCard(updated: CanvasCard) {
  props.onCardOperation?.()
  emit('update:cards', props.cards.map((c) => (c.id === updated.id ? updated : c)))
}

function saveDetailEditorCard(updated: CanvasCard) {
  updateCard(updated)
  if (updated.type === 'link' && updated.linkUrl) emit('bookmark-preview', { cardId: updated.id, url: updated.linkUrl })
  editingDetailCardId.value = null
  emit('saved-feedback', t('canvas.cardSaved'))
}

const detailModalTypes = new Set<CanvasCard['type']>(['image', 'note', 'todo', 'schedule'])

function openCardDetails(cardId: string) {
  const card = props.cards.find((item) => item.id === cardId)
  if (!card) return
  if (card.type === 'handwriting') {
    editingDetailCardId.value = null
    if (props.isTablet) {
      detailModalCardId.value = null
      void openNativeHandwritingEditor(card, false).then((handled) => {
        if (!handled) handwritingStudioCardId.value = cardId
      })
    } else {
      handwritingStudioCardId.value = null
      detailModalCardId.value = cardId
    }
    return
  }
  if (props.isDesktop && detailModalTypes.has(card.type)) {
    editingDetailCardId.value = null
    detailModalCardId.value = cardId
    return
  }
  if (props.isDesktop || props.isEditing) {
    detailModalCardId.value = null
    editingDetailCardId.value = cardId
  }
}

function saveHandwritingCard(updated: CanvasCard) {
  updateCard(updated)
  handwritingStudioCardId.value = null
  emit('saved-feedback', t('canvas.cardSaved'))
}

async function analyzeHandwritingRegion(image: ImagePayload): Promise<AnalysisResult> {
  if (!props.analyzeHandwritingImage) {
    throw new Error(t('handwriting.recognizeFailed'))
  }
  return props.analyzeHandwritingImage(image)
}

function applyCardModalUpdate(updated: CanvasCard) {
  emit('update:cards', props.cards.map((card) => (card.id === updated.id ? updated : card)))
}

function toggleTodoItem(payload: { cardId: string; itemId: string }) {
  const card = props.cards.find((item) => item.id === payload.cardId)
  if (!card || !card.todoItems) return
  updateCard({
    ...card,
    todoItems: card.todoItems.map((item) => (
      item.id === payload.itemId ? { ...item, done: !item.done } : item
    )),
    updatedAt: new Date().toISOString()
  })
}

function deleteCard(cardId: string) {
  if (deletingCardId.value) return
  props.onCardOperation?.()
  deletingCardId.value = cardId
  if (cardMotionTimer !== undefined) window.clearTimeout(cardMotionTimer)
  cardMotionTimer = window.setTimeout(() => {
    emit('update:cards', props.cards.filter((card) => card.id !== cardId))
    deletingCardId.value = null
    cardMotionTimer = undefined
    emit('saved-feedback', t('canvas.cardRemoved'))
  }, 150)
}

function closeResizeDock() {
  if (dockTimer !== undefined) window.clearTimeout(dockTimer)
  dockTimer = undefined
  showResizeDock.value = false
  props.onResizeDockOpenChange?.(false)
}

function openResizeMenu(cardId: string) {
  selectedEditCardId.value = cardId
  resizingCardId.value = null
  resizePreviewRect.value = null
  const pickerWasOpen = showAddMenu.value
  showAddMenu.value = false
  closeResizeDock()
  dockTimer = window.setTimeout(() => {
    dockTimer = undefined
    showResizeDock.value = true
    props.onResizeDockOpenChange?.(true)
    props.onCardOperation?.()
  }, pickerWasOpen ? 180 : 0)
}

function applyDockPreset(presetId: CardSizePresetId | GitHubWidgetVariant) {
  const targetId = selectedEditCardId.value
  if (!targetId) return
  emit('update:cards', props.cards.map((card) => {
    if (card.id !== targetId) return card
    if (card.type === 'github') {
      const variant = presetId as GitHubWidgetVariant
      const size = getGitHubWidgetVariant(variant)
      return {
        ...card,
        githubVariant: variant,
        width: size.width,
        height: size.height,
        updatedAt: new Date().toISOString()
      }
    }
    return applyCardSizePreset(card, presetId as CardSizePresetId)
  }))
}

function addLinkCard() {
  const raw = linkUrlDraft.value.trim()
  if (!raw) return
  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  addCard('link', {
    title: extractHostname(normalized),
    linkUrl: normalized,
    summary: ''
  })
  linkUrlDraft.value = ''
  showLinkInput.value = false
}

async function handleImageFiles(files: FileList | null) {
  if (!files || files.length === 0) return
  const file = files[0]
  if (!file || !file.type.startsWith('image/')) return
  const dataUrl = await optimizeImageFile(file)
  addCard('image', {
    title: t('canvas.cardTitle'),
    imageDataUrl: dataUrl,
    summary: ''
  })
}

function handlePaste(event: ClipboardEvent) {
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('input, textarea, [contenteditable="true"], [contenteditable="plaintext-only"], [contenteditable=""]')) return
  const activeElement = document.activeElement
  if (activeElement instanceof HTMLElement && (
    activeElement.tagName === 'INPUT'
    || activeElement.tagName === 'TEXTAREA'
    || activeElement.isContentEditable
  )) return
  const items = event.clipboardData?.items
  if (items) {
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          const dt = new DataTransfer()
          dt.items.add(file)
          handleImageFiles(dt.files)
          return
        }
      }
    }
  }
  const text = event.clipboardData?.getData('text/plain')?.trim()
  if (!text) return
  if (/^https?:\/\/\S+$/i.test(text)) {
    addCard('link', {
      title: extractHostname(text),
      linkUrl: text,
      summary: ''
    })
  } else {
    addCard('note', {
      title: t('canvas.clipboardNote'),
      noteText: text
    })
  }
}

function handleDrop(event: DragEvent) {
  event.preventDefault()
  const files = event.dataTransfer?.files
  if (files && files.length > 0) {
    handleImageFiles(files)
    return
  }
  const text = event.dataTransfer?.getData('text/plain')?.trim()
  if (text && /^https?:\/\//i.test(text)) {
    addCard('link', {
      title: extractHostname(text),
      linkUrl: text,
      summary: ''
    })
  }
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement | null
  if (showResizeDock.value && target && !target.closest(`${kuboTestIdSelector(KUBO_TEST_IDS.resizeDock)}, [data-resize-handle]`)) {
    const isInsideViewport = Boolean(viewportRef.value?.contains(target))
    const isBlankCanvas = isInsideViewport && !target.closest('[data-card-id], button, input, textarea, select, a, [data-no-pan]')
    if (isBlankCanvas) {
      closeResizeDock()
      showLinkInput.value = false
      showAddMenu.value = true
      emit('update:isEditing', true)
      return
    }
  }
  if (!showAddMenu.value && !showLinkInput.value) return
  if (desktopAddAreaRef.value && target && !desktopAddAreaRef.value.contains(target)
    && !target.closest(kuboTestIdSelector(KUBO_TEST_IDS.widgetPickerOverlay))) {
    showAddMenu.value = false
    showLinkInput.value = false
  }
}

onMounted(() => {
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', handlePointerUp)
  window.addEventListener('touchmove', handleTouchMove, { passive: false })
  window.addEventListener('touchend', handlePointerUp)
  window.addEventListener('touchcancel', handlePointerUp)
  window.addEventListener('paste', handlePaste)
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  updateMobileGridWidth()
  clampCurrentPanToBounds()
  if (typeof ResizeObserver !== 'undefined' && gridRef.value) {
    gridObserver = new ResizeObserver(() => updateMobileGridWidth())
    gridObserver.observe(gridRef.value)
  }
  if (typeof ResizeObserver !== 'undefined' && viewportRef.value) {
    viewportObserver = new ResizeObserver(() => clampCurrentPanToBounds())
    viewportObserver.observe(viewportRef.value)
  }
})

watch(gridRef, (nextEl) => {
  gridObserver?.disconnect()
  if (nextEl && typeof ResizeObserver !== 'undefined') {
    updateMobileGridWidth()
    gridObserver = new ResizeObserver(() => updateMobileGridWidth())
    gridObserver.observe(nextEl)
  }
})

onBeforeUnmount(() => {
  disposeCanvasGestures()
  gridObserver?.disconnect()
  viewportObserver?.disconnect()
  clearBoundaryState()
  if (cardMotionTimer !== undefined) window.clearTimeout(cardMotionTimer)
  if (dockTimer !== undefined) window.clearTimeout(dockTimer)
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('pointerup', handlePointerUp)
  window.removeEventListener('touchmove', handleTouchMove)
  window.removeEventListener('touchend', handlePointerUp)
  window.removeEventListener('touchcancel', handlePointerUp)
  window.removeEventListener('paste', handlePaste)
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
})
</script>

<template>
  <section
    ref="viewportRef"
    :data-testid="KUBO_TEST_IDS.canvasViewport"
    :aria-label="t('canvas.label')"
    class="relative w-full overflow-x-hidden select-none"
    :class="[
      layout === 'freeform'
        ? 'h-dvh overflow-hidden'
        : 'h-dvh overflow-y-auto px-4 pt-20 pb-36 sm:px-6',
      settings.gridSnap ? 'kubo-dot-grid' : 'kubo-soft-grid',
      isPanning ? 'cursor-grabbing' : ''
    ]"
    @pointerdown="handleCanvasPointerDown"
    @dragover.prevent
    @drop="handleDrop"
  >
    <!-- Minimal Edit Complete Pill -->
    <Teleport to="body">
      <div
        data-no-pan
        class="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center lg:top-5"
      >
        <Transition
          enter-active-class="transition duration-200 ease-out"
          enter-from-class="opacity-0 -translate-y-2 scale-95"
          enter-to-class="opacity-100 translate-y-0 scale-100"
          leave-active-class="transition duration-150 ease-in"
          leave-from-class="opacity-100 translate-y-0 scale-100"
          leave-to-class="opacity-0 -translate-y-2 scale-95"
        >
          <button
            v-if="isEditing && showFinishButton"
            type="button"
            data-testid="finish-editing-button"
            class="pointer-events-auto rounded-full bg-kubo-accent-solid px-4 py-1.5 text-xs font-semibold text-white shadow-[0_8px_22px_rgba(2,163,254,0.32)] transition hover:bg-kubo-accent-hover active:scale-95"
            @click="emit('update:isEditing', false)"
          >
            {{ t('canvas.finish') }}
          </button>
        </Transition>
      </div>
    </Teleport>

    <!-- Freeform Infinite Layer -->
    <div
      v-if="layout === 'freeform'"
      class="relative h-full w-full origin-top-left"
      :style="{
        transform: `translate(${settings.panX}px, ${settings.panY}px) scale(${settings.zoom})`
      }"
    >
      <!-- Smooth Snap Footprint Indicator while dragging or resizing -->
      <div
        v-if="draggingCard && dragSnapTarget && settings.gridSnap"
        data-testid="freeform-snap-footprint"
        class="pointer-events-none absolute rounded-[20px] border border-dashed border-kubo-accent/65 bg-kubo-accent/[0.06]"
        :style="{
          left: `${dragSnapTarget.x}px`,
          top: `${dragSnapTarget.y}px`,
          width: `${draggingCard.width}px`,
          height: `${draggingCard.height ?? 264}px`
        }"
      ></div>
      <div
        v-if="resizingCard && resizeSnapPreset"
        class="pointer-events-none absolute rounded-[20px] border border-dashed border-kubo-accent/70 bg-kubo-accent/[0.06] transition-[width,height] duration-150 ease-out"
        :style="{
          left: `${resizingCard.x}px`,
          top: `${resizingCard.y}px`,
          width: `${resizeSnapPreset.width}px`,
          height: `${resizeSnapPreset.height}px`
        }"
      ></div>

      <KuboWorkspaceRegionOverlay
        v-if="isDesktop && kuborWorkspace"
        :region="kuborWorkspace"
        :cards="cards"
        :zoom="settings.zoom"
        :label="workspaceLabel"
        :handle-avatar-url="workspaceAvatarUrl"
        :read-locked-card-ids="readLockedCardIds"
        @update:region="emit('update:kuborWorkspace', $event)"
        @update:cards="emit('update:cards', $event)"
        @move-change="workspaceMoving = $event"
      />

      <KuboCard
        v-for="card in freeformPreviewCards ?? cards"
        :key="card.id"
        :card="card"
        :all-cards="cards"
        layout="freeform"
        :resize-width="resizePreviewRect?.cardId === card.id ? resizePreviewRect.width : null"
        :resize-height="resizePreviewRect?.cardId === card.id ? resizePreviewRect.height : null"
        :drag-delta-x="draggingCardId === card.id ? dragVisualDelta.x : 0"
        :drag-delta-y="draggingCardId === card.id ? dragVisualDelta.y : 0"
        :is-dragging="draggingCardId === card.id"
        :is-resizing="resizingCardId === card.id"
        :is-new="enteringCardId === card.id"
        :is-deleting="deletingCardId === card.id"
        :suppress-transition="draggingCardId === card.id || resizingCardId === card.id || workspaceMoving"
        :is-editing="isEditing"
        :long-press-drag-in-edit="!isTablet"
        :is-selected="isEditing && selectedEditCardId === card.id"
        :is-search-match="matchedCardIdSet.has(card.id)"
        :is-active-search-match="activeMatchId === card.id"
        @select-card="selectCard"
        @toggle-todo="toggleTodoItem"
        @edit-details="openCardDetails($event)"
        @drag-start="startCardDrag"
        @resize-start="startCardResize"
        @resize-menu="openResizeMenu"
        @delete-card="deleteCard"
        @github-connect="emit('github-connect', $event)"
        @github-refresh="emit('github-refresh', $event)"
      />
    </div>

    <div
      v-if="layout === 'freeform'"
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      <div
        data-testid="freeform-boundary-left"
        class="absolute inset-y-0 left-0 w-28 bg-gradient-to-r from-kubo-accent/45 to-transparent transition-opacity duration-200 ease-out"
        :class="freeformBoundary.left ? 'opacity-100' : 'opacity-0'"
      />
      <div
        data-testid="freeform-boundary-right"
        class="absolute inset-y-0 right-0 w-28 bg-gradient-to-l from-kubo-accent/45 to-transparent transition-opacity duration-200 ease-out"
        :class="freeformBoundary.right ? 'opacity-100' : 'opacity-0'"
      />
      <div
        data-testid="freeform-boundary-top"
        class="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-kubo-accent/45 to-transparent transition-opacity duration-200 ease-out"
        :class="freeformBoundary.top ? 'opacity-100' : 'opacity-0'"
      />
      <div
        data-testid="freeform-boundary-bottom"
        class="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-kubo-accent/45 to-transparent transition-opacity duration-200 ease-out"
        :class="freeformBoundary.bottom ? 'opacity-100' : 'opacity-0'"
      />
    </div>

    <!-- Animated Mobile / Tablet Unit Grid Layer (Absolute 2D Packer -> Smooth Glide Reflow) -->
    <div
      v-else
      ref="gridRef"
      data-testid="mobile-grid-layer"
      class="relative mx-auto w-full transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      :class="gridColumns === 12 ? 'max-w-[1600px]' : gridColumns === 6 ? 'max-w-6xl' : 'max-w-2xl'"
      :style="{ height: `${Math.max(240, packedMobileGrid.containerHeight)}px` }"
    >
      <div
        v-if="gridWorkspaceFrame"
        :data-testid="KUBO_TEST_IDS.workspaceRegion"
        class="pointer-events-none absolute z-10 rounded-[20px] border-2 border-kubo-accent/70 bg-kubo-accent/[0.055] shadow-[0_0_0_1px_rgba(2,163,254,0.08)]"
        :style="{
          left: `${gridWorkspaceFrame.x}px`,
          top: `${gridWorkspaceFrame.y}px`,
          width: `${gridWorkspaceFrame.width}px`,
          height: `${gridWorkspaceFrame.height}px`
        }"
      ></div>
      <div
        v-if="gridDraggingCardId && gridSnapTarget"
        data-testid="grid-snap-footprint"
        class="pointer-events-none absolute rounded-[20px] border border-dashed border-kubo-accent/70 bg-kubo-accent/[0.06]"
        :style="{
          left: `${gridSnapTarget.x}px`,
          top: `${gridSnapTarget.y}px`,
          width: `${gridSnapTarget.width}px`,
          height: `${gridSnapTarget.height}px`
        }"
      />
      <KuboCard
        v-for="card in cards"
        :key="card.id"
        :card="card"
        :all-cards="cards"
        layout="grid"
        :grid-slot="packedMobileGrid.slotsById[card.id]"
        :resize-width="resizePreviewRect?.cardId === card.id ? resizePreviewRect.width : null"
        :resize-height="resizePreviewRect?.cardId === card.id ? resizePreviewRect.height : null"
        :drag-delta-x="gridDraggingCardId === card.id ? gridDragVisualPos.x : 0"
        :drag-delta-y="gridDraggingCardId === card.id ? gridDragVisualPos.y : 0"
        :is-dragging="gridDraggingCardId === card.id"
        :is-resizing="resizingCardId === card.id"
        :is-new="enteringCardId === card.id"
        :is-deleting="deletingCardId === card.id"
        :suppress-transition="gridDraggingCardId === card.id || resizingCardId === card.id"
        :is-editing="isEditing"
        :long-press-drag-in-edit="!isTablet"
        :is-selected="isEditing && selectedEditCardId === card.id"
        :is-search-match="matchedCardIdSet.has(card.id)"
        :is-active-search-match="activeMatchId === card.id"
        @select-card="selectCard"
        @toggle-todo="toggleTodoItem"
        @edit-details="openCardDetails($event)"
        @grid-drag-start="startGridCardDrag"
        @resize-start="startCardResize"
        @resize-menu="openResizeMenu"
        @delete-card="deleteCard"
        @github-connect="emit('github-connect', $event)"
        @github-refresh="emit('github-refresh', $event)"
      />
    </div>

    <!-- Lightweight Optional Onboarding Prompt on Blank Canvas -->
    <Transition
      enter-active-class="transition duration-250 ease-out"
      enter-from-class="opacity-0 scale-95 translate-y-2"
      enter-to-class="opacity-100 scale-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-if="isBlankState && !settings.onboardingDismissed"
        data-no-pan
        class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4"
      >
        <div class="pointer-events-auto kubo-glass w-full max-w-sm rounded-3xl p-6 text-center">
          <div class="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-kubo-accent/10 text-kubo-accent-ink">
            <Calendar class="h-5 w-5" />
          </div>
          <h2 class="text-base font-semibold text-zinc-900 dark:text-zinc-100">{{ t('canvas.startTitle') }}</h2>
          <p class="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            {{ t('canvas.startDescription') }}
          </p>
          <div class="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              data-testid="onboarding-create-schedule"
              class="min-h-[44px] rounded-2xl bg-zinc-900 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-kubo-accent-solid dark:hover:bg-kubo-accent-hover"
              @click="handleStartWithSchedule"
            >
              {{ t('canvas.createSchedule') }}
            </button>
            <button
              type="button"
              data-testid="onboarding-skip"
              class="min-h-[44px] rounded-2xl bg-white/80 px-4 text-xs font-medium text-zinc-700 transition hover:bg-white dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
              @click="handleSkipOnboarding"
            >
              {{ t('canvas.skip') }}
            </button>
          </div>
        </div>
      </div>
    </Transition>

    <!-- Edit Widgets Bottom Dock -->
    <KuboCanvasResizeDock
      v-if="showResizeDock && selectedEditCard"
      :items="dockItems"
      :active-id="activeDockId"
      @select="applyDockPreset"
    />

    <!-- Quiet Bottom-Left Quick Add Button (Desktop: Popover Anchored Above Without Reflow) -->
    <div
      v-if="showBottomAddButton || showLinkInput"
      ref="desktopAddAreaRef"
      data-testid="desktop-add-area"
      data-no-pan
      class="fixed bottom-6 left-6 z-30 h-11 w-11 sm:h-12 sm:w-12"
    >
      <Transition
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0 translate-y-2 scale-95"
        enter-to-class="opacity-100 translate-y-0 scale-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-y-0 scale-100"
        leave-to-class="opacity-0 translate-y-2 scale-95"
      >
        <div
          v-if="showLinkInput"
          data-testid="desktop-link-input-popover"
          class="kubo-glass absolute bottom-full left-0 mb-3 flex w-72 items-center gap-1.5 rounded-2xl p-2"
        >
          <input
            v-model="linkUrlDraft"
            type="url"
            :placeholder="t('canvas.linkPlaceholder')"
            class="min-w-0 flex-1 rounded-xl bg-white/80 px-2.5 py-2 text-xs text-zinc-900 focus:outline-none dark:bg-zinc-800/85 dark:text-zinc-100"
            @keydown.enter="addLinkCard"
          />
          <button
            type="button"
            class="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-white dark:bg-kubo-accent-solid"
            @click="addLinkCard"
          >
            {{ t('canvas.place') }}
          </button>
          <button
            type="button"
            :aria-label="t('canvas.closeLink')"
            class="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-white"
            @click="showLinkInput = false"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </Transition>

      <KuboWidgetPickerSheet
        v-if="showBottomAddButton"
        :open="showAddMenu"
        :show-workspace="showWorkspaceToggle"
        :workspace-active="Boolean(kuborWorkspace)"
        :is-tablet="isTablet"
        @close="showAddMenu = false"
        @select="addCard($event.type, $event.overrides)"
        @toggle-workspace="toggleWorkspace"
      />

      <button
        v-if="showBottomAddButton"
        type="button"
        data-testid="canvas-add-button"
        :aria-label="t('canvas.addOrAdjust')"
        :aria-expanded="showAddMenu"
        class="kubo-glass flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full text-zinc-800 transition-transform hover:scale-105 active:scale-95 dark:text-zinc-100"
        @click="showAddMenu = !showAddMenu; showLinkInput = false; if (showAddMenu) emit('update:isEditing', true)"
      >
        <Plus class="h-5 w-5 transition-transform duration-200" :class="showAddMenu ? 'rotate-45' : ''" />
      </button>
    </div>

    <KuboCardEditorModal
      :card="editingDetailCard"
      @close="editingDetailCardId = null"
      @save="saveDetailEditorCard"
    />

    <KuboCardModal
      :card="detailModalCard"
      @close="detailModalCardId = null"
      @update="applyCardModalUpdate"
    />

    <KuboHandwritingModal
      v-if="isTablet"
      :card="handwritingStudioCard"
      :agent-name="agentName"
      :agent-avatar-url="agentAvatarUrl"
      :analyze-image="analyzeHandwritingRegion"
      @close="handwritingStudioCardId = null"
      @save="saveHandwritingCard"
    />

    <input
      ref="fileInputRef"
      type="file"
      accept="image/*"
      class="hidden"
      @change="handleImageFiles(($event.target as HTMLInputElement).files)"
    />
  </section>
</template>
