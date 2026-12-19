import { z } from 'zod';
import { isIsoDate, isValidTimeZone } from './dates';
import { uuidSchema } from './ids';
import {
  ENTITY_TYPES,
  INBOX_SOURCES,
  PROJECT_HEALTHS,
  PROJECT_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TRIAGE_ACTIONS,
} from './types';

export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;

export const ALLOWED_ATTACHMENT_MIME_PREFIXES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
] as const;

export const isoDateSchema = z.string().refine(isIsoDate, 'Expected YYYY-MM-DD calendar date');
export const timeZoneSchema = z.string().min(1).max(64).refine(isValidTimeZone, 'Invalid IANA timezone');

export const recurrenceRuleSchema = z.object({
  frequency: z.enum(['daily', 'weekly', 'monthly']),
  interval: z.number().int().min(1).max(365),
});

export const createInboxSchema = z.object({
  id: uuidSchema.optional(),
  content: z.string().trim().min(1).max(10_000),
  url: z.url().max(2_048).nullable().optional(),
  source: z.enum(INBOX_SOURCES).default('web'),
  attachmentId: uuidSchema.nullable().optional(),
});

export const triageInboxSchema = z.object({
  action: z.enum(TRIAGE_ACTIONS),
  projectId: uuidSchema.nullable().optional(),
  noteId: uuidSchema.nullable().optional(),
  dueDate: isoDateSchema.nullable().optional(),
  title: z.string().trim().min(1).max(300).optional(),
});

export const createTaskSchema = z.object({
  id: uuidSchema.optional(),
  projectId: uuidSchema.nullable().optional(),
  parentTaskId: uuidSchema.nullable().optional(),
  title: z.string().trim().min(1).max(300),
  description: z.string().max(10_000).nullable().optional(),
  status: z.enum(TASK_STATUSES).default('todo'),
  priority: z.enum(TASK_PRIORITIES).default('none'),
  dueDate: isoDateSchema.nullable().optional(),
  scheduledDate: isoDateSchema.nullable().optional(),
  recurrenceRule: recurrenceRuleSchema.nullable().optional(),
  sortKey: z.string().min(1).max(128).optional(),
});

export const updateTaskSchema = createTaskSchema.partial().omit({ id: true });

export const createAreaSchema = z.object({
  id: uuidSchema.optional(),
  name: z.string().trim().min(1).max(80),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/).min(1).max(80),
  colorToken: z.string().trim().min(1).max(32).default('neutral'),
  icon: z.string().trim().max(48).nullable().optional(),
  sortKey: z.string().min(1).max(128).optional(),
});

export const createProjectSchema = z.object({
  id: uuidSchema.optional(),
  areaId: uuidSchema.nullable().optional(),
  title: z.string().trim().min(1).max(160),
  summary: z.string().max(2_000).nullable().optional(),
  status: z.enum(PROJECT_STATUSES).default('active'),
  health: z.enum(PROJECT_HEALTHS).default('on_track'),
  targetDate: isoDateSchema.nullable().optional(),
  sortKey: z.string().min(1).max(128).optional(),
});

export const upsertDailyLogSchema = z.object({
  topThreeTaskIds: z.array(uuidSchema).max(3).default([]),
  morningIntention: z.string().max(1_000).nullable().optional(),
  shutdownSummary: z.string().max(2_000).nullable().optional(),
  contentJson: z.unknown().default([]),
  contentText: z.string().max(200_000).default(''),
});

export const createNoteSchema = z.object({
  id: uuidSchema.optional(),
  parentNoteId: uuidSchema.nullable().optional(),
  projectId: uuidSchema.nullable().optional(),
  title: z.string().trim().min(1).max(300),
  contentJson: z.unknown().default([]),
  contentText: z.string().max(500_000).default(''),
  isPinned: z.boolean().default(false),
});

export const createEntityLinkSchema = z.object({
  id: uuidSchema.optional(),
  sourceType: z.enum(ENTITY_TYPES),
  sourceId: uuidSchema,
  targetType: z.enum(ENTITY_TYPES),
  targetId: uuidSchema,
  relation: z.string().trim().min(1).max(48).default('reference'),
});

export const presignUploadSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  mimeType: z
    .string()
    .trim()
    .refine(
      (mime) => ALLOWED_ATTACHMENT_MIME_PREFIXES.includes(mime as (typeof ALLOWED_ATTACHMENT_MIME_PREFIXES)[number]),
      'Unsupported MIME type',
    ),
  sizeBytes: z.number().int().min(1).max(MAX_ATTACHMENT_BYTES),
});

export function isSafeInternalPath(path: string | null | undefined): path is string {
  if (!path) return false;
  return path.startsWith('/') && !path.startsWith('//') && !path.includes('\\');
}
