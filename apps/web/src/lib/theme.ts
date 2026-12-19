export type ThemeMode = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'personal-os-theme';
const LIGHT_THEME_COLOR = '#f7f7f7';
const DARK_THEME_COLOR = '#0a0a0a';
const listeners = new Set<(mode: ThemeMode) => void>();

export function getThemeMode(): ThemeMode {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

export function resolveIsDark(mode: ThemeMode): boolean {
  return mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
}

function syncThemeColorMeta(dark: boolean): void {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-active]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.setAttribute('data-active', 'true');
    document.head.appendChild(meta);
  }
  meta.content = dark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
}

// Suppress color transitions during a theme flip so surfaces don't smear mid-transition.
function withoutTransitions(fn: () => void): void {
  const style = document.createElement('style');
  style.append(document.createTextNode('*,*::before,*::after{transition:none !important}'));
  document.head.appendChild(style);
  fn();
  void document.body.offsetHeight;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => style.remove());
  });
}

export function applyThemeMode(mode: ThemeMode): void {
  localStorage.setItem(STORAGE_KEY, mode);
  const dark = resolveIsDark(mode);
  withoutTransitions(() => {
    document.documentElement.classList.toggle('dark', dark);
    syncThemeColorMeta(dark);
  });
  for (const listener of listeners) listener(mode);
}

export function cycleThemeMode(current: ThemeMode): ThemeMode {
  const order: ThemeMode[] = ['system', 'light', 'dark'];
  const next = order[(order.indexOf(current) + 1) % order.length]!;
  applyThemeMode(next);
  return next;
}

export function subscribeThemeMode(listener: (mode: ThemeMode) => void): () => void {
  listeners.add(listener);
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  const onSystemChange = () => {
    if (getThemeMode() !== 'system') return;
    const dark = mql.matches;
    withoutTransitions(() => {
      document.documentElement.classList.toggle('dark', dark);
      syncThemeColorMeta(dark);
    });
    listener('system');
  };
  mql.addEventListener('change', onSystemChange);
  return () => {
    listeners.delete(listener);
    mql.removeEventListener('change', onSystemChange);
  };
}
