import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  areas,
  dailyLogs,
  inboxItems,
  notes,
  projects,
  schema,
  tasks,
  user,
  workspaceInvitations,
  type AppDb,
} from '@personal-os/db';
import {
  formatLocalDate,
  generateId,
  type ApiErrorBody,
  type BootstrapPayload,
  type CreatedInvitation,
  type SessionPayload,
  type WorkspaceMember,
  type WorkspaceSummary,
} from '@personal-os/shared';
import { canRegister } from '../auth';
import type { Env } from '../env';
import { createApp } from '../index';

const env: Env = {
  DATABASE_URL: 'postgres://unused',
  BETTER_AUTH_SECRET: 'x',
  BETTER_AUTH_URL: 'http://localhost:8787',
  OWNER_EMAIL: 'owner@example.com',
  GITHUB_CLIENT_ID: 'x',
  GITHUB_CLIENT_SECRET: 'x',
};

const db = drizzle({ client: new PGlite(), schema }) as unknown as AppDb;
type Person = typeof user.$inferSelect;
const people = new Map<string, Person>();

// Real routes, middleware, SQL, and migrations; only the session cookie lookup is faked.
const app = createApp({
  getDb: () => db,
  transact: (_env, fn) => db.transaction((tx) => fn(tx)),
  getSession: async (_env, headers) => {
    const person = people.get(headers.get('x-test-user') ?? '');
    return person ? { sessionId: 's', user: person } : null;
  },
});

