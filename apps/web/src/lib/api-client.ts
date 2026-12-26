import type {
  ApiErrorBody,
  AssignableWorkspaceRole,
  BootstrapPayload,
  CreatedInvitation,
  InvitationPreview,
  SessionPayload,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceSummary,
} from '@personal-os/shared';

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

export const SESSION_QUERY_KEY = ['session'] as const;

/** Every workspace-scoped cache entry sits under its workspace ID, so tenants never share a key. */
export const workspaceKeys = {
  all: (workspaceId: string) => ['workspace', workspaceId] as const,
  bootstrap: (workspaceId: string) => ['workspace', workspaceId, 'bootstrap'] as const,
  members: (workspaceId: string) => ['workspace', workspaceId, 'members'] as const,
  invitations: (workspaceId: string) => ['workspace', workspaceId, 'invitations'] as const,
};

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export function fetchSession(): Promise<SessionPayload> {
  return apiFetch<SessionPayload>('/api/session');
}

export function fetchBootstrap(workspaceId: string): Promise<BootstrapPayload> {
  return apiFetch<BootstrapPayload>(`/api/workspaces/${workspaceId}/bootstrap`);
}

export function createWorkspace(input: {
  id: string;
  name: string;
  slug: string;
}): Promise<WorkspaceSummary> {
  return apiFetch('/api/workspaces', json('POST', input));
}

export function updateWorkspace(
  workspaceId: string,
  patch: { name?: string; slug?: string },
): Promise<WorkspaceSummary> {
  return apiFetch(`/api/workspaces/${workspaceId}`, json('PATCH', patch));
}

export function fetchMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  return apiFetch(`/api/workspaces/${workspaceId}/members`);
}

export function updateMemberRole(
  workspaceId: string,
  userId: string,
  role: AssignableWorkspaceRole,
): Promise<{ userId: string; role: AssignableWorkspaceRole }> {
  return apiFetch(`/api/workspaces/${workspaceId}/members/${userId}`, json('PATCH', { role }));
}

export function removeMember(workspaceId: string, userId: string): Promise<{ removed: boolean }> {
  return apiFetch(`/api/workspaces/${workspaceId}/members/${userId}`, json('DELETE'));
}

export function transferOwnership(
  workspaceId: string,
  userId: string,
): Promise<{ ownerId: string }> {
  return apiFetch(`/api/workspaces/${workspaceId}/transfer-ownership`, json('POST', { userId }));
}

export function fetchInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
  return apiFetch(`/api/workspaces/${workspaceId}/invitations`);
}

export function createInvitation(
  workspaceId: string,
  input: { email: string; role: AssignableWorkspaceRole },
): Promise<CreatedInvitation> {
  return apiFetch(`/api/workspaces/${workspaceId}/invitations`, json('POST', input));
}

export function revokeInvitation(
  workspaceId: string,
  invitationId: string,
): Promise<{ revoked: boolean }> {
  return apiFetch(`/api/workspaces/${workspaceId}/invitations/${invitationId}`, json('DELETE'));
}

export function previewInvitation(token: string): Promise<InvitationPreview> {
  return apiFetch('/api/invitations/preview', json('POST', { token }));
}

export function acceptInvitation(token: string): Promise<WorkspaceSummary> {
  return apiFetch('/api/invitations/accept', json('POST', { token }));
}

export function updateTimezone(timezone: string): Promise<{ timezone: string }> {
  return apiFetch('/api/settings/timezone', json('PATCH', { timezone }));
}
