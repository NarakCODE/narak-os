import { Button as BaseButton } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/utils';

export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-[transform,background-color,color,box-shadow,opacity] duration-150 ease-[var(--ease-out)] disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        primary:
          'border border-transparent bg-primary text-primary-foreground shadow-[var(--shadow-border)] hover:opacity-92',
        secondary:
          'border border-transparent bg-surface text-foreground shadow-[var(--shadow-border)] hover:bg-surface-subtle hover:shadow-[var(--shadow-border-hover)]',
        ghost:
          'border border-transparent text-muted-foreground hover:bg-surface-hover hover:text-foreground',
        danger:
          'border border-transparent bg-danger text-white shadow-[var(--shadow-border)] hover:opacity-92',
      },
      size: {
        sm: 'h-8 px-2.5 text-xs has-[>svg:first-child]:ps-2 has-[>svg:last-child]:pe-2',
        md: 'h-9 px-3.5 text-sm has-[>svg:first-child]:ps-3 has-[>svg:last-child]:pe-3',
        lg: 'h-10 px-4 text-sm has-[>svg:first-child]:ps-3.5 has-[>svg:last-child]:pe-3.5',
        icon: 'size-8',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export type ButtonProps = ComponentProps<typeof BaseButton> &
  VariantProps<typeof buttonVariants> & {
    static?: boolean;
  };

export function Button({ className, variant, size, static: isStatic, ...props }: ButtonProps) {
  return (
    <BaseButton
      className={cn(
        buttonVariants({ variant, size }),
        !isStatic && 'not-disabled:active:scale-[0.96]',
        className,
      )}
      {...props}
    />
  );
}
