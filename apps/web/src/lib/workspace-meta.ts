import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarCheckIcon,
  CheckSquareIcon,
  GearSixIcon,
  KanbanIcon,
  NoteBlankIcon,
  TrayIcon,
  type Icon,
} from '@phosphor-icons/react';
import { ApiClientError, BOOTSTRAP_QUERY_KEY, fetchBootstrap } from './api-client';
import { getThemeMode, subscribeThemeMode, type ThemeMode } from './theme';

export type WorkspaceRoutePath =
  | '/dashboard'
  | '/dashboard/inbox'
  | '/dashboard/tasks'
  | '/dashboard/projects'
  | '/dashboard/notes'
  | '/dashboard/settings';

export interface NavItem {
  to: Exclude<WorkspaceRoutePath, '/dashboard/settings'>;
  label: string;
  shortcut: string;
  icon: Icon;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/dashboard', label: 'Today', shortcut: 'T', icon: CalendarCheckIcon },
  { to: '/dashboard/inbox', label: 'Inbox', shortcut: 'I', icon: TrayIcon },
  { to: '/dashboard/tasks', label: 'Tasks', shortcut: 'K', icon: CheckSquareIcon },
  { to: '/dashboard/projects', label: 'Projects', shortcut: 'P', icon: KanbanIcon },
  { to: '/dashboard/notes', label: 'Notes', shortcut: 'N', icon: NoteBlankIcon },
];

export const ROUTE_META: Record<
  WorkspaceRoutePath,
  { title: string; subtitle: string; icon: Icon; shortcut: string }
> = {
  '/dashboard': {
    title: 'Today',
    subtitle: 'Daily focus, deadlines, and workspace pulse',
    icon: CalendarCheckIcon,
    shortcut: 'T',
  },
  '/dashboard/inbox': {
    title: 'Inbox',
    subtitle: 'Raw captures waiting for triage',
    icon: TrayIcon,
    shortcut: 'I',
  },
  '/dashboard/tasks': {
    title: 'Tasks',
    subtitle: 'Active work, deadlines, and scheduled execution',
    icon: CheckSquareIcon,
    shortcut: 'K',
  },
  '/dashboard/projects': {
    title: 'Projects',
    subtitle: 'Finite outcomes across areas of responsibility',
    icon: KanbanIcon,
    shortcut: 'P',
  },
  '/dashboard/notes': {
    title: 'Notes',
    subtitle: 'Pinned pages and connected knowledge',
    icon: NoteBlankIcon,
    shortcut: 'N',
  },
  '/dashboard/settings': {
    title: 'Settings',
    subtitle: 'Appearance, timezone, shortcuts, and account',
    icon: GearSixIcon,
    shortcut: 'S',
  },
};

export function useBootstrapQuery(enabled = true) {
  return useQuery({
    queryKey: BOOTSTRAP_QUERY_KEY,
    queryFn: fetchBootstrap,
    enabled,
    retry: (count, err) => {
      if (
        err instanceof ApiClientError &&
        (err.status === 401 || err.status === 403 || err.status === 503)
      ) {
        return false;
      }
      return count < 1;
    },
  });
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
