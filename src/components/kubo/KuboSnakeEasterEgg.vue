<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import {
  buildSnakeBlockedCells,
  createSnakeGame,
  findSnakeAvatarCell,
  isWindowsDesktopPlatform,
  type SnakeDirection,
  type SnakeGame,
  type SnakePoint,
  type SnakeRect
} from '../../core/kubo-snake'

const CELL_SIZE = 20
const TICK_MS = 135
const INTRO_STEP_MS = 130
const DEATH_MS = 680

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

const eligible = ref(false)
const keyboardReady = ref(false)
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
let avatarTimer: number | undefined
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
    left: `${currentBoard.left + cell.x * CELL_SIZE + (CELL_SIZE - size) / 2}px`,
    top: `${currentBoard.top + cell.y * CELL_SIZE + (CELL_SIZE - size) / 2}px`
  }
})

const foodStyle = computed(() => {
  void renderRevision.value
  const currentBoard = board.value
  const food = game.value?.food
  if (!currentBoard || !food) return {}
  return {
    left: `${currentBoard.left + food.x * CELL_SIZE + 4}px`,
    top: `${currentBoard.top + food.y * CELL_SIZE + 4}px`
  }
})

const headRotation = computed(() => {
  const direction = game.value?.currentDirection
  if (direction === 'up') return -90
  if (direction === 'down') return 90
  if (direction === 'left') return 180
  return 0
})

function segmentStyle(point: SnakePoint) {
  const currentBoard = board.value
  if (!currentBoard) return {}
  return {
    left: `${currentBoard.left + point.x * CELL_SIZE + 2}px`,
    top: `${currentBoard.top + point.y * CELL_SIZE + 2}px`
  }
}

function readVisibleCardRects(viewportRect: DOMRect): SnakeRect[] {
  const viewport = document.querySelector<HTMLElement>('[data-testid="kubo-canvas-viewport"]')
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

function readBoard(): BoardSnapshot | null {
  const viewport = document.querySelector<HTMLElement>('[data-testid="kubo-canvas-viewport"]')
  if (!viewport) return null
  const rect = viewport.getBoundingClientRect()
  if (rect.width < CELL_SIZE * 8 || rect.height < CELL_SIZE * 6) return null
  const columns = Math.floor(rect.width / CELL_SIZE)
  const rows = Math.floor(rect.height / CELL_SIZE)
  const cardRects = readVisibleCardRects(rect)
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    columns,
    rows,
    blockedCells: buildSnakeBlockedCells(columns, rows, CELL_SIZE, cardRects)
  }
}

function hasAvatarClearance(currentBoard: BoardSnapshot, cell: SnakePoint, radius = 2): boolean {
  for (let y = -radius; y <= radius; y += 1) {
    for (let x = -radius; x <= radius; x += 1) {
      const point = { x: cell.x + x, y: cell.y + y }
      if (point.x < 0 || point.y < 0 || point.x >= currentBoard.columns || point.y >= currentBoard.rows) return false
      if (currentBoard.blockedCells.has(`${point.x},${point.y}`)) return false
    }
  }
  return true
}

