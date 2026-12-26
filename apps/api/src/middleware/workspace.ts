import { createMiddleware } from 'hono/factory';
import { isUuid, roleCan, type WorkspacePermission } from '@personal-os/shared';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';
import { logEvent } from '../lib/log';
import { findWorkspaceForUser } from '../services/workspaces';

/**
 * Tenant gate for every `/api/workspaces/:workspaceId` route. Membership is read from the database
 * on each request, so removal takes effect immediately. Missing and forbidden workspaces look the
 * same to the caller. Handlers must scope queries with `c.get('workspace').id`.
 */
export const requireWorkspace = createMiddleware<AppEnv>(async (c, next) => {
  const workspaceId = c.req.param('workspaceId') ?? '';
  const workspace = isUuid(workspaceId)
    ? await findWorkspaceForUser(c.get('db'), workspaceId, c.get('sessionUser')!.id)
    : null;
  if (!workspace) {
    logEvent(c, 'workspace.access_denied', { path: c.req.path, method: c.req.method });
    throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found or you no longer have access.');
  }
  c.set('workspace', workspace);
  await next();
});

export function requirePermission(permission: WorkspacePermission) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const { id, role } = c.get('workspace');
    if (!roleCan(role, permission)) {
      logEvent(c, 'workspace.permission_denied', { workspaceId: id, role, permission });
      throw new AppError(403, 'FORBIDDEN', 'Your role does not allow this action.');
    }
    await next();
  });
}
