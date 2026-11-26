export type DigitalTimeMode = 'clock' | 'countdown'

export interface DigitalTimeParts {
  hours: string
  minutes: string
  seconds: string
}

const DIGIT_ASSETS = Array.from({ length: 10 }, (_, digit) => (
  new URL(`../assets/countdown/digit-${digit}.svg`, import.meta.url).href
))

export function getCountdownDigitAsset(digit: number): string {
  return DIGIT_ASSETS[Math.max(0, Math.min(9, Math.trunc(digit)))] ?? DIGIT_ASSETS[0]
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function getClockParts(date: Date): DigitalTimeParts {
  return {
    hours: pad(date.getHours()),
    minutes: pad(date.getMinutes()),
    seconds: pad(date.getSeconds())
  }
}

export function getCountdownParts(totalSeconds: number): DigitalTimeParts {
  const safeSeconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0
  return {
    hours: pad(Math.floor(safeSeconds / 3600)),
    minutes: pad(Math.floor((safeSeconds % 3600) / 60)),
    seconds: pad(safeSeconds % 60)
  }
}

export function getRemainingSeconds(target: number | Date | string, now = Date.now()): number {
  const targetTime = target instanceof Date
    ? target.getTime()
    : typeof target === 'number'
      ? target
      : Date.parse(target)
  if (!Number.isFinite(targetTime)) return 0
  return Math.max(0, Math.ceil((targetTime - now) / 1000))
}

export function formatDigitalTime(parts: DigitalTimeParts, showSeconds = true): string {
  return `${parts.hours}:${parts.minutes}${showSeconds ? `:${parts.seconds}` : ''}`
}