function placeAvatar(force = false) {
  if (phase.value !== 'idle') return
  const nextBoard = readBoard()
  board.value = nextBoard
  if (!nextBoard) {
    avatarCell.value = null
    return
  }
  if (!force && avatarCell.value && hasAvatarClearance(nextBoard, avatarCell.value)) return
  avatarCell.value = findSnakeAvatarCell(nextBoard.columns, nextBoard.rows, nextBoard.blockedCells)
}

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
    placeAvatar()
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
  const currentBoard = readBoard()
  if (!currentBoard) return
  const nextGame = createSnakeGame({
    columns: currentBoard.columns,
    rows: currentBoard.rows,
    start: avatarCell.value,
    blockedCells: currentBoard.blockedCells,
    initialLength: 4
  })
  if (!nextGame) {
    placeAvatar()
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
  placeAvatar()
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
  if (phase.value === 'idle') placeAvatar(true)
  else exitGame()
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
  if (!eligible.value) return
  if (!keyboardReady.value && event.isTrusted && event.key && event.key !== 'Unidentified') {
    keyboardReady.value = true
    placeAvatar()
  }
  if (event.key === 'Escape' && phase.value !== 'idle') {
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
  if (phase.value === 'idle') return
  const target = event.target
  if (target instanceof Element && target.closest('[data-testid="kubo-snake-avatar"]')) return
  exitGame()
}

function handleMotionChange(event: MediaQueryListEvent) {
  reducedMotion.value = event.matches
}

onMounted(() => {
  const finePointer = window.matchMedia('(pointer: fine)').matches
  const userAgentData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
  eligible.value = isWindowsDesktopPlatform(userAgentData?.platform ?? navigator.platform, navigator.userAgent, finePointer)
  if (!eligible.value) return

  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion.value = motionQuery.matches
  motionQuery.addEventListener?.('change', handleMotionChange)

  const viewport = document.querySelector<HTMLElement>('[data-testid="kubo-canvas-viewport"]')
  if (viewport && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(handleViewportChange)
    resizeObserver.observe(viewport)
  }

  window.addEventListener('resize', handleViewportChange)
  window.addEventListener('scroll', handleViewportChange, true)
  window.addEventListener('keydown', handleKeyDown, true)
  document.addEventListener('pointerdown', handleDocumentPointerDown, true)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  avatarTimer = window.setInterval(placeAvatar, 500)
  placeAvatar()
})

onBeforeUnmount(() => {
  clearGameTimers()
  if (avatarTimer !== undefined) window.clearInterval(avatarTimer)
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
  <div
    v-if="eligible && keyboardReady && (phase !== 'idle' || avatarCell)"
    data-testid="kubo-snake-overlay"
    :data-phase="phase"
    class="pointer-events-none fixed inset-0 z-40 overflow-hidden"
    aria-hidden="false"
  >
    <button
      v-if="phase === 'idle' && avatarCell"
      type="button"
      data-testid="kubo-snake-avatar"
      aria-label="Kubor"
      class="group pointer-events-auto absolute flex h-5 w-5 items-center justify-center rounded-full bg-[#02A3FE] shadow-[0_0_0_4px_rgba(2,163,254,0.12),0_5px_14px_rgba(2,163,254,0.38)] transition-transform duration-200 hover:scale-125 active:scale-95"
      :class="{ 'snake-avatar-motion': !reducedMotion }"
      :style="avatarStyle"
      @pointerdown.stop
      @click.stop="startGame"
    >
      <span class="relative flex h-full w-full items-center justify-center rounded-full">
        <span class="absolute left-[5px] top-[6px] h-[3px] w-[3px] rounded-full bg-white"></span>
        <span class="absolute left-[11px] top-[6px] h-[3px] w-[3px] rounded-full bg-white"></span>
        <span class="absolute left-[8px] top-[11px] h-[2px] w-[4px] rounded-b-full bg-white/90"></span>
      </span>
    </button>

    <template v-else-if="game && board">
      <div
        v-if="game.food"
        data-testid="kubo-snake-food"
        class="absolute h-3 w-3 rounded-full bg-[#02A3FE] shadow-[0_0_0_4px_rgba(2,163,254,0.12),0_0_16px_rgba(2,163,254,0.55)]"
        :style="foodStyle"
      ></div>

      <div
        v-for="(segment, index) in visibleSnake"
        :key="index"
        :data-testid="index === 0 ? 'kubo-snake-head' : 'kubo-snake-body'"
        class="absolute flex h-4 w-4 items-center justify-center rounded-[5px] transition-[left,top] duration-100 ease-linear"
        :class="{
          'rounded-full': index === 0,
          'bg-[#02A3FE] shadow-[0_3px_10px_rgba(2,163,254,0.28)]': phase !== 'dying',
          'snake-segment-grow': phase === 'intro' && index > 0 && !reducedMotion,
          'snake-segment-die bg-zinc-400 shadow-none': phase === 'dying'
        }"
        :style="segmentStyle(segment)"
      >
        <span
          v-if="index === 0"
          class="relative block h-full w-full transition-transform duration-100"
          :style="{ transform: `rotate(${headRotation}deg)` }"
        >
          <span class="absolute left-[3px] top-[4px] h-[3px] w-[3px] rounded-full bg-white"></span>
          <span class="absolute left-[10px] top-[4px] h-[3px] w-[3px] rounded-full bg-white"></span>
        </span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.snake-avatar-motion {
  animation: kubo-snake-avatar-float 2.8s ease-in-out infinite;
}

.snake-avatar-motion::before {
  position: absolute;
  inset: -5px;
  content: '';
  border-radius: 999px;
  background: rgba(2, 163, 254, 0.18);
  animation: kubo-snake-avatar-halo 2.8s ease-out infinite;
}

.snake-segment-grow {
  transform-origin: center;
  animation: kubo-snake-segment-grow 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.snake-segment-die {
  animation: kubo-snake-segment-die 680ms ease-in forwards;
}

@keyframes kubo-snake-avatar-float {
  0%,
  100% {
    transform: translateY(0) scale(1);
  }
  50% {
    transform: translateY(-3px) scale(1.06);
  }
}

@keyframes kubo-snake-avatar-halo {
  0% {
    opacity: 0.7;
    transform: scale(0.72);
  }
  75%,
  100% {
    opacity: 0;
    transform: scale(1.35);
  }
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
  .snake-avatar-motion,
  .snake-avatar-motion::before,
  .snake-segment-grow,
  .snake-segment-die {
    animation: none;
  }
}
</style>
