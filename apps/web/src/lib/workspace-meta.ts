import { useEffect, useState } from 'react';
import {
  CalendarCheckIcon,
  CheckSquareIcon,
  GearSixIcon,
  KanbanIcon,
  NoteBlankIcon,
  TrayIcon,
  type Icon,
} from '@phosphor-icons/react';
import { ApiClientError } from './api-client';
import { getThemeMode, subscribeThemeMode, type ThemeMode } from './theme';

export type WorkspaceRoutePath =
  | '/w/$workspaceSlug'
  | '/w/$workspaceSlug/inbox'
  | '/w/$workspaceSlug/tasks'
  | '/w/$workspaceSlug/projects'
  | '/w/$workspaceSlug/notes'
  | '/w/$workspaceSlug/settings';

export interface NavItem {
  to: Exclude<WorkspaceRoutePath, '/w/$workspaceSlug/settings'>;
  label: string;
  shortcut: string;
  icon: Icon;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/w/$workspaceSlug', label: 'Today', shortcut: 'T', icon: CalendarCheckIcon },
  { to: '/w/$workspaceSlug/inbox', label: 'Inbox', shortcut: 'I', icon: TrayIcon },
  { to: '/w/$workspaceSlug/tasks', label: 'Tasks', shortcut: 'K', icon: CheckSquareIcon },
  { to: '/w/$workspaceSlug/projects', label: 'Projects', shortcut: 'P', icon: KanbanIcon },
  { to: '/w/$workspaceSlug/notes', label: 'Notes', shortcut: 'N', icon: NoteBlankIcon },
];

export const ROUTE_META: Record<
  WorkspaceRoutePath,
  { title: string; subtitle: string; icon: Icon; shortcut: string }
> = {
  '/w/$workspaceSlug': {
    title: 'Today',
    subtitle: 'Daily focus, deadlines, and workspace pulse',
    icon: CalendarCheckIcon,
    shortcut: 'T',
  },
  '/w/$workspaceSlug/inbox': {
    title: 'Inbox',
    subtitle: 'Raw captures waiting for triage',
    icon: TrayIcon,
    shortcut: 'I',
  },
  '/w/$workspaceSlug/tasks': {
    title: 'Tasks',
    subtitle: 'Active work, deadlines, and scheduled execution',
    icon: CheckSquareIcon,
    shortcut: 'K',
  },
  '/w/$workspaceSlug/projects': {
    title: 'Projects',
    subtitle: 'Finite outcomes across areas of responsibility',
    icon: KanbanIcon,
    shortcut: 'P',
  },
  '/w/$workspaceSlug/notes': {
    title: 'Notes',
    subtitle: 'Pinned pages and connected knowledge',
    icon: NoteBlankIcon,
    shortcut: 'N',
  },
  '/w/$workspaceSlug/settings': {
    title: 'Settings',
    subtitle: 'Workspace, members, appearance, and account',
    icon: GearSixIcon,
    shortcut: 'S',
  },
};

/** Maps a pathname such as `/w/acme/inbox/` to its route pattern; unknown pages map to Today. */
export function toWorkspaceRoute(pathname: string): WorkspaceRoutePath {
  const pattern = pathname.replace(/\/+$/, '').replace(/^\/w\/[^/]+/, '/w/$$workspaceSlug');
  return (pattern in ROUTE_META ? pattern : '/w/$workspaceSlug') as WorkspaceRoutePath;
}

/** Errors a retry cannot fix: signed out, forbidden, no longer a member, or unconfigured. */
export function shouldRetryQuery(count: number, err: Error): boolean {
  if (err instanceof ApiClientError && [401, 403, 404, 410, 503].includes(err.status)) return false;
  return count < 1;
}

export function useThemeMode(): ThemeMode {
  const [mode, setMode] = useState<ThemeMode>(() => getThemeMode());

  useEffect(() => subscribeThemeMode(setMode), []);

  return mode;
}

export function formatCalendarDate(isoDate: string, locale?: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const date = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!));
  return new Intl.DateTimeFormat(
    locale ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US'),
    {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    },
  ).format(date);
}

export function formatShortDate(isoTimestamp: string, timeZone?: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  const locale = typeof navigator !== 'undefined' ? navigator.language : 'en-US';
  try {
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(date);
  }
}

export function getUserInitials(name?: string | null, email?: string | null): string {
  const source = (name?.trim() || email?.trim() || 'NO').replace(/@.*$/, '');
  const tokens = source.split(/[\s._-]+/).filter(Boolean);
  if (tokens.length >= 2) {
    return `${tokens[0]![0]!}${tokens[1]![0]!}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
