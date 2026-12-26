import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, Outlet, createFileRoute } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { WorkspaceSummary } from '@personal-os/shared';
import { EmptyState, WorkspaceErrorState } from '@/components/WorkspaceChrome';
import { CenteredShell } from '@/components/shells/CenteredShell';
import { DashboardShell } from '@/components/shells/DashboardShell';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BuildingsIcon } from '@phosphor-icons/react';
import { ApiClientError, SESSION_QUERY_KEY, workspaceKeys } from '@/lib/api-client';
import {
  WorkspaceContext,
  rememberWorkspace,
  useBootstrapQuery,
  useSessionQuery,
} from '@/lib/workspace-context';

export const Route = createFileRoute('/w/$workspaceSlug')({
  component: WorkspaceLayout,
});

function WorkspaceLayout() {
  const { workspaceSlug } = Route.useParams();
  const { data, error, refetch } = useSessionQuery();
  const workspace = data?.workspaces.find((w) => w.slug === workspaceSlug);
  const [last, setLast] = useState<WorkspaceSummary | null>(null);
  if (workspace && workspace !== last) setLast(workspace);

  useEffect(() => {
    if (workspace) rememberWorkspace(workspace.id);
  }, [workspace]);

  if (workspace) {
    return (
      <WorkspaceContext value={workspace}>
        <AccessGuard>
          <DashboardShell>
            {/* Remount pages per workspace so form state never carries across tenants. */}
            <Fragment key={workspace.id}>
              <Outlet />
            </Fragment>
          </DashboardShell>
        </AccessGuard>
      </WorkspaceContext>
    );
  }

  // The workspace on screen was renamed: follow it to its new URL.
  const renamed =
    last?.slug === workspaceSlug ? data?.workspaces.find((w) => w.id === last.id) : undefined;
  if (renamed) {
    return (
      <Navigate
        to="/w/$workspaceSlug/settings"
        params={{ workspaceSlug: renamed.slug }}
        replace
      />
    );
  }

  return (
    <CenteredShell>
      {error ? (
        <WorkspaceErrorState error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : (
        <EmptyState
          icon={BuildingsIcon}
          title="Workspace not available"
          description="It may have been renamed, or you may no longer have access."
          action={<Button render={<Link to="/" />}>Go to your workspaces</Button>}
        />
      )}
    </CenteredShell>
  );
}

/** When the server says access is gone, drop the cached copy and re-read the membership list. */
function AccessGuard({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { data, error } = useBootstrapQuery();
  const workspaceId = data?.workspace.id;
  const lostAccess = error instanceof ApiClientError && error.code === 'WORKSPACE_NOT_FOUND';

  useEffect(() => {
    if (!lostAccess) return;
    void qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY }).then(() => {
      if (workspaceId) qc.removeQueries({ queryKey: workspaceKeys.all(workspaceId) });
    });
  }, [lostAccess, qc, workspaceId]);

  return children;
}
