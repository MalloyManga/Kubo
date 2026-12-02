import { HttpError, isIsoDate, isRecord } from './agent-handler.mjs'

export const MAX_WORKSPACE_BYTES = 2 * 1024 * 1024
const MAX_WIDGETS = 500
const WIDGET_TYPES = new Set([
  'schedule',
  'clock-course',
  'todo',
  'note',
  'link',
  'image',
  'github',
  'handwriting'
])
const WIDGET_STATUSES = new Set(['draft', 'processing', 'ready', 'error', 'archived'])
const BASE_KEYS = new Set([
  'id', 'type', 'title', 'cols', 'rows', 'wide', 'compact', 'createdAt', 'updatedAt',
  'status', 'creator', 'pinned', 'content'
])

function text(value, maxLength, required = true) {
  return typeof value === 'string' && value.length <= maxLength && (!required || value.trim().length > 0)
}

function integer(value, min, max) {
  return Number.isSafeInteger(value) && value >= min && value <= max
}

 function position(value, cols, rows, columns) {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== 'colStart' && key !== 'rowStart')) {
    throw new HttpError('invalid_payload', 400)
  }
  if (!integer(value.colStart, 1, columns - cols + 1) || !integer(value.rowStart, 1, 100000)) {
    throw new HttpError('invalid_payload', 400)
  }
  return { colStart: value.colStart, rowStart: value.rowStart }
}

function scheduleEntries(value) {
  if (!Array.isArray(value) || value.length > 200) throw new HttpError('invalid_payload', 400)
  return value.map((entry) => {
    if (!isRecord(entry) || !text(entry.id, 128) || !integer(entry.dayOfWeek, 1, 7)
      || !text(entry.startTime, 5) || !text(entry.endTime, 5) || !text(entry.title, 300)
      || (entry.location !== undefined && !text(entry.location, 300, false))) {
      throw new HttpError('invalid_payload', 400)
    }
    return {
      id: entry.id,
      dayOfWeek: entry.dayOfWeek,
      startTime: entry.startTime,
      endTime: entry.endTime,
      title: entry.title,
      ...(entry.location === undefined ? {} : { location: entry.location })
    }
  })
}

function todoItems(value) {
  if (!Array.isArray(value) || value.length > 200) throw new HttpError('invalid_payload', 400)
  return value.map((item) => {
    if (!isRecord(item) || !text(item.id, 128) || !text(item.text, 1000) || typeof item.done !== 'boolean'
      || (item.dueAt !== undefined && item.dueAt !== null && !isIsoDate(item.dueAt))) {
      throw new HttpError('invalid_payload', 400)
    }
    return {
      id: item.id,
      text: item.text,
      done: item.done,
      ...(item.dueAt === undefined ? {} : { dueAt: item.dueAt })
    }
  })
}

