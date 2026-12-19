import { Input as BaseInput } from '@base-ui/react/input';
import type { ComponentProps } from 'react';
import { cn } from '../lib/utils';

export function Input({ className, ...props }: ComponentProps<typeof BaseInput>) {
  return (
    <BaseInput
      className={cn(
        'h-9 w-full rounded-lg border border-border-strong bg-surface px-3 text-base text-foreground placeholder:text-muted-foreground transition-[border-color,background-color] duration-150 ease-[var(--ease-out)] focus-visible:border-ring sm:text-sm',
        className,
      )}
      {...props}
    />
  );
}
