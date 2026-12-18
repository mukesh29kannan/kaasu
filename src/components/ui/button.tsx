import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

const buttonVariants = cva(
  'sculpted-button inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-none text-xs font-bold uppercase leading-none tracking-[0.12em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-45 select-none',
  {
    variants: {
      variant: {
        primary:
          'neopop-primary bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed border border-primary',
        gold: 'neopop-primary neopop-shimmer bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed border border-primary',
        secondary:
          'neopop-secondary bg-surface text-foreground hover:bg-surface-elevated border border-border-strong',
        outline:
          'border border-border-strong bg-transparent hover:bg-surface-elevated hover:border-foreground text-foreground',
        ghost: 'hover:bg-surface-elevated text-foreground-secondary hover:text-foreground',
        danger: 'bg-danger/10 text-danger hover:bg-danger/15 border border-danger/40',
        success: 'bg-success/10 text-success hover:bg-success/15 border border-success/40',
        terminal:
          'font-mono text-[11px] uppercase tracking-[0.14em] bg-surface-elevated text-foreground hover:bg-secondary border border-border-strong',
      },
      size: {
        sm: 'h-9 px-3.5 text-[11px]',
        md: 'h-11 px-4 text-xs sm:h-10',
        lg: 'h-12 px-6 text-xs',
        icon: 'h-11 w-11 sm:h-9 sm:w-9',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, asChild = false, loading = false, children, disabled, ...props },
    ref,
  ) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={asChild ? undefined : disabled || loading}
        aria-disabled={asChild && (disabled || loading) ? true : undefined}
        aria-busy={loading || undefined}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';
