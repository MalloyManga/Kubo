export const KUBO_TEST_IDS = {
  canvasViewport: 'kubo-canvas-viewport',
  cardDelete: 'card-edit-delete',
  resizeDock: 'card-preset-size-dock',
  snakeAvatar: 'kubo-snake-avatar',
  widgetPickerOverlay: 'widget-picker-overlay',
  workspaceRegion: 'kubo-workspace-region'
} as const

export function kuboTestIdSelector(id: string): string {
  return `[data-testid="${id}"]`
}
