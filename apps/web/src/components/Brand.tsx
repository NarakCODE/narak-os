import { CubeFocusIcon } from '@phosphor-icons/react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { BRAND } from '@/lib/brand';

const brandMarkVariants = cva(
  'inline-flex shrink-0 items-center justify-center border border-transparent bg-primary text-primary-foreground shadow-[var(--shadow-border)]',
  {
    variants: {
      size: {
        sm: 'size-7 rounded-xl [&_svg]:size-4',
        md: 'size-8 rounded-xl [&_svg]:size-5',
        lg: 'size-10 rounded-2xl [&_svg]:size-6',
      },
    },
    defaultVariants: {
      size: 'sm',
    },
  },
);

/**
 * @systomic-allow className placement
 */
export function BrandMark({
  size = 'sm',
  className,
}: VariantProps<typeof brandMarkVariants> & { className?: string }) {
  return (
    <span aria-hidden="true" className={cn(brandMarkVariants({ size }), className)}>
      <CubeFocusIcon weight="bold" aria-hidden="true" />
    </span>
  );
}

/**
 * @systomic-allow className placement
 */
export function BrandLockup({
  size = 'sm',
  showSubtitle = false,
  className,
}: VariantProps<typeof brandMarkVariants> & {
  showSubtitle?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2.5', className)}>
      <BrandMark size={size} />
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            'truncate font-heading font-semibold leading-none tracking-[-0.02em] text-foreground',
            size === 'lg' ? 'text-base' : 'text-sm',
          )}
        >
          {BRAND.prefix}
          <span className="font-medium text-brand">{BRAND.suffix}</span>
        </span>
        {showSubtitle && (
          <span className="mt-0.5 truncate text-xs leading-none text-muted-foreground">
            {BRAND.shortDescription}
          </span>
        )}
      </span>
    </span>
  );
}
