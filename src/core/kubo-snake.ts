export type SnakeDirection = 'up' | 'down' | 'left' | 'right'

export interface SnakePoint {
  x: number
  y: number
}

export interface SnakeRect {
  left: number
  top: number
  right: number
  bottom: number
}

export interface SnakeGameOptions {
  columns: number
  rows: number
  start: SnakePoint
  blockedCells: ReadonlySet<string>
  initialLength?: number
  rng?: () => number
}

export interface SnakeStepResult {
  moved: boolean
  ateFood: boolean
  died: boolean
  won: boolean
}

export type SnakeGameStatus = 'playing' | 'dead' | 'won'

const DIRECTION_VECTORS: Record<SnakeDirection, SnakePoint> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
}

const DIRECTIONS: SnakeDirection[] = ['right', 'down', 'left', 'up']

export function snakeCellKey(point: SnakePoint): string {
  return `${point.x},${point.y}`
}

export function isSnakePointEqual(a: SnakePoint, b: SnakePoint): boolean {
  return a.x === b.x && a.y === b.y
}

export function isWindowsDesktopPlatform(platform: string, userAgent: string, hasFinePointer: boolean): boolean {
  return hasFinePointer && (/win/i.test(platform) || /windows/i.test(userAgent))
}

export function buildSnakeBlockedCells(
  columns: number,
  rows: number,
  cellSize: number,
  rectangles: readonly SnakeRect[],
  padding = 2
): Set<string> {
  const blocked = new Set<string>()
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const left = x * cellSize - padding
      const top = y * cellSize - padding
      const right = (x + 1) * cellSize + padding
      const bottom = (y + 1) * cellSize + padding
      const overlaps = rectangles.some((rect) => (
        rect.left < right && rect.right > left && rect.top < bottom && rect.bottom > top
      ))
      if (overlaps) blocked.add(snakeCellKey({ x, y }))
    }
  }
  return blocked
}

export function findSnakeAvatarCell(
  columns: number,
  rows: number,
  blockedCells: ReadonlySet<string>,
  rng: () => number = Math.random,
  clearance = 2
): SnakePoint | null {
  for (let radius = clearance; radius >= 0; radius -= 1) {
    const candidates: SnakePoint[] = []
    for (let y = radius; y < rows - radius; y += 1) {
      for (let x = radius; x < columns - radius; x += 1) {
        let available = true
        for (let offsetY = -radius; offsetY <= radius && available; offsetY += 1) {
          for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
            if (blockedCells.has(snakeCellKey({ x: x + offsetX, y: y + offsetY }))) {
              available = false
              break
            }
          }
        }
        if (available) candidates.push({ x, y })
      }
    }
    if (candidates.length > 0) {
      const index = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)))
      return candidates[index]
    }
  }
  return null
}

function isInside(point: SnakePoint, columns: number, rows: number): boolean {
  return point.x >= 0 && point.y >= 0 && point.x < columns && point.y < rows
}

function addPoints(point: SnakePoint, vector: SnakePoint): SnakePoint {
  return { x: point.x + vector.x, y: point.y + vector.y }
}

function subtractPoints(point: SnakePoint, vector: SnakePoint): SnakePoint {
  return { x: point.x - vector.x, y: point.y - vector.y }
}

function initialSnake(
  start: SnakePoint,
  columns: number,
  rows: number,
  blockedCells: ReadonlySet<string>,
  length: number
): { snake: SnakePoint[]; direction: SnakeDirection } | null {
  let best: { snake: SnakePoint[]; direction: SnakeDirection; forwardRoom: number } | null = null
  for (const direction of DIRECTIONS) {
    const vector = DIRECTION_VECTORS[direction]
    const snake = [start]
    for (let index = 1; index < length; index += 1) {
      const point = subtractPoints(start, {
        x: vector.x * index,
        y: vector.y * index
      })
      if (!isInside(point, columns, rows) || blockedCells.has(snakeCellKey(point))) break
      snake.push(point)
    }
    if (snake.length !== length) continue
    let forwardRoom = 0
    for (let index = 1; index < columns + rows; index += 1) {
      const point = addPoints(start, { x: vector.x * index, y: vector.y * index })
      if (!isInside(point, columns, rows) || blockedCells.has(snakeCellKey(point))) break
      forwardRoom += 1
    }
    if (!best || forwardRoom > best.forwardRoom) best = { snake, direction, forwardRoom }
  }
  return best
}