async function call<T = unknown>(as: Person | null, method: string, path: string, body?: unknown) {
  const res = await app.request(
    path,
    {
      method,
      headers: {
        ...(as ? { 'x-test-user': as.id } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
  const json = (await res.json()) as T & Partial<ApiErrorBody>;
  return { status: res.status, json, code: json?.error?.code };
}

async function person(name: string): Promise<Person> {
  const id = generateId();
  const [row] = await db
    .insert(user)
    .values({ id, name, email: `${name}-${id}@example.com`, emailVerified: true })
    .returning();
  people.set(id, row!);
  return row!;
}

async function workspace(owner: Person, name = 'Acme'): Promise<WorkspaceSummary> {
  const slug = `ws-${generateId()}`;
  const res = await call<WorkspaceSummary>(owner, 'POST', '/api/workspaces', { name, slug });
  expect(res.status).toBe(201);
  return res.json;
}

async function invite(by: Person, ws: WorkspaceSummary, email: string, role = 'member') {
  return call<CreatedInvitation>(by, 'POST', `/api/workspaces/${ws.id}/invitations`, { email, role });
}

const accept = (as: Person, token: string) =>
  call<WorkspaceSummary>(as, 'POST', '/api/invitations/accept', { token });

async function join(owner: Person, ws: WorkspaceSummary, who: Person, role = 'member') {
  const { json } = await invite(owner, ws, who.email, role);
  expect((await accept(who, json.token)).status).toBe(200);
}

const roles = async (as: Person, ws: WorkspaceSummary) =>
  Object.fromEntries(
    (await call<WorkspaceMember[]>(as, 'GET', `/api/workspaces/${ws.id}/members`)).json.map((m) => [
      m.userId,
      m.role,
    ]),
  );

beforeAll(async () => {
  await migrate(db as never, { migrationsFolder: '../../packages/db/migrations' });
});

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('workspace creation and settings', () => {
  it('makes the creator Owner and supports several memberships per account', async () => {
    const ana = await person('ana');
    const first = await workspace(ana, 'First');
    const second = await workspace(ana, 'Second');
    expect(first.role).toBe('owner');
    const { json } = await call<SessionPayload>(ana, 'GET', '/api/session');
    expect(json.user.id).toBe(ana.id);
    expect(json.workspaces.map((w) => w.id)).toEqual([first.id, second.id]);
  });

  it('rejects taken and malformed slugs with a field error', async () => {
    const ana = await person('ana');
    const ben = await person('ben');
    const { slug } = await workspace(ana);
    const taken = await call(ben, 'POST', '/api/workspaces', { name: 'Mine', slug });
    expect([taken.status, taken.code]).toEqual([409, 'SLUG_TAKEN']);
    expect(taken.json.error?.fieldErrors?.slug).toHaveLength(1);
    const bad = await call(ben, 'POST', '/api/workspaces', { name: 'Mine', slug: 'No Spaces' });
    expect([bad.status, bad.code]).toEqual([400, 'VALIDATION_ERROR']);
    expect((await call<SessionPayload>(ben, 'GET', '/api/session')).json.workspaces).toEqual([]);
  });

  it('returns the same workspace when a create is retried, but not to someone else', async () => {
    const ana = await person('ana');
    const body = { id: generateId(), name: 'Retry', slug: `retry-${generateId()}` };
    expect((await call(ana, 'POST', '/api/workspaces', body)).status).toBe(201);
    const again = await call<WorkspaceSummary>(ana, 'POST', '/api/workspaces', body);
    expect([again.status, again.json.id]).toEqual([200, body.id]);
    const ben = await person('ben');
    const stolen = await call(ben, 'POST', '/api/workspaces', { ...body, slug: `x-${generateId()}` });
    expect(stolen.status).toBe(409);
  });

  it('updates name and slug', async () => {
    const ana = await person('ana');
    const ws = await workspace(ana);
    const slug = `new-${generateId()}`;
    const res = await call(ana, 'PATCH', `/api/workspaces/${ws.id}`, { name: 'Renamed', slug });
    expect(res.json).toEqual({ id: ws.id, name: 'Renamed', slug, role: 'owner' });
    expect((await call(ana, 'PATCH', `/api/workspaces/${ws.id}`, {})).status).toBe(400);
  });
});

describe('tenant isolation', () => {
  const workspaceRoutes = app.routes.filter(
    (r) => r.method !== 'ALL' && r.path.startsWith('/api/workspaces/:workspaceId'),
  );
  const surfaces = [...new Set(workspaceRoutes.map((r) => `${r.method} ${r.path}`))];

  it('covers a non-empty set of routes', () => {
    expect(surfaces.length).toBeGreaterThanOrEqual(9);
  });

  // Enumerated from the router, so new workspace routes are covered automatically.
  it.each(surfaces)('%s is closed to outsiders and anonymous callers', async (surface) => {
    const [method, pattern] = surface.split(' ') as [string, string];
    const ana = await person('ana');
    const outsider = await person('outsider');
    await workspace(outsider);
    const ws = await workspace(ana);
    const path = pattern
      .replace(':workspaceId', ws.id)
      .replace(':userId', outsider.id)
      .replace(':invitationId', generateId());
    const body = method === 'GET' || method === 'DELETE' ? undefined : {};
    const denied = await call(outsider, method, path, body);
    expect([denied.status, denied.code]).toEqual([404, 'WORKSPACE_NOT_FOUND']);
    expect((await call(null, method, path, body)).status).toBe(401);
  });

  it('answers the same for unknown, malformed, and foreign workspace IDs', async () => {
    const ana = await person('ana');
    const foreign = await workspace(await person('ben'));
    const answers = await Promise.all(
      [generateId(), 'not-a-uuid', foreign.id].map((id) =>
        call(ana, 'GET', `/api/workspaces/${id}/bootstrap`),
      ),
    );
    expect(new Set(answers.map((a) => JSON.stringify([a.status, a.json]))).size).toBe(1);
  });

  it('bootstraps only the selected workspace, and keeps inbox and daily log private', async () => {
    const ana = await person('ana');
    const ben = await person('ben');
    const a = await workspace(ana, 'A');
    const b = await workspace(ana, 'B');
    await join(ana, a, ben);
    const logDate = formatLocalDate(new Date(), ana.timezone);

    for (const ws of [a, b]) {
      const own = { workspaceId: ws.id, userId: ana.id };
      await db.insert(areas).values({ ...own, name: ws.name, slug: 'eng', sortKey: 'a0' });
      await db.insert(projects).values({ ...own, title: ws.name, sortKey: 'a0' });
      await db.insert(tasks).values({ ...own, title: ws.name, sortKey: 'a0' });
      await db.insert(notes).values({ ...own, title: ws.name, isPinned: true });
      await db.insert(inboxItems).values({ ...own, content: ws.name });
      await db.insert(dailyLogs).values({ ...own, logDate, morningIntention: ws.name });
    }

    const load = async (as: Person, ws: WorkspaceSummary) => {
      const { json } = await call<BootstrapPayload>(as, 'GET', `/api/workspaces/${ws.id}/bootstrap`);
      return {
        workspace: json.workspace,
        areas: json.areas.map((x) => x.name),
        projects: json.projects.map((x) => x.title),
        tasks: json.tasks.map((x) => x.title),
        notes: json.pinnedNotes.map((x) => x.title),
        inbox: json.inbox.map((x) => x.content),
        log: json.todayLog?.morningIntention ?? null,
      };
    };
    const all = (n: string) => ({ areas: [n], projects: [n], tasks: [n], notes: [n] });
    expect(await load(ana, a)).toEqual({ workspace: a, ...all('A'), inbox: ['A'], log: 'A' });
    expect(await load(ana, b)).toEqual({ workspace: b, ...all('B'), inbox: ['B'], log: 'B' });
    expect(await load(ben, a)).toEqual({
      workspace: { ...a, role: 'member' },
      ...all('A'),
      inbox: [],
      log: null,
    });
  });

  it('cannot reach another workspace’s invitation or members through a workspace you run', async () => {
    const ana = await person('ana');
    const mallory = await person('mallory');
    const target = await workspace(ana);
    const own = await workspace(mallory);
    const { json: invitation } = await invite(ana, target, 'new@example.com');
    const revoke = await call(mallory, 'DELETE', `/api/workspaces/${own.id}/invitations/${invitation.id}`);
    expect(revoke.json).toEqual({ revoked: false });
    expect(
      (await call(ana, 'GET', `/api/workspaces/${target.id}/invitations`)).json,
    ).toHaveLength(1);
    const promote = await call(mallory, 'PATCH', `/api/workspaces/${own.id}/members/${ana.id}`, {
      role: 'member',
    });
    expect(promote.code).toBe('MEMBER_NOT_FOUND');
    expect(await roles(ana, target)).toEqual({ [ana.id]: 'owner' });
  });
});

describe('role permissions', () => {
  it('limits members to viewing and leaving', async () => {
    const [ana, ben, cy] = [await person('ana'), await person('ben'), await person('cy')];
    const ws = await workspace(ana);
    await join(ana, ws, ben);
    await join(ana, ws, cy);
    const base = `/api/workspaces/${ws.id}`;
    const attempts = await Promise.all([
      call(ben, 'PATCH', base, { name: 'Nope' }),
      call(ben, 'GET', `${base}/invitations`),
      call(ben, 'POST', `${base}/invitations`, { email: 'x@example.com' }),
      call(ben, 'PATCH', `${base}/members/${ben.id}`, { role: 'admin' }),
      call(ben, 'DELETE', `${base}/members/${cy.id}`),
      call(ben, 'POST', `${base}/transfer-ownership`, { userId: ben.id }),
    ]);
    expect(attempts.map((a) => [a.status, a.code])).toEqual(
      Array(attempts.length).fill([403, 'FORBIDDEN']),
    );
    expect((await call(ben, 'GET', `${base}/members`)).status).toBe(200);
    expect((await call(ben, 'DELETE', `${base}/members/${ben.id}`)).json).toEqual({ removed: true });
  });

  it('lets admins manage people but never the Owner', async () => {
    const [ana, ben, cy] = [await person('ana'), await person('ben'), await person('cy')];
    const ws = await workspace(ana);
    await join(ana, ws, ben, 'admin');
    await join(ben, ws, cy);
    const base = `/api/workspaces/${ws.id}`;
    expect((await call(ben, 'PATCH', `${base}/members/${cy.id}`, { role: 'admin' })).status).toBe(200);
    expect((await call(ben, 'PATCH', `${base}/members/${cy.id}`, { role: 'owner' })).status).toBe(400);
    expect((await call(ben, 'DELETE', `${base}/members/${ana.id}`)).code).toBe('OWNER_PROTECTED');
    expect(
      (await call(ben, 'PATCH', `${base}/members/${ana.id}`, { role: 'member' })).code,
    ).toBe('OWNER_PROTECTED');
    expect(
      (await call(ben, 'POST', `${base}/transfer-ownership`, { userId: ben.id })).status,
    ).toBe(403);
    expect(await roles(ana, ws)).toEqual({ [ana.id]: 'owner', [ben.id]: 'admin', [cy.id]: 'admin' });
  });

  it('requires a transfer before the Owner can leave', async () => {
    const [ana, ben, outsider] = [await person('ana'), await person('ben'), await person('out')];
    const ws = await workspace(ana);
    await join(ana, ws, ben);
    const base = `/api/workspaces/${ws.id}`;
    expect((await call(ana, 'DELETE', `${base}/members/${ana.id}`)).code).toBe('OWNER_PROTECTED');

    const toOutsider = await call(ana, 'POST', `${base}/transfer-ownership`, { userId: outsider.id });
    expect(toOutsider.code).toBe('MEMBER_NOT_FOUND');
    expect(await roles(ana, ws)).toEqual({ [ana.id]: 'owner', [ben.id]: 'member' });

    expect(
      (await call(ana, 'POST', `${base}/transfer-ownership`, { userId: ben.id })).status,
    ).toBe(200);
    expect(await roles(ben, ws)).toEqual({ [ben.id]: 'owner', [ana.id]: 'admin' });
    expect((await call(ana, 'DELETE', `${base}/members/${ana.id}`)).status).toBe(200);
  });

  it('revokes only this workspace on removal, takes effect at once, and is retry-safe', async () => {
    const [ana, ben] = [await person('ana'), await person('ben')];
    const ws = await workspace(ana);
    const other = await workspace(ana);
    await join(ana, ws, ben);
    await join(ana, other, ben);
    const member = `/api/workspaces/${ws.id}/members/${ben.id}`;
    expect((await call(ana, 'DELETE', member)).json).toEqual({ removed: true });
    expect((await call(ana, 'DELETE', member)).json).toEqual({ removed: false });
    expect((await call(ben, 'GET', `/api/workspaces/${ws.id}/bootstrap`)).status).toBe(404);
    expect((await call(ben, 'GET', `/api/workspaces/${other.id}/bootstrap`)).status).toBe(200);
  });
});

describe('invitations', () => {
  it('joins with the invited role, replays safely, and cannot be reused after removal', async () => {
    const [ana, ben] = [await person('ana'), await person('ben')];
    const ws = await workspace(ana, 'Studio');
    const { status, json } = await invite(ana, ws, ben.email.toUpperCase(), 'admin');
    expect(status).toBe(201);

    const preview = await call(ben, 'POST', '/api/invitations/preview', { token: json.token });
    expect(preview.json).toMatchObject({ workspaceName: 'Studio', role: 'admin' });

    expect((await accept(ben, json.token)).json).toEqual({ ...ws, role: 'admin' });
    expect((await accept(ben, json.token)).json).toEqual({ ...ws, role: 'admin' });
    await call(ana, 'DELETE', `/api/workspaces/${ws.id}/members/${ben.id}`);
    expect((await accept(ben, json.token)).code).toBe('INVITATION_USED');
  });

  it('stores only a hash and never lists the token', async () => {
    const ana = await person('ana');
    const ws = await workspace(ana);
    const { json } = await invite(ana, ws, 'new@example.com');
    const [row] = await db
      .select()
      .from(workspaceInvitations)
      .where(eq(workspaceInvitations.id, json.id));
    expect(JSON.stringify(row)).not.toContain(json.token);
    const list = await call(ana, 'GET', `/api/workspaces/${ws.id}/invitations`);
    expect(JSON.stringify(list.json)).not.toMatch(/token/i);
  });

  it('refuses other accounts without naming the workspace', async () => {
    const [ana, ben, eve] = [await person('ana'), await person('ben'), await person('eve')];
    const ws = await workspace(ana, 'Secret Project');
    const { json } = await invite(ana, ws, ben.email);
    for (const action of ['preview', 'accept']) {
      const res = await call(eve, 'POST', `/api/invitations/${action}`, { token: json.token });
      expect([res.status, res.code]).toEqual([403, 'INVITATION_EMAIL_MISMATCH']);
      expect(JSON.stringify(res.json)).not.toContain('Secret');
    }
    expect((await accept(ben, json.token)).status).toBe(200);
  });

  it('rejects unknown, revoked, replaced, and expired links', async () => {
    const [ana, ben] = [await person('ana'), await person('ben')];
    const ws = await workspace(ana);
    expect((await accept(ben, 'nope')).code).toBe('INVITATION_NOT_FOUND');

    const replaced = (await invite(ana, ws, ben.email)).json;
    const revoked = (await invite(ana, ws, ben.email)).json;
    expect((await accept(ben, replaced.token)).code).toBe('INVITATION_REVOKED');
    await call(ana, 'DELETE', `/api/workspaces/${ws.id}/invitations/${revoked.id}`);
    expect((await accept(ben, revoked.token)).code).toBe('INVITATION_REVOKED');

    const expired = (await invite(ana, ws, ben.email)).json;
    await db
      .update(workspaceInvitations)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(workspaceInvitations.id, expired.id));
    expect((await accept(ben, expired.token)).code).toBe('INVITATION_EXPIRED');
    // An expired row must not block a fresh invitation.
    expect((await accept(ben, (await invite(ana, ws, ben.email)).json.token)).status).toBe(200);
    expect((await invite(ana, ws, ben.email)).code).toBe('ALREADY_MEMBER');
  });

  it('opens registration only to the owner and verified, currently invited addresses', async () => {
    const ana = await person('ana');
    const ws = await workspace(ana);
    const email = `invitee-${generateId()}@example.com`;
    const may = (e: string, emailVerified = true) =>
      canRegister(db, { email: e, emailVerified }, env.OWNER_EMAIL);

    expect(await may('Owner@Example.com')).toBe(true);
    expect(await may('owner@example.com', false)).toBe(false);
    expect(await may(email)).toBe(false);
    const { json } = await invite(ana, ws, email);
    expect(await may(email.toUpperCase())).toBe(true);
    expect(await may(email, false)).toBe(false);
    await call(ana, 'DELETE', `/api/workspaces/${ws.id}/invitations/${json.id}`);
    expect(await may(email)).toBe(false);
  });
});

it('logs denials without personal data', async () => {
  const ana = await person('ana');
  const ws = await workspace(await person('ben'));
  await call(ana, 'GET', `/api/workspaces/${ws.id}/bootstrap`);
  const lines = vi.mocked(console.log).mock.calls.map((args) => String(args[0]));
  const denial = lines.find((l) => l.includes('workspace.access_denied'));
  expect(JSON.parse(denial!)).toMatchObject({ userId: ana.id });
  expect(denial).not.toContain('@');
});
