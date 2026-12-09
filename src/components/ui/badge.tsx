import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'bg-[var(--surface-2)] text-[var(--ink-2)]',
        ok: 'bg-[var(--ok-tint)] text-[var(--ok)]',
        warn: 'bg-[var(--warn-tint)] text-[var(--warn)]',
        bad: 'bg-[var(--bad-tint)] text-[var(--bad)]',
        accent: 'bg-[var(--accent-tint)] text-[var(--accent)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