export class SnakeGame {
  readonly columns: number
  readonly rows: number
  readonly snake: SnakePoint[]
  food: SnakePoint | null
  status: SnakeGameStatus = 'playing'
  score = 0

  private direction: SnakeDirection
  private queuedDirection: SnakeDirection
  private blockedCells: ReadonlySet<string>
  private readonly rng: () => number

  constructor(options: SnakeGameOptions) {
    const length = Math.max(1, Math.floor(options.initialLength ?? 4))
    const initial = initialSnake(options.start, options.columns, options.rows, options.blockedCells, length)
    if (!initial) throw new Error('Snake start does not have enough free space')

    this.columns = options.columns
    this.rows = options.rows
    this.snake = initial.snake
    this.direction = initial.direction
    this.queuedDirection = initial.direction
    this.blockedCells = options.blockedCells
    this.rng = options.rng ?? Math.random
    this.food = null
    this.spawnFood()
  }

  get currentDirection(): SnakeDirection {
    return this.direction
  }

  setBlockedCells(blockedCells: ReadonlySet<string>): void {
    this.blockedCells = blockedCells
  }

  turn(direction: SnakeDirection): boolean {
    if (this.status !== 'playing' || direction === this.queuedDirection) return false
    const current = DIRECTION_VECTORS[this.queuedDirection]
    const next = DIRECTION_VECTORS[direction]
    if (current.x + next.x === 0 && current.y + next.y === 0) return false
    this.queuedDirection = direction
    return true
  }

  step(): SnakeStepResult {
    if (this.status !== 'playing') return { moved: false, ateFood: false, died: false, won: false }

    this.direction = this.queuedDirection
    const vector = DIRECTION_VECTORS[this.direction]
    const head = this.snake[0]
    const next = addPoints(head, vector)
    const ateFood = this.food !== null && isSnakePointEqual(next, this.food)

    if (!isInside(next, this.columns, this.rows) || this.blockedCells.has(snakeCellKey(next))) {
      this.status = 'dead'
      return { moved: false, ateFood: false, died: true, won: false }
    }

    const collisionLength = this.snake.length - (ateFood ? 0 : 1)
    for (let index = 0; index < collisionLength; index += 1) {
      if (isSnakePointEqual(this.snake[index], next)) {
        this.status = 'dead'
        return { moved: false, ateFood: false, died: true, won: false }
      }
    }

    this.snake.unshift(next)
    if (!ateFood) this.snake.pop()

    if (this.snake.some((point) => this.blockedCells.has(snakeCellKey(point)))) {
      this.status = 'dead'
      return { moved: true, ateFood, died: true, won: false }
    }

    if (!ateFood) return { moved: true, ateFood: false, died: false, won: false }

    this.score += 1
    const won = this.spawnFood()
    return { moved: true, ateFood: true, died: false, won }
  }

  private spawnFood(): boolean {
    const occupied = new Set(this.snake.map(snakeCellKey))
    const available: SnakePoint[] = []
    for (let y = 0; y < this.rows; y += 1) {
      for (let x = 0; x < this.columns; x += 1) {
        const point = { x, y }
        const key = snakeCellKey(point)
        if (!occupied.has(key) && !this.blockedCells.has(key)) available.push(point)
      }
    }

    if (available.length === 0) {
      this.food = null
      this.status = 'won'
      return true
    }

    const index = Math.min(available.length - 1, Math.max(0, Math.floor(this.rng() * available.length)))
    this.food = available[index]
    return false
  }
}

export function createSnakeGame(options: SnakeGameOptions): SnakeGame | null {
  try {
    return new SnakeGame(options)
  } catch {
    return null
  }
}
