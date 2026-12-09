import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] text-[13px] font-medium transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
  {
    variants: {
      variant: {
        default:
          'border border-[var(--line-2)] bg-[var(--surface)] text-[var(--ink)] shadow-[var(--shadow-sm)] hover:bg-[var(--surface-2)]',
        primary:
          'border border-[var(--accent)] bg-[var(--accent)] text-white shadow-[var(--shadow-sm)] hover:opacity-90',
        ghost:
          'border border-transparent bg-transparent text-[var(--ink)] hover:bg-[var(--surface-2)]',
        destructive:
          'border border-[var(--line-2)] bg-[var(--surface)] text-[var(--bad)] shadow-[var(--shadow-sm)] hover:bg-[var(--bad-tint)]',
        destructiveArmed:
          'border border-transparent bg-[var(--bad-tint)] text-[var(--bad)] font-semibold',
        accentGhost:
          'border border-transparent bg-transparent text-[var(--accent)] hover:bg-[var(--accent-tint)]',
      },
      size: {
        default: 'h-[34px] px-[13px]',
        sm: 'h-[28px] px-[10px] text-[12.5px]',
        icon: 'h-[34px] w-[34px] p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
