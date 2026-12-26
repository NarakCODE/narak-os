import type { Context } from 'hono';
import type { AppEnv } from '../env';

/** Structured event for Workers Logs. Pass IDs and codes only: no emails, tokens, or content. */
export function logEvent(
  c: Context<AppEnv>,
  event: string,
  fields: Record<string, string | number | boolean | null> = {},
): void {
  console.log(
    JSON.stringify({
      event,
      requestId: c.get('requestId'),
      userId: c.get('sessionUser')?.id ?? null,
      ...fields,
    }),
  );
}
