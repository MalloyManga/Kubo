export const KUBO_WORKSPACE_STORAGE_KEY = 'kubo.workspace.v1'
export const KUBO_WORKSPACE_REVISION_KEY = 'kubo.workspace.revision.v1'
export const WIDE_COLUMNS = 6
export const COMPACT_COLUMNS = 4
export const KUBO_GRID_GAP = 12
export const KUBO_GRID_ROW_HEIGHT = 92
export const MIN_SIDEBAR_WIDTH = 320
export const MAX_SIDEBAR_WIDTH = 560

export type WidgetType =
  | 'timetable'
  | 'learning_goals'
  | 'todo'
  | 'exams'
  | 'note'
  | 'time'
  | 'decorative'
  | 'link_material'
  | 'image_material'
  | 'document_material'

export type WidgetLayout = 'wide' | 'compact'
export type WidgetCols = 2 | 4
export type WidgetRows = 1 | 2 | 4
export type WidgetStatus = 'draft' | 'processing' | 'ready' | 'error' | 'archived'
export type ThemeMode = 'light' | 'dark' | 'system'
export type DesktopChatMode = 'sidebar' | 'floating' | 'fullscreen'
export type AppLocale = 'en' | 'zh'

export interface WidgetPosition {
  colStart: number
  rowStart: number
}

export interface BaseWidget {
  id: string
  type: WidgetType
  title: string
  cols: WidgetCols
  rows: WidgetRows
  wide: WidgetPosition
  compact: WidgetPosition
  createdAt: string
  updatedAt: string
  status: WidgetStatus
  creator: 'user' | 'agent'
  pinned: boolean
}

export interface ScheduleEntry {
  id: string
  dayOfWeek: number
  startTime: string
  endTime: string
  title: string
  location?: string
}

export interface GoalItem {
  id: string
  text: string
  done: boolean
}

export interface TodoItem {
  id: string
  text: string
  done: boolean
  dueAt?: string | null
}

export interface ExamEntry {
  id: string
  title: string
  date: string
  location?: string
  notes?: string
}

export interface WidgetContentMap {
  timetable: { entries: ScheduleEntry[] }
  learning_goals: { target?: string; items: GoalItem[] }
  todo: { items: TodoItem[] }
  exams: { entries: ExamEntry[] }
  note: { text: string }
  time: { mode?: 'clock' | 'countdown'; countdownTarget?: string }
  decorative: { preset: string }
  link_material: { url: string; summary?: string; monitoringRequested?: boolean }
  image_material: { imageDataUrl: string; summary?: string }
  document_material: { fileName: string; text?: string; summary?: string }
}

export type Widget = {
  [K in WidgetType]: BaseWidget & { type: K; content: WidgetContentMap[K] }
}[WidgetType]

export interface WorkspaceSettings {
  themeMode: ThemeMode
  desktopChatMode: DesktopChatMode
  onboardingDismissed: boolean
  swapMobileActions: boolean
  language: AppLocale
  sidebarWidth: number
}

export interface WorkspaceState {
  widgets: Widget[]
  settings: WorkspaceSettings
}

export interface WidgetSizePreset {
  id: 'xs' | 'sm' | 'strip' | 'md' | 'tall' | 'lg'
  label: string
  cols: WidgetCols
  rows: WidgetRows
}

export const WIDGET_SIZE_PRESETS: readonly WidgetSizePreset[] = [
  { id: 'xs', label: '2×1', cols: 2, rows: 1 },
  { id: 'sm', label: '2×2', cols: 2, rows: 2 },
  { id: 'strip', label: '4×1', cols: 4, rows: 1 },
  { id: 'md', label: '4×2', cols: 4, rows: 2 },
  { id: 'tall', label: '2×4', cols: 2, rows: 4 },
  { id: 'lg', label: '4×4', cols: 4, rows: 4 }
] as const

export const CARD_SIZE_PRESETS = WIDGET_SIZE_PRESETS

export function createId(prefix = 'widget'): string {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`}`
}

