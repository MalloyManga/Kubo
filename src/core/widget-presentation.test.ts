import { describe, expect, it } from 'vitest'
import {
  countWords,
  getChecklistCapacity,
  getCompleteExcerpt,
  getTimetablePresentation
} from './widget-presentation'
import type { ScheduleEntry } from './kubo-canvas'

const entries: ScheduleEntry[] = [
  { id: 'a', dayOfWeek: 1, startTime: '09:00', endTime: '10:00', title: 'Math' },
  { id: 'b', dayOfWeek: 1, startTime: '11:00', endTime: '12:00', title: 'Physics' },
  { id: 'c', dayOfWeek: 2, startTime: '09:00', endTime: '10:00', title: 'Chemistry' }
]

describe('self-contained Widget presentation', () => {
  it('chooses one complete current or next class for small timetable sizes', () => {
    const presentation = getTimetablePresentation(entries, 'xs', new Date(2026, 10, 23, 10, 30))
    expect(presentation.mode).toBe('current')
    expect(presentation.entries.map((entry) => entry.id)).toEqual(['b'])
  })

  it('shows a complete day set for medium timetable sizes', () => {
    const presentation = getTimetablePresentation(entries, 'sm', new Date('2026-11-23T08:00:00.000Z'))
    expect(presentation.mode).toBe('day')
    expect(presentation.entries.map((entry) => entry.id)).toEqual(['a', 'b'])
  })

  it('falls back to a complete weekly aggregate instead of a partial list', () => {
    const many = Array.from({ length: 10 }, (_, index) => ({ ...entries[0], id: `entry-${index}` }))
    const presentation = getTimetablePresentation(many, 'lg', new Date('2026-11-23T08:00:00.000Z'))
    expect(presentation.mode).toBe('week')
    expect(presentation.entries).toEqual([])
    expect(presentation.weekly.reduce((sum, day) => sum + day.count, 0)).toBe(10)
  })

  it('only returns complete text that fits without ellipsis', () => {
    expect(getCompleteExcerpt('Short complete note.', 40)).toBe('Short complete note.')
    expect(getCompleteExcerpt('First complete sentence. Second sentence.', 25)).toBe('First complete sentence.')
    expect(getCompleteExcerpt('A very long sentence without punctuation that cannot fit', 10)).toBe('')
  })

  it('uses explicit checklist capacities and word counts', () => {
    expect(getChecklistCapacity('xs')).toBe(1)
    expect(getChecklistCapacity('md')).toBe(2)
    expect(getChecklistCapacity('lg')).toBe(5)
    expect(countWords('one two three')).toBe(3)
  })
})
