import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  ArrowsClockwiseIcon,
  GearSixIcon,
  KanbanIcon,
  ListIcon,
  MagnifyingGlassIcon,
  MonitorIcon,
  MoonIcon,
  NoteBlankIcon,
  SidebarSimpleIcon,
  SignInIcon,
  SunIcon,
  XIcon,
} from '@phosphor-icons/react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { BrandLockup } from '@/components/Brand';
import { CommandPalette } from '@/components/CommandPalette';
import { WorkspaceSwitcher } from '@/components/WorkspaceSwitcher';
import { formatPageTitle } from '@/lib/brand';
import { cn } from '@/lib/utils';
import { cycleThemeMode, type ThemeMode } from '@/lib/theme';
import {
  NAV_ITEMS,
  ROUTE_META,
  formatCalendarDate,
  getUserInitials,
  toWorkspaceRoute,
  useThemeMode,
  type WorkspaceRoutePath,
} from '@/lib/workspace-meta';
import { useBootstrapQuery, useWorkspace } from '@/lib/workspace-context';

const SIDEBAR_STORAGE_KEY = 'personal-os-sidebar-collapsed';

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    Boolean(target.closest('[contenteditable="true"]'))
  );
}

const THEME_LABELS: Record<ThemeMode, string> = {
  system: 'System theme',
  light: 'Light theme',
  dark: 'Dark theme',
};

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(readInitialCollapsed);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const themeMode = useThemeMode();
  const bootstrapQuery = useBootstrapQuery();
  const mainRef = useRef<HTMLElement>(null);
  const hasMountedRef = useRef(false);
  const pendingChordRef = useRef<number | null>(null);

  const workspace = useWorkspace();
  const workspaceSlug = workspace.slug;
  const routeKey = toWorkspaceRoute(pathname);
  const currentRoute = ROUTE_META[routeKey];

  const announce = useCallback((message: string) => {
    setAnnouncement('');
    requestAnimationFrame(() => setAnnouncement(message));
  }, []);

  const toggleSidebar = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage write errors in restricted browsing modes.
      }
      announce(next ? 'Sidebar collapsed' : 'Sidebar expanded');
      return next;
    });
  }, [announce]);

  const handleRefresh = useCallback(() => {
    void bootstrapQuery.refetch().then((res) => {
      if (res.isError) {
        announce('Workspace refresh failed');
        toast.error('Unable to refresh workspace');
      } else {
        announce('Workspace refreshed');
        toast.success('Workspace synced');
      }
    });
  }, [announce, bootstrapQuery]);

  const handleCycleTheme = useCallback(() => {
    const next = cycleThemeMode(themeMode);
    announce(`Switched to ${THEME_LABELS[next].toLowerCase()}`);
  }, [announce, themeMode]);

  useEffect(() => {
    document.title = formatPageTitle(`${currentRoute.title} · ${workspace.name}`);
    if (hasMountedRef.current) {
      mainRef.current?.focus({ preventScroll: true });
      setMobileDrawerOpen(false);
    } else {
      hasMountedRef.current = true;
    }
  }, [currentRoute.title, pathname, workspace.name]);

  const announcedWorkspaceRef = useRef(workspace.id);
  useEffect(() => {
    if (announcedWorkspaceRef.current === workspace.id) return;
    announcedWorkspaceRef.current = workspace.id;
    announce(`Switched to ${workspace.name}`);
  }, [announce, workspace.id, workspace.name]);

  useEffect(() => {
    const chordMap: Record<string, WorkspaceRoutePath> = {
      t: '/w/$workspaceSlug',
      i: '/w/$workspaceSlug/inbox',
      k: '/w/$workspaceSlug/tasks',
      p: '/w/$workspaceSlug/projects',
      n: '/w/$workspaceSlug/notes',
      s: '/w/$workspaceSlug/settings',
    };

    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        toggleSidebar();
        return;
      }

      if (paletteOpen || mobileDrawerOpen || isEditableTarget(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === '[') {
        e.preventDefault();
        toggleSidebar();
        return;
      }

      if (pendingChordRef.current !== null) {
        window.clearTimeout(pendingChordRef.current);
        pendingChordRef.current = null;
        const dest = chordMap[key];
        if (dest) {
          e.preventDefault();
          void navigate({ to: dest, params: { workspaceSlug } });
        }
        return;
      }

      if (key === 'g') {
        pendingChordRef.current = window.setTimeout(() => {
          pendingChordRef.current = null;
        }, 800);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (pendingChordRef.current !== null) window.clearTimeout(pendingChordRef.current);
    };
  }, [mobileDrawerOpen, navigate, paletteOpen, toggleSidebar, workspaceSlug]);

  const data = bootstrapQuery.data;
  const inboxCount = data?.inbox.length ?? 0;
  const openTasksCount =
    data?.tasks.filter((t) => t.status !== 'done' && t.status !== 'canceled').length ?? 0;
  const activeProjects = data?.projects.filter((p) => p.status === 'active') ?? [];
  const pinnedNotes = data?.pinnedNotes ?? [];

  const navCounts: Partial<Record<WorkspaceRoutePath, number>> = {
    '/w/$workspaceSlug/inbox': inboxCount,
    '/w/$workspaceSlug/tasks': openTasksCount,
    '/w/$workspaceSlug/projects': activeProjects.length,
    '/w/$workspaceSlug/notes': pinnedNotes.length,
  };

  function renderSidebarContent(isCollapsed: boolean, onNavigate?: () => void) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-3">
          {!isCollapsed && (
            <Link
              to="/w/$workspaceSlug"
              params={{ workspaceSlug }}
              onClick={onNavigate}
              className="flex min-w-0 items-center rounded-xl py-1 transition-opacity duration-150 ease-[var(--ease-out)] hover:opacity-85"
            >
              <BrandLockup size="sm" />
            </Link>
          )}

          {onNavigate ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close navigation drawer"
              onClick={onNavigate}
            >
              <XIcon aria-hidden="true" />
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-expanded={!isCollapsed}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={toggleSidebar}
              className={cn(isCollapsed && 'mx-auto')}
            >
              <SidebarSimpleIcon
                weight={isCollapsed ? 'regular' : 'duotone'}
                aria-hidden="true"
              />
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-2 px-2.5 pb-2">
          <WorkspaceSwitcher collapsed={isCollapsed} onNavigate={onNavigate} />
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              setPaletteOpen(true);
            }}
            aria-label="Search workspace"
            className={cn(
              'flex h-9 w-full cursor-pointer items-center gap-2 rounded-2xl border border-transparent bg-card text-xs text-muted-foreground shadow-[var(--shadow-border)] select-none transition-[transform,background-color,color,box-shadow] duration-150 ease-[var(--ease-out)] hover:bg-card hover:text-foreground hover:shadow-[var(--shadow-border-hover)] active:scale-[0.98]',
              isCollapsed ? 'justify-center px-0' : 'ps-3 pe-2',
            )}
          >
            <MagnifyingGlassIcon className="size-3.5 shrink-0" aria-hidden="true" />
            {!isCollapsed && (
              <>
                <span className="min-w-0 flex-1 truncate text-start">Search…</span>
                <Kbd>⌘K</Kbd>
              </>
            )}
          </button>
        </div>

        <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-2.5 py-2">
          <nav aria-label="Primary navigation" className="flex flex-col gap-0.5">
            {!isCollapsed && (
              <span className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">
                Workspace
              </span>
            )}
            {NAV_ITEMS.map(({ to, label, icon: IconComp }) => {
              const count = navCounts[to] ?? 0;
              const isActive =
                routeKey === to;
              const linkNode = (
                <Link
                  to={to}
                  params={{ workspaceSlug }}
                  activeOptions={{ exact: to === '/w/$workspaceSlug' }}
                  onClick={onNavigate}
                  aria-label={isCollapsed ? label : undefined}
                  className={cn(
                    'group relative flex h-9 items-center gap-2.5 rounded-2xl border border-transparent text-sm text-muted-foreground transition-[background-color,color,box-shadow] duration-150 ease-[var(--ease-out)] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&.active]:bg-card [&.active]:font-medium [&.active]:text-foreground [&.active]:shadow-[var(--shadow-border)]',
                    isCollapsed ? 'justify-center px-0' : 'ps-3 pe-2',
                  )}
                >
                  <IconComp
                    className="size-4 shrink-0"
                    weight={isActive ? 'fill' : 'regular'}
                    aria-hidden="true"
                  />
                  {!isCollapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                  {!isCollapsed && count > 0 && (
                    <Badge
                      variant={to === '/w/$workspaceSlug/inbox' ? 'default' : 'secondary'}
                      className="tabular-nums"
                    >
                      {count}
                    </Badge>
                  )}
                  {isCollapsed && to === '/w/$workspaceSlug/inbox' && inboxCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 end-1.5 size-1.5 rounded-full bg-brand"
                    />
                  )}
                </Link>
              );

              if (!isCollapsed) return <div key={to}>{linkNode}</div>;

              return (
                <Tooltip key={to} delay={250}>
                  <TooltipTrigger render={linkNode} />
                  <TooltipContent side="right">{label}</TooltipContent>
                </Tooltip>
              );
            })}
          </nav>

          {!isCollapsed && (
            <section aria-label="Active projects" className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between px-2.5 pb-1">
                <span className="text-xs font-medium text-muted-foreground">
                  Active projects
                </span>
                {activeProjects.length > 0 && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {activeProjects.length}
                  </span>
                )}
              </div>
              {activeProjects.length === 0 ? (
                <p className="px-2.5 py-1 text-xs text-muted-foreground">No active projects</p>
              ) : (
                activeProjects.slice(0, 4).map((project) => (
                  <Link
                    key={project.id}
                    to="/w/$workspaceSlug/projects"
                    params={{ workspaceSlug }}
                    onClick={onNavigate}
                    className="flex h-8 items-center gap-2 rounded-xl ps-3 pe-2 text-xs text-muted-foreground transition-[background-color,color] duration-150 ease-[var(--ease-out)] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  >
                    <KanbanIcon
                      className={cn(
                        'size-3.5 shrink-0',
                        project.health === 'off_track'
                          ? 'text-destructive'
                          : project.health === 'at_risk'
                            ? 'text-warning'
                            : 'text-success',
                      )}
                      weight="duotone"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate">{project.title}</span>
                  </Link>
                ))
              )}
            </section>
          )}

          {!isCollapsed && pinnedNotes.length > 0 && (
            <section aria-label="Pinned notes" className="flex flex-col gap-0.5">
              <span className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">
                Pinned notes
              </span>
              {pinnedNotes.slice(0, 3).map((note) => (
                <Link
                  key={note.id}
                  to="/w/$workspaceSlug/notes"
                  params={{ workspaceSlug }}
                  onClick={onNavigate}
                  className="flex h-8 items-center gap-2 rounded-xl ps-3 pe-2 text-xs text-muted-foreground transition-[background-color,color] duration-150 ease-[var(--ease-out)] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                >
                  <NoteBlankIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{note.title}</span>
                </Link>
              ))}
            </section>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-1.5 p-2.5">
          <Separator className="mb-1 opacity-70" />
          <Link
            to="/w/$workspaceSlug/settings"
            params={{ workspaceSlug }}
            onClick={onNavigate}
            aria-label={isCollapsed ? 'Settings' : undefined}
            className={cn(
              'flex h-9 items-center gap-2.5 rounded-2xl border border-transparent text-sm text-muted-foreground transition-[background-color,color,box-shadow] duration-150 ease-[var(--ease-out)] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&.active]:bg-card [&.active]:font-medium [&.active]:text-foreground [&.active]:shadow-[var(--shadow-border)]',
              isCollapsed ? 'justify-center px-0' : 'ps-3 pe-2',
            )}
          >
            <GearSixIcon
              className="size-4 shrink-0"
              weight={routeKey === '/w/$workspaceSlug/settings' ? 'fill' : 'regular'}
              aria-hidden="true"
            />
            {!isCollapsed && <span className="min-w-0 flex-1 truncate">Settings</span>}
          </Link>

          {data ? (
            <Link
              to="/w/$workspaceSlug/settings"
              params={{ workspaceSlug }}
              onClick={onNavigate}
              title={isCollapsed ? `${data.user.name} (${data.user.email})` : undefined}
              className={cn(
                'flex items-center gap-2.5 rounded-2xl py-1.5 text-start transition-[background-color] duration-150 ease-[var(--ease-out)] hover:bg-sidebar-accent',
                isCollapsed ? 'justify-center px-0' : 'px-2',
              )}
            >
              <Avatar size="sm">
                {data.user.image && <AvatarImage src={data.user.image} alt="" />}
                <AvatarFallback>{getUserInitials(data.user.name, data.user.email)}</AvatarFallback>
              </Avatar>
              {!isCollapsed && (
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-xs font-medium leading-[1.3] text-foreground">
                    {data.user.name}
                  </span>
                  <span className="truncate text-xs leading-[1.3] text-muted-foreground">
                    {data.user.email}
                  </span>
                </span>
              )}
            </Link>
          ) : (
            <Link
              to="/login"
              onClick={onNavigate}
              aria-label={isCollapsed ? 'Sign in' : undefined}
              className={cn(
                'flex h-9 items-center gap-2.5 rounded-2xl text-xs font-medium text-muted-foreground transition-[background-color,color] duration-150 ease-[var(--ease-out)] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                isCollapsed ? 'justify-center px-0' : 'ps-3 pe-2',
              )}
            >
              <SignInIcon className="size-4 shrink-0" aria-hidden="true" />
              {!isCollapsed && <span className="truncate">Sign in</span>}
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh w-full bg-sidebar text-foreground">
      <a
        href="#main-content"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-3 focus-visible:start-3 focus-visible:z-50 focus-visible:rounded-2xl focus-visible:bg-primary focus-visible:px-3.5 focus-visible:py-2 focus-visible:text-sm focus-visible:font-medium focus-visible:text-primary-foreground"
      >
        Skip to content
      </a>

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <aside
        aria-label="Workspace sidebar"
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden transition-[width] duration-180 ease-[var(--ease-out)] md:flex',
          collapsed ? 'w-15' : 'w-60',
        )}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col md:py-2 md:pe-2">
        <div className="flex min-h-dvh min-w-0 flex-1 flex-col bg-background md:min-h-[calc(100dvh-1rem)] md:rounded-2xl md:border md:border-transparent md:shadow-[var(--shadow-shell)]">
          <header className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-3 border-b border-border bg-background/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md md:rounded-t-2xl md:px-6">
            <div className="flex h-12 min-w-0 items-center gap-2.5">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Open navigation drawer"
                onClick={() => setMobileDrawerOpen(true)}
                className="md:hidden"
              >
                <ListIcon aria-hidden="true" />
              </Button>
              <span className="truncate font-heading text-sm font-medium tracking-[-0.01em] text-foreground">
                {currentRoute.title}
              </span>
              {data && (
                <span className="hidden items-center gap-2 text-xs text-muted-foreground sm:inline-flex">
                  <span aria-hidden="true" className="text-border-strong">
                    /
                  </span>
                  <span className="tabular-nums">{formatCalendarDate(data.serverDate)}</span>
                </span>
              )}
            </div>

            <div className="flex h-12 shrink-0 items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                aria-label="Open command menu"
                onClick={() => setPaletteOpen(true)}
              >
                <MagnifyingGlassIcon data-icon="inline-start" aria-hidden="true" />
                <span className="hidden sm:inline">Command</span>
                <Kbd className="hidden sm:inline-flex">⌘K</Kbd>
              </Button>

              <Button
                variant="ghost"
                size="icon-sm"
                disabled={bootstrapQuery.isFetching}
                aria-label="Refresh workspace"
                title="Refresh workspace"
                onClick={handleRefresh}
              >
                <ArrowsClockwiseIcon
                  className={cn(bootstrapQuery.isFetching && 'motion-safe:animate-spin')}
                  aria-hidden="true"
                />
              </Button>

              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Change appearance (${THEME_LABELS[themeMode]})`}
                title={THEME_LABELS[themeMode]}
                onClick={handleCycleTheme}
              >
                {themeMode === 'light' ? (
                  <SunIcon aria-hidden="true" />
                ) : themeMode === 'dark' ? (
                  <MoonIcon aria-hidden="true" />
                ) : (
                  <MonitorIcon aria-hidden="true" />
                )}
              </Button>
            </div>
          </header>

          <main
            id="main-content"
            ref={mainRef}
            tabIndex={-1}
            className="pb-mobile-nav flex min-w-0 flex-1 flex-col scroll-pt-16 focus-visible:outline-none md:pb-8"
          >
            <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 md:px-7 md:py-7">
              {children}
            </div>
          </main>
        </div>
      </div>

      <Sheet open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-mobile-drawer bg-sidebar p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-sidebar-foreground md:hidden"
        >
          <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Primary workspace navigation, active projects, pinned notes, and settings.
          </SheetDescription>
          {renderSidebarContent(false, () => setMobileDrawerOpen(false))}
        </SheetContent>
      </Sheet>

      <nav
        aria-label="Mobile navigation"
        className="pb-safe-bar fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-border bg-background/92 px-1 pt-1 backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.map(({ to, label, icon: IconComp }) => {
          const count = to === '/w/$workspaceSlug/inbox' ? inboxCount : 0;
          const isActive =
            routeKey === to;
          return (
            <Link
              key={to}
              to={to}
              params={{ workspaceSlug }}
              activeOptions={{ exact: to === '/w/$workspaceSlug' }}
              className="relative flex min-h-11 min-w-12 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-xs font-medium text-muted-foreground transition-[transform,color,background-color] duration-150 ease-[var(--ease-out)] active:scale-[0.96] [&.active]:bg-muted [&.active]:text-foreground"
            >
              <IconComp
                className="size-4 shrink-0"
                weight={isActive ? 'fill' : 'regular'}
                aria-hidden="true"
              />
              <span className="leading-none">{label}</span>
              {count > 0 && (
                <span className="absolute top-0.5 end-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold text-primary-foreground tabular-nums">
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        data={data}
        currentTheme={themeMode}
        onToggleSidebar={toggleSidebar}
        onRefresh={handleRefresh}
        onAnnounce={announce}
      />
    </div>
  );
}
