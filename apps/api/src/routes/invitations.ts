import { Hono } from 'hono';
import { invitationTokenSchema } from '@personal-os/shared';
import type { AppDeps } from '../deps';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';
import { logEvent } from '../lib/log';
import { jsonBody } from '../lib/validate';
import { acceptInvitation, previewInvitation } from '../services/invitations';

/** Invitee side. Tokens travel in the body so they stay out of API request logs. */
export function invitationRoutes(deps: AppDeps) {
  const routes = new Hono<AppEnv>();

  routes.post('/preview', jsonBody(invitationTokenSchema), async (c) =>
    c.json(await previewInvitation(c.get('db'), c.req.valid('json').token, c.get('sessionUser')!)),
  );

  routes.post('/accept', jsonBody(invitationTokenSchema), async (c) => {
    const { token } = c.req.valid('json');
    const actor = c.get('sessionUser')!;
    try {
      const { workspace, replayed } = await deps.transact(c.env, (tx) =>
        acceptInvitation(tx, token, actor),
      );
      logEvent(c, 'invitation.accepted', { workspaceId: workspace.id, replayed });
      return c.json(workspace);
    } catch (err) {
      if (err instanceof AppError) logEvent(c, 'invitation.rejected', { code: err.code });
      throw err;
    }
  });

  return routes;
}
