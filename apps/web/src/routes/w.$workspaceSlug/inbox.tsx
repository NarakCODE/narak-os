import { createFileRoute } from '@tanstack/react-router';
import { ArrowSquareOutIcon, TrayIcon } from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, PageHeader, WorkspaceErrorState } from '@/components/WorkspaceChrome';
import { formatShortDate } from '@/lib/workspace-meta';
import { useBootstrapQuery } from '@/lib/workspace-context';

export const Route = createFileRoute('/w/$workspaceSlug/inbox')({
  component: InboxPage,
});

function safeExternalUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function InboxPage() {
  const { data, error, refetch } = useBootstrapQuery();
  const items = data?.inbox ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Inbox"
        description="Raw captures waiting to be triaged into tasks, notes, or projects."
        actions={
          <Badge variant={items.length > 0 ? 'default' : 'secondary'} className="tabular-nums">
            {items.length} untriaged
          </Badge>
        }
      />

      {error ? (
        <WorkspaceErrorState error={error} onRetry={() => void refetch()} />
      ) : items.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Untriaged queue</CardTitle>
            <CardAction className="text-xs text-muted-foreground">
              Triage actions arrive in Milestone 2
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {items.map((item) => {
              const href = safeExternalUrl(item.url);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 rounded-2xl bg-muted/50 px-3.5 py-3"
                >
                  <p className="text-sm leading-[1.5] text-foreground">{item.content}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex min-w-0 items-center gap-2">
                      <Badge variant="secondary">{item.source}</Badge>
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-w-0 items-center gap-1 truncate text-brand underline underline-offset-4"
                        >
                          <span className="truncate">{href}</span>
                          <ArrowSquareOutIcon className="size-3 shrink-0" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                    <span className="shrink-0 tabular-nums">
                      {formatShortDate(item.createdAt, data?.user.timezone)}
                    </span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Capture queue</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={TrayIcon}
              title="No untriaged items"
              description="Milestone 2 adds quick capture, an offline retry queue, and one-click triage into tasks, notes, or projects."
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
