import { createMiddleware } from 'hono/factory';
import { createAuth, isAuthConfigured } from '../auth';
import type { AppEnv } from '../env';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ApiErrorBody } from '@personal-os/shared';
import { DEFAULT_TIMEZONE } from '@personal-os/shared';

export function errorResponse(
  status: ContentfulStatusCode,
  code: string,
  message: string,
  fieldErrors?: Record<string, string[]>,
): Response {
  const body: ApiErrorBody = {
    error: fieldErrors ? { code, message, fieldErrors } : { code, message },
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  if (!isAuthConfigured(c.env)) {
    return errorResponse(503, 'AUTH_UNCONFIGURED', 'Authentication environment is not configured.');
  }
  const auth = createAuth(c.env);
  const result = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!result) {
    return errorResponse(401, 'UNAUTHORIZED', 'Sign in is required.');
  }
  const ownerEmail = c.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || result.user.email.trim().toLowerCase() !== ownerEmail) {
    return errorResponse(403, 'FORBIDDEN', 'Account is not authorized for this workspace.');
  }

  const timezone =
    'timezone' in result.user && typeof result.user.timezone === 'string'
      ? result.user.timezone
      : (c.env.DEFAULT_TIMEZONE ?? DEFAULT_TIMEZONE);

  c.set('sessionUser', {
    id: result.user.id,
    email: result.user.email,
    name: result.user.name,
    image: result.user.image ?? null,
    timezone,
  });
  c.set('sessionId', result.session.id);
  await next();
});
