'use client';
import { formatPaise } from '@/lib/money/paise';
import { useShowPaisePreference } from '@/components/layout/quick-action-context';
import { cn } from '@/lib/utils/cn';
export interface CurrencyTickerProps {
  paise: number;
  showDecimals?: boolean;
  showSign?: boolean;
  className?: string;
}
// Financial totals remain stable and readable during updates and reduced motion.
export function CurrencyTicker({
  paise,
  showDecimals,
  showSign = false,
  className,
}: CurrencyTickerProps) {
  const preference = useShowPaisePreference();
  const formatted = formatPaise(paise, { showDecimals: showDecimals ?? preference, showSign });
  return (
    <span
      className={cn(
        'font-editorial font-bold tabular-nums tracking-[-0.03em] whitespace-nowrap',
        className,
      )}
    >
      {formatted}
    </span>
  );
}
