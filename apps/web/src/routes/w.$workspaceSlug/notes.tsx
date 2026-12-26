import { createFileRoute } from '@tanstack/react-router';
import { NoteBlankIcon, PushPinIcon } from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, PageHeader, WorkspaceErrorState } from '@/components/WorkspaceChrome';
import { formatShortDate } from '@/lib/workspace-meta';
import { useBootstrapQuery } from '@/lib/workspace-context';

export const Route = createFileRoute('/w/$workspaceSlug/notes')({
  component: NotesPage,
});

function NotesPage() {
  const { data, error, refetch } = useBootstrapQuery();
  const pinnedNotes = data?.pinnedNotes ?? [];
  const projectsById = new Map(data?.projects.map((p) => [p.id, p.title]) ?? []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notes"
        description="Pinned pages, rich knowledge blocks, and bidirectional links."
        actions={
          <Badge variant="secondary" className="tabular-nums">
            {pinnedNotes.length} pinned
          </Badge>
        }
      />

      {error ? (
        <WorkspaceErrorState error={error} onRetry={() => void refetch()} />
      ) : pinnedNotes.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Pinned pages</CardTitle>
            <CardAction className="text-xs text-muted-foreground">
              BlockNote editor arrives in Milestone 3
            </CardAction>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1">
              {pinnedNotes.map((note) => {
                const projectTitle = note.projectId ? projectsById.get(note.projectId) : null;
                return (
                  <li
                    key={note.id}
                    className="flex min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2.5 transition-[background-color] duration-100 ease-[var(--ease-out)] hover:bg-muted/60"
                  >
                    <PushPinIcon className="size-3.5 shrink-0 text-brand" weight="fill" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                      {note.title}
                    </span>
                    {projectTitle && <Badge variant="secondary">{projectTitle}</Badge>}
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {formatShortDate(note.updatedAt, data?.user.timezone)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Pinned pages</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={NoteBlankIcon}
              title="No pinned notes yet"
              description="Milestone 3 adds the lazy-loaded BlockNote editor, [[ backlinks, Cloudflare R2 uploads, and PostgreSQL full-text search."
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
