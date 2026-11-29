import { describe, expect, it } from 'vitest'
import { GITHUB_WIDGET_VARIANTS } from './kubo-card-presets'
import {
  applyCardSizePreset,
  arrangeCardsIntoCleanCanvas,
  buildCanvasContextSummary,
  CARD_SIZE_PRESETS,
  clampCanvasPanToBounds,
  clampCardDimensions,
  clampZoom,
  createCanvasCard,
  createDefaultCanvasSettings,
  createDefaultWorkspace,
  filterCanvasCards,
  findCardPositionInViewport,
  findFreeCardPosition,
  findGridDropTarget,
  findNearestCardSizePreset,
  FREEFORM_HORIZONTAL_PADDING,
  FREEFORM_VERTICAL_PADDING,
  getFreeformPanBounds,
  getMatchingCardIds,
  getScheduleWidgetView,
  interpretLocalCanvasCommand,
  loadKuboWorkspace,
  moveCardToIndex,
  normalizeFreeformCards,
  packMobileGridCards,
  reflowFreeformCardsAfterMove,
  reflowFreeformCardsAfterResizePreview,
  reorderCards,
  resolveCardSizePresetId,
  resolveCurrentAndNextCourse,
  resolveEffectiveLayout,
  resolveIsDarkTheme,
  saveKuboWorkspace,
  snapCardPosition
} from './kubo-canvas'
import {
  getBundledOrbLottieData,
  getSegmentForState,
  getSettledFrameForState,
  KUBO_EXPRESSION_BLOCK_LENGTH,
  mapOrbStateToMood,
  prepareOrbLottieData
} from './kubo-lottie'
import { buildOceanWavePath, resolveKuboCardBorderState } from './kubo-wave'
import {
  createDefaultIdentity,
  DEFAULT_AGENT_EMOJI,
  DEFAULT_AGENT_NAME,
  DEFAULT_IDENTITY_MD,
  deriveUsernameFromEmail,
  formatIdentityDate,
  generateDefaultUsername,
  getAvatarInitials,
  KUBO_APP_VERSION,
  loadKuboIdentity,
  nextSequentialUsername,
  saveKuboIdentity
} from './kubo-username'

describe('kubo-username', () => {
  it('generates Kuber123 by default and increments sequentially in storage', () => {
    const map = new Map<string, string>()
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => { map.set(key, value) }
    }

    expect(generateDefaultUsername()).toBe('Kuber123')
    expect(nextSequentialUsername(storage)).toBe('Kuber123')
    expect(nextSequentialUsername(storage)).toBe('Kuber124')
    expect(getAvatarInitials('Kuber124')).toBe('K4')
    expect(deriveUsernameFromEmail('malloy@example.com')).toMatch(/^Kuber\d{3}$/)

    const identity = createDefaultIdentity()
    expect(identity.userId).toMatch(/^usr_/)
    expect(identity.spaceId).toMatch(/^spc_/)
    expect(identity.agentName).toBe(DEFAULT_AGENT_NAME)
    expect(identity.agentEmoji).toBe(DEFAULT_AGENT_EMOJI)
    expect(identity.identityMd).toBe(DEFAULT_IDENTITY_MD)
    expect(formatIdentityDate('2026-10-23T08:00:00.000Z')).toBe('10.23.26')
    saveKuboIdentity({ ...identity, agentName: 'KuboBuddy', agentEmoji: '✨' }, storage)
    expect(loadKuboIdentity(storage).agentName).toBe('KuboBuddy')
    expect(loadKuboIdentity(storage).agentEmoji).toBe('✨')
    expect(KUBO_APP_VERSION).toBe('0.2.0')
  })
})

