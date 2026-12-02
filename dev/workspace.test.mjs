import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandler } from '../functions/handler.mjs'
import { HttpError } from '../functions/agent-handler.mjs'
import { createWorkspaceRepository, sanitizeWorkspace } from '../functions/workspace-handler.mjs'

const createdAt = '2026-11-27T08:00:00.000Z'

function card(id, type, extra = {}) {
  return {
    id,
    type,
    title: id,
    x: 24,
    y: 24,
    width: 288,
    height: 264,
    colSpan: 1,
    sizePreset: 'sm',
    createdAt,
    updatedAt: createdAt,
    ...extra
  }
}

const workspace = {
  cards: [
    card('card-note-1', 'note', { noteText: 'Remember the main idea.' }),
    card('card-time-1', 'clock-course'),
    card('card-todo-1', 'todo', { todoItems: [{ id: 'step-1', text: 'Read chapter 4', done: false }] })
  ],
  settings: {
    gridSnap: true,
    layoutMode: 'auto',
    zoom: 1,
    panX: 0,
    panY: 0,
    onboardingDismissed: true,
    swapMobileActions: false,
    showWindowsSearch: true,
    desktopChatMode: 'floating',
    themeMode: 'system',
    language: 'en',
    personality: { energy: 1 }
  },
  kuborWorkspace: { x: 0, y: 0, width: 600, height: 400 }
}

const authRepository = { authenticate: async () => ({ id: 'owner-1', email: 'owner@example.com' }) }
const bearer = `Bearer ${'A'.repeat(43)}`

function request(method, body, headers = {}) {
  return new Request('http://localhost/functions/v1/app/workspace', {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
  })
}

function setup(repository) {
  const calls = []
  const mock = repository ?? {
    async get(ownerId) { calls.push(['get', ownerId]); return { workspace, revision: 4 } },
    async put(ownerId, value, revision, now) {
      calls.push(['put', ownerId, value, revision, now])
      return { updatedAt: now.toISOString(), revision: revision + 1 }
    }
  }
  const handler = createHandler({}, { authRepository, workspaceRepository: mock, now: () => Date.parse(createdAt) })
  return { handler, calls }
}

test('workspace accepts every canonical card type including handwriting', () => {
  const cards = [
    card('schedule', 'schedule', { scheduleEntries: [], schedulePeriods: [] }),
    card('clock-course', 'clock-course'),
    card('todo', 'todo', { todoItems: [] }),
    card('note', 'note', { noteText: '' }),
    card('link', 'link', { linkUrl: 'https://example.com' }),
    card('image', 'image', { imageDataUrl: 'data:image/png;base64,abc' }),
    card('github', 'github', {
      githubVariant: 'contributions-small',
      githubUsername: 'MalloyManga',
      githubConnected: false,
      githubContributionDays: [],
      githubContributionCount: 0,
      githubPullRequestCount: 0,
      githubPullRequests: []
    }),
    card('handwriting', 'handwriting', {
      handwritingData: {
        canvasWidth: 1200,
        canvasHeight: 840,
        strokes: [],
        imageLayers: [],
        excerpts: []
      }
    })
  ]

  const sanitized = sanitizeWorkspace({ ...workspace, cards })
  assert.deepEqual(sanitized.cards.map((item) => item.type), cards.map((item) => item.type))
  assert.deepEqual(sanitized.cards[0].schedulePeriods, [])
  assert.equal(sanitized.cards[7].handwritingData.canvasWidth, 1200)
})

test('GET /workspace returns the owner workspace and revision', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('GET', undefined, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { workspace, revision: 4 })
  assert.deepEqual(calls, [['get', 'owner-1']])
})

