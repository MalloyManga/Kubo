import rawExpressionsData from '../assets/kubo-expressions.json'

export type KuboMood =
  | 'unimpressed'
  | 'suspicious'
  | 'angry'
  | 'skeptical'
  | 'surprised'
  | 'confused'
  | 'sad'
  | 'scheming'

export type KuboOrbState = 'idle' | 'hover' | 'thinking' | 'toolCalling' | 'answered' | 'alert' | 'offline'

export interface LottieKeyframeLike {
  t: number
  s?: unknown
  i?: unknown
  o?: unknown
  h?: number
  to?: number[]
  ti?: number[]
  [key: string]: unknown
}

export interface LottieAnimatedPropLike {
  a?: number
  k?: unknown
  [key: string]: unknown
}

export interface LottieShapeItemLike {
  ty?: string
  nm?: string
  p?: LottieAnimatedPropLike
  s?: LottieAnimatedPropLike
  it?: LottieShapeItemLike[]
  [key: string]: unknown
}

export interface LottieMaskLike {
  nm?: string
  pt?: LottieAnimatedPropLike
  [key: string]: unknown
}

export interface LottieLayerLike {
  nm?: string
  ind?: number
  refId?: string
  ks?: Record<string, LottieAnimatedPropLike | undefined>
  masksProperties?: LottieMaskLike[]
  shapes?: LottieShapeItemLike[]
  [key: string]: unknown
}

export interface LottieAssetLike {
  id?: string
  nm?: string
  layers?: LottieLayerLike[]
  [key: string]: unknown
}

export interface LottieAnimationLike {
  layers?: LottieLayerLike[]
  assets?: LottieAssetLike[]
  [key: string]: unknown
}

export const KUBO_EXPRESSION_BLOCK_LENGTH = 96

export const KUBO_EXPRESSION_SEGMENTS: Record<KuboMood, [number, number]> = {
  unimpressed: [0, 95],
  suspicious: [96, 191],
  angry: [192, 287],
  skeptical: [288, 383],
  surprised: [384, 479],
  confused: [480, 575],
  sad: [576, 671],
  scheming: [672, 767]
}

const HIDDEN_ROOT_LAYER_NAMES = new Set(['White Solid 2', 'Pre-comp 1'])
const BLOCK_COUNT = 8

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function makeDefaultEase(): { i: { x: number[]; y: number[] }; o: { x: number[]; y: number[] } } {
  return {
    i: { x: [0.42], y: [1] },
    o: { x: [0.58], y: [0] }
  }
}

function makeMaskDefaultEase(): { i: { x: number; y: number }; o: { x: number; y: number } } {
  return {
    i: { x: 0.42, y: 1 },
    o: { x: 0.58, y: 0 }
  }
}

function patchBounceProperty(
  prop: LottieAnimatedPropLike | undefined,
  neutralValue: number[],
  clearSpatialTangents = false
) {
  if (!prop || prop.a !== 1 || !Array.isArray(prop.k)) return
  const kfs = prop.k as LottieKeyframeLike[]
  for (const kf of kfs) {
    if (typeof kf?.t !== 'number') continue
    const blockIdx = Math.min(BLOCK_COUNT - 1, Math.max(0, Math.floor(kf.t / KUBO_EXPRESSION_BLOCK_LENGTH)))
    const localT = kf.t - blockIdx * KUBO_EXPRESSION_BLOCK_LENGTH
    if (localT <= 14.5 || localT >= 86.5) {
      kf.s = cloneValue(neutralValue)
      if (clearSpatialTangents) {
        if (Array.isArray(kf.to)) kf.to = neutralValue.map(() => 0)
        if (Array.isArray(kf.ti)) kf.ti = neutralValue.map(() => 0)
      }
    }
  }
}

function patchEyePropertyForSeamlessLoops(
  prop: LottieAnimatedPropLike | undefined,
  isMaskShape = false
) {
  if (!prop || prop.a !== 1 || !Array.isArray(prop.k)) return
  const source = prop.k as LottieKeyframeLike[]
  const rebuilt: LottieKeyframeLike[] = []

  for (let blockIdx = 0; blockIdx < BLOCK_COUNT; blockIdx++) {
    const start = blockIdx * KUBO_EXPRESSION_BLOCK_LENGTH
    const end = start + 95
    const blockFrames = source.filter((kf) => typeof kf?.t === 'number' && kf.t >= start - 0.25 && kf.t < start + KUBO_EXPRESSION_BLOCK_LENGTH - 0.25)
    if (blockFrames.length === 0) continue

    const settled =
      blockFrames.find((kf) => kf.t >= start + 10 && kf.t <= start + 18) ??
      blockFrames.find((kf) => kf.t >= start + 6 && kf.t <= start + 22) ??
      blockFrames[0]
    if (!settled || settled.s === undefined) continue

    const ease = isMaskShape ? makeMaskDefaultEase() : makeDefaultEase()
    const startFrame: LottieKeyframeLike = {
      ...cloneValue(settled),
      t: start,
      i: cloneValue(ease.i),
      o: cloneValue(ease.o)
    }
    if (!isMaskShape && Array.isArray(startFrame.to)) {
      startFrame.to = startFrame.to.map(() => 0)
      startFrame.ti = Array.isArray(startFrame.ti) ? startFrame.ti.map(() => 0) : startFrame.ti
    }

    const innerFrames = blockFrames
      .filter((kf) => kf.t >= start + 13.5 && kf.t <= start + 88.5)
      .map((kf) => cloneValue(kf))

    const endFrame: LottieKeyframeLike = {
      ...cloneValue(settled),
      t: end,
      i: cloneValue(ease.i),
      o: cloneValue(ease.o)
    }
    if (!isMaskShape && Array.isArray(endFrame.to)) {
      endFrame.to = endFrame.to.map(() => 0)
      endFrame.ti = Array.isArray(endFrame.ti) ? endFrame.ti.map(() => 0) : endFrame.ti
    }

    rebuilt.push(startFrame, ...innerFrames, endFrame)
  }

  if (rebuilt.length > 0) {
    rebuilt.sort((a, b) => a.t - b.t)
    prop.k = rebuilt
  }
}

