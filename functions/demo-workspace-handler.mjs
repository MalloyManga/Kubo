import { HttpError } from './agent-handler.mjs'
import { validateWorkspace } from './workspace-schema.mjs'

const STORAGE_PATH = 'demo/workspace.json'

function stringValue(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength
}

export function validateDemoWorkspace(value) {
  return validateWorkspace(value)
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
