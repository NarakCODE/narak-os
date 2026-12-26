import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import {
  user,
  workspaceInvitations,
  workspaceMemberships,
  workspaces,
  type AppDb,
} from '@personal-os/db';
import {
  INVITATION_TTL_DAYS,
  generateId,
  type AssignableWorkspaceRole,
  type CreatedInvitation,
  type InvitationPreview,
  type SessionUser,
  type WorkspaceInvitation,
  type WorkspaceSummary,
} from '@personal-os/shared';
import { AppError, uniqueViolation } from '../lib/errors';
import { findWorkspaceForUser } from './workspaces';

function createToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const isOpen = () =>
  and(
    isNull(workspaceInvitations.acceptedAt),
    isNull(workspaceInvitations.revokedAt),
    gt(workspaceInvitations.expiresAt, new Date()),
  );

/** Registration gate: is anyone currently inviting this address? */
export async function hasOpenInvitation(db: AppDb, email: string): Promise<boolean> {
  const rows = await db
    .select({ id: workspaceInvitations.id })
    .from(workspaceInvitations)
    .where(and(eq(workspaceInvitations.email, email.trim().toLowerCase()), isOpen()))
    .limit(1);
  return rows.length > 0;
}

export async function listInvitations(
  db: AppDb,
  workspaceId: string,
): Promise<WorkspaceInvitation[]> {
  const rows = await db
    .select({
      id: workspaceInvitations.id,
      email: workspaceInvitations.email,
      role: workspaceInvitations.role,
      expiresAt: workspaceInvitations.expiresAt,
      createdAt: workspaceInvitations.createdAt,
    })
    .from(workspaceInvitations)
    .where(and(eq(workspaceInvitations.workspaceId, workspaceId), isOpen()))
    .orderBy(desc(workspaceInvitations.createdAt));
  return rows.map((r) => ({
    ...r,
    expiresAt: r.expiresAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  }));
}

/** Must run in a transaction. Inviting an address again replaces its previous link. */
export async function createInvitation(
  tx: AppDb,
  workspaceId: string,
  invitedBy: string,
  input: { email: string; role: AssignableWorkspaceRole },
): Promise<CreatedInvitation> {
  const members = await tx
    .select({ id: workspaceMemberships.id })
    .from(workspaceMemberships)
    .innerJoin(user, eq(user.id, workspaceMemberships.userId))
    .where(
      and(eq(workspaceMemberships.workspaceId, workspaceId), eq(sql`lower(${user.email})`, input.email)),
    )
    .limit(1);
  if (members.length > 0) {
    throw new AppError(409, 'ALREADY_MEMBER', 'That person is already a member.', {
      email: ['That person is already a member.'],
    });
  }

  const now = new Date();
  await tx
    .update(workspaceInvitations)
    .set({ revokedAt: now })
    .where(
      and(
        eq(workspaceInvitations.workspaceId, workspaceId),
        eq(workspaceInvitations.email, input.email),
        isNull(workspaceInvitations.acceptedAt),
        isNull(workspaceInvitations.revokedAt),
      ),
    );

  const id = generateId();
  const token = createToken();
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);
  try {
    await tx.insert(workspaceInvitations).values({
      id,
      workspaceId,
      email: input.email,
      role: input.role,
      tokenHash: await hashToken(token),
      invitedBy,
      expiresAt,
      createdAt: now,
    });
  } catch (err) {
    if (uniqueViolation(err) !== null) {
      throw new AppError(409, 'CONFLICT', 'That person was just invited. Refresh and try again.');
    }
    throw err;
  }
  return {
    id,
    email: input.email,
    role: input.role,
    expiresAt: expiresAt.toISOString(),
    createdAt: now.toISOString(),
    token,
  };
}

/** Revoking an invitation that is no longer pending succeeds, so retries are safe. */
export async function revokeInvitation(
  db: AppDb,
  workspaceId: string,
  invitationId: string,
): Promise<{ revoked: boolean }> {
  const rows = await db
    .update(workspaceInvitations)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(workspaceInvitations.workspaceId, workspaceId),
        eq(workspaceInvitations.id, invitationId),
        isNull(workspaceInvitations.acceptedAt),
        isNull(workspaceInvitations.revokedAt),
      ),
    )
    .returning({ id: workspaceInvitations.id });
  return { revoked: rows.length > 0 };
}

type InvitationRow = typeof workspaceInvitations.$inferSelect;

function assertUsable(invitation: InvitationRow | undefined, actor: SessionUser): InvitationRow {
  if (!invitation) {
    throw new AppError(404, 'INVITATION_NOT_FOUND', 'This invitation link is not valid.');
  }
  // Checked before any state so a leaked link tells an outsider nothing about the workspace.
  if (invitation.email !== actor.email.trim().toLowerCase()) {
    throw new AppError(
      403,
      'INVITATION_EMAIL_MISMATCH',
      'This invitation was sent to a different email address. Sign in with the invited account.',
    );
  }
  if (invitation.acceptedAt) {
    throw new AppError(410, 'INVITATION_USED', 'This invitation has already been used.');
  }
  if (invitation.revokedAt) {
    throw new AppError(410, 'INVITATION_REVOKED', 'This invitation was revoked or replaced.');
  }
  if (invitation.expiresAt.getTime() <= Date.now()) {
    throw new AppError(410, 'INVITATION_EXPIRED', 'This invitation has expired. Ask for a new link.');
  }
  return invitation;
}

export async function previewInvitation(
  db: AppDb,
  token: string,
  actor: SessionUser,
): Promise<InvitationPreview> {
  const [row] = await db
    .select({ invitation: workspaceInvitations, workspaceName: workspaces.name })
    .from(workspaceInvitations)
    .innerJoin(workspaces, eq(workspaces.id, workspaceInvitations.workspaceId))
    .where(eq(workspaceInvitations.tokenHash, await hashToken(token)))
    .limit(1);
  const invitation = assertUsable(row?.invitation, actor);
  return {
    workspaceName: row!.workspaceName,
    role: invitation.role,
    expiresAt: invitation.expiresAt.toISOString(),
  };
}

/**
 * Must run in a transaction: the row lock makes the token single-use under concurrent requests.
 * A repeat by the person who accepted returns the same workspace while they are still a member.
 */
export async function acceptInvitation(
  tx: AppDb,
  token: string,
  actor: SessionUser,
): Promise<{ workspace: WorkspaceSummary; replayed: boolean }> {
  const [row] = await tx
    .select()
    .from(workspaceInvitations)
    .where(eq(workspaceInvitations.tokenHash, await hashToken(token)))
    .limit(1)
    .for('update');

  if (row?.acceptedBy === actor.id) {
    const joined = await findWorkspaceForUser(tx, row.workspaceId, actor.id);
    if (joined) return { workspace: joined, replayed: true };
  }

  const invitation = assertUsable(row, actor);
  await tx
    .update(workspaceInvitations)
    .set({ acceptedAt: new Date(), acceptedBy: actor.id })
    .where(eq(workspaceInvitations.id, invitation.id));
  await tx
    .insert(workspaceMemberships)
    .values({ workspaceId: invitation.workspaceId, userId: actor.id, role: invitation.role })
    .onConflictDoNothing({
      target: [workspaceMemberships.workspaceId, workspaceMemberships.userId],
    });
  const workspace = await findWorkspaceForUser(tx, invitation.workspaceId, actor.id);
  if (!workspace) throw new Error('Membership missing after invitation acceptance');
  return { workspace, replayed: false };
}