describe('kubo-lottie', () => {
  it('filters out background solid and bottom English text labels without mutating input', () => {
    const raw = {
      layers: [
        { nm: 'Pre-comp 1', refId: '1', ind: 1 },
        { nm: 'Shape Layer 1', ind: 2 },
        { nm: 'Pre-comp 2', refId: '2', ind: 3 },
        { nm: 'White Solid 2', ind: 4 }
      ],
      assets: [
        { id: '1', nm: 'Pre-comp 1' },
        { id: '2', nm: 'Pre-comp 2' }
      ]
    }

    const cleaned = prepareOrbLottieData(raw)
    expect(raw.layers).toHaveLength(4)
    expect(cleaned.layers?.map((l) => l.nm)).toEqual(['Shape Layer 1', 'Pre-comp 2'])
    expect(cleaned.assets?.map((a) => a.id)).toEqual(['2'])
    expect(mapOrbStateToMood('thinking')).toBe('skeptical')
    expect(getSegmentForState('alert')).toEqual([384, 479])
    expect(getSettledFrameForState('idle')).toBe(0)
  })

  it('directly bundles Expressions.json and aligns all 8 Pre-comp 2 blocks for seamless looping', () => {
    const bundled = getBundledOrbLottieData()
    expect(bundled.layers?.map((l) => l.nm)).toEqual(['Shape Layer 1', 'Pre-comp 2'])

    const precomp2 = bundled.assets?.find((a) => a.nm === 'Pre-comp 2' || a.id === '2')
    expect(precomp2).toBeDefined()

    const bounceLayer = precomp2?.layers?.find((l) => l.nm === 'Face Bounce')
    const bouncePos = bounceLayer?.ks?.p?.k as Array<{ t: number; s?: number[] }>
    expect(Array.isArray(bouncePos)).toBe(true)
    expect(bouncePos[0]?.s).toEqual([0, 0, 0])

    for (const eyeName of ['Eye R', 'Eye L']) {
      const eyeLayer = precomp2?.layers?.find((l) => l.nm === eyeName)
      expect(eyeLayer).toBeDefined()
      const maskKfs = eyeLayer?.masksProperties?.[0]?.pt?.k as Array<{ t: number; s?: unknown }>
      expect(Array.isArray(maskKfs)).toBe(true)
      for (let b = 0; b < 8; b++) {
        const start = b * KUBO_EXPRESSION_BLOCK_LENGTH
        const end = start + 95
        const startKf = maskKfs.find((kf) => kf.t === start)
        const endKf = maskKfs.find((kf) => kf.t === end)
        expect(startKf).toBeDefined()
        expect(endKf).toBeDefined()
        expect(startKf?.s).toEqual(endKf?.s)
      }
    }
  })
})

describe('kubo-wave', () => {
  it('keeps search borders static and reserves waves for Agent processing', () => {
    expect(resolveKuboCardBorderState({})).toBe('idle')
    expect(resolveKuboCardBorderState({ isSearchMatch: true })).toBe('search')
    expect(resolveKuboCardBorderState({ isActiveSearchMatch: true })).toBe('active-search')
    expect(resolveKuboCardBorderState({ isAgentProcessing: true })).toBe('agent')
    expect(resolveKuboCardBorderState({ agentState: 'working' })).toBe('agent')
    expect(resolveKuboCardBorderState({ agentState: 'attention' })).toBe('attention')
    expect(resolveKuboCardBorderState({
      agentState: 'attention',
      isSearchMatch: true
    })).toBe('search')
    expect(resolveKuboCardBorderState({
      isAgentProcessing: true,
      isSearchMatch: true
    })).toBe('search')
    expect(resolveKuboCardBorderState({
      isAgentProcessing: true,
      isSearchMatch: true,
      isActiveSearchMatch: true
    })).toBe('active-search')
  })

  it('collapses the wave geometry at zero height and restores its amplitude at full height', () => {
    const collapsed = buildOceanWavePath(288, 264, 1.25, 20, 0)
    const halfway = buildOceanWavePath(288, 264, 1.25, 20, 0.5)
    const full = buildOceanWavePath(288, 264, 1.25, 20, 1)
    const splitLoops = (path: string) => {
      const secondLoop = path.indexOf(' M', 1)
      return [path.slice(0, secondLoop), path.slice(secondLoop + 1)]
    }

    const [collapsedOuter, collapsedInner] = splitLoops(collapsed)
    expect(collapsedOuter).toBe(collapsedInner)
    expect(halfway).not.toBe(collapsed)
    expect(full).not.toBe(halfway)
    expect(buildOceanWavePath(288, 264, 1.25, 20, -1)).toBe(collapsed)
    expect(buildOceanWavePath(288, 264, 1.25, 20, 2)).toBe(full)
  })
})

