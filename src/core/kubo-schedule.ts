import type { CanvasCard, ScheduleEntry, SchedulePeriod } from './kubo-canvas-types'

export const SCHEDULE_PERIOD_COUNT = 11

export const DEFAULT_SCHEDULE_PERIODS: readonly SchedulePeriod[] = [
  { period: 1, startTime: '08:00', endTime: '08:45' },
  { period: 2, startTime: '08:55', endTime: '09:40' },
  { period: 3, startTime: '09:55', endTime: '10:40' },
  { period: 4, startTime: '10:50', endTime: '11:35' },
  { period: 5, startTime: '14:30', endTime: '15:15' },
  { period: 6, startTime: '15:25', endTime: '16:10' },
  { period: 7, startTime: '16:25', endTime: '17:10' },
  { period: 8, startTime: '17:20', endTime: '18:05' },
  { period: 9, startTime: '19:00', endTime: '19:45' },
  { period: 10, startTime: '19:55', endTime: '20:40' },
  { period: 11, startTime: '20:50', endTime: '21:35' }
]

export function createDefaultSchedulePeriods(): SchedulePeriod[] {
  return DEFAULT_SCHEDULE_PERIODS.map((period) => ({ ...period }))
}

function parseTime(value: string | undefined): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((value ?? '').trim())
  if (!match) return null
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10)
}

function isValidTime(value: unknown): value is string {
  return typeof value === 'string' && parseTime(value) !== null
}

export function normalizeSchedulePeriods(value: unknown): SchedulePeriod[] {
  const source = Array.isArray(value) ? value as Partial<SchedulePeriod>[] : []
  return Array.from({ length: SCHEDULE_PERIOD_COUNT }, (_, index) => {
    const period = index + 1
    const stored = source.find((item) => Number(item?.period) === period)
    const fallback = DEFAULT_SCHEDULE_PERIODS[index]
    return {
      period,
      startTime: isValidTime(stored?.startTime) ? stored.startTime : fallback.startTime,
      endTime: isValidTime(stored?.endTime) ? stored.endTime : fallback.endTime
    }
  })
}

function clampPeriod(value: unknown, fallback: number): number {
  const period = Number(value)
  if (!Number.isInteger(period)) return fallback
  return Math.min(SCHEDULE_PERIOD_COUNT, Math.max(1, period))
}

function findPeriodByStart(periods: SchedulePeriod[], time: string | undefined): number {
  const minutes = parseTime(time)
  if (minutes === null) return 1
  const exact = periods.find((period) => parseTime(period.startTime) === minutes)
  if (exact) return exact.period
  const containing = periods.find((period) => (
    (parseTime(period.startTime) ?? 0) <= minutes && minutes < (parseTime(period.endTime) ?? 0)
  ))
  if (containing) return containing.period
  let closest = periods[0]
  for (const period of periods) {
    if (Math.abs((parseTime(period.startTime) ?? 0) - minutes) < Math.abs((parseTime(closest.startTime) ?? 0) - minutes)) {
      closest = period
    }
  }
  return closest.period
}

function findPeriodByEnd(periods: SchedulePeriod[], time: string | undefined): number {
  const minutes = parseTime(time)
  if (minutes === null) return 1
  const exact = periods.find((period) => parseTime(period.endTime) === minutes)
  if (exact) return exact.period
  const containing = periods.find((period) => (
    (parseTime(period.startTime) ?? 0) < minutes && minutes <= (parseTime(period.endTime) ?? 0)
  ))
  if (containing) return containing.period
  let closest = periods[0]
  for (const period of periods) {
    if (Math.abs((parseTime(period.endTime) ?? 0) - minutes) < Math.abs((parseTime(closest.endTime) ?? 0) - minutes)) {
      closest = period
    }
  }
  return closest.period
}

export function scheduleEntryTimes(
  periods: SchedulePeriod[],
  startPeriod: number,
  endPeriod: number
): { startTime: string; endTime: string } {
  const start = periods[Math.min(startPeriod, endPeriod) - 1] ?? periods[0]
  const end = periods[Math.max(startPeriod, endPeriod) - 1] ?? periods[periods.length - 1]
  return { startTime: start.startTime, endTime: end.endTime }
}

export function normalizeScheduleEntries(
  value: unknown,
  periods: SchedulePeriod[]
): ScheduleEntry[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return []
    const entry = raw as Partial<ScheduleEntry>
    if (typeof entry.id !== 'string' || typeof entry.title !== 'string') return []
    const dayOfWeek = Math.min(7, Math.max(1, Number(entry.dayOfWeek) || 1))
    const startPeriod = entry.startPeriod
      ? clampPeriod(entry.startPeriod, 1)
      : findPeriodByStart(periods, entry.startTime)
    const endPeriod = entry.endPeriod
      ? clampPeriod(entry.endPeriod, startPeriod)
      : Math.max(startPeriod, findPeriodByEnd(periods, entry.endTime))
    const times = scheduleEntryTimes(periods, startPeriod, endPeriod)
    return [{
      id: entry.id,
      dayOfWeek,
      startPeriod: Math.min(startPeriod, endPeriod),
      endPeriod: Math.max(startPeriod, endPeriod),
      ...times,
      title: entry.title,
      ...(entry.location ? { location: entry.location } : {})
    }]
  })
}

export function normalizeScheduleCard(card: CanvasCard): CanvasCard {
  if (card.type !== 'schedule') return card
  const schedulePeriods = normalizeSchedulePeriods(card.schedulePeriods)
  return {
    ...card,
    schedulePeriods,
    scheduleEntries: normalizeScheduleEntries(card.scheduleEntries, schedulePeriods)
  }
}

export function syncScheduleEntryTimes(
  entries: ScheduleEntry[],
  periods: SchedulePeriod[]
): ScheduleEntry[] {
  return entries.map((entry) => {
    const startPeriod = clampPeriod(entry.startPeriod, 1)
    const endPeriod = Math.max(startPeriod, clampPeriod(entry.endPeriod, startPeriod))
    return {
      ...entry,
      startPeriod,
      endPeriod,
      ...scheduleEntryTimes(periods, startPeriod, endPeriod)
    }
  })
}
