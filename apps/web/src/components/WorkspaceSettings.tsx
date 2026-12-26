import { useId, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CopyIcon, DotsThreeIcon } from '@phosphor-icons/react';
import {
  createInvitationSchema,
  roleCan,
  updateWorkspaceSchema,
  type AssignableWorkspaceRole,
  type SessionPayload,
  type WorkspaceMember,
  type WorkspaceRole,
} from '@personal-os/shared';
import { WorkspaceFields, type FieldErrors } from '@/components/WorkspaceFields';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  ApiClientError,
  SESSION_QUERY_KEY,
  createInvitation,
  fetchInvitations,
  fetchMembers,
  removeMember,
  revokeInvitation,
  transferOwnership,
  updateMemberRole,
  updateWorkspace,
  workspaceKeys,
} from '@/lib/api-client';
import { useSessionQuery, useWorkspace } from '@/lib/workspace-context';
import { formatShortDate, getUserInitials, shouldRetryQuery } from '@/lib/workspace-meta';

const ROLE_LABELS: Record<WorkspaceRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
};

export function WorkspaceDetailsCard() {
  const workspace = useWorkspace();
  const qc = useQueryClient();
  const canEdit = roleCan(workspace.role, 'settings:manage');
  const [name, setName] = useState(workspace.name);
  const [slug, setSlug] = useState(workspace.slug);
  const [errors, setErrors] = useState<FieldErrors>({});

  const mutation = useMutation({
    mutationFn: (patch: { name: string; slug: string }) => updateWorkspace(workspace.id, patch),
    onSuccess: (updated) => {
      // The workspace layout follows a changed slug to its new URL.
      qc.setQueryData<SessionPayload>(SESSION_QUERY_KEY, (prev) =>
        prev && {
          ...prev,
          workspaces: prev.workspaces.map((w) => (w.id === updated.id ? updated : w)),
        },
      );
      toast.success('Workspace saved');
    },
    onError: (err) => {
      setErrors((err instanceof ApiClientError && err.fieldErrors) || { form: [err.message] });
    },
  });

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = updateWorkspaceSchema.safeParse({ name, slug });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= [issue.message];
      setErrors(next);
      return;
    }
    setErrors({});
    mutation.mutate({ name: name.trim(), slug: slug.trim() });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Workspace</CardTitle>
        <CardDescription>
          {canEdit
            ? 'Changing the URL breaks existing links to this workspace.'
            : 'Only the Owner and Admins can change these details.'}
        </CardDescription>
        <CardAction>
          <Badge variant="secondary">{ROLE_LABELS[workspace.role]}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <WorkspaceFields
              name={name}
              slug={slug}
              errors={errors}
              disabled={!canEdit}
              onNameChange={setName}
              onSlugChange={setSlug}
            />
            {errors.form && <FieldError>{errors.form[0]}</FieldError>}
            {canEdit && (
              <Button
                type="submit"
                className="w-fit"
                disabled={
                  mutation.isPending || (name === workspace.name && slug === workspace.slug)
                }
              >
                {mutation.isPending ? 'Saving…' : 'Save workspace'}
              </Button>
            )}
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

type MemberAction = { kind: 'remove' | 'leave' | 'transfer'; member: WorkspaceMember };

const ACTION_COPY: Record<
  MemberAction['kind'],
  { title: string; confirm: string; body: (member: string, workspace: string) => string }
> = {
  remove: {
    title: 'Remove member',
    confirm: 'Remove member',
    body: (m, w) => `${m} loses access to ${w} immediately. Work they created stays here.`,
  },
  leave: {
    title: 'Leave workspace',
    confirm: 'Leave workspace',
    body: (_m, w) => `You lose access to ${w} immediately and need a new invitation to return.`,
  },
  transfer: {
    title: 'Transfer ownership',
    confirm: 'Transfer ownership',
    body: (m, w) => `${m} becomes the Owner of ${w} and you become an Admin.`,
  },
};

