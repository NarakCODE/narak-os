import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { CheckSquareIcon } from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  EmptyState,
  PageHeader,
  TaskPriorityBadge,
  TaskStatusIcon,
  WorkspaceErrorState,
} from '@/components/WorkspaceChrome';
import { cn } from '@/lib/utils';
import { useBootstrapQuery } from '@/lib/workspace-context';

export const Route = createFileRoute('/w/$workspaceSlug/tasks')({
  component: TasksPage,
});

type TaskFilter = 'open' | 'done' | 'all';

const FILTER_OPTIONS: { value: TaskFilter; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Completed' },
  { value: 'all', label: 'All' },
];

function TasksPage() {
  const { data, error, refetch } = useBootstrapQuery();
  const [filter, setFilter] = useState<TaskFilter>('open');

  const tasks = data?.tasks ?? [];
  const projectsById = new Map(data?.projects.map((p) => [p.id, p.title]) ?? []);

  const filtered = tasks.filter((t) => {
    if (filter === 'open') return t.status !== 'done' && t.status !== 'canceled';
    if (filter === 'done') return t.status === 'done' || t.status === 'canceled';
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tasks"
        description="Actionable work with priorities, deadlines, and scheduled execution."
        actions={
          <ToggleGroup
            aria-label="Filter tasks"
            variant="outline"
            size="sm"
            spacing={0}
            deselectable={false}
            value={[filter]}
            onValueChange={(values) => {
              const next = values[0] as TaskFilter | undefined;
              if (next) setFilter(next);
            }}
          >
            {FILTER_OPTIONS.map((option) => (
              <ToggleGroupItem key={option.value} value={option.value}>
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        }
      />

      {error ? (
        <WorkspaceErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>
              {filter === 'open' ? 'Active tasks' : filter === 'done' ? 'Completed tasks' : 'All tasks'}
            </CardTitle>
            <CardAction>
              <Badge variant="secondary" className="tabular-nums">
                {filtered.length}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            {filtered.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {filtered.map((task) => {
                  const projectTitle = task.projectId ? projectsById.get(task.projectId) : null;
                  const isOverdue = Boolean(
                    data &&
                      task.status !== 'done' &&
                      task.status !== 'canceled' &&
                      task.dueDate &&
                      task.dueDate < data.serverDate,
                  );
                  return (
                    <li
                      key={task.id}
                      className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl px-2.5 py-2.5 transition-[background-color] duration-100 ease-[var(--ease-out)] hover:bg-muted/60"
                    >
                      <TaskStatusIcon status={task.status} />
                      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                        {task.title}
                      </span>
                      {projectTitle && <Badge variant="secondary">{projectTitle}</Badge>}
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
                title={filter === 'done' ? 'No completed tasks yet' : 'No matching tasks'}
                description="Milestone 2 adds task creation, fractional reordering, fixed-cadence recurrence, subtasks, and overdue rollover."
              />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