export function createDefaultWorkspaceSettings(): WorkspaceSettings {
  return {
    themeMode: 'light',
    desktopChatMode: 'floating',
    onboardingDismissed: false,
    swapMobileActions: false,
    language: 'en',
    sidebarWidth: 390
  }
}

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return 390
  return Math.round(Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, width)))
}

export function createDefaultWorkspace(): WorkspaceState {
  return { widgets: [], settings: createDefaultWorkspaceSettings() }
}

export function resolveIsDarkTheme(themeMode: ThemeMode, systemPrefersDark: boolean): boolean {
  if (themeMode === 'dark') return true
  if (themeMode === 'system') return systemPrefersDark
  return false
}

export function getLayoutColumns(layout: WidgetLayout): number {
  return layout === 'wide' ? WIDE_COLUMNS : COMPACT_COLUMNS
}

export function getWidgetPosition(widget: Widget, layout: WidgetLayout): WidgetPosition {
  return widget[layout]
}

export function clampWidgetPosition(
  position: WidgetPosition,
  cols: WidgetCols,
  _rows: WidgetRows,
  layout: WidgetLayout
): WidgetPosition {
  const columns = getLayoutColumns(layout)
  return {
    colStart: Math.max(1, Math.min(columns - cols + 1, Math.round(position.colStart) || 1)),
    rowStart: Math.max(1, Math.round(position.rowStart) || 1)
  }
}

function occupies(cells: Set<string>, position: WidgetPosition, cols: WidgetCols, rows: WidgetRows): boolean {
  for (let row = position.rowStart; row < position.rowStart + rows; row += 1) {
    for (let col = position.colStart; col < position.colStart + cols; col += 1) {
      if (cells.has(`${row}:${col}`)) return true
    }
  }
  return false
}

function mark(cells: Set<string>, position: WidgetPosition, cols: WidgetCols, rows: WidgetRows): void {
  for (let row = position.rowStart; row < position.rowStart + rows; row += 1) {
    for (let col = position.colStart; col < position.colStart + cols; col += 1) cells.add(`${row}:${col}`)
  }
}

export function findNextWidgetPosition(
  widgets: Widget[],
  cols: WidgetCols,
  rows: WidgetRows,
  layout: WidgetLayout
): WidgetPosition {
  const cells = new Set<string>()
  for (const widget of widgets) mark(cells, widget[layout], widget.cols, widget.rows)
  const columns = getLayoutColumns(layout)
  for (let rowStart = 1; rowStart < 10000; rowStart += 1) {
    for (let colStart = 1; colStart <= columns - cols + 1; colStart += 1) {
      const position = { colStart, rowStart }
      if (!occupies(cells, position, cols, rows)) return position
    }
  }
  return { colStart: 1, rowStart: 1 }
}

function defaultContent(type: WidgetType): Widget['content'] {
  switch (type) {
    case 'timetable':
      return { entries: createSampleScheduleEntries() }
    case 'learning_goals':
      return {
        items: [
          { id: createId('goal'), text: 'Complete the core concept review', done: false },
          { id: createId('goal'), text: 'Organize one set of class notes', done: false }
        ]
      }
    case 'todo':
      return { items: [] }
    case 'exams':
      return { entries: [] }
    case 'note':
      return { text: '' }
    case 'time':
      return {}
    case 'decorative':
      return { preset: 'ocean-wave' }
    case 'link_material':
      return { url: '', summary: '' }
    case 'image_material':
      return { imageDataUrl: '', summary: '' }
    case 'document_material':
      return { fileName: '', text: '', summary: '' }
  }
}

function defaultTitle(type: WidgetType): string {
  const titles: Record<WidgetType, string> = {
    timetable: 'Timetable',
    learning_goals: 'Learning goals',
    todo: 'Todo',
    exams: 'Exams',
    note: 'Note',
    time: 'Time',
    decorative: 'Decoration',
    link_material: 'Link material',
    image_material: 'Image material',
    document_material: 'Document material'
  }
  return titles[type]
}

