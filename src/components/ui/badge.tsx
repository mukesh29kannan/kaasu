import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-none border px-2 py-0.5 font-mono text-[10px] font-bold uppercase leading-4 tracking-[0.12em] transition-colors whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'bg-foreground text-background border-foreground',
        success: 'bg-success/10 text-success border-success/35',
        warning: 'bg-warning/10 text-warning border-warning/35',
        danger: 'bg-danger/10 text-danger border-danger/35',
        info: 'bg-surface-elevated text-foreground border-border-strong',
        muted: 'bg-background text-foreground-secondary border-border',
        mono: 'bg-background text-foreground-secondary border-border',
      },
    },
    defaultVariants: {
      variant: 'muted',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
