import { Link, createFileRoute } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  ArrowsClockwiseIcon,
  CalendarBlankIcon,
  CheckSquareIcon,
  KanbanIcon,
  TargetIcon,
  TrayIcon,
} from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  EmptyState,
  PageHeader,
  ProjectHealthBadge,
  TaskPriorityBadge,
  TaskStatusIcon,
  WorkspaceErrorState,
} from '@/components/WorkspaceChrome';
import { cn } from '@/lib/utils';
import { formatCalendarDate, formatShortDate } from '@/lib/workspace-meta';
import { useBootstrapQuery } from '@/lib/workspace-context';

export const Route = createFileRoute('/w/$workspaceSlug/')({
  component: TodayPage,
});

function TodayPage() {
  const { workspaceSlug } = Route.useParams();
  const { data, error, isLoading, refetch, isFetching } = useBootstrapQuery();

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Today" description="Daily focus, deadlines, and workspace pulse" />
        <WorkspaceErrorState error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  const tasksById = new Map(data?.tasks.map((t) => [t.id, t]) ?? []);
  const topThreeTasks =
    data?.todayLog?.topThreeTaskIds
      .map((id) => tasksById.get(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t)) ?? [];

  const overdueOrToday =
    data?.tasks.filter(
      (t) =>
        t.status !== 'done' &&
        t.status !== 'canceled' &&
        ((t.scheduledDate && t.scheduledDate <= data.serverDate) ||
          (t.dueDate && t.dueDate <= data.serverDate)),
    ) ?? [];

  const activeProjects = data?.projects.filter((p) => p.status === 'active') ?? [];
  const inboxItems = data?.inbox ?? [];

  const metrics = [
    {
      label: 'Morning Top 3',
      value: `${data?.todayLog?.topThreeTaskIds.length ?? 0}/3`,
      hint: 'Daily focus slots',
      to: '/w/$workspaceSlug/tasks' as const,
      icon: TargetIcon,
      accent: false,
    },
    {
      label: 'Untriaged Inbox',
      value: String(inboxItems.length),
      hint: inboxItems.length > 0 ? 'Waiting for triage' : 'Inbox clear',
      to: '/w/$workspaceSlug/inbox' as const,
      icon: TrayIcon,
      accent: inboxItems.length > 0,
    },
    {
      label: 'Due & Overdue',
      value: String(overdueOrToday.length),
      hint: overdueOrToday.length > 0 ? 'Scheduled for today' : 'Nothing overdue',
      to: '/w/$workspaceSlug/tasks' as const,
      icon: CalendarBlankIcon,
      accent: false,
    },
    {
      label: 'Active Projects',
      value: String(activeProjects.length),
      hint: 'In flight across areas',
      to: '/w/$workspaceSlug/projects' as const,
      icon: KanbanIcon,
      accent: false,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Today"
        description={
          data ? (
            <span className="tabular-nums">
              {formatCalendarDate(data.serverDate)} · {data.user.timezone}
            </span>
          ) : (
            'Loading workspace…'
          )
        }
        actions={
          <>
            <Badge variant={data ? 'secondary' : 'outline'}>
              {isLoading ? 'Syncing…' : 'Synced'}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              <ArrowsClockwiseIcon
                data-icon="inline-start"
                className={cn(isFetching && 'motion-safe:animate-spin')}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </>
        }
      />

      <section aria-label="Workspace summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(({ label, value, hint, to, icon: IconComp, accent }) => (
          <Link
            key={label}
            to={to}
            params={{ workspaceSlug }}
            className="group flex min-w-0 flex-col gap-2.5 rounded-[min(var(--radius-4xl),24px)] border border-transparent bg-card p-4 text-card-foreground shadow-[var(--shadow-border)] transition-[transform,background-color,box-shadow] duration-150 ease-[var(--ease-out)] hover:bg-muted/40 hover:shadow-[var(--shadow-border-hover)] active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-medium text-muted-foreground">{label}</span>
              <IconComp
                className={cn(
                  'size-4 shrink-0',
                  accent ? 'text-brand' : 'text-muted-foreground',
                )}
                weight={accent ? 'fill' : 'regular'}
                aria-hidden="true"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-heading text-2xl font-semibold leading-none tracking-[-0.02em] text-foreground tabular-nums">
                {isLoading ? '—' : value}
              </span>
              <ArrowRightIcon
                className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity duration-150 ease-[var(--ease-out)] group-hover:opacity-100"
                aria-hidden="true"
              />
            </div>
            <span className="truncate text-xs text-muted-foreground">{hint}</span>
          </Link>
        ))}
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle>Morning Top 3</CardTitle>
              <CardAction>
                <Badge variant="secondary" className="tabular-nums">
                  {data?.todayLog?.topThreeTaskIds.length ?? 0}/3
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {isLoading ? (
                <Skeleton className="h-10 w-full rounded-2xl" />
              ) : data?.todayLog?.morningIntention ? (
                <p className="rounded-2xl bg-muted/60 px-3.5 py-2.5 text-sm leading-[1.5] text-foreground">
                  {data.todayLog.morningIntention}
                </p>
              ) : null}
              {topThreeTasks.length > 0 ? (
                <ul className="flex flex-col gap-1">
                  {topThreeTasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2 transition-[background-color] duration-100 ease-[var(--ease-out)] hover:bg-muted/60"
                    >
                      <TaskStatusIcon status={task.status} />
                      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                        {task.title}
                      </span>
                      <TaskPriorityBadge priority={task.priority} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon={TargetIcon}
                  title="No priorities pinned for today"
                  description="Interactive Top 3 pinning and Daily Log editing arrive in Milestone 3."
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Due &amp; Overdue Tasks</CardTitle>
              <CardAction className="flex items-center gap-2">
                <Badge variant={overdueOrToday.length > 0 ? 'default' : 'secondary'} className="tabular-nums">
                  {overdueOrToday.length}
                </Badge>
                <Link
                  to="/w/$workspaceSlug/tasks"
                  params={{ workspaceSlug }}
                  className="text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                >
                  View all
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent>
              {overdueOrToday.length > 0 ? (
                <ul className="flex flex-col gap-1">
                  {overdueOrToday.slice(0, 6).map((task) => {
                    const isOverdue = Boolean(
                      data && task.dueDate && task.dueDate < data.serverDate,
                    );
                    return (
                      <li
                        key={task.id}
                        className="flex min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2 transition-[background-color] duration-100 ease-[var(--ease-out)] hover:bg-muted/60"
                      >
                        <TaskStatusIcon status={task.status} />
                        <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                          {task.title}
                        </span>
                        <TaskPriorityBadge priority={task.priority} />
                        {(task.dueDate || task.scheduledDate) && (
                          <span
                            className={cn(
                              'shrink-0 text-xs tabular-nums',
                              isOverdue ? 'font-medium text-destructive' : 'text-muted-foreground',
                            )}
                          >
                            {isOverdue ? `Overdue · ${task.dueDate}` : (task.dueDate ?? task.scheduledDate)}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState
                  icon={CheckSquareIcon}
                  title="No due or overdue tasks"
                  description="Active task lists, subtasks, recurrence, and overdue rollover arrive in Milestone 2."
                />
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader>
              <CardTitle>Untriaged Inbox</CardTitle>
              <CardAction className="flex items-center gap-2">
                <Badge variant={inboxItems.length > 0 ? 'default' : 'secondary'} className="tabular-nums">
                  {inboxItems.length}
                </Badge>
                <Link
                  to="/w/$workspaceSlug/inbox"
                  params={{ workspaceSlug }}
                  className="text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                >
                  Open inbox
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent>
              {inboxItems.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {inboxItems.slice(0, 5).map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-1.5 rounded-2xl bg-muted/50 px-3.5 py-2.5"
                    >
                      <p className="line-clamp-2 text-sm leading-[1.45] text-foreground">
                        {item.content}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <Badge variant="secondary">{item.source}</Badge>
                        <span className="tabular-nums">
                          {formatShortDate(item.createdAt, data?.user.timezone)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon={TrayIcon}
                  title="Inbox is clear"
                  description="Quick capture and one-click triage arrive in Milestone 2."
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Active Projects</CardTitle>
              <CardAction className="flex items-center gap-2">
                <Badge variant="secondary" className="tabular-nums">
                  {activeProjects.length}
                </Badge>
                <Link
                  to="/w/$workspaceSlug/projects"
                  params={{ workspaceSlug }}
                  className="text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                >
                  All projects
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent>
              {activeProjects.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {activeProjects.slice(0, 5).map((project) => (
                    <li
                      key={project.id}
                      className="flex flex-col gap-1.5 rounded-2xl bg-muted/50 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-medium text-foreground">
                          {project.title}
                        </span>
                        <ProjectHealthBadge health={project.health} />
                      </div>
                      {project.summary && (
                        <p className="line-clamp-1 text-xs text-muted-foreground">
                          {project.summary}
                        </p>
                      )}
                      {project.targetDate && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          Target {project.targetDate}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon={KanbanIcon}
                  title="No active projects"
                  description="Areas, health tracking, and List/Kanban views arrive in Milestone 2."
                />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