export function createWidget<T extends WidgetType>(
  type: T,
  overrides: Partial<Extract<Widget, { type: T }>> = {},
  now = new Date()
): Extract<Widget, { type: T }> {
  const timestamp = now.toISOString()
  const cols = overrides.cols ?? (type === 'timetable' ? 2 : type === 'time' ? 2 : 2)
  const rows = overrides.rows ?? (type === 'timetable' ? 4 : type === 'learning_goals' || type === 'decorative' ? 2 : 1)
  const base = {
    id: createId(type),
    type,
    title: overrides.title ?? defaultTitle(type),
    cols,
    rows,
    wide: overrides.wide ?? { colStart: 1, rowStart: 1 },
    compact: overrides.compact ?? { colStart: 1, rowStart: 1 },
    createdAt: timestamp,
    updatedAt: timestamp,
    status: overrides.status ?? 'ready',
    creator: overrides.creator ?? 'user',
    pinned: overrides.pinned ?? false,
    content: overrides.content ?? defaultContent(type)
  } as Extract<Widget, { type: T }>
  return base
}

export function appendWidgetToWorkspace(
  widgets: Widget[],
  type: WidgetType,
  overrides: Partial<BaseWidget & { content: unknown }> = {}
): Widget[] {
  const cols = (overrides.cols ?? 2) as WidgetCols
  const rows = (overrides.rows ?? (type === 'timetable' ? 4 : type === 'learning_goals' || type === 'decorative' ? 2 : 1)) as WidgetRows
  const widget = createWidget(type, {
    ...overrides,
    cols,
    rows,
    wide: findNextWidgetPosition(widgets, cols, rows, 'wide'),
    compact: findNextWidgetPosition(widgets, cols, rows, 'compact')
  } as never)
  return [...widgets, widget]
}

export function updateWidget(widgets: Widget[], updated: Widget): Widget[] {
  return widgets.map((widget) => (widget.id === updated.id ? { ...updated, updatedAt: new Date().toISOString() } : widget))
}

export function removeWidget(widgets: Widget[], id: string): Widget[] {
  return widgets.filter((widget) => widget.id !== id)
}

export function moveWidget(
  widget: Widget,
  layout: WidgetLayout,
  colStart: number,
  rowStart: number
): Widget {
  return {
    ...widget,
    [layout]: clampWidgetPosition({ colStart, rowStart }, widget.cols, widget.rows, layout),
    updatedAt: new Date().toISOString()
  } as Widget
}

export function resizeWidget(widget: Widget, cols: WidgetCols, rows: WidgetRows): Widget {
  return {
    ...widget,
    cols,
    rows,
    wide: clampWidgetPosition(widget.wide, cols, rows, 'wide'),
    compact: clampWidgetPosition(widget.compact, cols, rows, 'compact'),
    updatedAt: new Date().toISOString()
  } as Widget
}

export function snapWidgetSpan(input: {
  startCols: WidgetCols
  startRows: WidgetRows
  deltaX: number
  deltaY: number
  cellWidth: number
  cellHeight: number
  gap: number
  columns: number
}): { cols: WidgetCols; rows: WidgetRows } {
  const safeCellWidth = Math.max(1, input.cellWidth)
  const safeCellHeight = Math.max(1, input.cellHeight)
  const safeGap = Math.max(0, input.gap)
  const targetWidth = input.startCols * safeCellWidth + (input.startCols - 1) * safeGap + input.deltaX
  const targetHeight = input.startRows * safeCellHeight + (input.startRows - 1) * safeGap + input.deltaY
  const allowedCols = ([2, 4] as WidgetCols[]).filter((cols) => cols <= input.columns)
  const allowedRows: WidgetRows[] = [1, 2, 4]
  const nearest = (values: number[], target: number, dimension: 'width' | 'height') => values.reduce((best, value) => {
    const size = dimension === 'width'
      ? value * safeCellWidth + (value - 1) * safeGap
      : value * safeCellHeight + (value - 1) * safeGap
    const bestSize = dimension === 'width'
      ? best * safeCellWidth + (best - 1) * safeGap
      : best * safeCellHeight + (best - 1) * safeGap
    return Math.abs(size - target) < Math.abs(bestSize - target) ? value : best
  }, values[0])
  return {
    cols: nearest(allowedCols, targetWidth, 'width') as WidgetCols,
    rows: nearest(allowedRows, targetHeight, 'height') as WidgetRows
  }
}

