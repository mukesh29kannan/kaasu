'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ArrowRight, CalendarDays } from 'lucide-react';
import type { DashboardSummaryDTO } from '@/types/finance';
import { getCommitments } from '@/lib/money/commitments';
import { formatDateIN, toISODateIST } from '@/lib/utils/date';
import { MoneyDisplay } from '@/components/ui/money-display';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useQuickActions } from '@/components/layout/quick-action-context';

export function CommitmentsList({
  data,
  compact = false,
}: {
  data: DashboardSummaryDTO;
  compact?: boolean;
}) {
  const router = useRouter();
  const { refreshCounter } = useQuickActions();
  const handledRefresh = useRef(refreshCounter);
  useEffect(() => {
    if (compact) return;
    if (handledRefresh.current !== refreshCounter) {
      handledRefresh.current = refreshCounter;
      router.refresh();
    }
    const resume = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [compact, refreshCounter, router]);
  const items = getCommitments(data);
  const display = compact ? items.slice(0, 3) : items;
  const today = toISODateIST(new Date());
  return (
    <section aria-label="Upcoming commitments" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
          <CalendarDays size={17} /> Commitments
        </h2>
        {compact && (
          <Button variant="ghost" size="sm" asChild>
            <Link href="/commitments">
              View all <ArrowRight size={14} />
            </Link>
          </Button>
        )}
      </div>
      <div className="border border-border bg-surface divide-y divide-divider">
        {display.length === 0 ? (
          <div className="p-4 text-sm text-foreground-secondary">
            No dated commitments recorded. Add a loan, card statement or repayment date to see it
            here.
          </div>
        ) : (
          display.map((item) => {
            const href =
              item.kind === 'card'
                ? '/cards'
                : item.kind === 'emi'
                  ? '/loans/' + item.targetId
                  : '/people/' + item.targetId;
            const day = item.date.length === 10 ? item.date : toISODateIST(item.date);
            const overdue = day < today;
            return (
              <Link
                key={item.id}
                href={href}
                className="flex items-center justify-between gap-3 p-3.5 hover:bg-surface-elevated"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm break-words">{item.title}</p>
                  <p className="text-xs text-foreground-secondary">
                    {item.detail} · {formatDateIN(item.date)}
                  </p>
                  {item.needsReview ? (
                    <Badge variant="warning">Verify statement</Badge>
                  ) : overdue ? (
                    <Badge variant="warning">Past date</Badge>
                  ) : day === today ? (
                    <Badge variant="warning">Today</Badge>
                  ) : null}
                </div>
                <div className="text-right shrink-0">
                  <MoneyDisplay
                    paise={item.amountPaise}
                    tone={item.direction === 'receive' ? 'income' : 'default'}
                  />
                  <p className="text-xs text-foreground-muted">
                    {item.direction === 'receive' ? 'To receive' : 'To pay'}
                  </p>
                </div>
              </Link>
            );
          })
        )}
      </div>
      {!compact && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            ['Cards', '/cards'],
            ['Loans & EMI', '/loans'],
            ['Money lent', '/lending'],
            ['Money borrowed', '/borrowing'],
            ['People', '/people'],
          ].map(([label, href]) => (
            <Button key={href} variant="outline" asChild>
              <Link href={href!}>{label}</Link>
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}
