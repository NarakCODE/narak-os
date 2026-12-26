import { and, asc, desc, eq, isNull, lte, ne, or } from 'drizzle-orm';
import {
  areas,
  dailyLogs,
  inboxItems,
  notes,
  projects,
  tasks,
  type AppDb,
} from '@personal-os/db';
import {
  formatLocalDate,
  type BootstrapPayload,
  type SessionUser,
  type WorkspaceSummary,
} from '@personal-os/shared';

/**
 * Areas, projects, tasks, and notes are shared across the workspace. Inbox captures and daily logs
 * stay private to their author within it.
 */
export async function loadBootstrap(
  db: AppDb,
  workspace: WorkspaceSummary,
  sessionUser: SessionUser,
): Promise<BootstrapPayload> {
  const serverDate = formatLocalDate(new Date(), sessionUser.timezone);

  const [areaRows, projectRows, taskRows, inboxRows, pinnedNoteRows, logRows] = await Promise.all([
    db
      .select({
        id: areas.id,
        name: areas.name,
        slug: areas.slug,
        colorToken: areas.colorToken,
        icon: areas.icon,
        sortKey: areas.sortKey,
      })
      .from(areas)
      .where(and(eq(areas.workspaceId, workspace.id), isNull(areas.archivedAt)))
      .orderBy(asc(areas.sortKey)),
    db
      .select({
        id: projects.id,
        areaId: projects.areaId,
        title: projects.title,
        summary: projects.summary,
        status: projects.status,
        health: projects.health,
        targetDate: projects.targetDate,
        overviewNoteId: projects.overviewNoteId,
        sortKey: projects.sortKey,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .where(
        and(
          eq(projects.workspaceId, workspace.id),
          isNull(projects.deletedAt),
          isNull(projects.archivedAt),
        ),
      )
      .orderBy(asc(projects.sortKey)),
    db
      .select({
        id: tasks.id,
        projectId: tasks.projectId,
        parentTaskId: tasks.parentTaskId,
        title: tasks.title,
        description: tasks.description,
        status: tasks.status,
        priority: tasks.priority,
        dueDate: tasks.dueDate,
        scheduledDate: tasks.scheduledDate,
        completedAt: tasks.completedAt,
        recurrenceRule: tasks.recurrenceRule,
        sortKey: tasks.sortKey,
        updatedAt: tasks.updatedAt,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.workspaceId, workspace.id),
          isNull(tasks.deletedAt),
          or(
            and(ne(tasks.status, 'done'), ne(tasks.status, 'canceled')),
            lte(tasks.scheduledDate, serverDate),
          ),
        ),
      )
      .orderBy(asc(tasks.sortKey)),
    db
      .select({
        id: inboxItems.id,
        content: inboxItems.content,
        url: inboxItems.url,
        source: inboxItems.source,
        attachmentId: inboxItems.attachmentId,
        createdAt: inboxItems.createdAt,
      })
      .from(inboxItems)
      .where(
        and(
          eq(inboxItems.workspaceId, workspace.id),
          eq(inboxItems.userId, sessionUser.id),
          isNull(inboxItems.triagedAt),
          isNull(inboxItems.deletedAt),
        ),
      )
      .orderBy(desc(inboxItems.createdAt)),
    db
      .select({
        id: notes.id,
        parentNoteId: notes.parentNoteId,
        projectId: notes.projectId,
        title: notes.title,
        isPinned: notes.isPinned,
        updatedAt: notes.updatedAt,
      })
      .from(notes)
      .where(
        and(
          eq(notes.workspaceId, workspace.id),
          isNull(notes.deletedAt),
          eq(notes.isPinned, true),
        ),
      )
      .orderBy(desc(notes.updatedAt)),
    db
      .select({
        id: dailyLogs.id,
        logDate: dailyLogs.logDate,
        topThreeTaskIds: dailyLogs.topThreeTaskIds,
        morningIntention: dailyLogs.morningIntention,
        shutdownSummary: dailyLogs.shutdownSummary,
        contentJson: dailyLogs.contentJson,
        contentText: dailyLogs.contentText,
        updatedAt: dailyLogs.updatedAt,
      })
      .from(dailyLogs)
      .where(
        and(
          eq(dailyLogs.workspaceId, workspace.id),
          eq(dailyLogs.userId, sessionUser.id),
          eq(dailyLogs.logDate, serverDate),
        ),
      )
      .limit(1),
  ]);

  const todayRow = logRows[0];
  return {
    user: sessionUser,
    workspace,
    serverDate,
    areas: areaRows,
    projects: projectRows.map((p) => ({ ...p, updatedAt: p.updatedAt.toISOString() })),
    tasks: taskRows.map((t) => ({
      ...t,
      completedAt: t.completedAt ? t.completedAt.toISOString() : null,
      updatedAt: t.updatedAt.toISOString(),
    })),
    inbox: inboxRows.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() })),
    pinnedNotes: pinnedNoteRows.map((n) => ({ ...n, updatedAt: n.updatedAt.toISOString() })),
    todayLog: todayRow
      ? { ...todayRow, updatedAt: todayRow.updatedAt.toISOString() }
      : null,
  };
}
