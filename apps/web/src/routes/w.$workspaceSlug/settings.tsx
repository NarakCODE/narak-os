import { useEffect, useId, useState } from 'react';
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  MonitorIcon,
  MoonIcon,
  SignInIcon,
  SignOutIcon,
  SunIcon,
  type Icon,
} from '@phosphor-icons/react';
import { DEFAULT_TIMEZONE, roleCan } from '@personal-os/shared';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { toast } from '@/components/ui/toast';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PageHeader } from '@/components/WorkspaceChrome';
import {
  InvitationsCard,
  MembersCard,
  WorkspaceDetailsCard,
} from '@/components/WorkspaceSettings';
import { SESSION_QUERY_KEY, updateTimezone } from '@/lib/api-client';
import { authClient } from '@/lib/auth-client';
import { BRAND } from '@/lib/brand';
import { applyThemeMode, type ThemeMode } from '@/lib/theme';
import { getUserInitials, useThemeMode } from '@/lib/workspace-meta';
import { useBootstrapQuery, useWorkspace } from '@/lib/workspace-context';

export const Route = createFileRoute('/w/$workspaceSlug/settings')({
  component: SettingsPage,
});

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: Icon }[] = [
  { mode: 'system', label: 'System', icon: MonitorIcon },
  { mode: 'light', label: 'Light', icon: SunIcon },
  { mode: 'dark', label: 'Dark', icon: MoonIcon },
];

const SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: 'Open command menu', keys: ['⌘', 'K'] },
  { label: 'Toggle sidebar', keys: ['['] },
  { label: 'Go to Today', keys: ['G', 'T'] },
  { label: 'Go to Inbox', keys: ['G', 'I'] },
  { label: 'Go to Tasks', keys: ['G', 'K'] },
  { label: 'Go to Projects', keys: ['G', 'P'] },
  { label: 'Go to Notes', keys: ['G', 'N'] },
  { label: 'Go to Settings', keys: ['G', 'S'] },
];

function SettingsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const tzId = useId();
  const workspace = useWorkspace();
  const { data } = useBootstrapQuery();
  const theme = useThemeMode();
  const [tzInput, setTzInput] = useState(data?.user.timezone ?? DEFAULT_TIMEZONE);
  const [tzError, setTzError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.user.timezone) {
      setTzInput(data.user.timezone);
    }
  }, [data?.user.timezone]);

  const tzMutation = useMutation({
    mutationFn: updateTimezone,
    onSuccess: ({ timezone }) => {
      setTzInput(timezone);
      setTzError(null);
      toast.success(`Timezone saved: ${timezone}`);
      void qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
      // The timezone is per account, so "today" moves in every cached workspace.
      void qc.invalidateQueries({ queryKey: ['workspace'] });
    },
    onError: (err) => {
      setTzError(err.message);
      toast.error(err.message);
    },
  });

  function onTimezoneSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = tzInput.trim();
    if (!trimmed) {
      setTzError('Enter an IANA timezone such as Asia/Phnom_Penh.');
      return;
    }
    setTzError(null);
    tzMutation.mutate(trimmed);
  }

  async function signOut() {
    await authClient.signOut();
    qc.clear();
    await navigate({ to: '/login' });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Settings"
        description={`Manage ${workspace.name} and your own preferences.`}
      />

      <section aria-label="Workspace settings" className="grid items-start gap-5 lg:grid-cols-2">
        <WorkspaceDetailsCard />
        <MembersCard />
        {roleCan(workspace.role, 'members:manage') && <InvitationsCard />}
      </section>

      <h2 className="font-heading text-base font-medium text-foreground">Your preferences</h2>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>Choose how {BRAND.name} matches your display.</CardDescription>
            <CardAction>
              <Badge variant="secondary">{theme}</Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ToggleGroup
              aria-label="Color theme"
              variant="outline"
              spacing={0}
              deselectable={false}
              value={[theme]}
              onValueChange={(values) => {
                const next = values[0] as ThemeMode | undefined;
                if (next) applyThemeMode(next);
              }}
            >
              {THEME_OPTIONS.map(({ mode, label, icon: IconComp }) => (
                <ToggleGroupItem key={mode} value={mode}>
                  <IconComp data-icon="inline-start" aria-hidden="true" />
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Timezone</CardTitle>
            <CardDescription>Used to calculate your Today date and daily logs.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onTimezoneSubmit}>
              <FieldGroup>
                <Field data-invalid={tzError ? true : undefined}>
                  <FieldLabel htmlFor={tzId}>IANA timezone</FieldLabel>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id={tzId}
                      name="timezone"
                      aria-invalid={tzError ? true : undefined}
                      value={tzInput}
                      onChange={(e) => setTzInput(e.currentTarget.value)}
                      placeholder="Asia/Phnom_Penh"
                      autoCapitalize="none"
                      autoCorrect="off"
                    />
                    <Button type="submit" disabled={!data || tzMutation.isPending}>
                      {tzMutation.isPending ? 'Saving…' : 'Save timezone'}
                    </Button>
                  </div>
                  <FieldDescription>
                    Example: Asia/Phnom_Penh, America/New_York, or Europe/London.
                  </FieldDescription>
                  {tzError && <FieldError>{tzError}</FieldError>}
                </Field>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Keyboard shortcuts</CardTitle>
            <CardDescription>Instant navigation without leaving the keyboard.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SHORTCUTS.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-muted/50 px-3 py-2 text-xs"
                >
                  <dt className="truncate text-muted-foreground">{item.label}</dt>
                  <dd className="shrink-0">
                    <KbdGroup>
                      {item.keys.map((key) => (
                        <Kbd key={key}>{key}</Kbd>
                      ))}
                    </KbdGroup>
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Used across all of your workspaces.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar size="lg">
                <AvatarImage src={data?.user.image ?? undefined} alt="" />
                <AvatarFallback>
                  {getUserInitials(data?.user.name, data?.user.email)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {data ? data.user.name : 'Not signed in'}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {data ? data.user.email : `Sign in to access your ${BRAND.name} workspace`}
                </p>
              </div>
            </div>
            {data ? (
              <Button variant="outline" size="sm" onClick={() => void signOut()}>
                <SignOutIcon data-icon="inline-start" aria-hidden="true" />
                Sign out
              </Button>
            ) : (
              <Button variant="outline" size="sm" render={<Link to="/login" />}>
                <SignInIcon data-icon="inline-start" aria-hidden="true" />
                Sign in
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
