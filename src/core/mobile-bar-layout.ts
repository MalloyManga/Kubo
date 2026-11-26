export const MOBILE_BAR_BUTTON_SIZE = 44
export const MOBILE_BAR_GAP = 8

export function getMobileSearchCapsuleWidth(containerWidth: number): number {
  return Math.max(MOBILE_BAR_BUTTON_SIZE, containerWidth - MOBILE_BAR_BUTTON_SIZE - MOBILE_BAR_GAP)
}

export function getMobileSearchCapsuleClipPath(input: {
  swapActions: boolean
  open: boolean
  buttonSize?: number
}): string {
  const buttonSize = input.buttonSize ?? MOBILE_BAR_BUTTON_SIZE
  if (input.open) return 'inset(0 0 0 0 round 22px)'
  return input.swapActions
    ? `inset(0 0 0 calc(100% - ${buttonSize}px) round 22px)`
    : `inset(0 calc(100% - ${buttonSize}px) 0 0 round 22px)`
}
