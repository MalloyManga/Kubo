import { HttpError, isRecord } from './agent-handler.mjs'

const STORAGE_PATH = 'demo/workspace.json'
const CARD_TYPES = new Set(['schedule', 'clock-course', 'todo', 'note', 'link', 'image', 'github', 'handwriting'])
const SIZE_PRESETS = new Set(['xs', 'sm', 'strip', 'md', 'tall', 'lg'])
const GITHUB_VARIANTS = new Set(['contributions-small', 'contributions-large', 'pr-count', 'pr-list-medium', 'pr-list-large'])
const CARD_KEYS = new Set([
  'id', 'type', 'title', 'x', 'y', 'width', 'height', 'colSpan', 'mobileColStart', 'sizePreset',
  'createdAt', 'updatedAt', 'scheduleEntries', 'todoNote', 'todoItems', 'noteText', 'linkUrl',
  'bookmarkPreview', 'imageDataUrl', 'summary', 'monitoringRequested', 'monitoringActive', 'githubVariant',
  'githubUsername', 'githubConnected', 'githubContributionDays', 'githubContributionCount',
  'githubPullRequestCount', 'githubPullRequests', 'githubUpdatedAt', 'handwritingData'
])

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function stringValue(value, maxLength, allowEmpty = true) {
  return typeof value === 'string' && value.length <= maxLength && (allowEmpty || value.trim().length > 0)
}

function validateCard(value) {
  if (!isRecord(value)
    || !stringValue(value.id, 128, false)
    || !CARD_TYPES.has(value.type)
    || !stringValue(value.title, 500, false)
    || !finiteNumber(value.x) || !finiteNumber(value.y)
    || !finiteNumber(value.width) || !finiteNumber(value.height)
    || value.width <= 0 || value.height <= 0) {
    throw new HttpError('invalid_payload', 400)
  }
  const card = Object.fromEntries(Object.entries(value).filter(([key]) => CARD_KEYS.has(key)))
  if (card.sizePreset !== undefined && !SIZE_PRESETS.has(card.sizePreset)) throw new HttpError('invalid_payload', 400)
  if (card.githubVariant !== undefined && !GITHUB_VARIANTS.has(card.githubVariant)) throw new HttpError('invalid_payload', 400)
  if (card.linkUrl !== undefined && card.linkUrl !== '' && (typeof card.linkUrl !== 'string' || !/^https?:\/\//i.test(card.linkUrl))) {
    throw new HttpError('invalid_payload', 400)
  }
  if (card.imageDataUrl !== undefined && card.imageDataUrl !== '' && (typeof card.imageDataUrl !== 'string' || !card.imageDataUrl.startsWith('data:image/'))) {
    throw new HttpError('invalid_payload', 400)
  }
  return card
}

function validateSettings(value) {
  if (!isRecord(value)) throw new HttpError('invalid_payload', 400)
  const settings = {
    gridSnap: value.gridSnap === true,
    layoutMode: ['auto', 'freeform', 'grid'].includes(value.layoutMode) ? value.layoutMode : 'auto',
    zoom: finiteNumber(value.zoom) ? Math.min(1.6, Math.max(0.6, value.zoom)) : 1,
    panX: finiteNumber(value.panX) ? value.panX : 0,
    panY: finiteNumber(value.panY) ? value.panY : 0,
    onboardingDismissed: value.onboardingDismissed === true,
    swapMobileActions: value.swapMobileActions === true,
    showWindowsSearch: value.showWindowsSearch !== false,
    desktopChatMode: ['sidebar', 'floating', 'fullscreen'].includes(value.desktopChatMode) ? value.desktopChatMode : 'sidebar',
    themeMode: ['light', 'dark', 'system'].includes(value.themeMode) ? value.themeMode : 'light',
    language: ['auto', 'en', 'zh'].includes(value.language) ? value.language : 'auto',
    personality: isRecord(value.personality)
      ? { energy: Number.isFinite(value.personality.energy) ? Math.max(0, Math.min(3, Math.round(value.personality.energy))) : 1 }
      : { energy: 1 }
  }
  return settings
}

function validateRegion(value) {
  if (value === null || value === undefined) return null
  if (!isRecord(value)
    || !finiteNumber(value.x) || !finiteNumber(value.y)
    || !finiteNumber(value.width) || !finiteNumber(value.height)
    || value.width <= 0 || value.height <= 0) {
    throw new HttpError('invalid_payload', 400)
  }
  return { x: value.x, y: value.y, width: value.width, height: value.height }
}

export function validateDemoWorkspace(value) {
  if (!isRecord(value) || !Array.isArray(value.cards) || value.cards.length > 500) {
    throw new HttpError('invalid_payload', 400)
  }
  const cards = value.cards.map(validateCard)
  if (new Set(cards.map((card) => card.id)).size !== cards.length) throw new HttpError('invalid_payload', 400)
  return {
    cards,
    settings: validateSettings(value.settings),
    kuborWorkspace: validateRegion(value.kuborWorkspace)
  }
}

export async function handleDemoWorkspaceGet({ storage }) {
  if (!storage) throw new HttpError('service_not_configured', 503)
  try {
    const response = await storage.download(STORAGE_PATH)
    if (response.status === 404) return { workspace: null, updatedAt: null }
    if (!response.ok) throw new Error('storage_unavailable')
    const value = await response.json()
    return {
      workspace: validateDemoWorkspace(value.workspace),
      updatedAt: stringValue(value.updatedAt, 100) ? value.updatedAt : null
    }
  } catch (error) {
    if (error instanceof HttpError) throw error
    if (error?.status === 404 || error?.code === 'not_found') return { workspace: null, updatedAt: null }
    throw new HttpError('storage_unavailable', 503)
  }
}

export async function handleDemoWorkspacePut({ payload, storage, isOwner }) {
  if (!storage) throw new HttpError('service_not_configured', 503)
  if (!isOwner) throw new HttpError('forbidden', 403)
  const workspace = validateDemoWorkspace(payload?.workspace)
  const updatedAt = new Date().toISOString()
  try {
    await storage.upload(STORAGE_PATH, new TextEncoder().encode(JSON.stringify({ workspace, updatedAt })), {
      contentType: 'application/json',
      upsert: true
    })
  } catch {
    throw new HttpError('storage_unavailable', 503)
  }
  return { workspace, updatedAt }
}
