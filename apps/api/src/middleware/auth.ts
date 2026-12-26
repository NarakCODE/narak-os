import { createMiddleware } from 'hono/factory';
import { isAuthConfigured } from '../auth';
import type { AppDeps } from '../deps';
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

/** Who may hold an account is decided at registration (see auth.ts); this only proves identity. */
export function requireSession(deps: AppDeps) {
  return createMiddleware<AppEnv>(async (c, next) => {
    if (!isAuthConfigured(c.env)) {
      return errorResponse(503, 'AUTH_UNCONFIGURED', 'Authentication environment is not configured.');
    }
    const session = await deps.getSession(c.env, c.req.raw.headers);
    if (!session) {
      return errorResponse(401, 'UNAUTHORIZED', 'Sign in is required.');
    }
    const { user } = session;
    c.set('sessionUser', {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image ?? null,
      timezone:
        typeof user.timezone === 'string'
          ? user.timezone
          : (c.env.DEFAULT_TIMEZONE ?? DEFAULT_TIMEZONE),
    });
    c.set('sessionId', session.sessionId);
    c.set('db', deps.getDb(c.env));
    await next();
  });
}
