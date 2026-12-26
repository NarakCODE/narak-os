import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { user } from '@personal-os/db';
import { generateId, timeZoneSchema, type SessionPayload } from '@personal-os/shared';
import { createAuth, isAuthConfigured } from './auth';
import { defaultDeps, type AppDeps } from './deps';
import type { AppEnv } from './env';
import { AppError } from './lib/errors';
import { isR2Configured } from './lib/r2';
import { jsonBody } from './lib/validate';
import { errorResponse, requireSession } from './middleware/auth';
import { invitationRoutes } from './routes/invitations';
import { workspaceRoutes } from './routes/workspaces';
import { listWorkspaces } from './services/workspaces';

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) {
    diff |= ab[i]! ^ bb[i]!;
  }
  return diff === 0;
}

function parseAllowedTelegramIds(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export function createApp(overrides: Partial<AppDeps> = {}) {
  const deps: AppDeps = { ...defaultDeps, ...overrides };
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    const requestId = c.req.header('x-request-id') ?? generateId();
    c.set('requestId', requestId);
    c.set('sessionUser', null);
    c.set('sessionId', null);
    await next();
    c.header('x-request-id', requestId);
    c.header('x-content-type-options', 'nosniff');
    c.header('x-frame-options', 'DENY');
    c.header('referrer-policy', 'same-origin');
  });

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return errorResponse(err.status, err.code, err.message, err.fieldErrors);
    }
    console.error(`[${c.get('requestId')}] unhandled error`, err);
    return errorResponse(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
  });

  app.notFound((c) => {
    if (c.req.path.startsWith('/api/')) {
      return errorResponse(404, 'NOT_FOUND', 'Endpoint not found.');
    }
    return errorResponse(404, 'NOT_FOUND', 'Resource not found.');
  });

  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      service: 'personal-os-api',
      authConfigured: isAuthConfigured(c.env),
      r2Configured: isR2Configured(c.env),
    }),
  );

  app.all('/api/auth/*', async (c) => {
    if (!isAuthConfigured(c.env)) {
      return errorResponse(503, 'AUTH_UNCONFIGURED', 'Authentication environment is not configured.');
    }
    const auth = createAuth(c.env);
    return auth.handler(c.req.raw);
  });

  app.post('/api/webhooks/telegram', async (c) => {
    const expectedSecret = c.env.TELEGRAM_WEBHOOK_SECRET;
    if (!expectedSecret) {
      return errorResponse(503, 'TELEGRAM_UNCONFIGURED', 'Telegram webhook secret is not configured.');
    }
    const providedSecret = c.req.header('x-telegram-bot-api-secret-token') ?? '';
    if (!constantTimeEqual(providedSecret, expectedSecret)) {
      return errorResponse(401, 'INVALID_WEBHOOK_SECRET', 'Invalid Telegram webhook secret.');
    }
    const payload = (await c.req.json().catch(() => null)) as {
      message?: { from?: { id?: number | string }; text?: string };
    } | null;
    const senderId = payload?.message?.from?.id !== undefined ? String(payload.message.from.id) : '';
    const allowedIds = parseAllowedTelegramIds(c.env.TELEGRAM_ALLOWED_USER_IDS);
    if (!senderId || !allowedIds.has(senderId)) {
      return c.json({ ok: true, ignored: true });
    }
    return c.json({ ok: true, queued: false, milestone: 'm4-pending' }, 202);
  });

  const sessionGate = requireSession(deps);
  app.use('/api/*', async (c, next) => {
    if (
      c.req.path === '/api/health' ||
      c.req.path.startsWith('/api/auth/') ||
      c.req.path === '/api/webhooks/telegram'
    ) {
      return next();
    }
    return sessionGate(c, next);
  });

  app.get('/api/session', async (c) => {
    const sessionUser = c.get('sessionUser')!;
    const payload: SessionPayload = {
      user: sessionUser,
      workspaces: await listWorkspaces(c.get('db'), sessionUser.id),
    };
    return c.json(payload);
  });

  app.route('/api/workspaces', workspaceRoutes(deps));
  app.route('/api/invitations', invitationRoutes(deps));

  app.patch(
    '/api/settings/timezone',
    jsonBody(z.object({ timezone: timeZoneSchema })),
    async (c) => {
      const { timezone } = c.req.valid('json');
      await c
        .get('db')
        .update(user)
        .set({ timezone, updatedAt: new Date() })
        .where(eq(user.id, c.get('sessionUser')!.id));
      return c.json({ timezone });
    },
  );

  app.all('*', (c) => {
    if (c.req.path.startsWith('/api/')) {
      return errorResponse(404, 'NOT_FOUND', 'Endpoint not found.');
    }
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return errorResponse(404, 'NOT_FOUND', 'Resource not found.');
  });

  return app;
}

export default createApp();
