import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandler } from '../functions/handler.mjs'
import { HttpError } from '../functions/agent-handler.mjs'
import { createWorkspaceRepository, sanitizeWorkspace } from '../functions/workspace-handler.mjs'

const createdAt = '2026-11-27T08:00:00.000Z'
const workspace = {
  widgets: [
    {
      id: 'widget-note-1',
      type: 'note',
      title: 'Reading note',
      cols: 2,
      rows: 2,
      wide: { colStart: 3, rowStart: 1 },
      compact: { colStart: 1, rowStart: 1 },
      createdAt,
      updatedAt: createdAt,
      status: 'ready',
      creator: 'user',
      pinned: false,
      content: { text: 'Remember the main idea.' }
    },
    {
      id: 'widget-time-1',
      type: 'clock-course',
      title: 'Time',
      cols: 4,
      rows: 1,
      wide: { colStart: 1, rowStart: 3 },
      compact: { colStart: 1, rowStart: 3 },
      createdAt,
      updatedAt: createdAt,
      status: 'ready',
      creator: 'agent',
      pinned: false,
      content: {}
    },
    {
      id: 'widget-todo-1',
      type: 'todo',
      title: 'Weekly todo',
      cols: 2,
      rows: 2,
      wide: { colStart: 1, rowStart: 4 },
      compact: { colStart: 1, rowStart: 4 },
      createdAt,
      updatedAt: createdAt,
      status: 'ready',
      creator: 'agent',
      pinned: false,
      content: {
        note: 'Finish the review',
        items: [{ id: 'step-1', text: 'Read chapter 4', done: false, dueAt: '2026-12-01T08:00:00.000Z' }]
      }
    }
  ],
  settings: {
    themeMode: 'system',
    desktopChatMode: 'floating',
    onboardingDismissed: true,
    swapMobileActions: false,
    language: 'en',
    sidebarWidth: 390
  }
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

test('workspace accepts the canonical widget types including handwriting', () => {
  const contentByType = {
    schedule: { entries: [] },
    'clock-course': {},
    todo: { items: [] },
    note: { text: '' },
    link: { url: 'https://example.com' },
    image: { imageDataUrl: 'data:image/png;base64,abc' },
    github: {
      variant: 'contributions-small',
      username: 'MalloyManga',
      connected: false,
      contributionDays: [],
      contributionCount: 0,
      pullRequestCount: 0,
      pullRequests: []
    },
    handwriting: {
      canvasWidth: 1200,
      canvasHeight: 840,
      strokes: [],
      imageLayers: [],
      excerpts: []
    }
  }
  const widgets = Object.entries(contentByType).map(([type, content]) => ({
    id: `widget-${type}`,
    type,
    title: type,
    cols: 2,
    rows: 2,
    wide: { colStart: 1, rowStart: 1 },
    compact: { colStart: 1, rowStart: 1 },
    createdAt,
    updatedAt: createdAt,
    status: 'ready',
    creator: 'agent',
    pinned: false,
    content
  }))

  const sanitized = sanitizeWorkspace({ widgets, settings: workspace.settings })
  assert.deepEqual(sanitized.widgets.map((widget) => widget.type), Object.keys(contentByType))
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

test('workspace validation rejects pixel fields, invalid spans, positions, and types', async () => {
  const { handler, calls } = setup()
  const invalid = [
    { ...workspace, widgets: [{ ...workspace.widgets[0], x: 10 }] },
    { ...workspace, widgets: [{ ...workspace.widgets[0], cols: 3 }] },
    { ...workspace, widgets: [{ ...workspace.widgets[0], rows: 3 }] },
    { ...workspace, widgets: [{ ...workspace.widgets[0], wide: { colStart: 6, rowStart: 1 } }] },
    { ...workspace, widgets: [{ ...workspace.widgets[0], compact: { colStart: 4, rowStart: 1 } }] },
    { ...workspace, widgets: [{ ...workspace.widgets[0], type: 'unknown-card' }] }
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
