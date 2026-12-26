import { useEffect } from 'react';
import { Navigate, createFileRoute } from '@tanstack/react-router';
import { CreateWorkspaceForm } from '@/components/CreateWorkspaceForm';
import { WorkspaceErrorState } from '@/components/WorkspaceChrome';
import { CenteredShell } from '@/components/shells/CenteredShell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiClientError } from '@/lib/api-client';
import { formatPageTitle } from '@/lib/brand';
import { pickLandingWorkspace, useSessionQuery } from '@/lib/workspace-context';

export const Route = createFileRoute('/')({
  component: LandingPage,
});

function LandingPage() {
  const { data, error, refetch } = useSessionQuery();

  useEffect(() => {
    document.title = formatPageTitle('Workspaces');
  }, []);

  if (error instanceof ApiClientError && error.status === 401) return <Navigate to="/login" />;

  const landing = data && pickLandingWorkspace(data.workspaces);
  if (landing) {
    return <Navigate to="/w/$workspaceSlug" params={{ workspaceSlug: landing.slug }} replace />;
  }

  return (
    <CenteredShell>
      {error ? (
        <WorkspaceErrorState error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>
              <h1>Create your workspace</h1>
            </CardTitle>
            <CardDescription>
              You’re signed in as {data.user.email} and don’t belong to a workspace yet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateWorkspaceForm />
          </CardContent>
        </Card>
      )}
    </CenteredShell>
  );
}
