import { DEFAULT_KUBO_PERSONALITY, normalizeKuboPersonality, type KuboPersonality } from './kubo-personality'

export const KUBO_WORKSPACE_STORAGE_KEY = 'kubo.workspace.v1'
export const KUBO_GRID_SIZE = 24
export const KUBO_MIN_ZOOM = 0.6
export const KUBO_MAX_ZOOM = 1.6
export const KUBO_MIN_CARD_WIDTH = 240
export const KUBO_MAX_CARD_WIDTH = 640
export const KUBO_MIN_CARD_HEIGHT = 156
export const KUBO_MAX_CARD_HEIGHT = 620

export type CanvasCardType =
  | 'schedule'
  | 'clock-course'
  | 'goal'
  | 'material'
  | 'agent-update'

export type CanvasLayoutPreference = 'auto' | 'freeform' | 'grid'
export type EffectiveCanvasLayout = 'freeform' | 'grid'
export type DesktopChatMode = 'sidebar' | 'floating' | 'fullscreen'
export type CardSizePresetId = 'xs' | 'sm' | 'strip' | 'md' | 'tall' | 'lg'
export type ThemeMode = 'light' | 'dark' | 'system'

export interface CardSizePreset {
  id: CardSizePresetId
  label: string
  width: number
  height: number
  colSpan: 1 | 2
  mobileCols: 2 | 4
  mobileRows: 1 | 2 | 3 | 4
}

export const CARD_SIZE_PRESETS: readonly CardSizePreset[] = [
  { id: 'xs', label: '2×1 小卡', width: 240, height: 168, colSpan: 1, mobileCols: 2, mobileRows: 1 },
  { id: 'sm', label: '2×2 方卡', width: 288, height: 264, colSpan: 1, mobileCols: 2, mobileRows: 2 },
  { id: 'strip', label: '4×1 横条', width: 432, height: 168, colSpan: 2, mobileCols: 4, mobileRows: 1 },
  { id: 'md', label: '4×2 宽卡', width: 432, height: 264, colSpan: 2, mobileCols: 4, mobileRows: 2 },
  { id: 'tall', label: '2×3 竖卡', width: 288, height: 408, colSpan: 1, mobileCols: 2, mobileRows: 3 },
  { id: 'lg', label: '4×4 大卡', width: 432, height: 408, colSpan: 2, mobileCols: 4, mobileRows: 4 }
] as const

export interface ScheduleEntry {
  id: string
  dayOfWeek: number // 1 (Mon) .. 7 (Sun)
  startTime: string // HH:MM
  endTime: string // HH:MM
  title: string
  location?: string
}

export interface GoalChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface MaterialPayload {
  kind: 'link' | 'image' | 'note'
  url?: string
  imageDataUrl?: string
  summary?: string
  monitoringRequested?: boolean
  monitoringActive?: boolean
}

export interface CanvasCard {
  id: string
  type: CanvasCardType
  title: string
  x: number
  y: number
  width: number
  height?: number
  colSpan?: 1 | 2
  mobileColStart?: 1 | 2 | 3
  sizePreset?: CardSizePresetId
  createdAt: string
  updatedAt: string
  scheduleEntries?: ScheduleEntry[]
  goalTarget?: string
  goalItems?: GoalChecklistItem[]
  material?: MaterialPayload
  agentBody?: string
  sourceUrl?: string
}

export interface CanvasSettings {
  gridSnap: boolean
  layoutMode: CanvasLayoutPreference
  zoom: number
  panX: number
  panY: number
  onboardingDismissed: boolean
  swapMobileActions: boolean
  desktopChatMode: DesktopChatMode
  themeMode: ThemeMode
  personality: KuboPersonality
}

export interface KuboWorkspaceState {
  cards: CanvasCard[]
  settings: CanvasSettings
}

export interface CurrentCourseResolution {
  status: 'in-class' | 'upcoming' | 'free' | 'no-schedule'
  current: ScheduleEntry | null
  next: ScheduleEntry | null
}

export interface ScheduleWidgetView {
  todayDay: number
  currentEntry: ScheduleEntry | null
  nextEntry: ScheduleEntry | null
  todayEntries: ScheduleEntry[]
  visibleEntries: ScheduleEntry[]
  totalCount: number
  overflowCount: number
  modeLabel: string
}

export function createCardId(prefix = 'card'): string {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`}`
}

export function createDefaultCanvasSettings(): CanvasSettings {
  return {
    gridSnap: true,
    layoutMode: 'auto',
    zoom: 1,
    panX: 0,
    panY: 0,
    onboardingDismissed: false,
    swapMobileActions: false,
    desktopChatMode: 'floating',
    themeMode: 'light',
    personality: { ...DEFAULT_KUBO_PERSONALITY }
  }
}

export function resolveIsDarkTheme(themeMode: ThemeMode, systemPrefersDark: boolean): boolean {
  if (themeMode === 'dark') return true
  if (themeMode === 'system') return systemPrefersDark
  return false
}

