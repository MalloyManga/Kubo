import {
  getIsoWeekday,
  parseMinutes,
  weekdayLabel,
  type ScheduleEntry,
  type WidgetSizePreset
} from './kubo-canvas'

export type TimetablePresentationMode = 'current' | 'day' | 'all' | 'week'

export interface TimetablePresentation {
  mode: TimetablePresentationMode
  entries: ScheduleEntry[]
  current: ScheduleEntry | null
  next: ScheduleEntry | null
  weekly: Array<{ day: number; label: string; count: number }>
}

export function getCompleteExcerpt(text: string, maxChars: number): string {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (!clean) return ''
  if (clean.length <= maxChars) return clean
  const sentence = /^(.+?[.!?。！？])(?:\s|$)/.exec(clean)?.[1]
  return sentence && sentence.length <= maxChars ? sentence : ''
}

export function getTimetablePresentation(
  entries: ScheduleEntry[],
  presetId: WidgetSizePreset['id'],
  now = new Date()
): TimetablePresentation {
  const today = getIsoWeekday(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const sorted = [...entries].sort((a, b) => (
    a.dayOfWeek - b.dayOfWeek || (parseMinutes(a.startTime) ?? 0) - (parseMinutes(b.startTime) ?? 0)
  ))
  const todays = sorted.filter((entry) => entry.dayOfWeek === today)
  const current = todays.find((entry) => {
    const start = parseMinutes(entry.startTime)
    const end = parseMinutes(entry.endTime)
    return start !== null && end !== null && nowMinutes >= start && nowMinutes < end
  }) ?? null
  const next = todays.find((entry) => (parseMinutes(entry.startTime) ?? 0) > nowMinutes)
    ?? sorted.find((entry) => entry.dayOfWeek > today)
    ?? sorted.find((entry) => entry.dayOfWeek === today)
    ?? null
  const weekly = Array.from({ length: 7 }, (_, index) => {
    const day = index + 1
    return { day, label: weekdayLabel(day), count: entries.filter((entry) => entry.dayOfWeek === day).length }
  })

  if (presetId === 'xs' || presetId === 'strip') {
    return { mode: 'current', entries: current ? [current] : next ? [next] : [], current, next, weekly }
  }
  if (presetId === 'sm' || presetId === 'md') {
    const dayEntries = todays.length > 0 ? todays : sorted.filter((entry) => entry.dayOfWeek === (next?.dayOfWeek ?? today))
    return dayEntries.length <= 4
      ? { mode: 'day', entries: dayEntries, current, next, weekly }
      : { mode: 'week', entries: [], current, next, weekly }
  }
  const capacity = presetId === 'tall' ? 3 : 4
  return entries.length <= capacity
    ? { mode: 'all', entries: sorted, current, next, weekly }
    : { mode: 'week', entries: [], current, next, weekly }
}

export function getChecklistCapacity(presetId: WidgetSizePreset['id']): number {
  if (presetId === 'xs' || presetId === 'strip' || presetId === 'sm') return 1
  if (presetId === 'md') return 2
  return presetId === 'tall' ? 3 : 5
}

export function countWords(text: string): number {
  const clean = text.trim()
  return clean ? clean.split(/\s+/).length : 0
}
