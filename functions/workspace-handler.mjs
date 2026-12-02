import { HttpError, isRecord } from './agent-handler.mjs'
import { MAX_WORKSPACE_BYTES, validateWorkspace } from './workspace-schema.mjs'

export { MAX_WORKSPACE_BYTES }
export const sanitizeWorkspace = validateWorkspace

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
