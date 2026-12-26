import { createContext, use, useCallback } from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { WorkspaceSummary } from '@personal-os/shared';
import { SESSION_QUERY_KEY, fetchBootstrap, fetchSession, workspaceKeys } from './api-client';
import { shouldRetryQuery, toWorkspaceRoute } from './workspace-meta';

const LAST_WORKSPACE_KEY = 'personal-os-last-workspace';

export const WorkspaceContext = createContext<WorkspaceSummary | null>(null);

/** The workspace named by the URL. Only valid under `/w/$workspaceSlug`. */
export function useWorkspace(): WorkspaceSummary {
  const workspace = use(WorkspaceContext);
  if (!workspace) throw new Error('useWorkspace must be used inside a workspace route');
  return workspace;
}

export function useSessionQuery() {
  return useQuery({ queryKey: SESSION_QUERY_KEY, queryFn: fetchSession, retry: shouldRetryQuery });
}

export function useBootstrapQuery() {
  const { id } = useWorkspace();
  return useQuery({
    queryKey: workspaceKeys.bootstrap(id),
    queryFn: () => fetchBootstrap(id),
    retry: shouldRetryQuery,
  });
}

/** Opens another workspace on the same section, e.g. Inbox to Inbox. */
export function useSwitchWorkspace(): (target: WorkspaceSummary) => void {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return useCallback(
    (target) => {
      void navigate({ to: toWorkspaceRoute(pathname), params: { workspaceSlug: target.slug } });
    },
    [navigate, pathname],
  );
}

/** A convenience for picking where `/` lands. Access is always decided by the server. */
export function rememberWorkspace(workspaceId: string): void {
  try {
    localStorage.setItem(LAST_WORKSPACE_KEY, workspaceId);
  } catch {
    // Ignore storage write errors in restricted browsing modes.
  }
}

export function pickLandingWorkspace(workspaces: WorkspaceSummary[]): WorkspaceSummary | undefined {
  let lastId: string | null = null;
  try {
    lastId = localStorage.getItem(LAST_WORKSPACE_KEY);
  } catch {
    // Fall through to the first workspace.
  }
  return workspaces.find((w) => w.id === lastId) ?? workspaces[0];
}
