<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import {
  buildSnakeBlockedCells,
  createSnakeGame,
  findSnakeAvatarCell,
  isDesktopPointerPlatform,
  snakeCellKey,
  type SnakeDirection,
  type SnakeGame,
  type SnakePoint,
  type SnakeRect
} from '../../core/kubo-snake'
import { KUBO_TEST_IDS, kuboTestIdSelector } from '../../core/kubo-test-ids'

const CELL_SIZE = 24
const TICK_MS = 135
const INTRO_STEP_MS = 130
const DEATH_MS = 680
const IDLE_AVATAR_MS = 60_000

type SnakePhase = 'idle' | 'intro' | 'playing' | 'dying'

interface BoardSnapshot {
  left: number
  top: number
  width: number
  height: number
  columns: number
  rows: number
  blockedCells: Set<string>
}

const props = withDefaults(defineProps<{
  isPanning?: boolean
}>(), {
  isPanning: false
})

const eligible = ref(false)
const reducedMotion = ref(false)
const paused = ref(false)
const phase = ref<SnakePhase>('idle')
const board = ref<BoardSnapshot | null>(null)
const avatarCell = ref<SnakePoint | null>(null)
const game = shallowRef<SnakeGame | null>(null)
const visibleSegments = ref(1)
const renderRevision = ref(0)

let tickTimer: number | undefined
let introTimer: number | undefined
let deathTimer: number | undefined
let idleTimer: number | undefined
let resizeObserver: ResizeObserver | null = null
let motionQuery: MediaQueryList | null = null

const visibleSnake = computed(() => {
  void renderRevision.value
  const currentGame = game.value
  if (!currentGame) return []
  return currentGame.snake.slice(0, phase.value === 'intro' ? visibleSegments.value : currentGame.snake.length)
})

const avatarStyle = computed(() => {
  const currentBoard = board.value
  const cell = avatarCell.value
  if (!currentBoard || !cell) return {}
  const size = 20
  return {
    left: `${currentBoard.left + cell.x * CELL_SIZE + CELL_SIZE / 2 - size / 2}px`,
    top: `${currentBoard.top + cell.y * CELL_SIZE + CELL_SIZE / 2 - size / 2}px`
  }
})

const foodStyle = computed(() => {
  void renderRevision.value
  const currentBoard = board.value
  const food = game.value?.food
  if (!currentBoard || !food) return {}
  return {
    left: `${currentBoard.left + food.x * CELL_SIZE + CELL_SIZE / 2 - 6}px`,
    top: `${currentBoard.top + food.y * CELL_SIZE + CELL_SIZE / 2 - 6}px`
  }
})

function segmentStyle(point: SnakePoint, index: number) {
  const currentBoard = board.value
  if (!currentBoard) return {}
  const size = index === 0 ? 20 : 16
  return {
    left: `${currentBoard.left + point.x * CELL_SIZE + CELL_SIZE / 2 - size / 2}px`,
    top: `${currentBoard.top + point.y * CELL_SIZE + CELL_SIZE / 2 - size / 2}px`
  }
}

function readVisibleCardRects(viewportRect: DOMRect): SnakeRect[] {
  const viewport = document.querySelector<HTMLElement>(kuboTestIdSelector(KUBO_TEST_IDS.canvasViewport))
  if (!viewport) return []
  const rectangles: SnakeRect[] = []
  viewport.querySelectorAll<HTMLElement>('[data-card-id]').forEach((card) => {
    const style = window.getComputedStyle(card)
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return
    const rect = card.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const left = Math.max(rect.left, viewportRect.left)
    const top = Math.max(rect.top, viewportRect.top)
    const right = Math.min(rect.right, viewportRect.right)
    const bottom = Math.min(rect.bottom, viewportRect.bottom)
    if (right <= left || bottom <= top) return
    rectangles.push({
      left: left - viewportRect.left,
      top: top - viewportRect.top,
      right: right - viewportRect.left,
      bottom: bottom - viewportRect.top
    })
  })
  return rectangles
}

