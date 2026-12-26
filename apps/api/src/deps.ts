import { createDb, createWsDb, type AppDb } from '@personal-os/db';
import { createAuth } from './auth';
import type { Env } from './env';

export interface ResolvedSession {
  sessionId: string;
  user: { id: string; email: string; name: string; image?: string | null; timezone?: unknown };
}

/** External boundaries, injectable so tests can run the real routes against an in-process Postgres. */
export interface AppDeps {
  getDb: (env: Env) => AppDb;
  /** Interactive transaction. neon-http has none, so this opens a short-lived WebSocket pool. */
  transact: <T>(env: Env, fn: (tx: AppDb) => Promise<T>) => Promise<T>;
  getSession: (env: Env, headers: Headers) => Promise<ResolvedSession | null>;
}

export const defaultDeps: AppDeps = {
  getDb: (env) => createDb(env.DATABASE_URL),
  transact: async (env, fn) => {
    const { db, pool } = createWsDb(env.DATABASE_URL);
    try {
      return await db.transaction((tx) => fn(tx));
    } finally {
      await pool.end();
    }
  },
  getSession: async (env, headers) => {
    const result = await createAuth(env).api.getSession({ headers });
    return result ? { sessionId: result.session.id, user: result.user } : null;
  },
};
