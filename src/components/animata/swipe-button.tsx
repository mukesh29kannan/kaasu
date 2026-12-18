'use client';

import * as React from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export interface SwipeButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  tone?: 'ivory' | 'gold' | 'obsidian';
  showArrow?: boolean;
}

const TONE_MAP = {
  ivory:
    'neopop-primary neopop-shimmer border-primary bg-primary text-primary-foreground hover:bg-primary-hover',
  gold: 'neopop-primary neopop-shimmer border-primary bg-primary text-primary-foreground hover:bg-primary-hover',
  obsidian:
    'neopop-secondary border-border-strong bg-surface text-foreground hover:bg-surface-elevated',
};

export function SwipeButton({
  children,
  className,
  loading = false,
  tone = 'ivory',
  showArrow = true,
  disabled,
  type = 'button',
  onClick,
}: SwipeButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={cn(
        'sculpted-button group relative inline-flex h-12 items-center justify-center gap-2.5 overflow-hidden rounded-none border px-5 text-xs font-bold uppercase leading-none tracking-[0.14em] disabled:pointer-events-none disabled:opacity-45',
        TONE_MAP[tone],
        className,
      )}
    >
      <span className="relative z-10 inline-flex items-center gap-2">
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>{children}</span>
        {showArrow && !loading && (
          <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        )}
      </span>
    </button>
  );
}