export function resolveWidgetPreset(widget: Pick<Widget, 'cols' | 'rows'>): WidgetSizePreset {
  return WIDGET_SIZE_PRESETS.find((preset) => preset.cols === widget.cols && preset.rows === widget.rows)
    ?? WIDGET_SIZE_PRESETS[1]
}

export function applyWidgetPreset(widget: Widget, presetId: WidgetSizePreset['id'], now = new Date()): Widget {
  const preset = WIDGET_SIZE_PRESETS.find((item) => item.id === presetId) ?? WIDGET_SIZE_PRESETS[1]
  return {
    ...widget,
    cols: preset.cols,
    rows: preset.rows,
    wide: clampWidgetPosition(widget.wide, preset.cols, preset.rows, 'wide'),
    compact: clampWidgetPosition(widget.compact, preset.cols, preset.rows, 'compact'),
    updatedAt: now.toISOString()
  } as Widget
}

export function createSampleScheduleEntries(): ScheduleEntry[] {
  return [
    { id: createId('class'), dayOfWeek: 1, startTime: '09:00', endTime: '10:30', title: 'Japanese reading', location: 'Room 302' },
    { id: createId('class'), dayOfWeek: 2, startTime: '14:00', endTime: '15:30', title: 'Cognitive psychology', location: 'Room 108' },
    { id: createId('class'), dayOfWeek: 3, startTime: '10:00', endTime: '11:40', title: 'Human-computer interaction', location: 'Design lab B' },
    { id: createId('class'), dayOfWeek: 4, startTime: '15:00', endTime: '16:30', title: 'Academic writing', location: 'Library' },
    { id: createId('class'), dayOfWeek: 5, startTime: '09:30', endTime: '11:00', title: 'Seminar and review', location: 'Online' }
  ]
}

export function parseMinutes(value: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim())
  if (!match) return null
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10)
}

export function getIsoWeekday(date: Date): number {
  const day = date.getDay()
  return day === 0 ? 7 : day
}

export function resolveCurrentAndNextCourse(
  widgets: Widget[],
  now = new Date()
): { current: ScheduleEntry | null; next: ScheduleEntry | null } {
  const entries = widgets
    .filter((widget): widget is Extract<Widget, { type: 'timetable' }> => widget.type === 'timetable')
    .flatMap((widget) => widget.content.entries)
  const today = getIsoWeekday(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const todays = entries
    .filter((entry) => entry.dayOfWeek === today)
    .map((entry) => ({ entry, start: parseMinutes(entry.startTime), end: parseMinutes(entry.endTime) }))
    .filter((item): item is { entry: ScheduleEntry; start: number; end: number } => item.start !== null && item.end !== null && item.end > item.start)
    .sort((a, b) => a.start - b.start)
  const current = todays.find((item) => nowMinutes >= item.start && nowMinutes < item.end)?.entry ?? null
  const next = todays.find((item) => item.start > nowMinutes)?.entry ?? null
  return { current, next }
}

export function weekdayLabel(dayOfWeek: number): string {
  return ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][dayOfWeek] ?? 'Mon'
}

export interface ScheduleWidgetView {
  currentEntry: ScheduleEntry | null
  nextEntry: ScheduleEntry | null
  visibleEntries: ScheduleEntry[]
  totalCount: number
  overflowCount: number
  modeLabel: string
}

export function getScheduleWidgetView(
  entries: ScheduleEntry[],
  presetId: WidgetSizePreset['id'],
  now = new Date()
): ScheduleWidgetView {
  const sorted = [...entries].sort((a, b) => a.dayOfWeek - b.dayOfWeek || (parseMinutes(a.startTime) ?? 0) - (parseMinutes(b.startTime) ?? 0))
  const resolution = resolveCurrentAndNextCourse([
    createWidget('timetable', { content: { entries } })
  ], now)
  const limit = presetId === 'xs' ? 1 : presetId === 'strip' || presetId === 'sm' ? 2 : presetId === 'md' ? 4 : presetId === 'tall' ? 5 : 8
  const visibleEntries = sorted.slice(0, limit)
  return {
    currentEntry: resolution.current,
    nextEntry: resolution.next,
    visibleEntries,
    totalCount: entries.length,
    overflowCount: Math.max(0, entries.length - visibleEntries.length),
    modeLabel: presetId === 'lg' ? 'Week overview' : 'Upcoming'
  }
}