export function createDefaultWorkspace(): KuboWorkspaceState {
  return {
    cards: [],
    settings: createDefaultCanvasSettings()
  }
}

export function resolveEffectiveLayout(
  preference: CanvasLayoutPreference,
  viewportWidth: number
): EffectiveCanvasLayout {
  if (preference === 'freeform') return 'freeform'
  if (preference === 'grid') return 'grid'
  return viewportWidth >= 1024 ? 'freeform' : 'grid'
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1
  return Math.round(Math.min(KUBO_MAX_ZOOM, Math.max(KUBO_MIN_ZOOM, zoom)) * 100) / 100
}

export function clampCardDimensions(width: number, height?: number): { width: number; height?: number } {
  const safeWidth = Number.isFinite(width)
    ? Math.round(Math.min(KUBO_MAX_CARD_WIDTH, Math.max(KUBO_MIN_CARD_WIDTH, width)))
    : 288
  if (height === undefined || !Number.isFinite(height)) {
    return { width: safeWidth }
  }
  const safeHeight = Math.round(Math.min(KUBO_MAX_CARD_HEIGHT, Math.max(KUBO_MIN_CARD_HEIGHT, height)))
  return { width: safeWidth, height: safeHeight }
}

export function getCardSizePreset(presetId: CardSizePresetId): CardSizePreset {
  return CARD_SIZE_PRESETS.find((p) => p.id === presetId) ?? CARD_SIZE_PRESETS[1]
}

export function findNearestCardSizePreset(width: number, height?: number): CardSizePreset {
  const targetH = height ?? 264
  let best = CARD_SIZE_PRESETS[1]
  let bestDist = Number.POSITIVE_INFINITY
  for (const preset of CARD_SIZE_PRESETS) {
    const dw = preset.width - width
    const dh = preset.height - targetH
    const dist = dw * dw + dh * dh
    if (dist < bestDist) {
      bestDist = dist
      best = preset
    }
  }
  return best
}

export function resolveCardSizePresetId(card: Pick<CanvasCard, 'sizePreset' | 'width' | 'height'>): CardSizePresetId {
  if (card.sizePreset && CARD_SIZE_PRESETS.some((p) => p.id === card.sizePreset)) {
    return card.sizePreset
  }
  return findNearestCardSizePreset(card.width, card.height).id
}

export function applyCardSizePreset(card: CanvasCard, presetId: CardSizePresetId, now = new Date()): CanvasCard {
  const preset = getCardSizePreset(presetId)
  return {
    ...card,
    sizePreset: preset.id,
    width: preset.width,
    height: preset.height,
    colSpan: preset.colSpan,
    mobileColStart: preset.mobileCols === 4 ? undefined : card.mobileColStart,
    updatedAt: now.toISOString()
  }
}

export function reorderCards(cards: CanvasCard[], fromId: string, toId: string): CanvasCard[] {
  if (fromId === toId) return cards
  const fromIndex = cards.findIndex((c) => c.id === fromId)
  const toIndex = cards.findIndex((c) => c.id === toId)
  if (fromIndex < 0 || toIndex < 0) return cards
  const next = [...cards]
  const [moved] = next.splice(fromIndex, 1)
  if (!moved) return cards
  next.splice(toIndex, 0, moved)
  return next
}

export function moveCardToIndex(cards: CanvasCard[], cardId: string, targetIndex: number): CanvasCard[] {
  const fromIndex = cards.findIndex((card) => card.id === cardId)
  if (fromIndex < 0) return cards
  const next = [...cards]
  const [moved] = next.splice(fromIndex, 1)
  if (!moved) return cards
  next.splice(Math.max(0, Math.min(next.length, targetIndex)), 0, moved)
  return next
}

export interface MobileGridSlot {
  cardId: string
  x: number
  y: number
  width: number
  height: number
  colStart: number // 0-indexed (0..11)
  rowStart: number // 0-indexed
  cols: 2 | 4
  rows: 1 | 2 | 3 | 4
}

export interface GridDropRect {
  x: number
  y: number
  width: number
  height: number
}

export function findGridDropTarget(
  dragged: GridDropRect,
  slots: readonly MobileGridSlot[],
  gap = 10
): MobileGridSlot | null {
  let best: MobileGridSlot | null = null
  let bestScore = Number.NEGATIVE_INFINITY
  const draggedCenterX = dragged.x + dragged.width / 2
  const draggedCenterY = dragged.y + dragged.height / 2
  const snapDistance = Math.max(dragged.width, dragged.height) * 0.75

  for (const slot of slots) {
    const overlapX = Math.max(0, Math.min(dragged.x + dragged.width, slot.x + slot.width) - Math.max(dragged.x, slot.x))
    const overlapY = Math.max(0, Math.min(dragged.y + dragged.height, slot.y + slot.height) - Math.max(dragged.y, slot.y))
    const overlapRatio = overlapX * overlapY / Math.max(1, Math.min(dragged.width * dragged.height, slot.width * slot.height))
    const centerDistance = Math.hypot(slot.x + slot.width / 2 - draggedCenterX, slot.y + slot.height / 2 - draggedCenterY)
    const centerInside = draggedCenterX >= slot.x - gap
      && draggedCenterX <= slot.x + slot.width + gap
      && draggedCenterY >= slot.y - gap
      && draggedCenterY <= slot.y + slot.height + gap
    const eligible = overlapRatio >= 0.2 || centerInside || centerDistance <= snapDistance
    if (!eligible) continue
    const score = overlapRatio * 1000 + (centerInside ? 200 : 0) - centerDistance / 1000
    if (score > bestScore) {
      best = slot
      bestScore = score
    }
  }

  return best
}