function sanitizeContent(type, value) {
  if (!isRecord(value)) throw new HttpError('invalid_payload', 400)
  switch (type) {
    case 'schedule':
      return { entries: scheduleEntries(value.entries) }
    case 'clock-course':
      return {}
    case 'todo':
      if (value.note !== undefined && !text(value.note, 2000, false)) throw new HttpError('invalid_payload', 400)
      return { ...(value.note === undefined ? {} : { note: value.note }), items: todoItems(value.items) }
    case 'note':
      if (!text(value.text, 20000, false)) throw new HttpError('invalid_payload', 400)
      return { text: value.text }
    case 'link':
      if (!text(value.url, 2048) || (value.summary !== undefined && !text(value.summary, 12000, false))
        || (value.monitoringRequested !== undefined && typeof value.monitoringRequested !== 'boolean')) {
        throw new HttpError('invalid_payload', 400)
      }
      return {
        url: value.url,
        ...(value.summary === undefined ? {} : { summary: value.summary }),
        ...(value.monitoringRequested === undefined ? {} : { monitoringRequested: value.monitoringRequested })
      }
    case 'image':
      if (!text(value.imageDataUrl, 2_500_000) || !value.imageDataUrl.startsWith('data:image/')
        || (value.summary !== undefined && !text(value.summary, 12000, false))) {
        throw new HttpError('invalid_payload', 400)
      }
      return { imageDataUrl: value.imageDataUrl, ...(value.summary === undefined ? {} : { summary: value.summary }) }
    case 'github':
      if (!['contributions-small', 'contributions-large', 'pr-count', 'pr-list-medium', 'pr-list-large'].includes(value.variant)
        || !text(value.username, 100)
        || typeof value.connected !== 'boolean') throw new HttpError('invalid_payload', 400)
      if (!Array.isArray(value.contributionDays) || value.contributionDays.length > 370
        || !value.contributionDays.every((day) => isRecord(day) && isIsoDate(day.date)
          && Number.isSafeInteger(day.count) && day.count >= 0)) throw new HttpError('invalid_payload', 400)
      if (!Array.isArray(value.pullRequests) || value.pullRequests.length > 100
        || !value.pullRequests.every((item) => isRecord(item) && text(item.id, 128) && text(item.title, 500)
          && text(item.url, 2048) && text(item.repository, 300) && ['open', 'closed', 'merged'].includes(item.state)
          && isIsoDate(item.updatedAt))) throw new HttpError('invalid_payload', 400)
      return {
        variant: value.variant,
        username: value.username,
        connected: value.connected,
        contributionDays: value.contributionDays.map((day) => ({ date: day.date, count: day.count })),
        contributionCount: Number.isSafeInteger(value.contributionCount) && value.contributionCount >= 0 ? value.contributionCount : 0,
        pullRequestCount: Number.isSafeInteger(value.pullRequestCount) && value.pullRequestCount >= 0 ? value.pullRequestCount : 0,
        pullRequests: value.pullRequests.map((item) => ({
          id: item.id,
          title: item.title,
          url: item.url,
          repository: item.repository,
          state: item.state,
          updatedAt: item.updatedAt
        })),
        ...(value.updatedAt === undefined ? {} : { updatedAt: value.updatedAt })
      }
    case 'handwriting': {
      const canvasWidth = integer(value.canvasWidth, 320, 4096) ? value.canvasWidth : 1200
      const canvasHeight = integer(value.canvasHeight, 240, 4096) ? value.canvasHeight : 840
      const strokes = Array.isArray(value.strokes) ? value.strokes.slice(0, 2000) : []
      const imageLayers = Array.isArray(value.imageLayers)
        ? value.imageLayers.slice(0, 20).filter((layer) => (
            isRecord(layer)
            && text(layer.id, 128)
            && typeof layer.dataUrl === 'string'
            && layer.dataUrl.startsWith('data:image/')
          ))
        : []
      const excerpts = Array.isArray(value.excerpts)
        ? value.excerpts.slice(0, 100).filter((item) => (
            isRecord(item) && text(item.id, 128) && text(item.text, 4000)
          ))
        : []
      const thumbnailDataUrl = typeof value.thumbnailDataUrl === 'string' && value.thumbnailDataUrl.startsWith('data:image/')
        ? value.thumbnailDataUrl
        : undefined
      return {
        canvasWidth,
        canvasHeight,
        strokes,
        imageLayers,
        excerpts,
        ...(thumbnailDataUrl ? { thumbnailDataUrl } : {})
      }
    }
    default:
      throw new HttpError('invalid_payload', 400)
  }
}

export function sanitizeWidget(value) {
  if (!isRecord(value) || Object.keys(value).some((key) => !BASE_KEYS.has(key))) throw new HttpError('invalid_payload', 400)
  if (!text(value.id, 128) || !WIDGET_TYPES.has(value.type) || !text(value.title, 300)
    || ![2, 4].includes(value.cols) || ![1, 2, 4].includes(value.rows)
    || !WIDGET_STATUSES.has(value.status) || !['user', 'agent'].includes(value.creator)
    || typeof value.pinned !== 'boolean' || !isIsoDate(value.createdAt) || !isIsoDate(value.updatedAt)) {
    throw new HttpError('invalid_payload', 400)
  }
  return {
    id: value.id,
    type: value.type,
    title: value.title,
    cols: value.cols,
    rows: value.rows,
    wide: position(value.wide, value.cols, value.rows, 6),
    compact: position(value.compact, value.cols, value.rows, 4),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    status: value.status,
    creator: value.creator,
    pinned: value.pinned,
    content: sanitizeContent(value.type, value.content)
  }
}

function sanitizeSettings(value) {
  if (!isRecord(value)) throw new HttpError('invalid_payload', 400)
  if (!['light', 'dark', 'system'].includes(value.themeMode)
    || !['sidebar', 'floating', 'fullscreen'].includes(value.desktopChatMode)
    || typeof value.onboardingDismissed !== 'boolean' || typeof value.swapMobileActions !== 'boolean'
    || !['en', 'zh'].includes(value.language)
    || !integer(value.sidebarWidth, 320, 560)) {
    throw new HttpError('invalid_payload', 400)
  }
  return {
    themeMode: value.themeMode,
    desktopChatMode: value.desktopChatMode,
    onboardingDismissed: value.onboardingDismissed,
    swapMobileActions: value.swapMobileActions,
    language: value.language,
    sidebarWidth: value.sidebarWidth
  }
}

