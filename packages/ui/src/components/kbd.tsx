import type { HTMLAttributes } from 'react';
import { cn } from '../lib/utils';

export function Kbd({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-sm border border-border bg-surface-subtle px-1 font-mono text-[11px] font-medium leading-none text-muted-foreground tabular-nums',
        className,
      )}
      {...props}
    />
  );
}
