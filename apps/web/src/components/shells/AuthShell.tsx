import type { ReactNode } from 'react';
import {
  CalendarCheckIcon,
  KanbanIcon,
  MonitorIcon,
  MoonIcon,
  ShieldCheckIcon,
  SunIcon,
  TrayIcon,
  type Icon,
} from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { BrandLockup } from '@/components/Brand';
import { BRAND } from '@/lib/brand';
import { applyThemeMode, type ThemeMode } from '@/lib/theme';
import { useThemeMode } from '@/lib/workspace-meta';

const PILLARS: { title: string; description: string; icon: Icon }[] = [
  {
    title: 'Today & Morning Top 3',
    description: 'Anchor each morning on three outcomes, due tasks, and your daily log.',
    icon: CalendarCheckIcon,
  },
  {
    title: 'Zero-friction Inbox',
    description: 'Capture from web, PWA, or Telegram and triage into actionable work.',
    icon: TrayIcon,
  },
  {
    title: 'Projects & Connected Notes',
    description: 'Track finite project health alongside structured notes and backlinks.',
    icon: KanbanIcon,
  },
];

const THEME_ITEMS: { value: ThemeMode; label: string; icon: Icon }[] = [
  { value: 'system', label: 'System theme', icon: MonitorIcon },
  { value: 'light', label: 'Light theme', icon: SunIcon },
  { value: 'dark', label: 'Dark theme', icon: MoonIcon },
];

export function AuthShell({ children }: { children: ReactNode }) {
  const themeMode = useThemeMode();

  return (
    <div className="grid min-h-dvh w-full bg-background text-foreground lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <a
        href="#auth-content"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-3 focus-visible:start-3 focus-visible:z-50 focus-visible:rounded-2xl focus-visible:bg-primary focus-visible:px-3.5 focus-visible:py-2 focus-visible:text-sm focus-visible:font-medium focus-visible:text-primary-foreground"
      >
        Skip to sign in
      </a>

      <aside
        aria-label={`${BRAND.name} overview`}
        className="relative hidden flex-col justify-between overflow-hidden border-e border-border bg-sidebar p-10 text-sidebar-foreground lg:flex"
      >
        <div
          aria-hidden="true"
          className="auth-glow pointer-events-none absolute inset-0"
        />

        <div className="relative flex items-center justify-between gap-3">
          <BrandLockup size="md" showSubtitle />
          <Badge variant="secondary">
            <ShieldCheckIcon data-icon="inline-start" weight="fill" aria-hidden="true" />
            Owner-locked
          </Badge>
        </div>

        <div className="relative flex max-w-md flex-col gap-8">
          <div className="flex flex-col gap-3">
            <p className="type-overline text-brand">
              {BRAND.name} · {BRAND.shortDescription}
            </p>
            <h2 className="type-display text-foreground">
              {BRAND.tagline}
            </h2>
            <p className="type-body-sm measure-narrow text-muted-foreground">
              {BRAND.description}
            </p>
          </div>

          <ul className="flex flex-col gap-4">
            {PILLARS.map(({ title, description, icon: IconComp }) => (
              <li key={title} className="flex items-start gap-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl border border-transparent bg-card text-brand shadow-[var(--shadow-border)]">
                  <IconComp className="size-4" weight="duotone" aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium leading-[1.35] text-foreground">
                    {title}
                  </span>
                  <span className="text-xs leading-[1.5] text-muted-foreground">
                    {description}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center justify-between gap-3 border-t border-border/70 pt-5 text-xs text-muted-foreground">
          <span>Single-owner authentication</span>
          <span className="tabular-nums">GitHub OAuth · Passkey</span>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-4 sm:px-8">
          <div className="lg:invisible">
            <BrandLockup size="sm" />
          </div>

          <ToggleGroup
            aria-label="Color theme"
            variant="outline"
            size="sm"
            spacing={0}
            deselectable={false}
            value={[themeMode]}
            onValueChange={(values) => {
              const next = values[0] as ThemeMode | undefined;
              if (next) applyThemeMode(next);
            }}
          >
            {THEME_ITEMS.map(({ value, label, icon: IconComp }) => (
              <ToggleGroupItem key={value} value={value} aria-label={label} title={label}>
                <IconComp aria-hidden="true" />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </header>

        <main
          id="auth-content"
          tabIndex={-1}
          className="flex flex-1 items-center justify-center px-4 py-8 focus-visible:outline-none sm:px-8"
        >
          <div className="w-full max-w-100">{children}</div>
        </main>

        <footer className="flex shrink-0 items-center justify-center px-4 py-4 text-xs text-muted-foreground">
          <span>Protected by {BRAND.name} owner verification</span>
        </footer>
      </div>
    </div>
  );
}