function readInteractiveBlockedCells(
  viewport: HTMLElement,
  viewportRect: DOMRect,
  columns: number,
  rows: number
): Set<string> {
  const blocked = new Set<string>()
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const left = viewportRect.left + x * CELL_SIZE + CELL_SIZE / 2
      const top = viewportRect.top + y * CELL_SIZE + CELL_SIZE / 2
      if (left < 0 || top < 0 || left >= window.innerWidth || top >= window.innerHeight) {
        blocked.add(`${x},${y}`)
        continue
      }
      const element = document.elementFromPoint(left, top)
      if (!element) {
        blocked.add(`${x},${y}`)
        continue
      }
      if (element === viewport) continue
      if (!viewport.contains(element) || element.closest('[data-card-id], [data-no-pan], button, input, textarea, select, a')) {
        blocked.add(`${x},${y}`)
      }
    }
  }
  return blocked
}

function readBoard(includeUi = false): BoardSnapshot | null {
  const viewport = document.querySelector<HTMLElement>(kuboTestIdSelector(KUBO_TEST_IDS.canvasViewport))
  if (!viewport) return null
  const rect = viewport.getBoundingClientRect()
  if (rect.width < CELL_SIZE * 8 || rect.height < CELL_SIZE * 6) return null
  const columns = Math.floor(rect.width / CELL_SIZE)
  const rows = Math.floor(rect.height / CELL_SIZE)
  const cardRects = readVisibleCardRects(rect)
  const blockedCells = buildSnakeBlockedCells(columns, rows, CELL_SIZE, cardRects)
  if (includeUi) {
    for (const key of readInteractiveBlockedCells(viewport, rect, columns, rows)) blockedCells.add(key)
  }
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    columns,
    rows,
    blockedCells
  }
}

function placeAvatar() {
  if (phase.value !== 'idle') return
  const nextBoard = readBoard(true)
  board.value = nextBoard
  avatarCell.value = nextBoard
    ? findSnakeAvatarCell(nextBoard.columns, nextBoard.rows, nextBoard.blockedCells, Math.random, 4)
    : null
}

function scheduleIdleAvatar() {
  if (idleTimer !== undefined) window.clearTimeout(idleTimer)
  idleTimer = window.setTimeout(() => {
    idleTimer = undefined
    if (!eligible.value || document.visibilityState === 'hidden') return
    placeAvatar()
  }, IDLE_AVATAR_MS)
}

function hideAvatarAndRestartIdle() {
  if (phase.value !== 'idle') return
  avatarCell.value = null
  scheduleIdleAvatar()
}

function handleCanvasPanChange(panning: boolean) {
  if (panning) {
    if (idleTimer !== undefined) window.clearTimeout(idleTimer)
    idleTimer = undefined
    avatarCell.value = null
    return
  }
  scheduleIdleAvatar()
}

watch(() => props.isPanning, handleCanvasPanChange)

function clearGameTimers() {
  if (tickTimer !== undefined) window.clearInterval(tickTimer)
  if (introTimer !== undefined) window.clearTimeout(introTimer)
  if (deathTimer !== undefined) window.clearTimeout(deathTimer)
  tickTimer = undefined
  introTimer = undefined
  deathTimer = undefined
}

function startTicking() {
  if (tickTimer !== undefined || paused.value) return
  tickTimer = window.setInterval(tick, TICK_MS)
}

function beginPlaying() {
  if (!game.value || paused.value) return
  phase.value = 'playing'
  visibleSegments.value = game.value.snake.length
  startTicking()
}

function startIntro() {
  if (!game.value || paused.value) return
  phase.value = 'intro'
  if (reducedMotion.value) {
    beginPlaying()
    return
  }
  visibleSegments.value = 1
  introTimer = window.setInterval(() => {
    visibleSegments.value += 1
    if (!game.value || visibleSegments.value < game.value.snake.length) return
    if (introTimer !== undefined) window.clearInterval(introTimer)
    introTimer = window.setTimeout(beginPlaying, 100)
  }, INTRO_STEP_MS)
}

function scheduleDeath() {
  if (deathTimer !== undefined) window.clearTimeout(deathTimer)
  deathTimer = window.setTimeout(() => {
    deathTimer = undefined
    if (paused.value) return
    phase.value = 'idle'
    game.value = null
    visibleSegments.value = 1
    scheduleIdleAvatar()
  }, reducedMotion.value ? 120 : DEATH_MS)
}

