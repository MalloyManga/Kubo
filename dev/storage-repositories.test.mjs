import test from 'node:test'
import assert from 'node:assert/strict'
import { createFunctionHandler } from '../functions/source-index.mjs'
import {
  createStorageScanRepository,
  createStorageStateRepository,
  createStorageWorkspaceRepository
} from '../functions/storage-repositories.mjs'

function createStorageFake() {
  const objects = new Map()
  return {
    objects,
    async download(path) {
      const value = objects.get(path)
      if (value === undefined) {
        const error = new Error('not_found')
        error.status = 404
        throw error
      }
      return new Response(value)
    },
    async upload(path, bytes) {
      objects.set(path, Buffer.from(bytes).toString('utf8'))
      return { ok: true }
    }
  }
}

function createState() {
  return {
    messages: [],
    memories: [],
    goals: [],
    tasks: [],
    sources: [{
      id: 'source-1',
      url: 'https://example.com',
      title: 'Example',
      keywords: [],
      enabled: true,
      lastCheckedAt: null,
      contentHash: null
    }],
    notifications: [],
    emailNotificationsEnabled: false
  }
}

test('storage state repository persists revisions and rejects stale writes', async () => {
  const storage = createStorageFake()
  const repository = createStorageStateRepository(storage)
  const first = await repository.put('public-demo-user', createState(), 0, new Date('2026-11-30T00:00:00Z'))
  assert.equal(first.revision, 1)
  const loaded = await repository.get('public-demo-user')
  assert.equal(loaded.revision, 1)
  assert.equal(loaded.state.sources[0].url, 'https://example.com')
  await assert.rejects(
    repository.put('public-demo-user', createState(), 0, new Date('2026-11-30T00:01:00Z')),
    (error) => error.code === 'state_conflict' && error.status === 409
  )
})

test('storage workspace repository survives cold starts and rejects stale writes', async () => {
  const storage = createStorageFake()
  const workspace = { cards: [], settings: { language: 'zh' }, kuborWorkspace: null }
  const first = createStorageWorkspaceRepository(storage)
  assert.deepEqual(await first.get('public-demo-user'), { workspace: null, revision: 0 })
  const saved = await first.put('public-demo-user', workspace, 0, new Date('2026-11-30T00:00:00Z'))
  assert.equal(saved.revision, 1)

  const coldStart = createStorageWorkspaceRepository(storage)
  assert.deepEqual(await coldStart.get('public-demo-user'), { workspace, revision: 1 })
  await assert.rejects(
    coldStart.put('public-demo-user', workspace, 0, new Date('2026-11-30T00:01:00Z')),
    (error) => error.code === 'workspace_conflict' && error.status === 409
  )
})

test('storage scan repository uses a two-hour due interval and persists notifications', async () => {  const storage = createStorageFake()
  const stateRepository = createStorageStateRepository(storage)
  const repository = createStorageScanRepository(storage, stateRepository)
  const state = createState()
  state.sources[0].lastCheckedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  await stateRepository.put('public-demo-user', state, 0, new Date())
  assert.deepEqual(await repository.listDueSourcesForCron(new Date(), 10), [])

  const dueState = createState()
  dueState.sources[0].lastCheckedAt = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString()
  const snapshot = await stateRepository.get('public-demo-user')
  await stateRepository.put('public-demo-user', dueState, snapshot.revision, new Date())
  const due = await repository.listDueSourcesForCron(new Date(), 10)
  assert.equal(due.length, 1)
  assert.equal(due[0].ownerId, 'public-demo-user')

  await repository.saveAgentReply('public-demo-user', {
    tasks: [],
    notification: { title: '来源更新', body: '网页有变化。' }
  }, [due[0]], new Date())
  const updated = await stateRepository.get('public-demo-user')
  assert.equal(updated.state.notifications.length, 1)
  assert.equal(updated.state.notifications[0].read, false)
})

test('demo mode enables cron and manual scan routes when storage is configured', async () => {
  const storage = createStorageFake()
  const handler = createFunctionHandler({
    APP_ORIGIN: 'https://kubo.example',
    SCAN_CRON_SECRET: 'cron-secret'
  }, { storage })
  const auth = await handler(new Request('https://kubo.example/functions/v1/app/auth/local', {
    method: 'POST',
    headers: { Origin: 'https://kubo.example' }
  }))
  const token = (await auth.json()).result.token
  const cron = await handler(new Request('https://kubo.example/functions/v1/app/scan', {
    method: 'POST',
    headers: { Authorization: 'Bearer cron-secret', 'Content-Type': 'application/json' },
    body: '{"limit":100}'
  }))
  assert.equal(cron.status, 200)

  const manual = await handler(new Request('https://kubo.example/functions/v1/app/scan/now', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}'
  }))
  assert.equal(manual.status, 200)
})
