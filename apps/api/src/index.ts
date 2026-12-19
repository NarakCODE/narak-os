import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, asc, desc, eq, isNull, lte, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import {
  areas,
  createDb,
  dailyLogs,
  inboxItems,
  notes,
  projects,
  tasks,
  user,
} from '@personal-os/db';
import {
  formatLocalDate,
  generateId,
  timeZoneSchema,
  type BootstrapPayload,
} from '@personal-os/shared';
import { createAuth, isAuthConfigured } from './auth';
import type { AppEnv } from './env';
import { isR2Configured } from './lib/r2';
import { errorResponse, requireSession } from './middleware/auth';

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

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    const requestId = c.req.header('x-request-id') ?? generateId();
    c.set('requestId', requestId);
    c.set('db', null);
    c.set('sessionUser', null);
    c.set('sessionId', null);
    await next();
    c.header('x-request-id', requestId);
    c.header('x-content-type-options', 'nosniff');
    c.header('x-frame-options', 'DENY');
    c.header('referrer-policy', 'same-origin');
  });

  app.onError((err, c) => {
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

  app.use('/api/*', async (c, next) => {
    if (
      c.req.path === '/api/health' ||
      c.req.path.startsWith('/api/auth/') ||
      c.req.path === '/api/webhooks/telegram'
    ) {
      return next();
    }
    return requireSession(c, next);
  });

  app.get('/api/bootstrap', async (c) => {
    const sessionUser = c.get('sessionUser')!;
    const db = createDb(c.env.DATABASE_URL);
    const serverDate = formatLocalDate(new Date(), sessionUser.timezone);

    const [areaRows, projectRows, taskRows, inboxRows, pinnedNoteRows, logRows] = await Promise.all([
      db
        .select({
          id: areas.id,
          name: areas.name,
          slug: areas.slug,
          colorToken: areas.colorToken,
          icon: areas.icon,
          sortKey: areas.sortKey,
        })
        .from(areas)
        .where(and(eq(areas.userId, sessionUser.id), isNull(areas.archivedAt)))
        .orderBy(asc(areas.sortKey)),
      db
        .select({
          id: projects.id,
          areaId: projects.areaId,
          title: projects.title,
          summary: projects.summary,
          status: projects.status,
          health: projects.health,
          targetDate: projects.targetDate,
          overviewNoteId: projects.overviewNoteId,
          sortKey: projects.sortKey,
          updatedAt: projects.updatedAt,
        })
        .from(projects)
        .where(
          and(
            eq(projects.userId, sessionUser.id),
            isNull(projects.deletedAt),
            isNull(projects.archivedAt),
          ),
        )
        .orderBy(asc(projects.sortKey)),
      db
        .select({
          id: tasks.id,
          projectId: tasks.projectId,
          parentTaskId: tasks.parentTaskId,
          title: tasks.title,
          description: tasks.description,
          status: tasks.status,
          priority: tasks.priority,
          dueDate: tasks.dueDate,
          scheduledDate: tasks.scheduledDate,
          completedAt: tasks.completedAt,
          recurrenceRule: tasks.recurrenceRule,
          sortKey: tasks.sortKey,
          updatedAt: tasks.updatedAt,
        })
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, sessionUser.id),
            isNull(tasks.deletedAt),
            or(
              and(ne(tasks.status, 'done'), ne(tasks.status, 'canceled')),
              lte(tasks.scheduledDate, serverDate),
            ),
          ),
        )
        .orderBy(asc(tasks.sortKey)),
      db
        .select({
          id: inboxItems.id,
          content: inboxItems.content,
          url: inboxItems.url,
          source: inboxItems.source,
          attachmentId: inboxItems.attachmentId,
          createdAt: inboxItems.createdAt,
        })
        .from(inboxItems)
        .where(
          and(
            eq(inboxItems.userId, sessionUser.id),
            isNull(inboxItems.triagedAt),
            isNull(inboxItems.deletedAt),
          ),
        )
        .orderBy(desc(inboxItems.createdAt)),
      db
        .select({
          id: notes.id,
          parentNoteId: notes.parentNoteId,
          projectId: notes.projectId,
          title: notes.title,
          isPinned: notes.isPinned,
          updatedAt: notes.updatedAt,
        })
        .from(notes)
        .where(
          and(
            eq(notes.userId, sessionUser.id),
            isNull(notes.deletedAt),
            eq(notes.isPinned, true),
          ),
        )
        .orderBy(desc(notes.updatedAt)),
      db
        .select({
          id: dailyLogs.id,
          logDate: dailyLogs.logDate,
          topThreeTaskIds: dailyLogs.topThreeTaskIds,
          morningIntention: dailyLogs.morningIntention,
          shutdownSummary: dailyLogs.shutdownSummary,
          contentJson: dailyLogs.contentJson,
          contentText: dailyLogs.contentText,
          updatedAt: dailyLogs.updatedAt,
        })
        .from(dailyLogs)
        .where(and(eq(dailyLogs.userId, sessionUser.id), eq(dailyLogs.logDate, serverDate)))
        .limit(1),
    ]);

    const todayRow = logRows[0];
    const payload: BootstrapPayload = {
      user: sessionUser,
      serverDate,
      areas: areaRows,
      projects: projectRows.map((p) => ({ ...p, updatedAt: p.updatedAt.toISOString() })),
      tasks: taskRows.map((t) => ({
        ...t,
        completedAt: t.completedAt ? t.completedAt.toISOString() : null,
        updatedAt: t.updatedAt.toISOString(),
      })),
      inbox: inboxRows.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() })),
      pinnedNotes: pinnedNoteRows.map((n) => ({ ...n, updatedAt: n.updatedAt.toISOString() })),
      todayLog: todayRow
        ? { ...todayRow, updatedAt: todayRow.updatedAt.toISOString() }
        : null,
    };

    return c.json(payload);
  });

  app.patch(
    '/api/settings/timezone',
    zValidator('json', z.object({ timezone: timeZoneSchema }), (res, _c) => {
      if (!res.success) {
        return errorResponse(400, 'VALIDATION_ERROR', 'Invalid timezone.', z.flattenError(res.error).fieldErrors);
      }
      return undefined;
    }),
    async (c) => {
      const sessionUser = c.get('sessionUser')!;
      const { timezone } = c.req.valid('json');
      const db = createDb(c.env.DATABASE_URL);
      await db
        .update(user)
        .set({ timezone, updatedAt: new Date() })
        .where(eq(user.id, sessionUser.id));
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
