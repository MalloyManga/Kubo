import { describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'
import { createCanvasCard, createDefaultCanvasSettings, packMobileGridCards, type CanvasCard, type CanvasSettings } from '../core/kubo-canvas'
import { useCanvasGestures } from './use-canvas-gestures'

function createHarness() {
  const cards = ref<CanvasCard[]>([
    createCanvasCard('todo', { id: 'a', x: 0, y: 0, sizePreset: 'sm' }),
    createCanvasCard('todo', { id: 'b', x: 288, y: 0, sizePreset: 'sm' })
  ])
  const props: {
    cards: CanvasCard[]
    settings: ReturnType<typeof createDefaultCanvasSettings>
    layout: 'grid' | 'freeform'
    gridColumns: 4
  } = {
    cards: cards.value,
    settings: createDefaultCanvasSettings(),
    layout: 'grid',
    gridColumns: 4
  }
  const emitted: CanvasCard[][] = []
  const emittedSettings: CanvasSettings[] = []
  const emit = ((event: string, payload: CanvasCard[] | CanvasSettings) => {
    if (event === 'update:cards') {
      const nextCards = payload as CanvasCard[]
      cards.value = nextCards
      props.cards = nextCards
      emitted.push(nextCards)
    }
    if (event === 'update:settings') {
      props.settings = payload as CanvasSettings
      emittedSettings.push(props.settings)
    }
  }) as Parameters<typeof useCanvasGestures>[1]
  const width = ref(358)
  const viewport = ref<HTMLElement | null>({ clientWidth: 800, clientHeight: 600 } as HTMLElement)
  const packed = computed(() => packMobileGridCards(props.cards, width.value, 10, props.gridColumns))
  const gestures = useCanvasGestures(props, emit, packed, width, viewport)
  return { cards, emitted, emittedSettings, gestures, packed, props, viewport }
}

describe('canvas gestures', () => {
  it('reorders grid cards and keeps the dragged card snap target in the packed layout', async () => {
    const { cards, emitted, gestures, packed } = createHarness()
    gestures.startGridCardDrag({ cardId: 'a', event: { clientX: 10, clientY: 10 } as PointerEvent })
    const target = packed.value.slotsById.b
    gestures.handlePointerMove({ clientX: target.x + 80, clientY: target.y + 80 } as PointerEvent)
    await nextTick()
    gestures.handlePointerUp()
    expect(emitted.length).toBeGreaterThan(0)
    expect(cards.value.map((card) => card.id)).toEqual(['b', 'a'])
  })

  it('commits freeform collision reflow only on pointer release', () => {
    const { emitted, gestures, props } = createHarness()
    props.layout = 'freeform'
    gestures.startCardDrag({ cardId: 'a', event: { clientX: 0, clientY: 0 } as PointerEvent })
    gestures.handlePointerMove({ clientX: 300, clientY: 0 } as PointerEvent)
    expect(emitted).toHaveLength(0)
    gestures.handlePointerUp()
    expect(emitted).toHaveLength(1)
    expect(emitted[0].find((card) => card.id === 'b')?.y).not.toBe(0)
  })

  it('only marks canvas dragging after the pointer moves past the threshold', () => {
    const { gestures, props } = createHarness()
    props.layout = 'freeform'
    gestures.handleCanvasPointerDown({ clientX: 400, clientY: 300, target: null } as unknown as PointerEvent)
    expect(gestures.isCanvasDragging.value).toBe(false)

    gestures.handlePointerMove({ clientX: 402, clientY: 300 } as PointerEvent)
    expect(gestures.isCanvasDragging.value).toBe(false)

    gestures.handlePointerMove({ clientX: 405, clientY: 300 } as PointerEvent)
    expect(gestures.isCanvasDragging.value).toBe(true)

    gestures.handlePointerUp()
    expect(gestures.isCanvasDragging.value).toBe(false)
  })

  it('clamps freeform panning, fades an idle boundary, and recovers when dragging inward', () => {
    vi.useFakeTimers()
    const { gestures, props } = createHarness()
    props.layout = 'freeform'
    gestures.handleCanvasPointerDown({ clientX: 400, clientY: 300, target: null } as unknown as PointerEvent)
    gestures.handlePointerMove({ clientX: -1000, clientY: 300 } as PointerEvent)
    expect(props.settings.panX).toBe(-1376)
    expect(gestures.freeformBoundary.value).toEqual({ left: false, right: true, top: false, bottom: false })

    gestures.handlePointerMove({ clientX: -2000, clientY: 300 } as PointerEvent)
    expect(props.settings.panX).toBe(-1376)
    expect(gestures.freeformBoundary.value.right).toBe(true)

    vi.advanceTimersByTime(161)
    expect(gestures.freeformBoundary.value.right).toBe(false)

    gestures.handlePointerMove({ clientX: 400, clientY: 300 } as PointerEvent)
    expect(props.settings.panX).toBe(0)
    expect(gestures.freeformBoundary.value).toEqual({ left: false, right: false, top: false, bottom: false })
    gestures.handlePointerUp()
    vi.useRealTimers()
  })

  it('re-clamps the current freeform camera after the viewport or content bounds change', () => {
    const { gestures, props, viewport } = createHarness()
    props.layout = 'freeform'
    props.settings.panX = -5000
    gestures.clampCurrentPanToBounds()
    expect(props.settings.panX).toBe(-1376)

    viewport.value = { clientWidth: 400, clientHeight: 300 } as HTMLElement
    props.settings.panX = -5000
    gestures.clampCurrentPanToBounds()
    expect(props.settings.panX).toBe(-1776)
  })
})