export interface MobileGridPackResult {
  slotsById: Record<string, MobileGridSlot>
  orderedIds: string[]
  unitSize: number
  gap: number
  containerHeight: number
}

function isAreaFree(
  occupancy: boolean[][],
  rowStart: number,
  colStart: number,
  rows: number,
  cols: number,
  columnCount: number
): boolean {
  if (colStart < 0 || colStart + cols > columnCount) return false
  for (let r = rowStart; r < rowStart + rows; r += 1) {
    const row = occupancy[r]
    if (!row) continue
    for (let c = colStart; c < colStart + cols; c += 1) {
      if (row[c]) return false
    }
  }
  return true
}

function occupyArea(
  occupancy: boolean[][],
  rowStart: number,
  colStart: number,
  rows: number,
  cols: number,
  columnCount: number
) {
  for (let r = rowStart; r < rowStart + rows; r += 1) {
    if (!occupancy[r]) occupancy[r] = Array.from({ length: columnCount }, () => false)
    for (let c = colStart; c < colStart + cols; c += 1) {
      occupancy[r][c] = true
    }
  }
}

export function packMobileGridCards(
  cards: CanvasCard[],
  containerWidth: number,
  gap = 10,
  columnCount: 2 | 4 | 6 | 12 = 4
): MobileGridPackResult {
  const safeWidth = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 358
  const unitSize = Math.max(64, (safeWidth - gap * (columnCount - 1)) / columnCount)
  const occupancy: boolean[][] = []
  const slotsById: Record<string, MobileGridSlot> = {}
  const orderedIds: string[] = []
  let maxBottom = 0

  for (const card of cards) {
    const preset = getCardSizePreset(resolveCardSizePresetId(card))
    const cols: 2 | 4 = preset.mobileCols
    const rows: 1 | 2 | 3 | 4 = preset.mobileRows
    const preferredCol = cols === 2 && card.mobileColStart
      ? columnCount === 6
        ? (card.mobileColStart - 1) * 2
        : card.mobileColStart - 1
      : null

    let placedRow = 0
    let placedCol = 0
    let found = false

    for (let r = 0; !found && r < 200; r += 1) {
      const candidateCols = cols === 4
        ? columnCount === 12
          ? [0, 4, 8]
          : [0]
        : preferredCol !== null
          ? [preferredCol]
          : columnCount === 12
            ? [0, 2, 4, 6, 8, 10, 1, 3, 5, 7, 9, 11]
            : columnCount === 6
              ? [0, 2, 4, 1, 3]
              : [0, 2, 1]

      for (const c of candidateCols) {
        if (isAreaFree(occupancy, r, c, rows, cols, columnCount)) {
          placedRow = r
          placedCol = c
          found = true
          break
        }
      }
    }

    occupyArea(occupancy, placedRow, placedCol, rows, cols, columnCount)

    const x = Math.round(placedCol * (unitSize + gap))
    const y = Math.round(placedRow * (unitSize + gap))
    const width = Math.round(cols * unitSize + (cols - 1) * gap)
    const height = Math.round(rows * unitSize + (rows - 1) * gap)

    slotsById[card.id] = {
      cardId: card.id,
      x,
      y,
      width,
      height,
      colStart: placedCol,
      rowStart: placedRow,
      cols,
      rows
    }
    orderedIds.push(card.id)
    maxBottom = Math.max(maxBottom, y + height)
  }

  return {
    slotsById,
    orderedIds,
    unitSize,
    gap,
    containerHeight: maxBottom
  }
}

interface FreeformCardBox {
  x: number
  y: number
  width: number
  height: number
}

function getFreeformCardBox(card: CanvasCard): FreeformCardBox {
  const preset = getCardSizePreset(resolveCardSizePresetId(card))
  return {
    x: card.x,
    y: card.y,
    width: card.width || preset.width,
    height: card.height ?? preset.height
  }
}

function freeformBoxesOverlap(a: FreeformCardBox, b: FreeformCardBox, gap: number): boolean {
  return a.x < b.x + b.width + gap
    && a.x + a.width + gap > b.x
    && a.y < b.y + b.height + gap
    && a.y + a.height + gap > b.y
}

