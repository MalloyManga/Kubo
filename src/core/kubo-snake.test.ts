import { describe, expect, it } from 'vitest'
import {
  buildSnakeBlockedCells,
  createSnakeGame,
  findSnakeAvatarCell,
  isDesktopPointerPlatform,
  snakeCellKey,
  type SnakePoint
} from './kubo-snake'

function expectClearArea(point: SnakePoint, blocked: ReadonlySet<string>, radius: number) {
  for (let y = -radius; y <= radius; y += 1) {
    for (let x = -radius; x <= radius; x += 1) {
      expect(blocked.has(snakeCellKey({ x: point.x + x, y: point.y + y }))).toBe(false)
    }
  }
}

describe('kubo snake board', () => {
  it('only enables the desktop pointer profile', () => {
    expect(isDesktopPointerPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', true)).toBe(true)
    expect(isDesktopPointerPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X)', true)).toBe(true)
    expect(isDesktopPointerPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS)', true)).toBe(false)
    expect(isDesktopPointerPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false)).toBe(false)
  })

  it('marks grid cells overlapped by visible card rectangles', () => {
    const blocked = buildSnakeBlockedCells(4, 4, 10, [
      { left: 12, top: 12, right: 18, bottom: 18 }
    ])
    expect([...blocked]).toEqual(['1,1'])
  })

  it('finds an avatar cell with clear space around it', () => {
    const blocked = new Set(['4,4'])
    const point = findSnakeAvatarCell(10, 10, blocked, () => 0, 2)
    expect(point).not.toBeNull()
    expectClearArea(point!, blocked, 2)
  })

  it('selects a random visible grid cell for the avatar', () => {
    expect(findSnakeAvatarCell(9, 9, new Set(), () => 0)).toEqual({ x: 2, y: 2 })
    expect(findSnakeAvatarCell(9, 9, new Set(), () => 0.999)).toEqual({ x: 6, y: 6 })
  })

  it('returns no avatar cell when the board is covered', () => {
    const blocked = new Set(Array.from({ length: 100 }, (_, index) => `${index % 10},${Math.floor(index / 10)}`))
    expect(findSnakeAvatarCell(10, 10, blocked)).toBeNull()
  })
})

describe('kubo snake game', () => {
  it('creates a four-segment opening body in free space', () => {
    const game = createSnakeGame({
      columns: 12,
      rows: 12,
      start: { x: 6, y: 6 },
      blockedCells: new Set(),
      initialLength: 4,
      rng: () => 0
    })
    expect(game).not.toBeNull()
    expect(game!.snake).toHaveLength(4)
    expect(game!.snake[0]).toEqual({ x: 6, y: 6 })
    expect(game!.food).not.toBeNull()
  })

  it('moves one cell and rejects reverse or rapid reversal input', () => {
    const game = createSnakeGame({
      columns: 12,
      rows: 12,
      start: { x: 6, y: 6 },
      blockedCells: new Set(),
      rng: () => 0
    })!
    expect(game.turn('left')).toBe(false)
    expect(game.turn('up')).toBe(true)
    expect(game.turn('down')).toBe(false)
    expect(game.step().moved).toBe(true)
    expect(game.snake[0]).toEqual({ x: 6, y: 5 })
  })

  it('grows after eating and refreshes exactly one food point', () => {
    const game = createSnakeGame({
      columns: 8,
      rows: 8,
      start: { x: 4, y: 4 },
      blockedCells: new Set(['0,0']),
      rng: () => 0
    })!
    const directionVectors = {
      up: { x: 0, y: -1 },
      down: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 }
    }
    const head = game.snake[0]
    const vector = directionVectors[game.currentDirection]
    game.food = { x: head.x + vector.x, y: head.y + vector.y }

    const result = game.step()

    expect(result).toEqual({ moved: true, ateFood: true, died: false, won: false })
    expect(game.snake).toHaveLength(5)
    expect(game.score).toBe(1)
    expect(game.food).toEqual({ x: 1, y: 0 })
    expect(game.snake).not.toContainEqual(game.food)
  })

  it('dies at the visible board boundary', () => {
    const blocked = new Set<string>()
    for (let index = 0; index < 9; index += 1) {
      blocked.add(`${index},9`)
      blocked.add(`9,${index}`)
    }
    const game = createSnakeGame({
      columns: 10,
      rows: 10,
      start: { x: 9, y: 9 },
      blockedCells: blocked,
      initialLength: 1,
      rng: () => 0
    })!

    expect(game.step()).toEqual({ moved: false, ateFood: false, died: true, won: false })
    expect(game.status).toBe('dead')
  })

  it('dies when the next cell is occupied by a card', () => {
    const game = createSnakeGame({
      columns: 10,
      rows: 10,
      start: { x: 2, y: 2 },
      blockedCells: new Set(),
      rng: () => 0
    })!
    const vectors = {
      up: { x: 0, y: -1 },
      down: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 }
    }
    const head = game.snake[0]
    const vector = vectors[game.currentDirection]
    game.setBlockedCells(new Set([`${head.x + vector.x},${head.y + vector.y}`]))

    expect(game.step().died).toBe(true)
    expect(game.status).toBe('dead')
  })

  it('dies when the head hits its own body', () => {
    const game = createSnakeGame({
      columns: 10,
      rows: 10,
      start: { x: 5, y: 5 },
      blockedCells: new Set(),
      rng: () => 0
    })!
    game.snake.splice(0, game.snake.length, { x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 })
    game.turn('down')

    expect(game.step().died).toBe(true)
    expect(game.status).toBe('dead')
  })

  it('wins without spawning invalid food when no free cell remains', () => {
    const blocked = new Set(['0,0', '0,1', '1,0'])
    const game = createSnakeGame({
      columns: 2,
      rows: 2,
      start: { x: 1, y: 1 },
      blockedCells: blocked,
      initialLength: 1,
      rng: () => 0
    })!

    expect(game.food).toBeNull()
    expect(game.status).toBe('won')
  })
})
