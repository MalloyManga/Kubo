import type { CardSizePreset, CardSizePresetId } from './kubo-canvas-types'

export const CARD_SIZE_PRESETS: readonly CardSizePreset[] = [
  { id: 'xs', label: '2×1 小卡', width: 240, height: 168, colSpan: 1, mobileCols: 2, mobileRows: 1 },
  { id: 'sm', label: '2×2 方卡', width: 288, height: 264, colSpan: 1, mobileCols: 2, mobileRows: 2 },
  { id: 'strip', label: '4×1 横条', width: 432, height: 168, colSpan: 2, mobileCols: 4, mobileRows: 1 },
  { id: 'md', label: '4×2 宽卡', width: 432, height: 264, colSpan: 2, mobileCols: 4, mobileRows: 2 },
  { id: 'tall', label: '2×3 竖卡', width: 288, height: 408, colSpan: 1, mobileCols: 2, mobileRows: 3 },
  { id: 'lg', label: '4×4 大卡', width: 432, height: 408, colSpan: 2, mobileCols: 4, mobileRows: 4 }
] as const

export function getCardSizePreset(presetId: CardSizePresetId): CardSizePreset {
  return CARD_SIZE_PRESETS.find((preset) => preset.id === presetId) ?? CARD_SIZE_PRESETS[1]
}