function reflowFreeformCardsForBox(
  cards: CanvasCard[],
  movedCardId: string,
  movedBox: FreeformCardBox,
  gap = 24,
  gridSnap = true,
  commitMovedCard = true
): CanvasCard[] {
  const movedCard = cards.find((card) => card.id === movedCardId)
  if (!movedCard) return cards

  const next = cards.map((card) => ({ ...card }))
  const boxes = new Map(next.map((card) => [card.id, getFreeformCardBox(card)]))
  const queue: string[] = [movedCardId]
  const iterations = new Map<string, number>()
  const now = new Date().toISOString()

  if (commitMovedCard) {
    const target = next.find((card) => card.id === movedCardId)!
    target.x = snapCoordinate(movedBox.x, gridSnap)
    target.y = snapCoordinate(movedBox.y, gridSnap)
    target.updatedAt = now
  }

  boxes.set(movedCardId, {
    ...movedBox,
    x: snapCoordinate(movedBox.x, gridSnap),
    y: snapCoordinate(movedBox.y, gridSnap)
  })

  while (queue.length > 0) {
    const moverId = queue.shift()!
    const moverBox = boxes.get(moverId)
    if (!moverBox) continue

    for (const other of next) {
      if (other.id === moverId) continue
      const otherBox = boxes.get(other.id) ?? getFreeformCardBox(other)
      if (!freeformBoxesOverlap(moverBox, otherBox, gap)) continue

      const count = iterations.get(other.id) ?? 0
      if (count >= 32) continue
      iterations.set(other.id, count + 1)

      const overlapX = Math.min(moverBox.x + moverBox.width, otherBox.x + otherBox.width)
        - Math.max(moverBox.x, otherBox.x)
      const overlapY = Math.min(moverBox.y + moverBox.height, otherBox.y + otherBox.height)
        - Math.max(moverBox.y, otherBox.y)

      if (overlapX < overlapY) {
        const left = moverBox.x - otherBox.width - gap
        const right = moverBox.x + moverBox.width + gap
        other.x = snapCoordinate(
          Math.abs(left - otherBox.x) < Math.abs(right - otherBox.x) ? left : right,
          gridSnap
        )
      } else {
        const up = moverBox.y - otherBox.height - gap
        const down = moverBox.y + moverBox.height + gap
        other.y = snapCoordinate(
          Math.abs(up - otherBox.y) < Math.abs(down - otherBox.y) ? up : down,
          gridSnap
        )
      }

      if (commitMovedCard) other.updatedAt = now
      boxes.set(other.id, { ...otherBox, x: other.x, y: other.y })
      queue.push(other.id)
    }
  }

  for (let pass = 0; pass < Math.max(64, next.length * 16); pass += 1) {
    let resolved = false
    outer: for (let aIndex = 0; aIndex < next.length; aIndex += 1) {
      for (let bIndex = aIndex + 1; bIndex < next.length; bIndex += 1) {
        const a = next[aIndex]
        const b = next[bIndex]
        const aBox = boxes.get(a.id) ?? getFreeformCardBox(a)
        const bBox = boxes.get(b.id) ?? getFreeformCardBox(b)
        if (!freeformBoxesOverlap(aBox, bBox, gap)) continue

        const moving = a.id === movedCardId ? b : b.id === movedCardId ? a : b
        const stationary = moving === a ? b : a
        const stationaryBox = boxes.get(stationary.id) ?? getFreeformCardBox(stationary)
        moving.y = snapCoordinate(stationaryBox.y + stationaryBox.height + gap, gridSnap)
        if (commitMovedCard) moving.updatedAt = now
        boxes.set(moving.id, { ...getFreeformCardBox(moving), y: moving.y })
        resolved = true
        break outer
      }
    }
    if (!resolved) break
  }

  return next
}

export function reflowFreeformCardsAfterMove(
  cards: CanvasCard[],
  movedCardId: string,
  x: number,
  y: number,
  gap = 24,
  gridSnap = true,
  commitMovedCard = true
): CanvasCard[] {
  const card = cards.find((item) => item.id === movedCardId)
  if (!card) return cards
  const box = getFreeformCardBox(card)
  return reflowFreeformCardsForBox(
    cards,
    movedCardId,
    { ...box, x, y },
    gap,
    gridSnap,
    commitMovedCard
  )
}

export function reflowFreeformCardsAfterResizePreview(
  cards: CanvasCard[],
  resizedCardId: string,
  width: number,
  height: number,
  gap = 24,
  gridSnap = true
): CanvasCard[] {
  const card = cards.find((item) => item.id === resizedCardId)
  if (!card) return cards
  const box = getFreeformCardBox(card)
  return reflowFreeformCardsForBox(
    cards,
    resizedCardId,
    { ...box, width, height },
    gap,
    gridSnap,
    false
  )
}

