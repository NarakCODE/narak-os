import { useEffect } from 'react';
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { WarningCircleIcon } from '@phosphor-icons/react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ApiClientError,
  SESSION_QUERY_KEY,
  acceptInvitation,
  previewInvitation,
} from '@/lib/api-client';
import { authClient } from '@/lib/auth-client';
import { formatPageTitle } from '@/lib/brand';
import { shouldRetryQuery } from '@/lib/workspace-meta';

export const Route = createFileRoute('/_auth/invite/$token')({
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const redirect = `/invite/${token}`;

  useEffect(() => {
    document.title = formatPageTitle('Workspace invitation');
  }, []);

  const preview = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => previewInvitation(token),
    retry: shouldRetryQuery,
    staleTime: 0,
  });

  const accept = useMutation({
    mutationFn: () => acceptInvitation(token),
    onSuccess: async (workspace) => {
      await qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
      await navigate({ to: '/w/$workspaceSlug', params: { workspaceSlug: workspace.slug } });
    },
  });

  async function switchAccount() {
    await authClient.signOut();
    qc.clear();
    await navigate({ to: '/login', search: { redirect } });
  }

  const error = accept.error ?? preview.error;
  const code = error instanceof ApiClientError ? error.code : null;
  const needsSignIn = code === 'UNAUTHORIZED';

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>
          <h1 className="font-heading text-lg font-semibold leading-[1.2] tracking-[-0.02em] text-foreground">
            {preview.data ? `Join ${preview.data.workspaceName}` : 'Workspace invitation'}
          </h1>
        </CardTitle>
        <CardDescription>
          {preview.data
            ? `You’ve been invited as ${preview.data.role === 'admin' ? 'an Admin' : 'a Member'}.`
            : needsSignIn
              ? 'Sign in with the account that was invited to continue.'
              : error
                ? 'Ask the person who invited you if you need a new link.'
                : 'Checking your invitation…'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {error && !needsSignIn && (
          <Alert variant="destructive">
            <WarningCircleIcon aria-hidden="true" />
            <AlertTitle>Invitation can’t be used</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}

        {needsSignIn ? (
          <Button size="lg" render={<Link to="/login" search={{ redirect }} />}>
            Sign in to continue
          </Button>
        ) : code === 'INVITATION_EMAIL_MISMATCH' ? (
          <Button size="lg" onClick={() => void switchAccount()}>
            Sign in with another account
          </Button>
        ) : preview.data ? (
          <Button size="lg" disabled={accept.isPending} onClick={() => accept.mutate()}>
            {accept.isPending ? 'Joining…' : 'Accept invitation'}
          </Button>
        ) : error ? (
          <Button size="lg" variant="outline" onClick={() => void preview.refetch()}>
            Try again
          </Button>
        ) : (
          <Skeleton className="h-9 w-full rounded-2xl" />
        )}
      </CardContent>
      {!needsSignIn && (
        <CardFooter className="border-t border-border/70 pt-4 text-xs text-muted-foreground">
          <Link to="/" className="underline underline-offset-4">
            Go to your workspaces
          </Link>
        </CardFooter>
      )}
    </Card>
  );
}
