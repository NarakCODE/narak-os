import { createFileRoute } from '@tanstack/react-router';
import { KanbanIcon } from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  EmptyState,
  PageHeader,
  ProjectHealthBadge,
  ProjectStatusBadge,
  WorkspaceErrorState,
} from '@/components/WorkspaceChrome';
import { useBootstrapQuery } from '@/lib/workspace-context';

export const Route = createFileRoute('/w/$workspaceSlug/projects')({
  component: ProjectsPage,
});

function ProjectsPage() {
  const { data, error, refetch } = useBootstrapQuery();
  const projects = data?.projects ?? [];
  const areasById = new Map(data?.areas.map((a) => [a.id, a.name]) ?? []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Projects"
        description="Finite outcomes grouped across areas with status and health signals."
        actions={
          <Badge variant="secondary" className="tabular-nums">
            {projects.length} total
          </Badge>
        }
      />

      {error ? (
        <WorkspaceErrorState error={error} onRetry={() => void refetch()} />
      ) : projects.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map((project) => {
            const areaName = project.areaId ? areasById.get(project.areaId) : null;
            return (
              <Card key={project.id} className="min-w-0 justify-between">
                <CardHeader>
                  {areaName && (
                    <CardDescription className="truncate text-xs font-medium">
                      {areaName}
                    </CardDescription>
                  )}
                  <CardTitle className="truncate">{project.title}</CardTitle>
                  <CardAction>
                    <ProjectHealthBadge health={project.health} />
                  </CardAction>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {project.summary && (
                    <p className="line-clamp-2 text-sm leading-[1.5] text-muted-foreground">
                      {project.summary}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                    <ProjectStatusBadge status={project.status} />
                    {project.targetDate && (
                      <span className="tabular-nums">Target {project.targetDate}</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Projects</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={KanbanIcon}
              title="No projects yet"
              description="Milestone 2 adds Areas, health indicators, stalled alerts (>7 days without updates), and List/Kanban views."
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
