import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { user, workspaceMemberships, workspaces, type AppDb } from '@personal-os/db';
import {
  generateId,
  type AssignableWorkspaceRole,
  type WorkspaceMember,
  type WorkspaceSummary,
} from '@personal-os/shared';
import { AppError, uniqueViolation } from '../lib/errors';

const summaryColumns = {
  id: workspaces.id,
  name: workspaces.name,
  slug: workspaces.slug,
  role: workspaceMemberships.role,
};

function slugTaken(): AppError {
  return new AppError(409, 'SLUG_TAKEN', 'That workspace URL is already in use.', {
    slug: ['That workspace URL is already in use.'],
  });
}

function rethrowConflict(err: unknown): never {
  const constraint = uniqueViolation(err);
  if (constraint === 'workspaces_slug_unique') throw slugTaken();
  if (constraint !== null) throw new AppError(409, 'CONFLICT', 'That workspace already exists.');
  throw err;
}

export function listWorkspaces(db: AppDb, userId: string): Promise<WorkspaceSummary[]> {
  return db
    .select(summaryColumns)
    .from(workspaceMemberships)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMemberships.workspaceId))
    .where(eq(workspaceMemberships.userId, userId))
    .orderBy(asc(workspaces.name), asc(workspaces.id));
}

export async function findWorkspaceForUser(
  db: AppDb,
  workspaceId: string,
  userId: string,
): Promise<WorkspaceSummary | null> {
  const [row] = await db
    .select(summaryColumns)
    .from(workspaceMemberships)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMemberships.workspaceId))
    .where(
      and(eq(workspaceMemberships.workspaceId, workspaceId), eq(workspaceMemberships.userId, userId)),
    )
    .limit(1);
  return row ?? null;
}

/** Must run in a transaction. Repeating a client-supplied ID returns the workspace it created. */
export async function createWorkspace(
  tx: AppDb,
  userId: string,
  input: { id?: string; name: string; slug: string },
): Promise<{ workspace: WorkspaceSummary; created: boolean }> {
  const id = input.id ?? generateId();
  if (input.id) {
    const existing = await findWorkspaceForUser(tx, id, userId);
    if (existing) return { workspace: existing, created: false };
  }
  try {
    await tx.insert(workspaces).values({ id, name: input.name, slug: input.slug, createdBy: userId });
  } catch (err) {
    rethrowConflict(err);
  }
  await tx.insert(workspaceMemberships).values({ workspaceId: id, userId, role: 'owner' });
  return {
    workspace: { id, name: input.name, slug: input.slug, role: 'owner' },
    created: true,
  };
}

export async function updateWorkspace(
  db: AppDb,
  workspaceId: string,
  patch: { name?: string; slug?: string },
): Promise<{ id: string; name: string; slug: string }> {
  try {
    const [row] = await db
      .update(workspaces)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(workspaces.id, workspaceId))
      .returning({ id: workspaces.id, name: workspaces.name, slug: workspaces.slug });
    if (!row) throw new AppError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found.');
    return row;
  } catch (err) {
    return rethrowConflict(err);
  }
}

export async function listMembers(db: AppDb, workspaceId: string): Promise<WorkspaceMember[]> {
  const rows = await db
    .select({
      userId: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: workspaceMemberships.role,
      joinedAt: workspaceMemberships.createdAt,
    })
    .from(workspaceMemberships)
    .innerJoin(user, eq(user.id, workspaceMemberships.userId))
    .where(eq(workspaceMemberships.workspaceId, workspaceId))
    .orderBy(asc(workspaceMemberships.role), asc(user.name), asc(user.id));
  return rows.map((r) => ({ ...r, joinedAt: r.joinedAt.toISOString() }));
}

const membershipOf = (workspaceId: string, userId: string) =>
  and(eq(workspaceMemberships.workspaceId, workspaceId), eq(workspaceMemberships.userId, userId));

async function isMember(db: AppDb, workspaceId: string, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: workspaceMemberships.id })
    .from(workspaceMemberships)
    .where(membershipOf(workspaceId, userId))
    .limit(1);
  return rows.length > 0;
}

/** The Owner guard is part of the statement, so it holds even if a transfer commits concurrently. */
export async function changeMemberRole(
  db: AppDb,
  workspaceId: string,
  userId: string,
  role: AssignableWorkspaceRole,
): Promise<void> {
  const changed = await db
    .update(workspaceMemberships)
    .set({ role, updatedAt: new Date() })
    .where(and(membershipOf(workspaceId, userId), ne(workspaceMemberships.role, 'owner')))
    .returning({ id: workspaceMemberships.id });
  if (changed.length > 0) return;
  if (await isMember(db, workspaceId, userId)) {
    throw new AppError(409, 'OWNER_PROTECTED', 'Transfer ownership before changing the Owner’s role.');
  }
  throw new AppError(404, 'MEMBER_NOT_FOUND', 'That person is not a member of this workspace.');
}

/** Removing someone who is already gone succeeds, so retries are safe. */
export async function removeMember(
  db: AppDb,
  workspaceId: string,
  userId: string,
): Promise<{ removed: boolean }> {
  const removed = await db
    .delete(workspaceMemberships)
    .where(and(membershipOf(workspaceId, userId), ne(workspaceMemberships.role, 'owner')))
    .returning({ id: workspaceMemberships.id });
  if (removed.length === 0 && (await isMember(db, workspaceId, userId))) {
    throw new AppError(409, 'OWNER_PROTECTED', 'Transfer ownership before the Owner can leave.');
  }
  return { removed: removed.length > 0 };
}

/** Must run in a transaction. The previous Owner becomes an Admin. */
export async function transferOwnership(
  tx: AppDb,
  workspaceId: string,
  fromUserId: string,
  toUserId: string,
): Promise<void> {
  if (fromUserId === toUserId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Choose another member to become the Owner.');
  }
  const demoted = await tx
    .update(workspaceMemberships)
    .set({ role: 'admin', updatedAt: sql`now()` })
    .where(and(membershipOf(workspaceId, fromUserId), eq(workspaceMemberships.role, 'owner')))
    .returning({ id: workspaceMemberships.id });
  if (demoted.length === 0) {
    throw new AppError(403, 'FORBIDDEN', 'Only the Owner can transfer ownership.');
  }
  const promoted = await tx
    .update(workspaceMemberships)
    .set({ role: 'owner', updatedAt: sql`now()` })
    .where(membershipOf(workspaceId, toUserId))
    .returning({ id: workspaceMemberships.id });
  if (promoted.length === 0) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'That person is not a member of this workspace.');
  }
}
