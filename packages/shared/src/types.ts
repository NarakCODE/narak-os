import type { RecurrenceRule } from './dates';
import type { WorkspaceSummary } from './workspaces';

export const TASK_STATUSES = ['todo', 'in_progress', 'blocked', 'done', 'canceled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['none', 'low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const PROJECT_STATUSES = ['backlog', 'active', 'paused', 'completed', 'archived'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_HEALTHS = ['on_track', 'at_risk', 'off_track'] as const;
export type ProjectHealth = (typeof PROJECT_HEALTHS)[number];

export const INBOX_SOURCES = ['web', 'pwa', 'telegram', 'api'] as const;
export type InboxSource = (typeof INBOX_SOURCES)[number];

export const ENTITY_TYPES = ['task', 'project', 'note', 'daily_log', 'inbox_item'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const TRIAGE_ACTIONS = ['convert_task', 'append_note', 'send_project', 'archive'] as const;
export type TriageAction = (typeof TRIAGE_ACTIONS)[number];

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  image: string | null;
  timezone: string;
}

export interface AreaSummary {
  id: string;
  name: string;
  slug: string;
  colorToken: string;
  icon: string | null;
  sortKey: string;
}

export interface ProjectSummary {
  id: string;
  areaId: string | null;
  title: string;
  summary: string | null;
  status: ProjectStatus;
  health: ProjectHealth;
  targetDate: string | null;
  overviewNoteId: string | null;
  sortKey: string;
  updatedAt: string;
}

export interface TaskSummary {
  id: string;
  projectId: string | null;
  parentTaskId: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  scheduledDate: string | null;
  completedAt: string | null;
  recurrenceRule: RecurrenceRule | null;
  sortKey: string;
  updatedAt: string;
}

export interface InboxItemSummary {
  id: string;
  content: string;
  url: string | null;
  source: InboxSource;
  attachmentId: string | null;
  createdAt: string;
}

export interface NoteTitleSummary {
  id: string;
  parentNoteId: string | null;
  projectId: string | null;
  title: string;
  isPinned: boolean;
  updatedAt: string;
}

export interface DailyLogSummary {
  id: string;
  logDate: string;
  topThreeTaskIds: string[];
  morningIntention: string | null;
  shutdownSummary: string | null;
  contentJson: unknown;
  contentText: string;
  updatedAt: string;
}

export interface BootstrapPayload {
  user: SessionUser;
  workspace: WorkspaceSummary;
  serverDate: string;
  areas: AreaSummary[];
  projects: ProjectSummary[];
  tasks: TaskSummary[];
  inbox: InboxItemSummary[];
  pinnedNotes: NoteTitleSummary[];
  todayLog: DailyLogSummary | null;
}
