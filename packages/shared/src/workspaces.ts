import { z } from 'zod';
import { uuidSchema } from './ids';
import type { SessionUser } from './types';

export const WORKSPACE_ROLES = ['owner', 'admin', 'member'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

/** Roles that can be granted directly. Ownership only moves through a transfer. */
export const ASSIGNABLE_WORKSPACE_ROLES = ['admin', 'member'] as const;
export type AssignableWorkspaceRole = (typeof ASSIGNABLE_WORKSPACE_ROLES)[number];

export const INVITATION_TTL_DAYS = 7;

const ROLE_PERMISSIONS = {
  'workspace:view': ['owner', 'admin', 'member'],
  'tasks:manage': ['owner', 'admin', 'member'],
  'projects:manage': ['owner', 'admin', 'member'],
  'members:manage': ['owner', 'admin'],
  'settings:manage': ['owner', 'admin'],
  'ownership:transfer': ['owner'],
  'workspace:delete': ['owner'],
} as const satisfies Record<string, readonly WorkspaceRole[]>;

export type WorkspacePermission = keyof typeof ROLE_PERMISSIONS;

export function roleCan(role: WorkspaceRole, permission: WorkspacePermission): boolean {
  return (ROLE_PERMISSIONS[permission] as readonly WorkspaceRole[]).includes(role);
}

export const WORKSPACE_SLUG_MAX = 48;

export const workspaceNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a workspace name.')
  .max(80, 'Use 80 characters or fewer.');

export const workspaceSlugSchema = z
  .string()
  .trim()
  .min(2, 'Use at least 2 characters.')
  .max(WORKSPACE_SLUG_MAX, `Use ${WORKSPACE_SLUG_MAX} characters or fewer.`)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens.');

/** Suggests a slug from a name; empty when the name has no Latin letters or digits. */
export function slugifyWorkspaceName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, WORKSPACE_SLUG_MAX)
    .replace(/^-+|-+$/g, '');
}

export const createWorkspaceSchema = z.object({
  id: uuidSchema.optional(),
  name: workspaceNameSchema,
  slug: workspaceSlugSchema,
});

export const updateWorkspaceSchema = z
  .object({ name: workspaceNameSchema, slug: workspaceSlugSchema })
  .partial()
  .refine((v) => v.name !== undefined || v.slug !== undefined, 'Provide a name or slug.');

export const assignableRoleSchema = z.enum(ASSIGNABLE_WORKSPACE_ROLES);

export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.')),
  role: assignableRoleSchema.default('member'),
});

export const updateMemberSchema = z.object({ role: assignableRoleSchema });
export const transferOwnershipSchema = z.object({ userId: uuidSchema });
export const invitationTokenSchema = z.object({ token: z.string().min(1).max(128) });

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
}

export interface SessionPayload {
  user: SessionUser;
  workspaces: WorkspaceSummary[];
}

export interface WorkspaceMember {
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: WorkspaceRole;
  joinedAt: string;
}

export interface WorkspaceInvitation {
  id: string;
  email: string;
  role: AssignableWorkspaceRole;
  expiresAt: string;
  createdAt: string;
}

/** The token is only ever returned here; the server stores its hash. */
export interface CreatedInvitation extends WorkspaceInvitation {
  token: string;
}

export interface InvitationPreview {
  workspaceName: string;
  role: AssignableWorkspaceRole;
  expiresAt: string;
}
