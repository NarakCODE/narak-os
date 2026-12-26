import { sql, type SQL } from 'drizzle-orm';
import {
  boolean,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  DEFAULT_TIMEZONE,
  ENTITY_TYPES,
  INBOX_SOURCES,
  PROJECT_HEALTHS,
  PROJECT_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TRIAGE_ACTIONS,
  WORKSPACE_ROLES,
  generateId,
  type AssignableWorkspaceRole,
  type RecurrenceRule,
} from '@personal-os/shared';

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

export const taskStatusEnum = pgEnum('task_status', TASK_STATUSES);
export const taskPriorityEnum = pgEnum('task_priority', TASK_PRIORITIES);
export const projectStatusEnum = pgEnum('project_status', PROJECT_STATUSES);
export const projectHealthEnum = pgEnum('project_health', PROJECT_HEALTHS);
export const inboxSourceEnum = pgEnum('inbox_source', INBOX_SOURCES);
export const entityTypeEnum = pgEnum('entity_type', ENTITY_TYPES);
export const triageActionEnum = pgEnum('triage_action', TRIAGE_ACTIONS);

export const workspaceRoleEnum = pgEnum('workspace_role', WORKSPACE_ROLES);

export const user = pgTable('user', {
  id: uuid('id').primaryKey().$defaultFn(generateId),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  timezone: text('timezone').notNull().default(DEFAULT_TIMEZONE),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  'session',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
);

export const account = pgTable(
  'account',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('account_user_id_idx').on(t.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);

export const passkey = pgTable(
  'passkey',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    name: text('name'),
    publicKey: text('public_key').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    credentialID: text('credential_id').notNull().unique(),
    counter: integer('counter').notNull(),
    deviceType: text('device_type').notNull(),
    backedUp: boolean('backed_up').notNull(),
    transports: text('transports'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    aaguid: text('aaguid'),
  },
  (t) => [index('passkey_user_id_idx').on(t.userId)],
);

export const workspaces = pgTable('workspaces', {
  id: uuid('id').primaryKey().$defaultFn(generateId),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const workspaceMemberships = pgTable(
  'workspace_memberships',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: workspaceRoleEnum('role').notNull().default('member'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('workspace_memberships_workspace_user_uq').on(t.workspaceId, t.userId),
    index('workspace_memberships_user_idx').on(t.userId),
    // A workspace never has two Owners, even when transfers race.
    uniqueIndex('workspace_memberships_one_owner_uq')
      .on(t.workspaceId)
      .where(sql`${t.role} = 'owner'`),
  ],
);

export const workspaceInvitations = pgTable(
  'workspace_invitations',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: workspaceRoleEnum('role').$type<AssignableWorkspaceRole>().notNull().default('member'),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: uuid('invited_by').references(() => user.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    acceptedBy: uuid('accepted_by').references(() => user.id, { onDelete: 'set null' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('workspace_invitations_pending_uq')
      .on(t.workspaceId, t.email)
      .where(sql`${t.acceptedAt} IS NULL AND ${t.revokedAt} IS NULL`),
    index('workspace_invitations_email_idx').on(t.email),
  ],
);

/**
 * Tenant key for workspace-owned rows. References between these rows use composite
 * (workspace_id, *_id) foreign keys, so a row can never point into another workspace.
 * Their migrations use `ON DELETE SET NULL (<column>)`, which Drizzle cannot express: re-apply the
 * column list by hand if drizzle-kit regenerates one, or deletes would try to null workspace_id.
 * Deleting a workspace that still has content is blocked until a retention policy exists (ADR-0009).
 */
const workspaceId = () =>
  uuid('workspace_id')
    .notNull()
    .references(() => workspaces.id, { onDelete: 'restrict' });

export const areas = pgTable(
  'areas',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: workspaceId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    colorToken: text('color_token').notNull().default('neutral'),
    icon: text('icon'),
    sortKey: text('sort_key').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('areas_workspace_id_uq').on(t.workspaceId, t.id),
    uniqueIndex('areas_workspace_slug_uq').on(t.workspaceId, t.slug),
  ],
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: workspaceId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    areaId: uuid('area_id'),
    title: text('title').notNull(),
    summary: text('summary'),
    status: projectStatusEnum('status').notNull().default('active'),
    health: projectHealthEnum('health').notNull().default('on_track'),
    targetDate: date('target_date', { mode: 'string' }),
    overviewNoteId: uuid('overview_note_id'),
    sortKey: text('sort_key').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('projects_workspace_id_uq').on(t.workspaceId, t.id),
    foreignKey({
      name: 'projects_area_fk',
      columns: [t.workspaceId, t.areaId],
      foreignColumns: [areas.workspaceId, areas.id],
    }).onDelete('set null'),
    index('projects_workspace_active_idx')
      .on(t.workspaceId, t.status, t.sortKey)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: workspaceId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id'),
    parentTaskId: uuid('parent_task_id'),
    title: text('title').notNull(),
    description: text('description'),
    status: taskStatusEnum('status').notNull().default('todo'),
    priority: taskPriorityEnum('priority').notNull().default('none'),
    dueDate: date('due_date', { mode: 'string' }),
    scheduledDate: date('scheduled_date', { mode: 'string' }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    recurrenceRule: jsonb('recurrence_rule').$type<RecurrenceRule | null>(),
    sortKey: text('sort_key').notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('tasks_workspace_id_uq').on(t.workspaceId, t.id),
    foreignKey({
      name: 'tasks_project_fk',
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete('set null'),
    foreignKey({
      name: 'tasks_parent_fk',
      columns: [t.workspaceId, t.parentTaskId],
      foreignColumns: [t.workspaceId, t.id],
    }).onDelete('set null'),
    index('tasks_workspace_status_scheduled_idx')
      .on(t.workspaceId, t.status, t.scheduledDate)
      .where(sql`${t.deletedAt} IS NULL`),
    index('tasks_workspace_due_date_idx')
      .on(t.workspaceId, t.dueDate)
      .where(sql`${t.deletedAt} IS NULL`),
    index('tasks_project_idx')
      .on(t.projectId)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const attachments = pgTable(
  'attachments',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: workspaceId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    r2Key: text('r2_key').notNull().unique(),
    filename: text('filename').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('attachments_workspace_id_uq').on(t.workspaceId, t.id),
  ],
);

export const inboxItems = pgTable(
  'inbox_items',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: workspaceId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    url: text('url'),
    source: inboxSourceEnum('source').notNull().default('web'),
    attachmentId: uuid('attachment_id'),
    triagedAt: timestamp('triaged_at', { withTimezone: true }),
    triagedAction: triageActionEnum('triaged_action'),
    targetType: entityTypeEnum('target_type'),
    targetId: uuid('target_id'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'inbox_items_attachment_fk',
      columns: [t.workspaceId, t.attachmentId],
      foreignColumns: [attachments.workspaceId, attachments.id],
    }).onDelete('set null'),
    index('inbox_workspace_untriaged_idx')
      .on(t.workspaceId, t.userId, t.createdAt)
      .where(sql`${t.triagedAt} IS NULL AND ${t.deletedAt} IS NULL`),
  ],
);

export const dailyLogs = pgTable(
  'daily_logs',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: workspaceId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    logDate: date('log_date', { mode: 'string' }).notNull(),
    topThreeTaskIds: jsonb('top_three_task_ids').$type<string[]>().notNull().default([]),
    morningIntention: text('morning_intention'),
    shutdownSummary: text('shutdown_summary'),
    contentJson: jsonb('content_json').$type<unknown>().notNull().default([]),
    contentText: text('content_text').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('daily_logs_workspace_user_date_uq').on(t.workspaceId, t.userId, t.logDate),
  ],
);

export const notes = pgTable(
  'notes',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: workspaceId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    parentNoteId: uuid('parent_note_id'),
    projectId: uuid('project_id'),
    title: text('title').notNull(),
    contentJson: jsonb('content_json').$type<unknown>().notNull().default([]),
    contentText: text('content_text').notNull().default(''),
    isPinned: boolean('is_pinned').notNull().default(false),
    // 'simple' keeps multilingual UTF-8 tokens (Latin, Khmer, CJK) intact without English stemming.
    searchVector: tsvector('search_vector').generatedAlwaysAs(
      (): SQL => sql`to_tsvector('simple', coalesce("title", '') || ' ' || coalesce("content_text", ''))`,
    ),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('notes_workspace_id_uq').on(t.workspaceId, t.id),
    foreignKey({
      name: 'notes_parent_fk',
      columns: [t.workspaceId, t.parentNoteId],
      foreignColumns: [t.workspaceId, t.id],
    }).onDelete('set null'),
    foreignKey({
      name: 'notes_project_fk',
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete('set null'),
    index('notes_search_vector_gin_idx').using('gin', t.searchVector),
    index('notes_workspace_pinned_idx')
      .on(t.workspaceId, t.isPinned, t.updatedAt)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: workspaceId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    colorToken: text('color_token').notNull().default('neutral'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('tags_workspace_id_uq').on(t.workspaceId, t.id),
    uniqueIndex('tags_workspace_name_uq').on(t.workspaceId, t.name),
  ],
);

export const entityTags = pgTable(
  'entity_tags',
  {
    workspaceId: workspaceId(),
    tagId: uuid('tag_id').notNull(),
    entityType: entityTypeEnum('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tagId, t.entityType, t.entityId] }),
    foreignKey({
      name: 'entity_tags_tag_fk',
      columns: [t.workspaceId, t.tagId],
      foreignColumns: [tags.workspaceId, tags.id],
    }).onDelete('cascade'),
  ],
);

export const entityLinks = pgTable(
  'entity_links',
  {
    id: uuid('id').primaryKey().$defaultFn(generateId),
    workspaceId: workspaceId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    sourceType: entityTypeEnum('source_type').notNull(),
    sourceId: uuid('source_id').notNull(),
    targetType: entityTypeEnum('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    relation: text('relation').notNull().default('reference'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('entity_links_edge_uq').on(
      t.workspaceId,
      t.sourceType,
      t.sourceId,
      t.targetType,
      t.targetId,
      t.relation,
    ),
    index('entity_links_target_idx').on(t.workspaceId, t.targetType, t.targetId),
  ],
);