export function MembersCard() {
  const workspace = useWorkspace();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const myId = useSessionQuery().data?.user.id;
  const canManage = roleCan(workspace.role, 'members:manage');
  const canTransfer = roleCan(workspace.role, 'ownership:transfer');
  // Kept after closing so the dialog's text survives its exit animation.
  const [action, setAction] = useState<MemberAction | null>(null);
  const [confirming, setConfirming] = useState(false);

  const members = useQuery({
    queryKey: workspaceKeys.members(workspace.id),
    queryFn: () => fetchMembers(workspace.id),
    retry: shouldRetryQuery,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: workspaceKeys.members(workspace.id) });

  const roleMutation = useMutation({
    mutationFn: (v: { member: WorkspaceMember; role: AssignableWorkspaceRole }) =>
      updateMemberRole(workspace.id, v.member.userId, v.role),
    onSuccess: async (_res, { member, role }) => {
      toast.success(`${member.name} is now ${role === 'admin' ? 'an Admin' : 'a Member'}`);
      if (member.userId === myId) await qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
      await refresh();
    },
    onError: (err) => toast.error(err.message),
  });

  const actionMutation = useMutation({
    mutationFn: async ({ kind, member }: MemberAction) => {
      if (kind === 'transfer') await transferOwnership(workspace.id, member.userId);
      else await removeMember(workspace.id, member.userId);
    },
    onSuccess: async (_res, { kind, member }) => {
      setConfirming(false);
      if (kind === 'leave') {
        toast.success(`You left ${workspace.name}`);
        // Forget the membership first, or `/` would land straight back in this workspace.
        qc.setQueryData<SessionPayload>(SESSION_QUERY_KEY, (prev) =>
          prev && { ...prev, workspaces: prev.workspaces.filter((w) => w.id !== workspace.id) },
        );
        await navigate({ to: '/' });
        qc.removeQueries({ queryKey: workspaceKeys.all(workspace.id) });
        await qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
        return;
      }
      toast.success(
        kind === 'transfer' ? `${member.name} is now the Owner` : `${member.name} was removed`,
      );
      if (kind === 'transfer') await qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
      await refresh();
    },
  });

  function open(next: MemberAction) {
    actionMutation.reset();
    setAction(next);
    setConfirming(true);
  }

  const copy = action && ACTION_COPY[action.kind];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Members</CardTitle>
        <CardDescription>Everyone here can see this workspace’s projects, tasks, and notes.</CardDescription>
        <CardAction>
          <Badge variant="secondary" className="tabular-nums">
            {members.data?.length ?? '–'}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        {members.error ? (
          <FieldError>{members.error.message}</FieldError>
        ) : !members.data ? (
          <Skeleton className="h-12 w-full rounded-2xl" />
        ) : (
          <ul className="flex flex-col gap-1">
            {members.data.map((member) => {
              const isMe = member.userId === myId;
              const isOwner = member.role === 'owner';
              const hasMenu = !isOwner && (canManage || isMe);
              return (
                <li key={member.userId} className="flex min-h-12 min-w-0 items-center gap-3 py-1">
                  <Avatar size="sm">
                    {member.image && <AvatarImage src={member.image} alt="" />}
                    <AvatarFallback>{getUserInitials(member.name, member.email)}</AvatarFallback>
                  </Avatar>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-foreground">
                      {member.name}
                      {isMe && <span className="text-muted-foreground"> (you)</span>}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{member.email}</span>
                  </span>
                  <Badge variant={isOwner ? 'default' : 'secondary'}>
                    {ROLE_LABELS[member.role]}
                  </Badge>
                  <span className="flex size-7 shrink-0">
                    {hasMenu && (
                      <Menu>
                        <MenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Manage ${member.name}`}
                            />
                          }
                        >
                          <DotsThreeIcon weight="bold" aria-hidden="true" />
                        </MenuTrigger>
                        <MenuContent align="end">
                          {canManage && (
                            <MenuItem
                              onSelect={() =>
                                roleMutation.mutate({
                                  member,
                                  role: member.role === 'admin' ? 'member' : 'admin',
                                })
                              }
                            >
                              {member.role === 'admin' ? 'Change to Member' : 'Change to Admin'}
                            </MenuItem>
                          )}
                          {canTransfer && (
                            <MenuItem onSelect={() => open({ kind: 'transfer', member })}>
                              Transfer ownership…
                            </MenuItem>
                          )}
                          {canManage && <MenuSeparator />}
                          <MenuItem
                            destructive
                            onSelect={() => open({ kind: isMe ? 'leave' : 'remove', member })}
                          >
                            {isMe ? 'Leave workspace…' : 'Remove from workspace…'}
                          </MenuItem>
                        </MenuContent>
                      </Menu>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {workspace.role === 'owner' && (
          <p className="pt-3 text-xs text-muted-foreground">
            To leave this workspace, transfer ownership to another member first.
          </p>
        )}
      </CardContent>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{copy?.title}</DialogTitle>
            <DialogDescription>
              {action && copy?.body(action.member.name, workspace.name)}
            </DialogDescription>
          </DialogHeader>
          {actionMutation.error && <FieldError>{actionMutation.error.message}</FieldError>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              variant={action?.kind === 'transfer' ? 'default' : 'destructive'}
              disabled={actionMutation.isPending}
              onClick={() => action && actionMutation.mutate(action)}
            >
              {actionMutation.isPending ? 'Working…' : copy?.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export function InvitationsCard() {
  const workspace = useWorkspace();
  const qc = useQueryClient();
  const id = useId();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AssignableWorkspaceRole>('member');
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; email: string; link: string } | null>(null);

  const invitations = useQuery({
    queryKey: workspaceKeys.invitations(workspace.id),
    queryFn: () => fetchInvitations(workspace.id),
    retry: shouldRetryQuery,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: workspaceKeys.invitations(workspace.id) });

  const createMutation = useMutation({
    mutationFn: (input: { email: string; role: AssignableWorkspaceRole }) =>
      createInvitation(workspace.id, input),
    onSuccess: (invitation) => {
      setEmail('');
      setCreated({
        id: invitation.id,
        email: invitation.email,
        link: `${window.location.origin}/invite/${invitation.token}`,
      });
      void refresh();
    },
    onError: (err) => setError(err.message),
  });

  const revokeMutation = useMutation({
    mutationFn: (invitationId: string) => revokeInvitation(workspace.id, invitationId),
    onSuccess: (_res, invitationId) => {
      toast.success('Invitation revoked');
      setCreated((prev) => (prev?.id === invitationId ? null : prev));
      void refresh();
    },
    onError: (err) => toast.error(err.message),
  });

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = createInvitationSchema.safeParse({ email, role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid email address.');
      return;
    }
    setError(null);
    createMutation.mutate(parsed.data);
  }

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Invitation link copied');
    } catch {
      toast.error('Copy failed. Select the link and copy it manually.');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invitations</CardTitle>
        <CardDescription>
          Creates a single-use link to share. It works for 7 days, and only for the GitHub account
          with this email.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <form onSubmit={onSubmit} noValidate>
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor={`${id}-email`}>Email</FieldLabel>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={`${id}-email`}
                name="email"
                type="email"
                autoComplete="off"
                value={email}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                onChange={(e) => setEmail(e.currentTarget.value)}
                placeholder="teammate@example.com"
              />
              <ToggleGroup
                aria-label="Role"
                variant="outline"
                spacing={0}
                deselectable={false}
                value={[role]}
                onValueChange={(values) => {
                  const next = values[0] as AssignableWorkspaceRole | undefined;
                  if (next) setRole(next);
                }}
              >
                <ToggleGroupItem value="member">Member</ToggleGroupItem>
                <ToggleGroupItem value="admin">Admin</ToggleGroupItem>
              </ToggleGroup>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating…' : 'Create link'}
              </Button>
            </div>
            {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
          </Field>
        </form>

        {created && (
          <Field>
            <FieldLabel htmlFor={`${id}-link`}>Link for {created.email}</FieldLabel>
            <div className="flex gap-2">
              <Input
                id={`${id}-link`}
                readOnly
                value={created.link}
                onFocus={(e) => e.currentTarget.select()}
              />
              <Button variant="outline" onClick={() => void copyLink(created.link)}>
                <CopyIcon data-icon="inline-start" aria-hidden="true" />
                Copy
              </Button>
            </div>
            <FieldDescription role="status">
              Copy it now. It can’t be shown again, but you can create a replacement.
            </FieldDescription>
          </Field>
        )}

        {invitations.error ? (
          <FieldError>{invitations.error.message}</FieldError>
        ) : invitations.data && invitations.data.length > 0 ? (
          <ul aria-label="Pending invitations" className="flex flex-col gap-1">
            {invitations.data.map((invitation) => (
              <li key={invitation.id} className="flex min-h-10 min-w-0 items-center gap-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm text-foreground">{invitation.email}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Expires {formatShortDate(invitation.expiresAt)}
                  </span>
                </span>
                <Badge variant="secondary">{ROLE_LABELS[invitation.role]}</Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Revoke invitation for ${invitation.email}`}
                  disabled={revokeMutation.isPending}
                  onClick={() => revokeMutation.mutate(invitation.id)}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No pending invitations.</p>
        )}
      </CardContent>
    </Card>
  );
}
