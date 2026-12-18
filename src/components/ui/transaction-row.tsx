import * as React from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  Car,
  Film,
  GraduationCap,
  HandCoins,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  Plane,
  Repeat,
  ShoppingBag,
  SlidersHorizontal,
  Undo2,
  Utensils,
  Zap,
} from 'lucide-react';
import type { TransactionDTO, TransactionType } from '@/types/finance';
import { formatDateIN } from '@/lib/utils/date';
import { MoneyDisplay } from './money-display';
import { Badge } from './badge';
import { cn } from '@/lib/utils/cn';

const TYPE_META: Record<
  TransactionType,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: 'income' | 'expense' | 'info' | 'warning' | 'default';
    sign: '+' | '-' | '';
  }
> = {
  income: { label: 'Income', icon: ArrowDownLeft, tone: 'income', sign: '+' },
  expense: { label: 'Expense', icon: ArrowUpRight, tone: 'expense', sign: '-' },
  transfer: { label: 'Transfer', icon: ArrowLeftRight, tone: 'info', sign: '' },
  money_lent: { label: 'Lent', icon: HandCoins, tone: 'warning', sign: '-' },
  money_borrowed: { label: 'Borrowed', icon: HandCoins, tone: 'info', sign: '+' },
  repayment_received: { label: 'Repaid In', icon: ArrowDownLeft, tone: 'income', sign: '+' },
  repayment_paid: { label: 'Repaid Out', icon: ArrowUpRight, tone: 'warning', sign: '-' },
  emi_payment: { label: 'EMI', icon: Landmark, tone: 'warning', sign: '-' },
  adjustment: { label: 'Adjustment', icon: SlidersHorizontal, tone: 'default', sign: '' },
};

function resolveCategoryIcon(
  categoryName?: string,
  fallback?: React.ComponentType<{ className?: string }>,
) {
  if (!categoryName) return fallback ?? ArrowUpRight;
  const key = categoryName.toLowerCase();
  if (key.includes('food') || key.includes('dining') || key.includes('coffee')) return Utensils;
  if (key.includes('transport') || key.includes('fuel') || key.includes('cab')) return Car;
  if (key.includes('shop')) return ShoppingBag;
  if (key.includes('utilit') || key.includes('electric') || key.includes('bill')) return Zap;
  if (key.includes('rent') || key.includes('home')) return Home;
  if (key.includes('sub')) return Repeat;
  if (key.includes('health') || key.includes('med')) return HeartPulse;
  if (key.includes('entertain') || key.includes('movie')) return Film;
  if (key.includes('travel') || key.includes('flight')) return Plane;
  if (key.includes('edu')) return GraduationCap;
  if (key.includes('salary')) return Briefcase;
  if (key.includes('freelance')) return Laptop;
  if (key.includes('business')) return Building2;
  return fallback ?? ArrowUpRight;
}

export interface TransactionRowProps {
  tx: TransactionDTO;
  onSelect?: (tx: TransactionDTO) => void;
  onReverse?: (tx: TransactionDTO) => void;
  compactDate?: boolean;
}

export function TransactionRow({
  tx,
  onSelect,
  onReverse,
  compactDate = false,
}: TransactionRowProps) {
  const meta = TYPE_META[tx.type];
  const Icon =
    tx.type === 'expense' || tx.type === 'income'
      ? resolveCategoryIcon(tx.categoryName, meta.icon)
      : meta.icon;

  const signedAmount =
    tx.type === 'adjustment'
      ? tx.amountPaise
      : meta.sign === '-'
        ? -tx.amountPaise
        : tx.amountPaise;

  const Title = onSelect ? 'button' : 'p';
  const canReverse =
    !tx.isReversed &&
    !tx.reversesTransactionId &&
    ['expense', 'income', 'transfer', 'adjustment'].includes(tx.type) &&
    !tx.obligationId &&
    !tx.loanId;

  return (
    <div
      className={cn(
        'transaction-row relative group flex items-center justify-between gap-3.5 px-4 sm:px-5 py-3.5 transition-colors duration-150 hover:bg-surface-elevated/60',
        tx.isReversed && 'bg-background/40',
        onSelect && 'cursor-pointer',
      )}
      onClick={() => onSelect?.(tx)}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={cn(
            'flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-none border border-border bg-background text-foreground-secondary transition-colors',
            meta.tone === 'income' && 'border-foreground bg-foreground text-background',
            meta.tone === 'expense' && 'text-expense border-border',
            meta.tone === 'warning' && 'text-warning border-border',
            meta.tone === 'info' && 'text-foreground border-border',
          )}
        >
          <Icon className="h-4 w-4" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Title
              {...(onSelect
                ? {
                    type: 'button' as const,
                    'aria-label': `View ${tx.description}`,
                    onClick: (event: React.MouseEvent<HTMLElement>) => {
                      event.stopPropagation();
                      onSelect(tx);
                    },
                  }
                : {})}
              className={cn(
                'transaction-title text-left after:absolute after:inset-0',
                'text-sm font-medium leading-snug tracking-[-0.012em] text-foreground truncate',
                tx.isReversed && 'line-through text-foreground-secondary',
              )}
            >
              {tx.description}
            </Title>
            {tx.isReversed && <Badge variant="mono">Reversed</Badge>}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-foreground-secondary">
            {!compactDate && (
              <>
                <span className="tabular-nums text-foreground-muted">{formatDateIN(tx.date)}</span>
                <span aria-hidden="true" className="text-border-strong">
                  ·
                </span>
              </>
            )}
            <span className="truncate">{tx.accountName ?? 'Account'}</span>
            {tx.toAccountName && (
              <>
                <span aria-hidden="true" className="text-primary">
                  →
                </span>
                <span className="truncate">{tx.toAccountName}</span>
              </>
            )}
            {tx.categoryName && (
              <>
                <span aria-hidden="true" className="text-border-strong">
                  ·
                </span>
                <span>{tx.categoryName}</span>
              </>
            )}
            {tx.personName && (
              <>
                <span aria-hidden="true" className="text-border-strong">
                  ·
                </span>
                <span className="font-medium text-primary">{tx.personName}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right">
          <MoneyDisplay
            paise={signedAmount}
            showSign={tx.type !== 'transfer'}
            tone={
              tx.type === 'transfer'
                ? 'info'
                : tx.type === 'adjustment'
                  ? 'auto'
                  : tx.type === 'expense'
                    ? 'default'
                    : meta.tone
            }
            className="text-sm font-semibold tracking-[-0.015em]"
          />
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-foreground-muted mt-0.5">
            {meta.label}
          </p>
        </div>

        {canReverse && onReverse && (
          <button
            type="button"
            title="Reverse transaction"
            aria-label={`Reverse ${tx.description}`}
            onClick={(e) => {
              e.stopPropagation();
              onReverse(tx);
            }}
            className="relative z-10 hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-foreground-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:border-danger/25 hover:bg-danger/10 hover:text-danger transition-all"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
