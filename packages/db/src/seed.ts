import { and, asc, eq } from 'drizzle-orm';
import { sortKeyBetween } from '@personal-os/shared';
import { areas, createDb, user, workspaceMemberships } from './index';

const STARTER_AREAS = [
  { name: 'Engineering', slug: 'engineering', colorToken: 'blue', icon: 'code' },
  { name: 'Content', slug: 'content', colorToken: 'amber', icon: 'pen-tool' },
  { name: 'Operations', slug: 'operations', colorToken: 'emerald', icon: 'layers' },
  { name: 'Personal Admin', slug: 'personal-admin', colorToken: 'slate', icon: 'home' },
] as const;

async function main() {
  const databaseUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!databaseUrl || !ownerEmail) {
    throw new Error('DATABASE_URL (or DATABASE_URL_UNPOOLED) and OWNER_EMAIL are required');
  }

  const db = createDb(databaseUrl);
  const [owner] = await db.select().from(user).where(eq(user.email, ownerEmail)).limit(1);
  if (!owner) {
    console.log(`Owner ${ownerEmail} not found; sign in once via Better Auth first.`);
    return;
  }

  const [membership] = await db
    .select({ workspaceId: workspaceMemberships.workspaceId })
    .from(workspaceMemberships)
    .where(and(eq(workspaceMemberships.userId, owner.id), eq(workspaceMemberships.role, 'owner')))
    .orderBy(asc(workspaceMemberships.createdAt))
    .limit(1);
  if (!membership) {
    console.log(`${ownerEmail} does not own a workspace yet; create one in the app first.`);
    return;
  }

  let prevKey: string | null = null;
  for (const area of STARTER_AREAS) {
    const sortKey = sortKeyBetween(prevKey, null);
    prevKey = sortKey;
    await db
      .insert(areas)
      .values({ workspaceId: membership.workspaceId, userId: owner.id, ...area, sortKey })
      .onConflictDoNothing({ target: [areas.workspaceId, areas.slug] });
  }
  console.log(`Seeded starter areas for ${ownerEmail}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
