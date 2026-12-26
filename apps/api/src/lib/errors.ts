import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Expected failure that maps to a JSON error response in `app.onError`. */
export class AppError extends Error {
  constructor(
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
    message: string,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/** Returns the violated constraint name for a Postgres unique violation, else null. */
export function uniqueViolation(err: unknown): string | null {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    const pg = current as Error & { code?: string; constraint?: string };
    if (pg.code === '23505') return pg.constraint ?? '';
    current = current.cause;
  }
  return null;
}
