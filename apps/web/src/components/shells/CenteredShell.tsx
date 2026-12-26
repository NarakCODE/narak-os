import type { ReactNode } from 'react';
import { BrandLockup } from '@/components/Brand';

/** Bare page for states outside any workspace: loading, onboarding, and lost access. */
export function CenteredShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-4 py-10 text-foreground">
      <BrandLockup size="md" />
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