function tick() {
  const currentGame = game.value
  if (!currentGame || paused.value || phase.value !== 'playing') return
  const nextBoard = readBoard()
  if (
    !nextBoard
    || nextBoard.columns !== currentGame.columns
    || nextBoard.rows !== currentGame.rows
    || !board.value
    || Math.abs(nextBoard.left - board.value.left) > 1
    || Math.abs(nextBoard.top - board.value.top) > 1
  ) {
    exitGame()
    return
  }

  if (board.value) {
    for (const key of board.value.blockedCells) nextBoard.blockedCells.add(key)
  }
  board.value = nextBoard
  currentGame.setBlockedCells(nextBoard.blockedCells)
  const result = currentGame.step()
  renderRevision.value += 1

  if (result.died || result.won) {
    phase.value = 'dying'
    if (tickTimer !== undefined) window.clearInterval(tickTimer)
    tickTimer = undefined
    scheduleDeath()
  }
}

function startGame() {
  if (phase.value !== 'idle' || !avatarCell.value) return
  const currentBoard = readBoard(true)
  if (!currentBoard) return
  currentBoard.blockedCells.delete(snakeCellKey(avatarCell.value))
  const nextGame = createSnakeGame({
    columns: currentBoard.columns,
    rows: currentBoard.rows,
    start: avatarCell.value,
    blockedCells: currentBoard.blockedCells,
    initialLength: 4
  })
  if (!nextGame) {
    scheduleIdleAvatar()
    return
  }
  board.value = currentBoard
  avatarCell.value = null
  game.value = nextGame
  renderRevision.value += 1
  startIntro()
}

function exitGame() {
  clearGameTimers()
  phase.value = 'idle'
  game.value = null
  visibleSegments.value = 1
  paused.value = false
  scheduleIdleAvatar()
}

function pauseGame() {
  if (paused.value) return
  paused.value = true
  if (tickTimer !== undefined) window.clearInterval(tickTimer)
  if (introTimer !== undefined) window.clearTimeout(introTimer)
  if (deathTimer !== undefined) window.clearTimeout(deathTimer)
  tickTimer = undefined
  introTimer = undefined
  deathTimer = undefined
}

function resumeGame() {
  if (!paused.value) return
  paused.value = false
  if (phase.value === 'intro') startIntro()
  else if (phase.value === 'playing') startTicking()
  else if (phase.value === 'dying') scheduleDeath()
}

function handleVisibilityChange() {
  if (document.visibilityState === 'hidden') pauseGame()
  else resumeGame()
}

function handleViewportChange() {
  if (phase.value !== 'idle') exitGame()
}

function directionForKey(key: string): SnakeDirection | null {
  switch (key.toLowerCase()) {
    case 'arrowup':
    case 'w':
      return 'up'
    case 'arrowdown':
    case 's':
      return 'down'
    case 'arrowleft':
    case 'a':
      return 'left'
    case 'arrowright':
    case 'd':
      return 'right'
    default:
      return null
  }
}

function handleKeyDown(event: KeyboardEvent) {
  if (!eligible.value || phase.value === 'idle') return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    exitGame()
    return
  }
  const direction = directionForKey(event.key)
  if (!direction || (phase.value !== 'playing' && phase.value !== 'intro')) return
  event.preventDefault()
  event.stopPropagation()
  game.value?.turn(direction)
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target
  if (target instanceof Element && target.closest(kuboTestIdSelector(KUBO_TEST_IDS.snakeAvatar))) return
  if (phase.value === 'idle') {
    hideAvatarAndRestartIdle()
    return
  }
  exitGame()
}

function handleMotionChange(event: MediaQueryListEvent) {
  reducedMotion.value = event.matches
}