function patchShapeTreeForSeamlessLoops(items: LottieShapeItemLike[] | undefined) {
  if (!Array.isArray(items)) return
  for (const item of items) {
    if (item.p) patchEyePropertyForSeamlessLoops(item.p, false)
    if (item.s) patchEyePropertyForSeamlessLoops(item.s, false)
    if (Array.isArray(item.it)) {
      patchShapeTreeForSeamlessLoops(item.it)
    }
  }
}

/**
 * Clones Expressions.json in memory, strips the outer background solid and text banner,
 * and directly normalizes entry/exit transition keyframes in Pre-comp 2 (`Face Bounce`,
 * `Eye R`, `Eye L`) so each 96-frame expression block starts and ends on its exact resting
 * pose for seamless continuous eye/pupil loops without boundary twitching.
 */
export function prepareOrbLottieData<T extends LottieAnimationLike>(raw: T): T {
  const cloned = cloneValue(raw)
  if (Array.isArray(cloned.layers)) {
    cloned.layers = cloned.layers.filter((layer) => !HIDDEN_ROOT_LAYER_NAMES.has(String(layer.nm ?? '')))
  }
  if (Array.isArray(cloned.assets)) {
    cloned.assets = cloned.assets.filter((asset) => String(asset.id ?? '') !== '1' && String(asset.nm ?? '') !== 'Pre-comp 1')
    const faceComp = cloned.assets.find((asset) => asset.nm === 'Pre-comp 2' || String(asset.id ?? '') === '2')
    if (faceComp && Array.isArray(faceComp.layers)) {
      for (const layer of faceComp.layers) {
        if (layer.nm === 'Face Bounce' && layer.ks) {
          patchBounceProperty(layer.ks.p, [0, 0, 0], true)
          patchBounceProperty(layer.ks.s, [100, 100, 100], false)
          patchBounceProperty(layer.ks.r, [0], false)
        } else if (layer.nm === 'Eye R' || layer.nm === 'Eye L') {
          if (Array.isArray(layer.masksProperties)) {
            for (const mask of layer.masksProperties) {
              patchEyePropertyForSeamlessLoops(mask.pt, true)
            }
          }
          patchShapeTreeForSeamlessLoops(layer.shapes)
        }
      }
    }
  }
  return cloned
}

let cachedPreparedExpressions: LottieAnimationLike | null = null

export function getBundledOrbLottieData(): LottieAnimationLike {
  if (!cachedPreparedExpressions) {
    cachedPreparedExpressions = prepareOrbLottieData(rawExpressionsData as unknown as LottieAnimationLike)
  }
  return cloneValue(cachedPreparedExpressions)
}

export function mapOrbStateToMood(state: KuboOrbState): KuboMood {
  switch (state) {
    case 'thinking':
      return 'skeptical'
    case 'toolCalling':
      return 'scheming'
    case 'answered':
      return 'confused'
    case 'alert':
      return 'surprised'
    case 'hover':
      return 'suspicious'
    case 'offline':
      return 'sad'
    case 'idle':
    default:
      return 'unimpressed'
  }
}

export function resolveKuboOrbState(flags: {
  offline: boolean
  toolCalling: boolean
  thinking: boolean
  answered: boolean
  alert: boolean
  hover: boolean
}): KuboOrbState {
  if (flags.offline) return 'offline'
  if (flags.toolCalling) return 'toolCalling'
  if (flags.thinking) return 'thinking'
  if (flags.answered) return 'answered'
  if (flags.alert) return 'alert'
  if (flags.hover) return 'hover'
  return 'idle'
}

export function getSegmentForState(state: KuboOrbState): [number, number] {
  return KUBO_EXPRESSION_SEGMENTS[mapOrbStateToMood(state)]
}

export function getSettledFrameForState(state: KuboOrbState): number {
  const [start, end] = getSegmentForState(state)
  return state === 'idle' ? start : Math.floor((start + end) * 0.45)
}