export function reflowFreeformCardsAfterResize(
  cards: CanvasCard[],
  resizedCardId: string,
  gap = 24,
  gridSnap = true
): CanvasCard[] {
  const card = cards.find((item) => item.id === resizedCardId)
  if (!card) return cards
  return reflowFreeformCardsForBox(
    cards,
    resizedCardId,
    getFreeformCardBox(card),
    gap,
    gridSnap,
    true
  )
}

export function findFreeCardPosition(
  cards: CanvasCard[],
  width: number,
  height: number,
  preferredX = 96,
  preferredY = 120,
  gap = 24,
  gridSnap = true
): { x: number; y: number } {
  const stepX = Math.max(width + gap, KUBO_GRID_SIZE)
  const stepY = Math.max(height + gap, KUBO_GRID_SIZE)
  const boxes = cards.map(getFreeformCardBox)

  for (let row = 0; row < 100; row += 1) {
    for (let col = 0; col < 12; col += 1) {
      const candidate = {
        x: snapCoordinate(preferredX + col * stepX, gridSnap),
        y: snapCoordinate(preferredY + row * stepY, gridSnap),
        width,
        height
      }
      const overlaps = boxes.some((box) => freeformBoxesOverlap(candidate, box, gap))
      if (!overlaps) return { x: candidate.x, y: candidate.y }
    }
  }

  return {
    x: snapCoordinate(preferredX, gridSnap),
    y: snapCoordinate(preferredY + 100 * stepY, gridSnap)
  }
}

export function wrapCanvasPanX(
  panX: number,
  cards: CanvasCard[],
  viewportWidth: number,
  zoom = 1,
  padding = 240
): number {
  if (cards.length === 0 || viewportWidth <= 0) return panX
  const boxes = cards.map(getFreeformCardBox)
  const minX = Math.min(...boxes.map((box) => box.x))
  const maxX = Math.max(...boxes.map((box) => box.x + box.width))
  const visibleWidth = viewportWidth / zoom
  const minPan = -(maxX + padding - visibleWidth)
  const maxPan = -(minX - padding)
  const range = maxPan - minPan
  if (range <= 0) return panX
  return minPan + ((panX - minPan) % range + range) % range
}

export function normalizeFreeformCards(
  cards: CanvasCard[],
  gap = 24,
  gridSnap = true
): CanvasCard[] {
  let next = cards.map((card) => ({ ...card }))
  for (let index = 0; index < next.length; index += 1) {
    const card = next[index]
    next = reflowFreeformCardsForBox(next, card.id, getFreeformCardBox(card), gap, gridSnap, true)
  }
  return next
}

export function snapCoordinate(value: number, enabled: boolean, gridSize = KUBO_GRID_SIZE): number {
  if (!Number.isFinite(value)) return 0
  if (!enabled || gridSize <= 0) return Math.round(value)
  return Math.round(value / gridSize) * gridSize
}

export function snapCardPosition(
  x: number,
  y: number,
  gridSnap: boolean,
  gridSize = KUBO_GRID_SIZE
): { x: number; y: number } {
  return {
    x: snapCoordinate(x, gridSnap, gridSize),
    y: snapCoordinate(y, gridSnap, gridSize)
  }
}

export function createSampleScheduleEntries(): ScheduleEntry[] {
  return [
    { id: createCardId('cls'), dayOfWeek: 1, startTime: '09:00', endTime: '10:30', title: '日语精读与语法', location: '人文楼 302' },
    { id: createCardId('cls'), dayOfWeek: 2, startTime: '14:00', endTime: '15:30', title: '认知心理学导论', location: '明德楼 108' },
    { id: createCardId('cls'), dayOfWeek: 3, startTime: '10:00', endTime: '11:40', title: '人机交互与界面设计', location: '设计实验室 B' },
    { id: createCardId('cls'), dayOfWeek: 4, startTime: '15:00', endTime: '16:30', title: '学术英语写作', location: '图书馆研讨室' },
    { id: createCardId('cls'), dayOfWeek: 5, startTime: '09:30', endTime: '11:00', title: '专题研讨与复盘', location: '线上空间' }
  ]
}

export function parseMinutes(hhmm: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim())
  if (!match) return null
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10)
}

export function getIsoWeekday(date: Date): number {
  const day = date.getDay()
  return day === 0 ? 7 : day
}

