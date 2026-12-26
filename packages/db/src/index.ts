import { neon, Pool } from '@neondatabase/serverless';
import { drizzle as drizzleHttp, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import { drizzle as drizzleWs, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';

/** Any driver bound to this schema, including an open transaction. */
export type AppDb = PgDatabase<PgQueryResultHKT, typeof schema>;
export type HttpDb = NeonHttpDatabase<typeof schema>;
export type WsDb = NeonDatabase<typeof schema>;

export function createDb(databaseUrl: string): HttpDb {
  return drizzleHttp({ client: neon(databaseUrl), schema });
}

export function createWsDb(databaseUrl: string): { db: WsDb; pool: Pool } {
  const pool = new Pool({ connectionString: databaseUrl });
  return { db: drizzleWs({ client: pool, schema }), pool };
}

export { schema };
export * from './schema';
