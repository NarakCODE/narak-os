import type { ApiErrorBody, BootstrapPayload } from '@personal-os/shared';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiClientError(
      res.status,
      body?.error?.code ?? 'HTTP_ERROR',
      body?.error?.message ?? `Request failed (${res.status})`,
      body?.error?.fieldErrors,
    );
  }
  return (await res.json()) as T;
}

export const BOOTSTRAP_QUERY_KEY = ['bootstrap'] as const;

export function fetchBootstrap(): Promise<BootstrapPayload> {
  return apiFetch<BootstrapPayload>('/api/bootstrap');
}

export function updateTimezone(timezone: string): Promise<{ timezone: string }> {
  return apiFetch<{ timezone: string }>('/api/settings/timezone', {
    method: 'PATCH',
    body: JSON.stringify({ timezone }),
  });
}
