import { describe, expect, it } from 'vitest'
import {
  createDefaultSchedulePeriods,
  normalizeScheduleCard,
  normalizeScheduleEntries,
  syncScheduleEntryTimes
} from './kubo-schedule'
import type { CanvasCard } from './kubo-canvas-types'

describe('kubo schedule periods', () => {
  it('provides eleven editable periods with the expected evening times', () => {
    const periods = createDefaultSchedulePeriods()
    expect(periods).toHaveLength(11)
    expect(periods[8]).toMatchObject({ period: 9, startTime: '19:00', endTime: '19:45' })
    expect(periods[9]).toMatchObject({ period: 10, startTime: '19:55', endTime: '20:40' })
    expect(periods[10]).toMatchObject({ period: 11, startTime: '20:50', endTime: '21:35' })
  })

  it('maps legacy time-only entries onto the nearest periods', () => {
    const periods = createDefaultSchedulePeriods()
    const entries = normalizeScheduleEntries([
      { id: 'legacy', dayOfWeek: 2, startTime: '08:00', endTime: '09:40', title: '旧课程' }
    ], periods)
    expect(entries[0]).toMatchObject({
      startPeriod: 1,
      endPeriod: 2,
      startTime: '08:00',
      endTime: '09:40'
    })
  })

  it('syncs entry times after a period time changes', () => {
    const periods = createDefaultSchedulePeriods()
    periods[10] = { period: 11, startTime: '20:50', endTime: '21:40' }
    const entries = syncScheduleEntryTimes([
      {
        id: 'late',
        dayOfWeek: 3,
        startPeriod: 11,
        endPeriod: 11,
        startTime: '20:50',
        endTime: '21:35',
        title: '晚课'
      }
    ], periods)
    expect(entries[0]?.endTime).toBe('21:40')
  })

  it('normalizes a stored schedule card with default periods', () => {
    const card = normalizeScheduleCard({
      id: 'schedule',
      type: 'schedule',
      title: '课表',
      x: 0,
      y: 0,
      width: 200,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      scheduleEntries: [
        { id: 'entry', dayOfWeek: 1, startTime: '14:30', endTime: '15:15', title: '下午课' }
      ]
    } satisfies CanvasCard)
    expect(card.schedulePeriods).toHaveLength(11)
    expect(card.scheduleEntries?.[0]).toMatchObject({ startPeriod: 5, endPeriod: 5 })
  })
})
