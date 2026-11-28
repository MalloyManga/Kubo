export function wrapPresetIndex(index: number, count: number): number {
  return ((index % count) + count) % count
}

export function getCompassOffset(index: number, focusedIndex: number, count: number): number {
  const delta = index - focusedIndex
  if (delta > count / 2) return delta - count
  if (delta < -count / 2) return delta + count
  return delta
}

export function snapCompassIndex(focusedIndex: number, steps: number, count: number): number {
  return wrapPresetIndex(Math.round(focusedIndex + steps), count)
}