onMounted(() => {
  const finePointer = window.matchMedia('(pointer: fine)').matches
  eligible.value = isDesktopPointerPlatform(navigator.userAgent, finePointer)
  if (!eligible.value) return

  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion.value = motionQuery.matches
  motionQuery.addEventListener?.('change', handleMotionChange)

  const viewport = document.querySelector<HTMLElement>(kuboTestIdSelector(KUBO_TEST_IDS.canvasViewport))
  if (viewport && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(handleViewportChange)
    resizeObserver.observe(viewport)
  }

  window.addEventListener('resize', handleViewportChange)
  window.addEventListener('scroll', handleViewportChange, true)
  window.addEventListener('keydown', handleKeyDown, true)
  document.addEventListener('pointerdown', handleDocumentPointerDown, true)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  scheduleIdleAvatar()
})

onBeforeUnmount(() => {
  clearGameTimers()
  if (idleTimer !== undefined) window.clearTimeout(idleTimer)
  resizeObserver?.disconnect()
  motionQuery?.removeEventListener?.('change', handleMotionChange)
  window.removeEventListener('resize', handleViewportChange)
  window.removeEventListener('scroll', handleViewportChange, true)
  window.removeEventListener('keydown', handleKeyDown, true)
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<template>
  <div v-if="eligible" data-testid="kubo-snake-overlay" :data-phase="phase"
    class="pointer-events-none fixed inset-0 z-20 overflow-hidden" aria-hidden="false">
    <template v-if="phase === 'idle'">
      <Transition name="snake-avatar">
        <button v-if="avatarCell" type="button" :data-testid="KUBO_TEST_IDS.snakeAvatar" aria-label="Kubor"
          class="group pointer-events-auto absolute flex h-5 w-5 items-center justify-center rounded-full bg-kubo-accent shadow-[0_0_0_4px_rgba(2,163,254,0.12),0_5px_14px_rgba(2,163,254,0.38)] transition-transform duration-200 hover:scale-125 active:scale-95"
          :style="avatarStyle" @pointerdown.stop @click.stop="startGame">
          <span class="h-3.5 w-3.5 rounded-full bg-kubo-accent shadow-[0_0_14px_rgba(2,163,254,0.95)]"></span>
        </button>
      </Transition>
    </template>

    <template v-else-if="game && board">
      <div v-if="game?.food" data-testid="kubo-snake-food"
        class="absolute h-3 w-3 rounded-full bg-kubo-accent shadow-[0_0_0_4px_rgba(2,163,254,0.12),0_0_16px_rgba(2,163,254,0.55)]"
        :style="foodStyle"></div>

      <div v-for="(segment, index) in visibleSnake" :key="index"
        :data-testid="index === 0 ? 'kubo-snake-head' : 'kubo-snake-body'"
        class="absolute flex items-center justify-center transition-[left,top] duration-100 ease-linear" :class="[
          index === 0 ? 'h-5 w-5 rounded-full' : 'h-4 w-4 rounded-[5px]',
          phase !== 'dying' ? 'bg-kubo-accent shadow-[0_3px_10px_rgba(2,163,254,0.28)]' : '',
          phase === 'intro' && !reducedMotion ? 'snake-segment-grow' : '',
          phase === 'dying' ? 'snake-segment-die bg-zinc-400 shadow-none' : ''
        ]" :style="segmentStyle(segment, index)">
        <span v-if="index === 0"
          class="h-3.5 w-3.5 rounded-full bg-kubo-accent shadow-[0_0_12px_rgba(2,163,254,0.95)] transition-[filter] duration-200"
          :class="{ grayscale: phase === 'dying' }"></span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.snake-avatar-enter-active,
.snake-avatar-leave-active {
  transition: transform 180ms ease, opacity 180ms ease;
}

.snake-avatar-enter-from,
.snake-avatar-leave-to {
  opacity: 0;
  transform: scale(0.2);
}

.snake-segment-grow {
  transform-origin: center;
  animation: kubo-snake-segment-grow 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.snake-segment-die {
  animation: kubo-snake-segment-die 680ms ease-in forwards;
}

@keyframes kubo-snake-segment-grow {
  from {
    opacity: 0;
    transform: scale(0.2);
  }

  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes kubo-snake-segment-die {
  0% {
    opacity: 1;
  }

  55% {
    opacity: 0.8;
  }

  100% {
    opacity: 0;
    transform: scale(0.72);
  }
}

@media (prefers-reduced-motion: reduce) {

  .snake-segment-grow,
  .snake-segment-die {
    animation: none;
  }
}
</style>
