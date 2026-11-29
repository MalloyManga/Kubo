import type { KuboCardActivityState } from './kubo-canvas-types'

export type WaveBorderMode = 'idle' | 'agent' | 'attention'
export type KuboCardBorderState = KuboCardBorderSearchState | 'agent' | 'attention' | 'idle'
type KuboCardBorderSearchState = 'search' | 'active-search'

export interface KuboCardBorderStateInput {
  agentState?: KuboCardActivityState
  isAgentProcessing?: boolean
  isSearchMatch?: boolean
  isActiveSearchMatch?: boolean
}

export const KUBO_WAVE_AMP = 14
export const KUBO_WAVE_SPEED = 1.025
export const KUBO_WAVE_THICK = 20
export const KUBO_WAVE_TRANSITION_MS = 320

export const KUBO_WAVE_COLORS: Record<Exclude<WaveBorderMode, 'idle'>, string> = {
  agent: '#398bff',
  attention: '#398bff'
}

export function resolveKuboCardBorderState({
  agentState = 'idle',
  isAgentProcessing = false,
  isSearchMatch = false,
  isActiveSearchMatch = false
}: KuboCardBorderStateInput): KuboCardBorderState {
  if (isActiveSearchMatch) return 'active-search'
  if (isSearchMatch) return 'search'
  if (agentState === 'attention') return 'attention'
  if (agentState === 'working' || isAgentProcessing) return 'agent'
  return 'idle'
}

const TAU = Math.PI * 2

export function roundedRectPerimeterPoint(
  s: number,
  w: number,
  h: number,
  r: number
): { x: number; y: number; tx: number; ty: number } {
  const safeR = Math.max(4, Math.min(r, w / 2 - 1, h / 2 - 1))
  const parts = [
    { type: 'line' as const, len: Math.max(0, w - 2 * safeR), p: (d: number) => [safeR + d, 0] as const, t: [1, 0] as const },
    { type: 'arc' as const, len: (Math.PI * safeR) / 2, cx: w - safeR, cy: safeR, a0: -Math.PI / 2 },
    { type: 'line' as const, len: Math.max(0, h - 2 * safeR), p: (d: number) => [w, safeR + d] as const, t: [0, 1] as const },
    { type: 'arc' as const, len: (Math.PI * safeR) / 2, cx: w - safeR, cy: h - safeR, a0: 0 },
    { type: 'line' as const, len: Math.max(0, w - 2 * safeR), p: (d: number) => [w - safeR - d, h] as const, t: [-1, 0] as const },
    { type: 'arc' as const, len: (Math.PI * safeR) / 2, cx: safeR, cy: h - safeR, a0: Math.PI / 2 },
    { type: 'line' as const, len: Math.max(0, h - 2 * safeR), p: (d: number) => [0, h - safeR - d] as const, t: [0, -1] as const },
    { type: 'arc' as const, len: (Math.PI * safeR) / 2, cx: safeR, cy: safeR, a0: Math.PI }
  ]

  const perimeter = parts.reduce((sum, p) => sum + p.len, 0)
  let d = ((s % perimeter) + perimeter) % perimeter
  for (const part of parts) {
    if (d <= part.len + 1e-6) {
      if (part.type === 'line') {
        const [x, y] = part.p(Math.min(d, part.len))
        return { x, y, tx: part.t[0], ty: part.t[1] }
      }
      const a = part.a0 + Math.min(d, part.len) / safeR
      return {
        x: part.cx + safeR * Math.cos(a),
        y: part.cy + safeR * Math.sin(a),
        tx: -Math.sin(a),
        ty: Math.cos(a)
      }
    }
    d -= part.len
  }
  return { x: safeR, y: 0, tx: 1, ty: 0 }
}

export function oceanWaveHarmonic(s: number, perimeter: number, t: number): number {
  const phase = (TAU * 7 * s) / perimeter - t
  const slowEnvelope = 0.82 + 0.18 * Math.sin((TAU * 2 * s) / perimeter - t * 0.31 + 0.7)
  return slowEnvelope * (
    0.78 * Math.sin(phase) +
    0.16 * Math.sin(2 * phase - 0.85) +
    0.06 * Math.sin(3 * phase + 1.2)
  )
}

function makeClosedLoop(points: Array<[number, number]>): string {
  return 'M' + points.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' L') + ' Z'
}

export function buildOceanWavePath(
  width: number,
  height: number,
  elapsedSeconds: number,
  cornerRadius = 20,
  waveHeight = 1
): string {
  const w = Math.max(48, width)
  const h = Math.max(48, height)
  const heightScale = Math.max(0, Math.min(1, waveHeight))
  const effScale = Math.max(0.56, Math.min(0.96, w / 520))
  const r = Math.max(10, Math.min(cornerRadius, w / 2 - 2, h / 2 - 2))
  const base = Math.max(8, KUBO_WAVE_THICK * effScale)
  const amplitude = KUBO_WAVE_AMP * effScale
  const perimeter = 2 * (w + h - 4 * r) + 2 * Math.PI * r
  const t = elapsedSeconds * KUBO_WAVE_SPEED
  const count = Math.max(220, Math.min(480, Math.ceil(perimeter * 0.85)))

  const outer: Array<[number, number]> = []
  const inner: Array<[number, number]> = []

  for (let i = 0; i < count; i += 1) {
    const s = (perimeter * i) / count
    const p = roundedRectPerimeterPoint(s, w, h, r)
    const nx = p.ty
    const ny = -p.tx
    const v = oceanWaveHarmonic(s, perimeter, t)
    const offset = amplitude * v * heightScale
    const outerOffset = (base / 2 + offset) * heightScale
    const innerOffset = (-base / 2 + offset * 0.18) * heightScale
    outer.push([p.x + nx * outerOffset, p.y + ny * outerOffset])
    inner.push([p.x + nx * innerOffset, p.y + ny * innerOffset])
  }

  return `${makeClosedLoop(outer)} ${makeClosedLoop(inner)}`
}