export function resolveCurrentAndNextCourse(
  cards: CanvasCard[],
  now = new Date()
): CurrentCourseResolution {
  const scheduleEntries = cards
    .filter((card) => card.type === 'schedule')
    .flatMap((card) => card.scheduleEntries ?? [])

  if (scheduleEntries.length === 0) {
    return { status: 'no-schedule', current: null, next: null }
  }

  const today = getIsoWeekday(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  const todaysEntries = scheduleEntries
    .filter((entry) => entry.dayOfWeek === today)
    .map((entry) => ({
      entry,
      start: parseMinutes(entry.startTime),
      end: parseMinutes(entry.endTime)
    }))
    .filter((item): item is { entry: ScheduleEntry; start: number; end: number } => (
      item.start !== null && item.end !== null && item.end > item.start
    ))
    .sort((a, b) => a.start - b.start)

  const currentMatch = todaysEntries.find((item) => nowMinutes >= item.start && nowMinutes < item.end)
  const nextToday = todaysEntries.find((item) => item.start > nowMinutes)

  if (currentMatch) {
    return {
      status: 'in-class',
      current: currentMatch.entry,
      next: nextToday?.entry ?? null
    }
  }

  if (nextToday) {
    return {
      status: 'upcoming',
      current: null,
      next: nextToday.entry
    }
  }

  return { status: 'free', current: null, next: null }
}

export function weekdayLabel(dayOfWeek: number): string {
  const labels = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
  return labels[dayOfWeek] ?? '周一'
}

export function getScheduleWidgetView(
  entries: ScheduleEntry[],
  presetId: CardSizePresetId,
  now = new Date()
): ScheduleWidgetView {
  if (entries.length === 0) {
    return {
      todayDay: getIsoWeekday(now),
      currentEntry: null,
      nextEntry: null,
      todayEntries: [],
      visibleEntries: [],
      totalCount: 0,
      overflowCount: 0,
      modeLabel: '暂无课表'
    }
  }

  const today = getIsoWeekday(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const sorted = [...entries].sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek
    return (parseMinutes(a.startTime) ?? 0) - (parseMinutes(b.startTime) ?? 0)
  })

  // Ordered starting from today wrapped through week
  const upcomingOrdered = [...sorted].sort((a, b) => {
    const da = (a.dayOfWeek - today + 7) % 7
    const db = (b.dayOfWeek - today + 7) % 7
    if (da !== db) return da - db
    return (parseMinutes(a.startTime) ?? 0) - (parseMinutes(b.startTime) ?? 0)
  })

  const todayEntries = sorted.filter((e) => e.dayOfWeek === today)
  const currentEntry = todayEntries.find((e) => {
    const start = parseMinutes(e.startTime)
    const end = parseMinutes(e.endTime)
    return start !== null && end !== null && nowMinutes >= start && nowMinutes < end
  }) ?? null

  const nextTodayEntry = todayEntries.find((e) => {
    const start = parseMinutes(e.startTime)
    return start !== null && start > nowMinutes
  }) ?? null

  const futureDayEntry = upcomingOrdered.find((e) => e.dayOfWeek !== today) ?? null
  const nextEntry = nextTodayEntry ?? futureDayEntry

  let visibleEntries: ScheduleEntry[]
  let modeLabel: string

  if (presetId === 'xs') {
    const single = currentEntry ?? nextEntry ?? upcomingOrdered[0]
    visibleEntries = single ? [single] : []
    modeLabel = currentEntry ? '当前课程' : '下一节课'
  } else if (presetId === 'strip') {
    const pair: ScheduleEntry[] = []
    if (currentEntry) pair.push(currentEntry)
    if (nextEntry && nextEntry.id !== currentEntry?.id) pair.push(nextEntry)
    if (pair.length === 0) pair.push(...upcomingOrdered.slice(0, 2))
    else if (pair.length === 1) {
      const extra = upcomingOrdered.find((e) => e.id !== pair[0].id)
      if (extra) pair.push(extra)
    }
    visibleEntries = pair.slice(0, 2)
    modeLabel = currentEntry ? '当前与下节' : '近期课程'
  } else if (presetId === 'sm') {
    const picked = [...todayEntries]
    for (const entry of upcomingOrdered) {
      if (picked.length >= 2) break
      if (!picked.some((e) => e.id === entry.id)) picked.push(entry)
    }
    visibleEntries = picked.slice(0, 2)
    modeLabel = todayEntries.length > 0 ? '' : '近期安排'
  } else if (presetId === 'md') {
    const picked = [...todayEntries]
    for (const entry of upcomingOrdered) {
      if (picked.length >= 4) break
      if (!picked.some((e) => e.id === entry.id)) picked.push(entry)
    }
    visibleEntries = picked.slice(0, 4)
    modeLabel = todayEntries.length > 0 ? '' : '近期课程'
  } else if (presetId === 'tall') {
    visibleEntries = upcomingOrdered.slice(0, 5)
    modeLabel = '近期课表'
  } else {
    visibleEntries = sorted.slice(0, 8)
    modeLabel = '本周总览'
  }

  return {
    todayDay: today,
    currentEntry,
    nextEntry,
    todayEntries,
    visibleEntries,
    totalCount: entries.length,
    overflowCount: Math.max(0, entries.length - visibleEntries.length),
    modeLabel
  }
}

