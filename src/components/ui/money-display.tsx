'use client';

import * as React from 'react';
import { formatPaise } from '@/lib/money/paise';
import { useShowPaisePreference } from '@/components/layout/quick-action-context';
import { cn } from '@/lib/utils/cn';

export interface MoneyDisplayProps {
  paise: number;
  showDecimals?: boolean;
  showSign?: boolean;
  tone?: 'default' | 'income' | 'expense' | 'info' | 'warning' | 'muted' | 'auto';
  className?: string;
}

export function MoneyDisplay({
  paise,
  showDecimals,
  showSign = false,
  tone = 'default',
  className,
}: MoneyDisplayProps) {
  const prefShowPaise = useShowPaisePreference();
  const effectiveDecimals = showDecimals ?? prefShowPaise;
  const formatted = formatPaise(paise, { showDecimals: effectiveDecimals, showSign });

  const resolvedTone =
    tone === 'auto' ? (paise > 0 ? 'income' : paise < 0 ? 'expense' : 'default') : tone;

  const toneClass: Record<Exclude<typeof resolvedTone, 'auto'>, string> = {
    default: 'text-foreground',
    income: 'text-income',
    expense: 'text-expense',
    info: 'text-foreground',
    warning: 'text-warning',
    muted: 'text-foreground-secondary',
  };

  return (
    <span
      data-length={formatted.length > 18 ? 'extreme' : formatted.length > 13 ? 'long' : undefined}
      className={cn(
        'money-value font-mono tabular-nums font-semibold leading-tight tracking-[-0.02em] whitespace-nowrap',
        toneClass[resolvedTone],
        className,
      )}
    >
      {formatted}
    </span>
  );
}
