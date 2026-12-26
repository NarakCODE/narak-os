import { useEffect, useState } from 'react';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { isSafeInternalPath } from '@personal-os/shared';
import { GithubLogoIcon, KeyIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { authClient } from '@/lib/auth-client';
import { BRAND, formatPageTitle } from '@/lib/brand';

interface LoginSearch {
  redirect?: string;
  error?: string;
}

export const Route = createFileRoute('/_auth/login')({
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    redirect:
      typeof search.redirect === 'string' && isSafeInternalPath(search.redirect)
        ? search.redirect
        : undefined,
    error: typeof search.error === 'string' ? search.error : undefined,
  }),
  component: LoginPage,
});

function LoginPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { redirect = '/', error: callbackError } = Route.useSearch();
  const [error, setError] = useState<string | null>(
    callbackError
      ? 'GitHub sign-in was not completed. New accounts need a pending invitation sent to their verified GitHub email.'
      : null,
  );
  const [busy, setBusy] = useState<'github' | 'passkey' | null>(null);

  useEffect(() => {
    document.title = formatPageTitle('Sign in');
  }, []);

  async function signInGitHub() {
    setError(null);
    setBusy('github');
    try {
      const res = await authClient.signIn.social({
        provider: 'github',
        callbackURL: `${window.location.origin}${redirect}`,
        errorCallbackURL: `${window.location.origin}/login?redirect=${encodeURIComponent(redirect)}`,
      });
      if (res.error) setError(res.error.message ?? 'GitHub sign-in failed.');
    } catch {
      setError('Unable to start GitHub sign-in. Check API configuration.');
    } finally {
      setBusy(null);
    }
  }

  async function signInPasskey() {
    setError(null);
    setBusy('passkey');
    try {
      const res = await authClient.signIn.passkey();
      if (res?.error) {
        setError(res.error.message ?? 'Passkey sign-in failed.');
      } else {
        qc.clear();
        router.history.push(redirect);
      }
    } catch {
      setError('Passkey sign-in failed or was canceled.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>
          <h1 className="font-heading text-lg font-semibold leading-[1.2] tracking-[-0.02em] text-foreground">
            Sign in to {BRAND.name}
          </h1>
        </CardTitle>
        <CardAction className="lg:hidden">
          <Badge variant="secondary">Invite-only</Badge>
        </CardAction>
        <CardDescription>
          Continue with your GitHub account or a registered Passkey.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <Button
          size="lg"
          className="w-full"
          disabled={busy !== null}
          onClick={() => void signInGitHub()}
        >
          <GithubLogoIcon data-icon="inline-start" weight="fill" aria-hidden="true" />
          {busy === 'github' ? 'Redirecting…' : 'Continue with GitHub'}
        </Button>

        <div className="flex items-center gap-3 py-0.5 text-xs text-muted-foreground">
          <Separator className="flex-1" />
          <span>or</span>
          <Separator className="flex-1" />
        </div>

        <Button
          variant="outline"
          size="lg"
          className="w-full"
          disabled={busy !== null}
          onClick={() => void signInPasskey()}
        >
          <KeyIcon data-icon="inline-start" aria-hidden="true" />
          {busy === 'passkey' ? 'Waiting for device…' : 'Sign in with Passkey'}
        </Button>

        {error && (
          <Alert variant="destructive">
            <WarningCircleIcon aria-hidden="true" />
            <AlertTitle>Sign-in failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </CardContent>

      <CardFooter className="border-t border-border/70 pt-4 text-xs text-muted-foreground">
        New accounts need an invitation from a workspace Owner or Admin.
      </CardFooter>
    </Card>
  );
}