export function createCanvasCard(
  type: CanvasCardType,
  overrides: Partial<CanvasCard> = {},
  now = new Date()
): CanvasCard {
  const timestamp = now.toISOString()
  const defaults: Record<CanvasCardType, { x: number; y: number; preset: CardSizePresetId; title: string }> = {
    'schedule': { x: 96, y: 120, preset: 'tall', title: '本周课表' },
    'clock-course': { x: 408, y: 120, preset: 'sm', title: '时间与当前课程' },
    'goal': { x: 96, y: 552, preset: 'sm', title: '本周学习目标' },
    'material': { x: 408, y: 408, preset: 'sm', title: '学习材料' },
    'agent-update': { x: 720, y: 120, preset: 'sm', title: 'Kubor 整理卡片' }
  }
  const meta = defaults[type]
  const preset = getCardSizePreset(overrides.sizePreset ?? meta.preset)

  const base: CanvasCard = {
    id: createCardId(type),
    type,
    title: overrides.title ?? meta.title,
    x: overrides.x ?? meta.x,
    y: overrides.y ?? meta.y,
    width: overrides.width ?? preset.width,
    height: overrides.height ?? preset.height,
    colSpan: overrides.colSpan ?? preset.colSpan,
    sizePreset: overrides.sizePreset ?? preset.id,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides
  }

  if (type === 'schedule' && !base.scheduleEntries) {
    base.scheduleEntries = createSampleScheduleEntries()
  }
  if (type === 'goal' && !base.goalItems) {
    base.goalItems = [
      { id: createCardId('item'), text: '完成核心概念梳理', done: false },
      { id: createCardId('item'), text: '整理 1 份课堂笔记', done: false }
    ]
  }
  if (type === 'material' && !base.material) {
    base.material = { kind: 'note', summary: '' }
  }
  return base
}

export function filterCanvasCards(cards: CanvasCard[], query: string): CanvasCard[] {
  const q = query.trim().toLowerCase()
  if (!q) return cards
  return cards.filter((card) => {
    if (card.title.toLowerCase().includes(q)) return true
    if (card.agentBody?.toLowerCase().includes(q)) return true
    if (card.material?.url?.toLowerCase().includes(q)) return true
    if (card.material?.summary?.toLowerCase().includes(q)) return true
    if (card.goalItems?.some((item) => item.text.toLowerCase().includes(q))) return true
    if (card.scheduleEntries?.some((entry) => (
      entry.title.toLowerCase().includes(q) || (entry.location ?? '').toLowerCase().includes(q)
    ))) return true
    return false
  })
}

export function getMatchingCardIds(cards: CanvasCard[], query: string): string[] {
  if (!query.trim()) return []
  return filterCanvasCards(cards, query).map((card) => card.id)
}

export function arrangeCardsIntoCleanCanvas(cards: CanvasCard[]): CanvasCard[] {
  const colWidth = 336
  const startX = 96
  const startY = 120
  let x = startX
  let y = startY
  let col = 0
  const maxCols = 3

  return cards.map((card) => {
    const updated: CanvasCard = {
      ...card,
      x,
      y,
      updatedAt: new Date().toISOString()
    }
    col += 1
    if (col >= maxCols) {
      col = 0
      x = startX
      y += 312
    } else {
      x += colWidth
    }
    return updated
  })
}

export function buildCanvasContextSummary(
  cards: CanvasCard[],
  soulMd: string,
  now = new Date()
): string {
  if (cards.length === 0) {
    return `当前画布为空。\n[SOUL]\n${soulMd.slice(0, 260)}`
  }

  const courseState = resolveCurrentAndNextCourse(cards, now)
  const lines: string[] = [
    `当前时间：${now.toLocaleString('zh-CN')}`,
    courseState.current
      ? `正在上课：${courseState.current.title} (${courseState.current.startTime}-${courseState.current.endTime})`
      : courseState.next
        ? `下一节课：${courseState.next.title} (${courseState.next.startTime})`
        : '当前处于自由学习时段。'
  ]

  for (const card of cards.slice(0, 12)) {
    const addedAt = card.createdAt.slice(0, 16).replace('T', ' ')
    if (card.type === 'schedule') {
      lines.push(`- [课表] ${card.title} (添加于 ${addedAt})：共 ${card.scheduleEntries?.length ?? 0} 门课`)
    } else if (card.type === 'goal') {
      const done = (card.goalItems ?? []).filter((i) => i.done).length
      const total = (card.goalItems ?? []).length
      lines.push(`- [学习目标] ${card.title} (进度 ${done}/${total}, 添加于 ${addedAt})`)
    } else if (card.type === 'material') {
      lines.push(`- [材料] ${card.title} (${card.material?.kind ?? 'note'}, ${card.material?.url ?? card.material?.summary ?? ''})`)
    } else if (card.type === 'agent-update') {
      lines.push(`- [Kubor动态] ${card.title}: ${card.agentBody ?? ''}`)
    } else {
      lines.push(`- [时间卡片] ${card.title}`)
    }
  }

  if (soulMd.trim()) {
    lines.push(`[SOUL 设定摘要]\n${soulMd.trim().slice(0, 240)}`)
  }
  return lines.join('\n')
}

export interface LocalCanvasActionResult {
  handledLocally: boolean
  cards: CanvasCard[]
  reply?: string
  suggestFollowUrl?: string
}

