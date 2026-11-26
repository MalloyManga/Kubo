export type CameraErrorKind = 'cancelled' | 'permission' | 'failed'

export function getCameraErrorKind(error: unknown): CameraErrorKind {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  if (message.includes('cancel')) return 'cancelled'
  if (message.includes('permission') || message.includes('denied')) return 'permission'
  return 'failed'
}