test('PUT /workspace stores the workspace with the expected revision', async () => {
  const { handler, calls } = setup()
  const response = await handler(request('PUT', { workspace, revision: 4 }, { Authorization: bearer }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { result: { updatedAt: createdAt, revision: 5 } })
  assert.equal(calls[0][0], 'put')
  assert.equal(calls[0][1], 'owner-1')
  assert.deepEqual(calls[0][2], workspace)
  assert.equal(calls[0][3], 4)
})

test('POST /workspace is an authenticated alias for PUT /workspace', async () => {
  const { handler } = setup()
  const response = await handler(request('POST', { workspace, revision: 4 }, { Authorization: bearer }))
  assert.equal(response.status, 200)
})

test('workspace validation rejects malformed cards, duplicates, and unknown types', async () => {
  const { handler, calls } = setup()
  const invalid = [
    { ...workspace, cards: [{ ...workspace.cards[0], x: 'ten' }] },
    { ...workspace, cards: [{ ...workspace.cards[0], width: 0 }] },
    { ...workspace, cards: [{ ...workspace.cards[0], type: 'unknown-card' }] },
    { ...workspace, cards: [workspace.cards[0], { ...workspace.cards[0] }] }
  ]
  for (const value of invalid) {
    const response = await handler(request('PUT', { workspace: value, revision: 4 }, { Authorization: bearer }))
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: 'invalid_payload' })
  }
  assert.equal(calls.length, 0)
})

test('workspace routes require a valid application session', async () => {
  const { handler, calls } = setup()
  for (const method of ['GET', 'PUT']) {
    const response = await handler(request(method, method === 'PUT' ? { workspace, revision: 4 } : undefined))
    assert.equal(response.status, 401)
  }
  assert.equal(calls.length, 0)
})

test('PUT /workspace maps stale revisions to workspace_conflict', async () => {
  const repository = {
    async get() { return { workspace, revision: 5 } },
    async put() { throw new HttpError('workspace_conflict', 409) }
  }
  const { handler } = setup(repository)
  const response = await handler(request('PUT', { workspace, revision: 4 }, { Authorization: bearer }))
  assert.equal(response.status, 409)
  assert.deepEqual(await response.json(), { error: 'workspace_conflict' })
})

class WorkspaceQuery {
  constructor(db, table) {
    this.db = db
    this.table = table
    this.mode = 'select'
    this.filters = []
    this.selected = false
  }
  select() { this.selected = true; return this }
  eq(column, value) { this.filters.push([column, value]); return this }
  limit(count) { this.maxRows = count; return this }
  update(values) { this.mode = 'update'; this.values = values; return this }
  insertIfAbsent(values, options) { this.mode = 'insert'; this.values = values; this.onConflict = options.onConflict.split(','); return this }
  then(resolve, reject) { return this.execute().then(resolve, reject) }
  async execute() {
    const rows = this.db.tables[this.table]
    const matches = rows.filter((row) => this.filters.every(([column, value]) => row[column] === value))
    if (this.mode === 'select') return { data: matches.slice(0, this.maxRows).map((row) => ({ ...row })), error: null }
    if (this.mode === 'update') {
      for (const row of matches) Object.assign(row, this.values)
      return { data: this.selected ? matches.map((row) => ({ ...row })) : [], error: null }
    }
    if (this.mode === 'insert') {
      if (rows.some((row) => this.onConflict.every((column) => row[column] === this.values[column]))) return { data: [], error: null }
      rows.push({ ...this.values })
      return { data: this.selected ? [{ ...this.values }] : [], error: null }
    }
    throw new Error('unsupported query')
  }
}

class WorkspaceDb {
  constructor() { this.tables = { workspaces: [] } }
  from(table) { return new WorkspaceQuery(this, table) }
}

test('workspace repository increments revisions, rejects stale writes, and isolates owners', async () => {
  const db = new WorkspaceDb()
  const repository = createWorkspaceRepository(db)
  assert.deepEqual(await repository.get('owner-1'), { workspace: null, revision: 0 })
  assert.deepEqual(await repository.put('owner-1', workspace, 0, new Date(createdAt)), { updatedAt: createdAt, revision: 1 })
  const changed = { ...workspace, settings: { ...workspace.settings, language: 'zh' } }
  assert.equal((await repository.put('owner-1', changed, 1, new Date(createdAt))).revision, 2)
  await assert.rejects(repository.put('owner-1', workspace, 1, new Date(createdAt)), { code: 'workspace_conflict', status: 409 })
  assert.deepEqual(await repository.get('owner-1'), { workspace: changed, revision: 2 })
  assert.equal((await repository.put('owner-2', workspace, 0, new Date(createdAt))).revision, 1)
  assert.equal(db.tables.workspaces.length, 2)
})
