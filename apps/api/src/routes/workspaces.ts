import { Hono } from 'hono';
import {
  createInvitationSchema,
  createWorkspaceSchema,
  isUuid,
  transferOwnershipSchema,
  updateMemberSchema,
  updateWorkspaceSchema,
} from '@personal-os/shared';
import type { AppDeps } from '../deps';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';
import { logEvent } from '../lib/log';
import { jsonBody } from '../lib/validate';
import { requirePermission, requireWorkspace } from '../middleware/workspace';
import { loadBootstrap } from '../services/bootstrap';
import { createInvitation, listInvitations, revokeInvitation } from '../services/invitations';
import {
  changeMemberRole,
  createWorkspace,
  listMembers,
  removeMember,
  transferOwnership,
  updateWorkspace,
} from '../services/workspaces';

function uuidParam(value: string, code: string, message: string): string {
  if (!isUuid(value)) throw new AppError(404, code, message);
  return value;
}

const memberParam = (value: string) =>
  uuidParam(value, 'MEMBER_NOT_FOUND', 'That person is not a member of this workspace.');

export function workspaceRoutes(deps: AppDeps) {
  const routes = new Hono<AppEnv>();

  routes.post('/', jsonBody(createWorkspaceSchema), async (c) => {
    const actor = c.get('sessionUser')!;
    const input = c.req.valid('json');
    const { workspace, created } = await deps.transact(c.env, (tx) =>
      createWorkspace(tx, actor.id, input),
    );
    if (created) logEvent(c, 'workspace.created', { workspaceId: workspace.id });
    return c.json(workspace, created ? 201 : 200);
  });

  routes.use('/:workspaceId/*', requireWorkspace);

  routes.patch(
    '/:workspaceId',
    requirePermission('settings:manage'),
    jsonBody(updateWorkspaceSchema),
    async (c) => {
      const { id, role } = c.get('workspace');
      const updated = await updateWorkspace(c.get('db'), id, c.req.valid('json'));
      logEvent(c, 'workspace.updated', { workspaceId: id });
      return c.json({ ...updated, role });
    },
  );

  routes.get('/:workspaceId/bootstrap', async (c) => {
    const startedAt = Date.now();
    const workspace = c.get('workspace');
    const payload = await loadBootstrap(c.get('db'), workspace, c.get('sessionUser')!);
    logEvent(c, 'workspace.opened', {
      workspaceId: workspace.id,
      durationMs: Date.now() - startedAt,
    });
    return c.json(payload);
  });

  routes.get('/:workspaceId/members', async (c) =>
    c.json(await listMembers(c.get('db'), c.get('workspace').id)),
  );

  routes.patch(
    '/:workspaceId/members/:userId',
    requirePermission('members:manage'),
    jsonBody(updateMemberSchema),
    async (c) => {
      const { id } = c.get('workspace');
      const userId = memberParam(c.req.param('userId'));
      const { role } = c.req.valid('json');
      await changeMemberRole(c.get('db'), id, userId, role);
      logEvent(c, 'member.role_changed', { workspaceId: id, memberId: userId, role });
      return c.json({ userId, role });
    },
  );

  routes.delete(
    '/:workspaceId/members/:userId',
    // Anyone may remove themselves (leave); removing others needs members:manage.
    async (c, next) =>
      c.req.param('userId') === c.get('sessionUser')!.id
        ? next()
        : requirePermission('members:manage')(c, next),
    async (c) => {
      const { id } = c.get('workspace');
      const userId = memberParam(c.req.param('userId'));
      const { removed } = await removeMember(c.get('db'), id, userId);
      if (removed) logEvent(c, 'member.removed', { workspaceId: id, memberId: userId });
      return c.json({ removed });
    },
  );

  routes.post(
    '/:workspaceId/transfer-ownership',
    requirePermission('ownership:transfer'),
    jsonBody(transferOwnershipSchema),
    async (c) => {
      const { id } = c.get('workspace');
      const { userId } = c.req.valid('json');
      await deps.transact(c.env, (tx) =>
        transferOwnership(tx, id, c.get('sessionUser')!.id, userId),
      );
      logEvent(c, 'workspace.ownership_transferred', { workspaceId: id, memberId: userId });
      return c.json({ ownerId: userId });
    },
  );

  routes.get('/:workspaceId/invitations', requirePermission('members:manage'), async (c) =>
    c.json(await listInvitations(c.get('db'), c.get('workspace').id)),
  );

  routes.post(
    '/:workspaceId/invitations',
    requirePermission('members:manage'),
    jsonBody(createInvitationSchema),
    async (c) => {
      const { id } = c.get('workspace');
      const invitation = await deps.transact(c.env, (tx) =>
        createInvitation(tx, id, c.get('sessionUser')!.id, c.req.valid('json')),
      );
      logEvent(c, 'invitation.created', { workspaceId: id, invitationId: invitation.id });
      return c.json(invitation, 201);
    },
  );

  routes.delete(
    '/:workspaceId/invitations/:invitationId',
    requirePermission('members:manage'),
    async (c) => {
      const { id } = c.get('workspace');
      const invitationId = uuidParam(
        c.req.param('invitationId'),
        'INVITATION_NOT_FOUND',
        'Invitation not found.',
      );
      const { revoked } = await revokeInvitation(c.get('db'), id, invitationId);
      if (revoked) logEvent(c, 'invitation.revoked', { workspaceId: id, invitationId });
      return c.json({ revoked });
    },
  );

  return routes;
}