export function interpretLocalCanvasCommand(
  prompt: string,
  cards: CanvasCard[],
  now = new Date()
): LocalCanvasActionResult {
  const clean = prompt.trim()
  if (!clean) return { handledLocally: false, cards }

  if (/整理(一下)?画布|排列(卡片|画布)|对齐/.test(clean)) {
    const arranged = arrangeCardsIntoCleanCanvas(cards)
    return {
      handledLocally: true,
      cards: arranged,
      reply: cards.length > 0
        ? `我已经把画布上的 ${cards.length} 张卡片按模块化网格重新梳理排列好了。`
        : '画布目前还是空白的，你可以随时贴入链接、课表或想法，我再帮你一起整理。'
    }
  }

  const goalMatch = /(?:添加|加一个|新增|创建)?(?:学习)?目标[:：\s]+(.+)/i.exec(clean)
  if (goalMatch && goalMatch[1]?.trim()) {
    const title = goalMatch[1].trim().slice(0, 80)
    const nextCard = createCanvasCard('goal', {
      title,
      x: 96,
      y: 144,
      goalItems: [
        { id: createCardId('item'), text: `拆解「${title}」关键步骤`, done: false },
        { id: createCardId('item'), text: '完成第一次阶段复盘', done: false }
      ]
    }, now)
    const position = findFreeCardPosition(cards, nextCard.width, nextCard.height ?? 264, 96, 144)
    nextCard.x = position.x
    nextCard.y = position.y
    return {
      handledLocally: true,
      cards: [...cards, nextCard],
      reply: `已经把学习目标「${title}」放到画布上了。需要我再帮你细化具体时间安排吗？`
    }
  }

  if (/创建课表|建一份.*课表|加一个?课表|生成课表/.test(clean)) {
    const hasSchedule = cards.some((c) => c.type === 'schedule')
    if (hasSchedule) {
      return {
        handledLocally: true,
        cards,
        reply: '画布上已经有一张课表卡片了，你可以直接在卡片里增删课程，或者告诉我你要加哪门课。'
      }
    }
    const scheduleCard = createCanvasCard('schedule', {}, now)
    const schedulePosition = findFreeCardPosition(cards, scheduleCard.width, scheduleCard.height ?? 264, 96, 120)
    scheduleCard.x = schedulePosition.x
    scheduleCard.y = schedulePosition.y
    const clockCard = createCanvasCard('clock-course', {}, now)
    const clockPosition = findFreeCardPosition(
      [...cards, scheduleCard],
      clockCard.width,
      clockCard.height ?? 264,
      408,
      120
    )
    clockCard.x = clockPosition.x
    clockCard.y = clockPosition.y
    return {
      handledLocally: true,
      cards: [...cards, scheduleCard, clockCard],
      reply: '已为你放上一张基础课表和当前课程时间卡，你可以随时修改每节课的时间与地点。'
    }
  }

  const urlMatch = /(https?:\/\/[^\s]+)/i.exec(clean)
  if (urlMatch && urlMatch[1]) {
    const url = urlMatch[1]
    const materialCard = createCanvasCard('material', {
      title: extractHostname(url),
      material: {
        kind: 'link',
        url,
        summary: '已加入画布，等待进一步阅读或持续追踪。',
        monitoringRequested: true
      }
    }, now)
    const position = findFreeCardPosition(cards, materialCard.width, materialCard.height ?? 264, 96, 120)
    materialCard.x = position.x
    materialCard.y = position.y
    return {
      handledLocally: true,
      cards: [...cards, materialCard],
      suggestFollowUrl: url,
      reply: `我已经把 ${extractHostname(url)} 放到画布上了。如果这是一个会更新的课程或比赛页面，需要我帮你持续关注并在有新变动时提醒你吗？`
    }
  }

  return { handledLocally: false, cards }
}

export function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '')
  } catch {
    return '网页材料'
  }
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

export function loadKuboWorkspace(storage?: StorageLike): KuboWorkspaceState {
  const target = storage ?? globalThis.localStorage
  try {
    const raw = target?.getItem(KUBO_WORKSPACE_STORAGE_KEY)
    if (!raw) return createDefaultWorkspace()
    const parsed = JSON.parse(raw) as Partial<KuboWorkspaceState>
    const settings = {
      ...createDefaultCanvasSettings(),
      ...(parsed.settings ?? {}),
      zoom: clampZoom(parsed.settings?.zoom ?? 1),
      personality: normalizeKuboPersonality(parsed.settings?.personality)
    }
    const cards = Array.isArray(parsed.cards) ? normalizeFreeformCards(parsed.cards) : []
    return { cards, settings }
  } catch {
    return createDefaultWorkspace()
  }
}

export function saveKuboWorkspace(state: KuboWorkspaceState, storage?: StorageLike): boolean {
  const target = storage ?? globalThis.localStorage
  try {
    if (!target) return false
    target.setItem(KUBO_WORKSPACE_STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