export function sanitizeWorkspace(value) {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== 'widgets' && key !== 'settings')
    || !Array.isArray(value.widgets) || value.widgets.length > MAX_WIDGETS) {
    throw new HttpError('invalid_payload', 400)
  }
  const ids = new Set()
  const widgets = value.widgets.map((widget) => {
    const sanitized = sanitizeWidget(widget)
    if (ids.has(sanitized.id)) throw new HttpError('invalid_payload', 400)
    ids.add(sanitized.id)
    return sanitized
  })
  const workspace = { widgets, settings: sanitizeSettings(value.settings) }
  if (new TextEncoder().encode(JSON.stringify(workspace)).byteLength > MAX_WORKSPACE_BYTES) {
    throw new HttpError('payload_too_large', 413)
  }
  return workspace
}

function isClientRevision(value) {
  return Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER
}

export function normalizeRevision(value) {
  const revision = typeof value === 'bigint' || typeof value === 'string' ? Number(value) : value
  if (!Number.isSafeInteger(revision) || revision < 0) throw new HttpError('database_unavailable', 503)
  return revision
}

export function validateWorkspacePayload(payload) {
  if (!isRecord(payload) || Object.keys(payload).some((key) => key !== 'workspace' && key !== 'revision')
    || !isClientRevision(payload.revision)) {
    throw new HttpError('invalid_payload', 400)
  }
  return { workspace: sanitizeWorkspace(payload.workspace), revision: payload.revision }
}

function databaseRows(result) {
  if (result?.error) {
    if (result.error.code === 'database_not_configured' || result.error.code === 'database_credential_rejected') {
      throw new HttpError(result.error.code, 503)
    }
    throw new HttpError('database_unavailable', 503)
  }
  return result?.data
}

export function createWorkspaceRepository(db) {
  const run = (operation) => Promise.resolve().then(operation).catch((error) => {
    if (error instanceof HttpError) throw error
    if (error?.code === 'database_not_configured' || error?.code === 'database_credential_rejected') {
      throw new HttpError(error.code, 503)
    }
    throw new HttpError('database_unavailable', 503)
  })

  return {
    get(ownerId) {
      return run(async () => {
        const found = databaseRows(await db.from('workspaces')
          .select('workspace,revision')
          .eq('owner_id', ownerId)
          .limit(1))
        const row = found?.[0]
        return { workspace: row?.workspace ?? null, revision: row ? normalizeRevision(row.revision) : 0 }
      })
    },
    put(ownerId, workspace, baseRevision, now) {
      return run(async () => {
        if (!isClientRevision(baseRevision)) throw new HttpError('invalid_payload', 400)
        const updatedAt = now.toISOString()
        const nextRevision = baseRevision + 1
        let inserted
        if (baseRevision === 0) {
          inserted = databaseRows(await db.from('workspaces')
            .insertIfAbsent({
              owner_id: ownerId,
              workspace,
              revision: nextRevision,
              updated_at: updatedAt
            }, { onConflict: 'owner_id' })
            .select('updated_at,revision'))
        }
        if (inserted?.length) return { updatedAt: inserted[0].updated_at, revision: normalizeRevision(inserted[0].revision) }
        const updated = databaseRows(await db.from('workspaces')
          .update({ workspace, revision: nextRevision, updated_at: updatedAt })
          .eq('owner_id', ownerId)
          .eq('revision', baseRevision)
          .select('updated_at,revision'))
        if (!updated?.length) throw new HttpError('workspace_conflict', 409)
        return { updatedAt: updated[0].updated_at, revision: normalizeRevision(updated[0].revision) }
      })
    }
  }
}

export async function handleWorkspaceGet({ user, repository }) {
  return repository.get(user.id)
}

export async function handleWorkspacePut(payload, { user, repository, now }) {
  const { workspace, revision } = validateWorkspacePayload(payload)
  const timestamp = now instanceof Date ? now : new Date(now())
  if (!Number.isFinite(timestamp.getTime())) throw new HttpError('internal_error', 500)
  return { result: await repository.put(user.id, workspace, revision, timestamp) }
}
