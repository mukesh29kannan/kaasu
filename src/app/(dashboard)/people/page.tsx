'use client';

import { PageIntro } from '@/components/ui/page-intro';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Bell, HandCoins, Search, UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { PaymentReminderDialog } from '@/components/people/payment-reminder-dialog';
import { TenDayReminderBanner } from '@/components/people/ten-day-reminder-banner';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';
import { apiFetch, readCachedGet } from '@/lib/api/client';
import type { PaymentReminderTarget } from '@/lib/reminders/payment-reminder';
import type { ObligationDTO, PersonBalanceSummary } from '@/types/finance';

export default function PeoplePage() {
  const { openAction, refreshCounter } = useQuickActions();
  const { copy } = useKaasuVibe();
  const initialPeople = readCachedGet<PersonBalanceSummary[]>('/api/people');
  const [people, setPeople] = React.useState<PersonBalanceSummary[]>(initialPeople ?? []);
  const [hasLoaded, setHasLoaded] = React.useState(Boolean(initialPeople));
  const [search, setSearch] = React.useState('');
  const [loading, setLoading] = React.useState(!initialPeople);
  const [error, setError] = React.useState<string | null>(null);
  const [remindTarget, setRemindTarget] = React.useState<PaymentReminderTarget | null>(null);

  const openPersonReminder = async (entry: PersonBalanceSummary) => {
    const baseTarget: PaymentReminderTarget = {
      personId: entry.person.id,
      personName: entry.person.name,
      phone: entry.person.phone,
      email: entry.person.email,
      totalRemainingPaise: entry.outstandingReceivablesPaise,
    };
    setRemindTarget(baseTarget);
    try {
      const records = await apiFetch<ObligationDTO[]>(
        `/api/lending?personId=${encodeURIComponent(entry.person.id)}`,
      );
      setRemindTarget((prev) =>
        prev && prev.personName === entry.person.name ? { ...prev, obligations: records } : prev,
      );
    } catch {
      // Base summary is already ready
    }
  };

  const beginloadPeople = useRequestGate();
  const loadPeople = React.useCallback(async () => {
    const isCurrent = beginloadPeople();
    setLoading(true);
    setError(null);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const data = await apiFetch<PersonBalanceSummary[]>(`/api/people${q}`);
      if (!isCurrent()) return;
      setPeople(data);
      setHasLoaded(true);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load people');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginloadPeople, search]);

  React.useEffect(() => {
    if (!search.trim()) {
      void loadPeople();
      return;
    }
    const t = setTimeout(loadPeople, 200);
    return () => clearTimeout(t);
  }, [loadPeople, refreshCounter, search]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageIntro className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="page-heading">People</h1>
          <p className="text-xs text-foreground-secondary">{copy.people.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => openAction('lend')}>
            <HandCoins className="h-3.5 w-3.5 text-primary" />
            Lend
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openAction('borrow')}>
            <HandCoins className="h-3.5 w-3.5" />
            Borrow
          </Button>
          <Button size="sm" variant="primary" onClick={() => openAction('person')}>
            <UserPlus className="h-3.5 w-3.5" />
            Add Person
          </Button>
        </div>
      </PageIntro>

      <TenDayReminderBanner />

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground-muted" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search people"
          placeholder="Search people"
          className="pl-10"
        />
      </div>

      {loading && !hasLoaded ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadPeople} />
      ) : people.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          code="No Contacts"
          title={copy.people.emptyTitle}
          description={copy.people.emptyDesc}
          action={
            <Button size="sm" onClick={() => openAction('person')}>
              <UserPlus className="h-3.5 w-3.5" />
              Add First Person
            </Button>
          }
        />
      ) : (
        <div className="record-list">
          {people.map((entry) => (
            <Link
              key={entry.person.id}
              href={`/people/${entry.person.id}`}
              className="contact-row record-link"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 items-center justify-center rounded-none border border-border-strong bg-background font-mono text-xs font-bold text-foreground shrink-0">
                  {entry.person.name.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold truncate">{entry.person.name}</h2>
                  <p className="text-xs text-foreground-secondary truncate mt-1">
                    {entry.person.description ||
                      entry.person.phone ||
                      entry.person.email ||
                      'Personal ledger'}
                  </p>
                </div>
              </div>
              <div className="contact-balances">
                <div className="min-w-0">
                  <p className="text-xs text-foreground-secondary">Receivable</p>
                  <MoneyDisplay
                    paise={entry.outstandingReceivablesPaise}
                    tone={entry.outstandingReceivablesPaise > 0 ? 'info' : 'muted'}
                    className="mt-1 block text-base font-semibold"
                  />
                  {entry.activeLendingCount > 0 && (
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-xs text-foreground-muted">
                        {entry.activeLendingCount} active
                      </span>
                      {entry.outstandingReceivablesPaise > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            void openPersonReminder(entry);
                          }}
                          className="inline-flex items-center gap-1 border border-border-strong bg-background px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-foreground hover:bg-foreground hover:text-background transition-colors"
                        >
                          <Bell className="h-2.5 w-2.5" />
                          Remind
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-foreground-secondary">Payable</p>
                  <MoneyDisplay
                    paise={entry.outstandingPayablesPaise}
                    tone={entry.outstandingPayablesPaise > 0 ? 'expense' : 'muted'}
                    className="mt-1 block text-base font-semibold"
                  />
                  {entry.activeBorrowingCount > 0 && (
                    <p className="mt-0.5 text-xs text-foreground-muted">
                      {entry.activeBorrowingCount} active
                    </p>
                  )}
                </div>
              </div>
              <ArrowRight className="contact-arrow h-4 w-4 text-foreground-muted shrink-0" />
            </Link>
          ))}
        </div>
      )}

      <PaymentReminderDialog target={remindTarget} onClose={() => setRemindTarget(null)} />
    </div>
  );
}
