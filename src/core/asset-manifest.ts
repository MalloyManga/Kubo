export interface AssetManifestEntry {
  id: string
  name: string
  type: 'decorative-animation' | 'digital-time'
  sourceFile: string
  fallbackOrStatic: string
  defaultSpan: { cols: 2 | 4; rows: 1 | 2 | 4 }
  loopAutoplay: boolean
  reducedMotion: string
}

export const ASSET_MANIFEST: AssetManifestEntry[] = [
  {
    id: 'rolling-cubes',
    name: 'Rolling Cubes',
    type: 'decorative-animation',
    sourceFile: 'Rolling Cubes.json',
    fallbackOrStatic: 'Lottie JSON; frame 0 is the static reduced-motion fallback. GIF is reference-only.',
    defaultSpan: { cols: 2, rows: 2 },
    loopAutoplay: true,
    reducedMotion: 'Stop on frame 0; do not autoplay or loop.'
  },
  {
    id: 'countdown-digits',
    name: 'Countdown Digits',
    type: 'digital-time',
    sourceFile: 'Countdown.svg',
    fallbackOrStatic: 'Ten extracted SVG digits (0–9) plus a CSS colon; no full countdown animation at runtime.',
    defaultSpan: { cols: 4, rows: 2 },
    loopAutoplay: false,
    reducedMotion: 'Static readable time; no colon blink or rolling transition.'
  }
]