export function buildWorkspaceContextSummary(widgets: Widget[], soulMd: string, now = new Date()): string {
  const course = resolveCurrentAndNextCourse(widgets, now)
  const lines = [
    `Current time: ${now.toISOString()}`,
    course.current ? `Current class: ${course.current.title}` : course.next ? `Next class: ${course.next.title}` : 'Free study time.'
  ]
  for (const widget of widgets.slice(0, 12)) {
    if (widget.type === 'timetable') lines.push(`- Timetable: ${widget.title} (${widget.content.entries.length} classes)`)
    else if (widget.type === 'learning_goals') lines.push(`- Learning goals: ${widget.title}`)
    else if (widget.type === 'todo') lines.push(`- Todo: ${widget.title} (${widget.content.items.length} items)`)
    else if (widget.type === 'exams') lines.push(`- Exams: ${widget.title} (${widget.content.entries.length} exams)`)
    else if (widget.type === 'note') lines.push(`- Note: ${widget.title}`)
    else if (widget.type === 'link_material') lines.push(`- Link: ${widget.title} ${widget.content.url}`)
    else if (widget.type === 'image_material') lines.push(`- Image material: ${widget.title}`)
    else if (widget.type === 'document_material') lines.push(`- Document: ${widget.title}`)
  }
  if (soulMd.trim()) lines.push(`[Assistant persona]\n${soulMd.trim().slice(0, 240)}`)
  return lines.join('\n')
}

export function getMatchingWidgetIds(widgets: Widget[], query: string): string[] {
  const clean = query.trim().toLowerCase()
  if (!clean) return []
  return widgets.filter((widget) => {
    if (widget.title.toLowerCase().includes(clean)) return true
    if (widget.type === 'note' && widget.content.text.toLowerCase().includes(clean)) return true
    if (widget.type === 'link_material' && `${widget.content.url} ${widget.content.summary ?? ''}`.toLowerCase().includes(clean)) return true
    if (widget.type === 'document_material' && `${widget.content.text ?? ''} ${widget.content.summary ?? ''}`.toLowerCase().includes(clean)) return true
    if (widget.type === 'learning_goals' && widget.content.items.some((item) => item.text.toLowerCase().includes(clean))) return true
    if (widget.type === 'todo' && widget.content.items.some((item) => item.text.toLowerCase().includes(clean))) return true
    if (widget.type === 'timetable' && widget.content.entries.some((entry) => entry.title.toLowerCase().includes(clean))) return true
    if (widget.type === 'exams' && widget.content.entries.some((entry) => entry.title.toLowerCase().includes(clean))) return true
    return false
  }).map((widget) => widget.id)
}

export function loadWorkspace(storage?: Pick<Storage, 'getItem'>): WorkspaceState {
  const target = storage ?? globalThis.localStorage
  try {
    const raw = target?.getItem(KUBO_WORKSPACE_STORAGE_KEY)
    if (!raw) return createDefaultWorkspace()
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>
    return {
      widgets: Array.isArray(parsed.widgets) ? parsed.widgets : [],
      settings: { ...createDefaultWorkspaceSettings(), ...(parsed.settings ?? {}) }
    }
  } catch {
    return createDefaultWorkspace()
  }
}

export function saveWorkspace(state: WorkspaceState, storage?: Pick<Storage, 'setItem'>): boolean {
  const target = storage ?? globalThis.localStorage
  try {
    target?.setItem(KUBO_WORKSPACE_STORAGE_KEY, JSON.stringify(state))
    return Boolean(target)
  } catch {
    return false
  }
}

export function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\.,/, '')
  } catch {
    return 'Web material'
  }
}
