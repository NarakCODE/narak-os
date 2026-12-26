import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowsClockwiseIcon,
  BuildingsIcon,
  CheckSquareIcon,
  GearSixIcon,
  KanbanIcon,
  MagnifyingGlassIcon,
  MonitorIcon,
  MoonIcon,
  NoteBlankIcon,
  SidebarSimpleIcon,
  SunIcon,
  type Icon,
} from '@phosphor-icons/react';
import type { BootstrapPayload } from '@personal-os/shared';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { cn } from '@/lib/utils';
import { applyThemeMode, type ThemeMode } from '@/lib/theme';
import { NAV_ITEMS, type WorkspaceRoutePath } from '@/lib/workspace-meta';
import { useSessionQuery, useSwitchWorkspace, useWorkspace } from '@/lib/workspace-context';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  meta?: string;
  shortcut?: string[];
  icon: Icon;
  keywords: string;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  data,
  currentTheme,
  onToggleSidebar,
  onRefresh,
  onAnnounce,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data?: BootstrapPayload;
  currentTheme: ThemeMode;
  onToggleSidebar: () => void;
  onRefresh: () => void;
  onAnnounce: (message: string) => void;
}) {
  const navigate = useNavigate();
  const { slug: workspaceSlug, id: workspaceId } = useWorkspace();
  const workspaces = useSessionQuery().data?.workspaces;
  const switchWorkspace = useSwitchWorkspace();
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const items = useMemo<CommandItem[]>(() => {
    const go = (to: WorkspaceRoutePath) => {
      onOpenChange(false);
      void navigate({ to, params: { workspaceSlug } });
    };

    const navCommands: CommandItem[] = [
      ...NAV_ITEMS.map((item) => ({
        id: `nav-${item.to}`,
        group: 'Navigate',
        label: item.label,
        shortcut: ['G', item.shortcut],
        icon: item.icon,
        keywords: `go navigate ${item.label.toLowerCase()}`,
        onSelect: () => go(item.to),
      })),
      {
        id: 'nav-settings',
        group: 'Navigate',
        label: 'Settings',
        shortcut: ['G', 'S'],
        icon: GearSixIcon,
        keywords: 'go navigate settings preferences timezone appearance account',
        onSelect: () => go('/w/$workspaceSlug/settings'),
      },
    ];

    const taskCommands: CommandItem[] = (data?.tasks ?? [])
      .filter((t) => t.status !== 'done' && t.status !== 'canceled')
      .slice(0, 6)
      .map((t) => ({
        id: `task-${t.id}`,
        group: 'Tasks',
        label: t.title,
        meta: t.dueDate ? `Due ${t.dueDate}` : t.status.replace('_', ' '),
        icon: CheckSquareIcon,
        keywords: `task ${t.title.toLowerCase()} ${t.priority}`,
        onSelect: () => go('/w/$workspaceSlug/tasks'),
      }));

    const projectCommands: CommandItem[] = (data?.projects ?? []).slice(0, 6).map((p) => ({
      id: `project-${p.id}`,
      group: 'Projects',
      label: p.title,
      meta: p.status,
      icon: KanbanIcon,
      keywords: `project ${p.title.toLowerCase()} ${p.status} ${p.health}`,
      onSelect: () => go('/w/$workspaceSlug/projects'),
    }));

    const noteCommands: CommandItem[] = (data?.pinnedNotes ?? []).slice(0, 6).map((n) => ({
      id: `note-${n.id}`,
      group: 'Pinned notes',
      label: n.title,
      meta: 'Pinned',
      icon: NoteBlankIcon,
      keywords: `note ${n.title.toLowerCase()}`,
      onSelect: () => go('/w/$workspaceSlug/notes'),
    }));

    const workspaceCommands: CommandItem[] = (workspaces ?? [])
      .filter((w) => w.id !== workspaceId)
      .map((w) => ({
        id: `workspace-${w.id}`,
        group: 'Switch workspace',
        label: w.name,
        meta: w.slug,
        icon: BuildingsIcon,
        keywords: `switch workspace ${w.name.toLowerCase()} ${w.slug}`,
        onSelect: () => {
          onOpenChange(false);
          switchWorkspace(w);
        },
      }));

    const setTheme = (mode: ThemeMode) => {
      applyThemeMode(mode);
      onAnnounce(`Theme set to ${mode}`);
      onOpenChange(false);
    };

    const actionCommands: CommandItem[] = [
      {
        id: 'action-refresh',
        group: 'Actions',
        label: 'Refresh workspace',
        icon: ArrowsClockwiseIcon,
        keywords: 'refresh reload sync bootstrap workspace',
        onSelect: () => {
          onRefresh();
          onOpenChange(false);
        },
      },
      {
        id: 'action-sidebar',
        group: 'Actions',
        label: 'Toggle sidebar',
        shortcut: ['['],
        icon: SidebarSimpleIcon,
        keywords: 'sidebar collapse expand rail navigation',
        onSelect: () => {
          onToggleSidebar();
          onOpenChange(false);
        },
      },
      {
        id: 'theme-system',
        group: 'Appearance',
        label: 'Use system theme',
        meta: currentTheme === 'system' ? 'Active' : undefined,
        icon: MonitorIcon,
        keywords: 'theme appearance system auto',
        onSelect: () => setTheme('system'),
      },
      {
        id: 'theme-light',
        group: 'Appearance',
        label: 'Switch to light theme',
        meta: currentTheme === 'light' ? 'Active' : undefined,
        icon: SunIcon,
        keywords: 'theme appearance light bright',
        onSelect: () => setTheme('light'),
      },
      {
        id: 'theme-dark',
        group: 'Appearance',
        label: 'Switch to dark theme',
        meta: currentTheme === 'dark' ? 'Active' : undefined,
        icon: MoonIcon,
        keywords: 'theme appearance dark night',
        onSelect: () => setTheme('dark'),
      },
    ];

    return [
      ...navCommands,
      ...workspaceCommands,
      ...taskCommands,
      ...projectCommands,
      ...noteCommands,
      ...actionCommands,
    ];
  }, [
    currentTheme,
    data,
    navigate,
    onAnnounce,
    onOpenChange,
    onRefresh,
    onToggleSidebar,
    switchWorkspace,
    workspaceId,
    workspaceSlug,
    workspaces,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    const terms = q.split(/\s+/);
    return items.filter((item) =>
      terms.every((t) => item.keywords.includes(t) || item.label.toLowerCase().includes(t)),
    );
  }, [items, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, { item: CommandItem; flatIndex: number }[]>();
    filtered.forEach((item, flatIndex) => {
      const list = map.get(item.group) ?? [];
      list.push({ item, flatIndex });
      map.set(item.group, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const safeIndex = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : -1;
  const activeItem = safeIndex >= 0 ? filtered[safeIndex] : undefined;

  function onInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex(filtered.length - 1);
    } else if (e.key === 'Enter' && activeItem) {
      e.preventDefault();
      activeItem.onSelect();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        initialFocus={() => inputRef.current}
        className="top-palette translate-y-0 gap-0 overflow-hidden p-0 duration-0 data-open:animate-none data-closed:animate-none sm:max-w-136"
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        <DialogDescription className="sr-only">
          Search pages, tasks, projects, pinned notes, and workspace actions.
        </DialogDescription>

        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <MagnifyingGlassIcon
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={activeItem ? `cmd-opt-${activeItem.id}` : undefined}
            aria-autocomplete="list"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Jump to a page, task, project, or action…"
            className="min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted-foreground outline-none focus-visible:outline-none sm:text-sm"
          />
          <Kbd>Esc</Kbd>
        </div>

        <div
          id={listboxId}
          role="listbox"
          aria-label="Commands"
          className="max-h-palette scrollbar-thin overflow-y-auto overscroll-contain scroll-py-2 p-2"
        >
          {grouped.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <p className="text-sm font-medium text-foreground">
                No matches for &ldquo;{query.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="cursor-pointer text-xs font-medium text-brand underline underline-offset-4 select-none"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {grouped.map(([group, entries]) => (
                <div key={group} role="group" aria-label={group} className="flex flex-col gap-0.5">
                  <div className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">
                    {group}
                  </div>
                  {entries.map(({ item, flatIndex }) => {
                    const IconComp = item.icon;
                    const selected = flatIndex === safeIndex;
                    return (
                      <button
                        key={item.id}
                        id={`cmd-opt-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onMouseMove={() => setActiveIndex(flatIndex)}
                        onClick={() => item.onSelect()}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-sm select-none transition-[background-color,color] duration-100 ease-[var(--ease-out)]',
                          selected
                            ? 'bg-muted font-medium text-foreground'
                            : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                        )}
                      >
                        <IconComp className="size-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {item.meta && (
                          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                            {item.meta}
                          </span>
                        )}
                        {item.shortcut && (
                          <KbdGroup className="shrink-0">
                            {item.shortcut.map((k) => (
                              <Kbd key={k}>{k}</Kbd>
                            ))}
                          </KbdGroup>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>↵</Kbd>
              <span>Open</span>
            </span>
          </div>
          <span className="tabular-nums">{filtered.length} commands</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
