import type { CardSizePreset, CardSizePresetId, GitHubWidgetVariant } from './kubo-canvas-types'

export const GITHUB_WIDGET_VARIANTS: Record<GitHubWidgetVariant, { width: number; height: number }> = {
  'contributions-small': { width: 240, height: 240 },
  'contributions-large': { width: 432, height: 432 },
  'pr-count': { width: 240, height: 240 },
  'pr-list-medium': { width: 432, height: 264 },
  'pr-list-large': { width: 432, height: 408 }
}

export function getGitHubWidgetVariant(variant: GitHubWidgetVariant | undefined) {
  return GITHUB_WIDGET_VARIANTS[variant ?? 'contributions-small']
}

export const CARD_SIZE_PRESETS: readonly CardSizePreset[] = [
  { id: 'xs', labelKey: 'preset.xs', width: 240, height: 168, colSpan: 1, mobileCols: 2, mobileRows: 1 },
  { id: 'sm', labelKey: 'preset.sm', width: 288, height: 264, colSpan: 1, mobileCols: 2, mobileRows: 2 },
  { id: 'strip', labelKey: 'preset.strip', width: 432, height: 168, colSpan: 2, mobileCols: 4, mobileRows: 1 },
  { id: 'md', labelKey: 'preset.md', width: 432, height: 264, colSpan: 2, mobileCols: 4, mobileRows: 2 },
  { id: 'tall', labelKey: 'preset.tall', width: 288, height: 408, colSpan: 1, mobileCols: 2, mobileRows: 3 },
  { id: 'lg', labelKey: 'preset.lg', width: 432, height: 408, colSpan: 2, mobileCols: 4, mobileRows: 4 }
] as const

export function getCardSizePreset(presetId: CardSizePresetId): CardSizePreset {
  return CARD_SIZE_PRESETS.find((preset) => preset.id === presetId) ?? CARD_SIZE_PRESETS[1]
}
