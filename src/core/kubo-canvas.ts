import { DEFAULT_KUBO_PERSONALITY, normalizeKuboPersonality } from './kubo-personality'
import { normalizeLanguagePreference } from './locale'
import { CARD_SIZE_PRESETS, getCardSizePreset } from './kubo-card-presets'
import {
  KUBO_GRID_SIZE,
  KUBO_MAX_CARD_HEIGHT,
  KUBO_MAX_CARD_WIDTH,
  KUBO_MAX_ZOOM,
  KUBO_MIN_CARD_HEIGHT,
  KUBO_MIN_CARD_WIDTH,
  KUBO_MIN_ZOOM,
  KUBO_WORKSPACE_STORAGE_KEY,
  resolveCardSizePresetId,
  snapCoordinate,
  snapCardPosition,
  type CanvasCard,
  type CanvasCardType,
  type CanvasLayoutPreference,
  type CanvasSettings,
  type CardSizePreset,
  type CardSizePresetId,
  type EffectiveCanvasLayout,
  type KuboWorkspaceState,
  type ScheduleEntry,
  type ThemeMode
} from './kubo-canvas-types'
import {
  clampCanvasPanToBounds,
  findFreeCardPosition,
  FREEFORM_HORIZONTAL_PADDING,
  FREEFORM_VERTICAL_PADDING,
  getFreeformPanBounds,
  normalizeFreeformCards,
  reflowFreeformCardsAfterMove,
  reflowFreeformCardsAfterResize,
  reflowFreeformCardsAfterResizePreview
} from './kubo-freeform'
import { findGridDropTarget, packMobileGridCards } from './kubo-grid'
import { normalizeKuboWorkspaceRegion } from './kubo-workspace'

export {
  CARD_SIZE_PRESETS,
  clampCanvasPanToBounds,
  FREEFORM_HORIZONTAL_PADDING,
  FREEFORM_VERTICAL_PADDING,
  getCardSizePreset,
  getFreeformPanBounds,
  KUBO_GRID_SIZE,
  KUBO_MAX_CARD_HEIGHT,
  KUBO_MAX_CARD_WIDTH,
  KUBO_MAX_ZOOM,
  KUBO_MIN_CARD_HEIGHT,
  KUBO_MIN_CARD_WIDTH,
  KUBO_MIN_ZOOM,
  KUBO_WORKSPACE_STORAGE_KEY,
  findFreeCardPosition,
  findGridDropTarget,
  normalizeFreeformCards,
  packMobileGridCards,
  reflowFreeformCardsAfterMove,
  reflowFreeformCardsAfterResize,
  reflowFreeformCardsAfterResizePreview,
  resolveCardSizePresetId,
  snapCardPosition,
  snapCoordinate
}
export type { FreeformBoundaryState, FreeformPanBounds, FreeformPanClampResult } from './kubo-freeform'
export type {
  CanvasCard,
  CanvasCardType,
  CanvasLayoutPreference,
  CanvasSettings,
  CardSizePresetId,
  DesktopChatMode,
  EffectiveCanvasLayout,
  GoalChecklistItem,
  KuboWorkspaceRegion,
  KuboWorkspaceState,
  LanguagePreference,
  MaterialPayload,
  ScheduleEntry,
  ThemeMode
} from './kubo-canvas-types'
export type { GridDropRect, MobileGridPackResult, MobileGridSlot } from './kubo-grid'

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
    showWindowsSearch: true,
    desktopChatMode: 'floating',
    themeMode: 'light',
    language: 'auto',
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
    settings: createDefaultCanvasSettings(),
    kuborWorkspace: null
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
      reply: `我已经把 ${extractHostname(url)} 放到画布上了。如果这是一个会更新的课程或项目页面，需要我帮你持续关注并在有新变动时提醒你吗？`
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
      // Merge defaults field-by-field so workspaces saved before language support keep following the system.
      zoom: clampZoom(parsed.settings?.zoom ?? 1),
      language: normalizeLanguagePreference(parsed.settings?.language),
      personality: normalizeKuboPersonality(parsed.settings?.personality),
      showWindowsSearch: parsed.settings?.showWindowsSearch !== false
    }
    const cards = Array.isArray(parsed.cards) ? normalizeFreeformCards(parsed.cards) : []
    return {
      cards,
      settings,
      kuborWorkspace: normalizeKuboWorkspaceRegion(parsed.kuborWorkspace, cards)
    }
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
