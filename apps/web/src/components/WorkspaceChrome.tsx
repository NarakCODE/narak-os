import type { ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import {
  CheckCircleIcon,
  CircleIcon,
  ClockIcon,
  FlagIcon,
  LockIcon,
  PauseCircleIcon,
  ShieldWarningIcon,
  WarningCircleIcon,
  WarningIcon,
  WrenchIcon,
  XCircleIcon,
  type Icon,
} from '@phosphor-icons/react';
import type { ProjectHealth, ProjectStatus, TaskPriority, TaskStatus } from '@personal-os/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { cn } from '@/lib/utils';
import { ApiClientError } from '@/lib/api-client';

import { BRAND } from '@/lib/brand';
export { BrandMark, BrandLockup } from '@/components/Brand';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="type-title text-foreground">
          {title}
        </h1>
        {description && (
          <p className="type-body-sm measure-prose text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function WorkspaceErrorState({
  error,
  onRetry,
}: {
  error: Error;
  onRetry: () => void;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  if (error instanceof ApiClientError && error.status === 401) {
    return (
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LockIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            Sign in required
          </CardTitle>
          <CardAction>
            <Badge variant="secondary">Session missing</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-4">
          <p className="text-sm leading-[1.55] text-muted-foreground">
            {BRAND.name} is invite-only. Sign in with your GitHub account or Passkey to load your
            workspaces.
          </p>
          <Button render={<Link to="/login" search={{ redirect: pathname }} />}>Sign in</Button>
        </CardContent>
      </Card>
    );
  }

  if (error instanceof ApiClientError && error.status === 503) {
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <WrenchIcon className="size-4 shrink-0 text-warning" aria-hidden="true" />
            Environment setup needed
          </CardTitle>
          <CardAction>
            <Badge variant="outline">503 Unconfigured</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm leading-[1.55] text-muted-foreground">
          <p>
            The API is running, but database and OAuth secrets are not configured in{' '}
            <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              apps/api/.dev.vars
            </code>
            .
          </p>
          <p className="text-xs text-muted-foreground">{error.message}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Alert variant="destructive" className="max-w-lg">
      <WarningCircleIcon aria-hidden="true" />
      <AlertTitle>Unable to load workspace</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <span>{error.message || 'Check your connection and try again.'}</span>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function EmptyState({
  icon: IconComp,
  title,
  description,
  action,
}: {
  icon: Icon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Empty className="border border-dashed border-border bg-muted/35 p-6">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <IconComp aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle className="text-sm">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

const HEALTH_CONFIG: Record<
  ProjectHealth,
  { label: string; variant: 'success' | 'warning' | 'destructive'; icon: Icon }
> = {
  on_track: { label: 'On track', variant: 'success', icon: CheckCircleIcon },
  at_risk: { label: 'At risk', variant: 'warning', icon: WarningIcon },
  off_track: { label: 'Off track', variant: 'destructive', icon: ShieldWarningIcon },
};

export function ProjectHealthBadge({ health }: { health: ProjectHealth }) {
  const { label, variant, icon: IconComp } = HEALTH_CONFIG[health];
  return (
    <Badge variant={variant}>
      <IconComp data-icon="inline-start" weight="fill" aria-hidden="true" />
      {label}
    </Badge>
  );
}

const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  backlog: 'Backlog',
  active: 'Active',
  paused: 'Paused',
  completed: 'Completed',
  archived: 'Archived',
};

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const variant = status === 'active' ? 'default' : 'secondary';
  return <Badge variant={variant}>{PROJECT_STATUS_LABELS[status]}</Badge>;
}

const PRIORITY_CONFIG: Record<
  TaskPriority,
  { label: string; variant: 'secondary' | 'brand' | 'warning' | 'destructive' }
> = {
  none: { label: 'None', variant: 'secondary' },
  low: { label: 'Low', variant: 'secondary' },
  medium: { label: 'Medium', variant: 'brand' },
  high: { label: 'High', variant: 'warning' },
  urgent: { label: 'Urgent', variant: 'destructive' },
};

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  if (priority === 'none') return null;
  const { label, variant } = PRIORITY_CONFIG[priority];
  return (
    <Badge variant={variant}>
      <FlagIcon data-icon="inline-start" weight="fill" aria-hidden="true" />
      {label}
    </Badge>
  );
}

const TASK_STATUS_CONFIG: Record<TaskStatus, { label: string; icon: Icon; className: string }> = {
  todo: { label: 'To do', icon: CircleIcon, className: 'text-muted-foreground' },
  in_progress: { label: 'In progress', icon: ClockIcon, className: 'text-brand' },
  blocked: { label: 'Blocked', icon: PauseCircleIcon, className: 'text-warning' },
  done: { label: 'Done', icon: CheckCircleIcon, className: 'text-success' },
  canceled: { label: 'Canceled', icon: XCircleIcon, className: 'text-muted-foreground' },
};

export function TaskStatusIcon({ status }: { status: TaskStatus }) {
  const { label, icon: IconComp, className } = TASK_STATUS_CONFIG[status];
  return (
    <span className="inline-flex shrink-0 items-center" title={label}>
      <IconComp
        className={cn('size-4 shrink-0', className)}
        weight={status === 'done' ? 'fill' : 'regular'}
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}