describe('kubo-canvas', () => {
  it('resolves layout mode cleanly by viewport width, exposes defaults, and resolves theme mode', () => {
    const defaults = createDefaultCanvasSettings()
    expect(defaults.desktopChatMode).toBe('floating')
    expect(defaults.swapMobileActions).toBe(false)
    expect(defaults.showWindowsSearch).toBe(true)
    expect(defaults.themeMode).toBe('light')
    expect(createDefaultWorkspace().kuborWorkspace).toBeNull()
    expect(createCanvasCard('image').title).toBe('图片')
    expect(resolveIsDarkTheme('light', true)).toBe(false)
    expect(resolveIsDarkTheme('dark', false)).toBe(true)
    expect(resolveIsDarkTheme('system', true)).toBe(true)
    expect(resolveIsDarkTheme('system', false)).toBe(false)
    expect(resolveEffectiveLayout('auto', 1440)).toBe('freeform')
    expect(resolveEffectiveLayout('auto', 768)).toBe('grid')
    expect(resolveEffectiveLayout('auto', 390)).toBe('grid')
    expect(resolveEffectiveLayout('grid', 1440)).toBe('grid')
    expect(resolveEffectiveLayout('freeform', 390)).toBe('freeform')
  })

  it('keeps Windows search enabled for new and legacy workspaces unless explicitly disabled', () => {
    const stored = new Map<string, string>()
    const storage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => { stored.set(key, value) }
    }

    stored.set('kubo.workspace.v1', JSON.stringify({ cards: [], settings: { swapMobileActions: true } }))
    expect(loadKuboWorkspace(storage).settings.showWindowsSearch).toBe(true)

    stored.set('kubo.workspace.v1', JSON.stringify({ cards: [], settings: { showWindowsSearch: false } }))
    expect(loadKuboWorkspace(storage).settings.showWindowsSearch).toBe(false)
  })

  it('loads legacy workspaces without a Kubor workspace and round-trips an explicit region', () => {
    const stored = new Map<string, string>()
    const storage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => { stored.set(key, value) }
    }

    stored.set('kubo.workspace.v1', JSON.stringify({ cards: [], settings: {} }))
    expect(loadKuboWorkspace(storage).kuborWorkspace).toBeNull()

    const region = { x: 96, y: 120, width: 696, height: 672 }
    saveKuboWorkspace({ cards: [], settings: createDefaultCanvasSettings(), kuborWorkspace: region }, storage)
    expect(loadKuboWorkspace(storage).kuborWorkspace).toEqual(region)
  })

  it('loads only canonical card types', () => {
    const stored = new Map<string, string>()
    const storage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => { stored.set(key, value) }
    }
    const timestamp = '2026-11-28T00:00:00.000Z'
    const base = { x: 0, y: 0, width: 288, height: 264, sizePreset: 'sm', createdAt: timestamp, updatedAt: timestamp }
    stored.set('kubo.workspace.v1', JSON.stringify({
      cards: [
        { ...base, id: 'unknown-card', type: 'unknown-card', title: '未知类型' },
        { ...base, id: 'current-todo', type: 'todo', title: '待办', todoItems: [] },
        { ...base, id: 'current-note', type: 'note', title: '笔记', noteText: '正文' },
        { ...base, id: 'current-image', type: 'image', title: '卡片标题', imageDataUrl: '' }
      ],
      settings: {}
    }))

    const loaded = loadKuboWorkspace(storage)
    expect(loaded.cards.map((card) => card.id)).toEqual(['current-todo', 'current-note', 'current-image'])
    expect(loaded.cards.find((card) => card.id === 'current-image')?.title).toBe('图片')
  })

  it('snaps coordinates, clamps zoom and card resize bounds, and applies fixed presets', () => {
    expect(snapCardPosition(103, 138, true)).toEqual({ x: 96, y: 144 })
    expect(snapCardPosition(103, 138, false)).toEqual({ x: 103, y: 138 })
    expect(clampZoom(2.5)).toBe(1.6)
    expect(clampZoom(0.2)).toBe(0.6)
    expect(clampCardDimensions(120, 90)).toEqual({ width: 240, height: 156 })
    expect(clampCardDimensions(900, 800)).toEqual({ width: 640, height: 620 })

    expect(CARD_SIZE_PRESETS).toHaveLength(6)
    expect(CARD_SIZE_PRESETS.find((p) => p.id === 'sm')).toMatchObject({ mobileCols: 2, mobileRows: 2 })
    expect(CARD_SIZE_PRESETS.find((p) => p.id === 'strip')).toMatchObject({ mobileCols: 4, mobileRows: 1 })
    expect(CARD_SIZE_PRESETS.find((p) => p.id === 'lg')).toMatchObject({ mobileCols: 4, mobileRows: 4 })
    expect(findNearestCardSizePreset(440, 270).id).toBe('md')
    expect(findNearestCardSizePreset(250, 165).id).toBe('xs')
    const todo = createCanvasCard('todo', { mobileColStart: 2 })
    const resized = applyCardSizePreset(todo, 'lg')
    expect(resized.width).toBe(432)
    expect(resized.height).toBe(408)
    expect(resized.colSpan).toBe(2)
    expect(resized.mobileColStart).toBeUndefined()
    expect(resolveCardSizePresetId(resized)).toBe('lg')
  })

  // 2026-11-29: GitHub uses five dedicated variants instead of the six legacy presets.
  it('creates GitHub cards with dedicated variant dimensions and empty live data', () => {
    expect(Object.keys(GITHUB_WIDGET_VARIANTS)).toHaveLength(5)
    for (const [variant, size] of Object.entries(GITHUB_WIDGET_VARIANTS)) {
      const card = createCanvasCard('github', { githubVariant: variant as keyof typeof GITHUB_WIDGET_VARIANTS })
      expect(card).toMatchObject({
        type: 'github',
        title: 'GitHub',
        githubVariant: variant,
        githubUsername: 'MalloyManga',
        githubConnected: false,
        width: size.width,
        height: size.height,
        githubContributionDays: [],
        githubPullRequests: []
      })
    }
  })

  // 2026-11-29: New cards prefer the visible center and never leave the viewport while space remains.
  it('finds a collision-free card position inside the visible viewport', () => {
    const viewport = { left: 0, top: 0, right: 800, bottom: 600 }
    const centered = findCardPositionInViewport([], 240, 168, viewport)
    expect(centered).toEqual({ x: 288, y: 216 })

    const blocker = createCanvasCard('note', { x: 264, y: 192, sizePreset: 'xs' })
    const avoided = findCardPositionInViewport([blocker], 240, 168, viewport)
    expect(avoided).not.toEqual(centered)
    expect(avoided?.x).toBeGreaterThanOrEqual(0)
    expect(avoided?.y).toBeGreaterThanOrEqual(0)
    expect((avoided?.x ?? 0) + 240).toBeLessThanOrEqual(800)
    expect((avoided?.y ?? 0) + 168).toBeLessThanOrEqual(600)
  })

  // 2026-11-29: Only a fully occupied visible viewport permits an outside fallback.
  it('returns null when every visible candidate position is occupied', () => {
    const cards = []
    for (const y of [0, 192, 384]) {
      for (const x of [0, 264, 528]) {
        cards.push(createCanvasCard('note', { x, y, sizePreset: 'xs' }))
      }
    }
    expect(findCardPositionInViewport(cards, 240, 168, { left: 0, top: 0, right: 800, bottom: 600 })).toBeNull()
  })

  it('slices schedule entries adaptively per widget preset size', () => {
    const wed = new Date(2026, 10, 25, 10, 15, 0)
    const card = createCanvasCard('schedule', {
      scheduleEntries: [
        { id: 'c1', dayOfWeek: 3, startTime: '10:00', endTime: '11:30', title: '人机交互设计', location: 'B201' },
        { id: 'c2', dayOfWeek: 3, startTime: '14:00', endTime: '15:30', title: '认知心理学', location: 'A102' },
        { id: 'c3', dayOfWeek: 4, startTime: '09:00', endTime: '10:30', title: '学术英语', location: 'C301' },
        { id: 'c4', dayOfWeek: 5, startTime: '13:30', endTime: '15:00', title: '视觉传达', location: 'D105' },
        { id: 'c5', dayOfWeek: 1, startTime: '08:30', endTime: '10:00', title: '日语精读', location: 'E201' }
      ]
    }, wed)

    const entries = card.scheduleEntries ?? []
    const xs = getScheduleWidgetView(entries, 'xs', wed)
    expect(xs.visibleEntries).toHaveLength(1)
    expect(xs.visibleEntries[0]?.title).toBe('人机交互设计')
    expect(xs.overflowCount).toBe(4)

    const strip = getScheduleWidgetView(entries, 'strip', wed)
    expect(strip.visibleEntries).toHaveLength(2)
    expect(strip.visibleEntries.map((e) => e.title)).toEqual(['人机交互设计', '认知心理学'])

    const tall = getScheduleWidgetView(entries, 'tall', wed)
    expect(tall.visibleEntries).toHaveLength(5)
    expect(tall.overflowCount).toBe(0)
  })

  it('shows more courses in tall and large schedule cards', () => {
    const now = new Date(2026, 10, 25, 10, 15, 0)
    const entries = Array.from({ length: 14 }, (_, index) => ({
      id: `course-${index}`,
      dayOfWeek: (index % 7) + 1,
      startTime: `${String(8 + Math.floor(index / 7)).padStart(2, '0')}:00`,
      endTime: `${String(9 + Math.floor(index / 7)).padStart(2, '0')}:00`,
      title: `课程 ${index + 1}`
    }))
    expect(getScheduleWidgetView(entries, 'tall', now).visibleEntries).toHaveLength(7)
    expect(getScheduleWidgetView(entries, 'lg', now).visibleEntries).toHaveLength(12)
  })

  it('filters canvas cards, matches IDs non-destructively, and reorders cards cleanly', () => {
    const schedule = createCanvasCard('schedule')
    const todo = createCanvasCard('todo', { title: '准备 JLPT N2 阅读' })
    const note = createCanvasCard('note', { title: '课堂速记', noteText: '认知负荷理论' })

    expect(filterCanvasCards([schedule, todo, note], '')).toHaveLength(3)
    expect(filterCanvasCards([schedule, todo, note], 'jlpt')).toEqual([todo])
    expect(filterCanvasCards([schedule, todo, note], '认知负荷')).toEqual([note])
    expect(filterCanvasCards([schedule, todo, note], '人机交互')).toEqual([schedule])
    expect(getMatchingCardIds([schedule, todo, note], '')).toEqual([])
    expect(getMatchingCardIds([schedule, todo, note], '课堂')).toEqual([todo.id, note.id])

    const reordered = reorderCards([schedule, todo, note], schedule.id, note.id)
    expect(reordered.map((c) => c.id)).toEqual([todo.id, note.id, schedule.id])
  })

  it('resolves active and upcoming class from schedule entries', () => {
    const wednesday = new Date(2026, 10, 25, 10, 15, 0)
    const schedule = createCanvasCard('schedule', {
      scheduleEntries: [
        { id: 'c1', dayOfWeek: 3, startTime: '10:00', endTime: '11:30', title: '人机交互设计', location: 'B201' },
        { id: 'c2', dayOfWeek: 3, startTime: '14:00', endTime: '15:30', title: '认知心理学', location: 'A102' }
      ]
    }, wednesday)

    const resolution = resolveCurrentAndNextCourse([schedule], wednesday)
    expect(resolution.status).toBe('in-class')
    expect(resolution.current?.title).toBe('人机交互设计')
    expect(resolution.next?.title).toBe('认知心理学')
  })

  it('packs tablet landscape cards into twelve columns without overlap', () => {
    const cards = [
      createCanvasCard('note', { sizePreset: 'sm' }),
      createCanvasCard('todo', { sizePreset: 'sm' }),
      createCanvasCard('schedule', { sizePreset: 'md' }),
      createCanvasCard('note', { sizePreset: 'xs' })
    ]

    const packed = packMobileGridCards(cards, 1200, 10, 12)
    expect(packed.unitSize).toBeGreaterThan(50)
    for (const card of cards) {
      const slot = packed.slotsById[card.id]
      expect(slot.colStart + slot.cols).toBeLessThanOrEqual(12)
    }

    const slots = Object.values(packed.slotsById)
    for (let aIndex = 0; aIndex < slots.length; aIndex += 1) {
      for (let bIndex = aIndex + 1; bIndex < slots.length; bIndex += 1) {
        const a = slots[aIndex]
        const b = slots[bIndex]
        const overlapX = a.x < b.x + b.width && a.x + a.width > b.x
        const overlapY = a.y < b.y + b.height && a.y + a.height > b.y
        expect(overlapX && overlapY).toBe(false)
      }
    }
  })

  it('selects a grid drop target before the dragged card fully covers it', () => {
    const target = {
      cardId: 'target',
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      colStart: 0,
      rowStart: 0,
      cols: 2 as const,
      rows: 1 as const
    }
    const far = { ...target, cardId: 'far', x: 600 }

    expect(findGridDropTarget({ x: 0, y: 70, width: 200, height: 100 }, [far, target])?.cardId).toBe('target')
    expect(findGridDropTarget({ x: 0, y: 180, width: 200, height: 100 }, [far, target])).toBeNull()
  })

  it('finds free positions and normalizes overlapping freeform cards', () => {
    const first = createCanvasCard('note', { x: 0, y: 0, width: 240, height: 168 })
    const second = createCanvasCard('todo', { x: 0, y: 0, width: 240, height: 168 })
    const position = findFreeCardPosition([first], 240, 168, 0, 0)
    expect(position).not.toEqual({ x: 0, y: 0 })

    const normalized = normalizeFreeformCards([first, second])
    expect(normalized[1].x !== 0 || normalized[1].y !== 0).toBe(true)
  })

  it('derives finite freeform camera bounds from card content and large padding', () => {
    const cards = [createCanvasCard('note', { x: 0, y: 0, width: 240, height: 168 })]
    expect(getFreeformPanBounds(cards, 800, 600)).toEqual({
      minPanX: 800 - 240 - FREEFORM_HORIZONTAL_PADDING,
      maxPanX: FREEFORM_HORIZONTAL_PADDING,
      minPanY: 600 - 168 - FREEFORM_VERTICAL_PADDING,
      maxPanY: FREEFORM_VERTICAL_PADDING
    })
  })

  it('clamps all four freeform directions and only marks attempted boundary crossings', () => {
    const cards = [createCanvasCard('note', { x: 0, y: 0, width: 240, height: 168 })]
    expect(clampCanvasPanToBounds({ x: -5000, y: 0 }, cards, 800, 600)).toMatchObject({
      panX: -1040,
      boundary: { right: true, left: false }
    })
    expect(clampCanvasPanToBounds({ x: 5000, y: 0 }, cards, 800, 600)).toMatchObject({
      panX: 1600,
      boundary: { left: true, right: false }
    })
    expect(clampCanvasPanToBounds({ x: 0, y: -5000 }, cards, 800, 600)).toMatchObject({
      panY: -768,
      boundary: { bottom: true, top: false }
    })
    expect(clampCanvasPanToBounds({ x: 0, y: 5000 }, cards, 800, 600)).toMatchObject({
      panY: 1200,
      boundary: { top: true, bottom: false }
    })
    expect(clampCanvasPanToBounds({ x: 0, y: 0 }, cards, 800, 600).boundary).toEqual({
      left: false,
      right: false,
      top: false,
      bottom: false
    })
  })

  it('keeps empty freeform bounds symmetric and responsive to zoom and viewport changes', () => {
    expect(getFreeformPanBounds([], 800, 600)).toEqual({
      minPanX: -1600,
      maxPanX: 1600,
      minPanY: -1200,
      maxPanY: 1200
    })
    expect(getFreeformPanBounds([], 800, 600, 2)).toEqual({
      minPanX: -3200,
      maxPanX: 3200,
      minPanY: -2400,
      maxPanY: 2400
    })
    expect(getFreeformPanBounds([], 1000, 600, 2)).toEqual({
      minPanX: -3200,
      maxPanX: 3200,
      minPanY: -2400,
      maxPanY: 2400
    })
    expect(getFreeformPanBounds([createCanvasCard('note', { x: 0, y: 0, width: 240, height: 168 })], 1000, 600).minPanX)
      .toBeGreaterThan(getFreeformPanBounds([createCanvasCard('note', { x: 0, y: 0, width: 240, height: 168 })], 800, 600).minPanX)
  })

  it('expands with distant cards and clamps the camera back when content shrinks', () => {
    const near = createCanvasCard('note', { id: 'near', x: 0, y: 0, width: 240, height: 168 })
    const far = createCanvasCard('note', { id: 'far', x: 5000, y: 0, width: 240, height: 168 })
    const expanded = getFreeformPanBounds([near, far], 800, 600)
    expect(expanded.minPanX).toBe(-6040)
    expect(clampCanvasPanToBounds({ x: -5000, y: 0 }, [near, far], 800, 600).boundary.right).toBe(false)
    expect(clampCanvasPanToBounds({ x: -5000, y: 0 }, [near], 800, 600)).toMatchObject({
      panX: -1040,
      boundary: { right: true }
    })
  })

  it('reflows overlapping freeform cards during move and resize previews', () => {
    const moved = createCanvasCard('note', { x: 0, y: 0, width: 240, height: 168 })
    const other = createCanvasCard('todo', { x: 240, y: 0, width: 240, height: 168 })
    const cards = [moved, other]

    const movePreview = reflowFreeformCardsAfterMove(cards, moved.id, 240, 0, 24, true, false)
    expect(movePreview[0].x).toBe(0)
    expect(movePreview[1].x !== 240 || movePreview[1].y !== 0).toBe(true)

    const resizePreview = reflowFreeformCardsAfterResizePreview(cards, moved.id, 432, 168)
    expect(resizePreview[0].width).toBe(240)
    expect(resizePreview[1].x !== 240 || resizePreview[1].y !== 0).toBe(true)

    const committed = reflowFreeformCardsAfterMove(cards, moved.id, 240, 0)
    expect(committed[0]).toMatchObject({ x: 240, y: 0 })
    for (let aIndex = 0; aIndex < committed.length; aIndex += 1) {
      for (let bIndex = aIndex + 1; bIndex < committed.length; bIndex += 1) {
        const a = committed[aIndex]
        const b = committed[bIndex]
        const overlapX = a.x < b.x + b.width + 24 && a.x + a.width + 24 > b.x
        const overlapY = a.y < b.y + (b.height ?? 264) + 24 && a.y + (a.height ?? 264) + 24 > b.y
        expect(overlapX && overlapY).toBe(false)
      }
    }
  })

  it('restores a dragged card to its original grid index', () => {
    const first = createCanvasCard('note')
    const second = createCanvasCard('todo')
    const third = createCanvasCard('schedule')
    const reordered = reorderCards([first, second, third], third.id, first.id)
    const restored = moveCardToIndex(reordered, third.id, 2)
    expect(restored.map((card) => card.id)).toEqual([first.id, second.id, third.id])
  })

  it('lets the local agent set and clear an optional todo step due date', () => {
    const now = new Date('2026-11-28T08:00:00.000Z')
    const todo = createCanvasCard('todo', {
      todoItems: [{ id: 'step-1', text: '阅读第四章', done: false }]
    }, now)

    const updated = interpretLocalCanvasCommand('把「阅读第四章」的截止时间设为 2026-12-01 18:00', [todo], now)
    expect(updated.handledLocally).toBe(true)
    expect(updated.cards[0].todoItems?.[0].dueAt).toBe(new Date(2026, 11, 1, 18, 0).toISOString())

    const cleared = interpretLocalCanvasCommand('把「阅读第四章」的截止时间清除', updated.cards, now)
    expect(cleared.handledLocally).toBe(true)
    expect(cleared.cards[0].todoItems?.[0].dueAt).toBeNull()
  })

  it('supports natural language todo/arrange/link canvas commands and context summary', () => {
    const todoRes = interpretLocalCanvasCommand('添加待办：准备 JLPT N2 阅读', [])
    expect(todoRes.handledLocally).toBe(true)
    expect(todoRes.cards).toHaveLength(1)
    expect(todoRes.cards[0].type).toBe('todo')

    const linkRes = interpretLocalCanvasCommand('https://developer.mozilla.org/zh-CN/', todoRes.cards)
    expect(linkRes.handledLocally).toBe(true)
    expect(linkRes.suggestFollowUrl).toBe('https://developer.mozilla.org/zh-CN/')

    const arranged = arrangeCardsIntoCleanCanvas(linkRes.cards)
    expect(arranged[0].x).toBe(96)
    expect(arranged[1].x).toBe(432)

    const summary = buildCanvasContextSummary(arranged, '# Kubo Soul')
    expect(summary).toContain('准备 JLPT N2 阅读')
  })
})
