'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CreditCard, Pencil, Plus, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { PageIntro } from '@/components/ui/page-intro';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MoneyDisplay } from '@/components/ui/money-display';
import { EmptyState, ErrorState, ListSkeleton, StatCardSkeleton } from '@/components/ui/states';
import { TransactionRow } from '@/components/ui/transaction-row';
import { AccountEditor } from '@/components/settings/record-editors';
import { useConfirm } from '@/components/providers/confirm-provider';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';
import { useRequestGate } from '@/lib/utils/use-request-gate';
import { apiFetch, readCachedGet } from '@/lib/api/client';
import {
  calculateCreditCardSummary,
  getCreditCardAvailableLimitPaise,
  getCreditCardOutstandingPaise,
  getCreditCardUtilizationPercent,
  getNextCardDueInfo,
} from '@/lib/money/accounting';
import { formatDateIN } from '@/lib/utils/date';
import type { AccountDTO, TransactionDTO } from '@/types/finance';
import type { PaginatedTransactions } from '@/services/transaction.service';

type ActivityTab = 'all' | 'spends' | 'payments';

export default function CreditCardsPage() {
  const confirm = useConfirm();
  const { openAction, refreshCounter, triggerRefresh } = useQuickActions();
  const { copy } = useKaasuVibe();

  const cachedAccounts = readCachedGet<AccountDTO[]>('/api/accounts') ?? null;
  const [accounts, setAccounts] = React.useState<AccountDTO[]>(cachedAccounts ?? []);
  const [selectedCardId, setSelectedCardId] = React.useState<string>('all');
  const [activityTab, setActivityTab] = React.useState<ActivityTab>('all');
  const [transactions, setTransactions] = React.useState<TransactionDTO[]>([]);
  const [editingCard, setEditingCard] = React.useState<AccountDTO | null>(null);
  const [loading, setLoading] = React.useState(!cachedAccounts);
  const [txLoading, setTxLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const cards = React.useMemo(
    () => accounts.filter((a) => !a.isArchived && a.type === 'credit_card'),
    [accounts],
  );
  const cardIds = React.useMemo(() => new Set(cards.map((c) => c.id)), [cards]);
  const summary = React.useMemo(() => calculateCreditCardSummary(accounts), [accounts]);

  const beginLoadAccounts = useRequestGate();
  const loadAccounts = React.useCallback(async () => {
    const isCurrent = beginLoadAccounts();
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<AccountDTO[]>('/api/accounts');
      if (!isCurrent()) return;
      setAccounts(list);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : 'Failed to load credit cards');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginLoadAccounts]);

  React.useEffect(() => {
    void loadAccounts();
  }, [loadAccounts, refreshCounter]);

  // Reset selectedCardId if that card was archived or removed
  React.useEffect(() => {
    if (selectedCardId !== 'all' && !cardIds.has(selectedCardId)) {
      setSelectedCardId('all');
    }
  }, [selectedCardId, cardIds]);

  const beginLoadTx = useRequestGate();
  const loadTransactions = React.useCallback(async () => {
    const isCurrent = beginLoadTx();
    if (cards.length === 0) {
      setTransactions([]);
      setTxLoading(false);
      return;
    }

    setTxLoading(true);
    try {
      if (selectedCardId !== 'all') {
        const page = await apiFetch<PaginatedTransactions>(
          `/api/transactions?accountId=${selectedCardId}&limit=50&page=1`,
        );
        if (!isCurrent()) return;
        setTransactions(page.items);
      } else {
        // Fetch transactions for up to all active cards in parallel and merge cleanly by date desc
        const pages = await Promise.all(
          cards.map((c) =>
            apiFetch<PaginatedTransactions>(`/api/transactions?accountId=${c.id}&limit=30&page=1`),
          ),
        );
        if (!isCurrent()) return;
        const seen = new Map<string, TransactionDTO>();
        for (const p of pages) {
          for (const item of p.items) {
            seen.set(item.id, item);
          }
        }
        const merged = Array.from(seen.values()).sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        );
        setTransactions(merged);
      }
    } catch {
      if (isCurrent()) setTransactions([]);
    } finally {
      if (isCurrent()) setTxLoading(false);
    }
  }, [beginLoadTx, cards, selectedCardId]);

  React.useEffect(() => {
    void loadTransactions();
  }, [loadTransactions, refreshCounter]);

  const filteredTransactions = React.useMemo(() => {
    return transactions.filter((tx) => {
      const isBillPayment =
        tx.type === 'transfer' &&
        Boolean(tx.toAccountId) &&
        (selectedCardId === 'all'
          ? cardIds.has(tx.toAccountId!)
          : tx.toAccountId === selectedCardId);
      const isCardSpend =
        tx.type === 'expense' &&
        (selectedCardId === 'all' ? cardIds.has(tx.accountId) : tx.accountId === selectedCardId);

      if (activityTab === 'payments') return isBillPayment;
      if (activityTab === 'spends') return isCardSpend;
      return true;
    });
  }, [transactions, activityTab, selectedCardId, cardIds]);

  const handleReverse = async (tx: TransactionDTO) => {
    const ok = await confirm({
      title: 'Reverse entry?',
      message: `Create a reversing entry for "${tx.description}" and restore account & card balances?`,
      confirmLabel: 'Reverse entry',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/transactions/${tx.id}`, { method: 'DELETE' });
      toast.success(copy.toasts.reversed);
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reverse entry');
    }
  };

  if (loading && accounts.length === 0) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <ListSkeleton rows={4} />
      </div>
    );
  }

  if (error && accounts.length === 0) {
    return <ErrorState message={error} onRetry={loadAccounts} />;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageIntro className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="cred-kicker">CARDS · BILLING &amp; SPEND</p>
          <h1 className="page-heading">Credit Cards</h1>
          <p className="text-xs text-foreground-secondary">{copy.cards.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {cards.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                openAction('card_bill', selectedCardId !== 'all' ? { cardId: selectedCardId } : {})
              }
            >
              <Receipt className="h-3.5 w-3.5" />
              Record payment
            </Button>
          )}
          <Button size="sm" variant="primary" onClick={() => openAction('credit_card')}>
            <Plus className="h-3.5 w-3.5" />
            Add Card
          </Button>
        </div>
      </PageIntro>

      {/* Unified Summary Ribbon */}
      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-divider">
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Total outstanding</p>
            <MoneyDisplay
              paise={summary.totalOutstandingPaise}
              tone={summary.totalOutstandingPaise > 0 ? 'warning' : 'default'}
              className="mt-1.5 block text-xl sm:text-2xl font-bold"
            />
            <p className="text-[11px] text-foreground-muted mt-1">
              Across {summary.activeCardCount} active card
              {summary.activeCardCount === 1 ? '' : 's'}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Known Limits</p>
            {summary.totalCreditLimitPaise > 0 ? (
              <MoneyDisplay
                paise={summary.totalCreditLimitPaise}
                className="mt-1.5 block text-xl sm:text-2xl font-bold"
              />
            ) : (
              <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-foreground-muted">
                —
              </p>
            )}
            <p className="text-[11px] text-foreground-muted mt-1">Combined credit line</p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Available Credit</p>
            {summary.totalAvailableLimitPaise !== null ? (
              <MoneyDisplay
                paise={summary.totalAvailableLimitPaise}
                className="mt-1.5 block text-xl sm:text-2xl font-bold"
              />
            ) : (
              <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-foreground-muted">
                —
              </p>
            )}
            <p className="text-[11px] text-foreground-muted mt-1">Remaining headroom</p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="editorial-eyebrow">Utilization</p>
            <p
              className={`mt-1.5 font-mono text-xl sm:text-2xl font-bold tabular-nums ${
                (summary.utilizationPercent ?? 0) >= 75
                  ? 'text-danger'
                  : (summary.utilizationPercent ?? 0) >= 40
                    ? 'text-warning'
                    : 'text-foreground'
              }`}
            >
              {summary.utilizationPercent !== null ? `${summary.utilizationPercent}%` : '—'}
            </p>
            <p className="text-[11px] text-foreground-muted mt-1">
              {summary.utilizationPercent !== null ? 'Recorded usage' : 'Add card limits to track'}
            </p>
          </div>
        </div>
      </Card>

      {/* Card Deck */}
      {cards.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="h-5 w-5" />}
          code="No Credit Cards"
          title={copy.cards.emptyTitle}
          description={copy.cards.emptyDesc}
          action={
            <Button size="sm" variant="gold" onClick={() => openAction('credit_card')}>
              <Plus className="h-3.5 w-3.5" />
              Add Your First Credit Card
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {cards.map((card) => {
              const duePaise = getCreditCardOutstandingPaise(card.currentBalancePaise);
              const creditSurplusPaise =
                card.currentBalancePaise > 0 ? card.currentBalancePaise : 0;
              const availPaise = getCreditCardAvailableLimitPaise(
                card.creditLimitPaise,
                card.currentBalancePaise,
              );
              const utilPct = getCreditCardUtilizationPercent(
                card.creditLimitPaise,
                card.currentBalancePaise,
              );
              const dueInfo = getNextCardDueInfo(card.dueDay);
              const isSelected = selectedCardId === card.id;

              return (
                <div
                  key={card.id}
                  className={`relative border bg-surface p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors ${
                    isSelected
                      ? 'border-foreground shadow-[4px_4px_0_0_hsl(var(--neopop-plinth-subtle))]'
                      : 'border-border-strong'
                  }`}
                >
                  {/* Top Identity Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="cred-kicker">{card.institution || 'CREDIT CARD'}</span>
                        {card.last4 && (
                          <span className="font-mono text-[10.5px] font-semibold tracking-[0.14em] text-foreground-muted">
                            •••• {card.last4}
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1.5 font-editorial text-xl font-bold leading-tight text-foreground truncate">
                        {card.name}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {dueInfo && (
                        <Badge variant="mono">
                          {dueInfo.daysUntilDue === 0
                            ? 'USUAL DATE TODAY'
                            : `USUAL ${formatDateIN(dueInfo.dueDate).slice(0, 6).toUpperCase()}`}
                        </Badge>
                      )}
                      <button
                        type="button"
                        aria-label={`Edit ${card.name}`}
                        onClick={() => setEditingCard(card)}
                        className="inline-flex h-8 w-8 items-center justify-center border border-border bg-background text-foreground-secondary hover:border-foreground hover:text-foreground transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Bill Due & Credit Limit Block */}
                  <div className="border-y border-divider py-4 space-y-3">
                    <div className="flex items-baseline justify-between gap-4">
                      <div>
                        <p className="cred-kicker">CARD OUTSTANDING</p>
                        <MoneyDisplay
                          paise={duePaise}
                          tone={duePaise > 0 ? 'default' : 'muted'}
                          className="mt-1 block text-2xl sm:text-3xl font-bold"
                        />
                        {creditSurplusPaise > 0 && (
                          <p className="mt-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-income">
                            Credit surplus:{' '}
                            <MoneyDisplay
                              paise={creditSurplusPaise}
                              tone="income"
                              className="text-[10.5px]"
                            />
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        {duePaise === 0 ? (
                          <Badge variant="success">{copy.cards.allClearBadge}</Badge>
                        ) : dueInfo ? (
                          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-foreground-muted">
                            {dueInfo.daysUntilDue === 0
                              ? 'Usual date today'
                              : `Usual date in ${dueInfo.daysUntilDue} day${dueInfo.daysUntilDue === 1 ? '' : 's'}`}
                          </p>
                        ) : null}
                        {card.billingDay && (
                          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-foreground-muted">
                            Stmt day {card.billingDay}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 border-t border-divider pt-3 text-sm">
                      {card.statement ? (
                        <>
                          <div className="flex flex-wrap justify-between gap-2">
                            <span>Recorded statement remaining</span>
                            <MoneyDisplay paise={card.statement.remainingPaise} tone="warning" />
                          </div>
                          <p className="text-xs text-foreground-secondary">
                            Statement {formatDateIN(card.statement.statementDate)} · Due{' '}
                            {formatDateIN(card.statement.dueDate)}
                          </p>
                          <p className="text-xs text-foreground-muted">
                            Confirmed by you on {formatDateIN(card.statement.recordedAt)}. Check
                            with your issuer after any payment or spending.
                          </p>
                          {card.statement.balanceAtRecordingPaise !== card.currentBalancePaise && (
                            <p role="status" className="text-xs text-warning">
                              Ledger changed since verification. Review statement.
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-xs text-foreground-secondary">
                          No verified statement yet. The outstanding balance may include unbilled
                          purchases.
                        </p>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setEditingCard(card)}>
                        Record statement
                      </Button>
                    </div>
                    {card.creditLimitPaise && card.creditLimitPaise > 0 ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-foreground-muted">
                            Avail{' '}
                            <MoneyDisplay
                              paise={availPaise ?? 0}
                              className="text-[11px] font-semibold text-foreground"
                            />
                          </span>
                          <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-foreground-muted">
                            {utilPct ?? 0}% of{' '}
                            <MoneyDisplay
                              paise={card.creditLimitPaise}
                              className="text-[11px] font-medium text-foreground-secondary"
                            />
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden border border-border bg-background">
                          <div
                            className={`h-full transition-all duration-300 ${
                              (utilPct ?? 0) >= 75
                                ? 'bg-danger'
                                : (utilPct ?? 0) >= 40
                                  ? 'bg-warning'
                                  : 'bg-foreground'
                            }`}
                            style={{ width: `${Math.min(100, utilPct ?? 0)}%` }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      size="sm"
                      variant={duePaise > 0 ? 'gold' : 'primary'}
                      className="flex-1 min-w-[120px]"
                      onClick={() => openAction('card_bill', { cardId: card.id })}
                    >
                      Record payment <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openAction('expense', { accountId: card.id })}
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Add Spend
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setSelectedCardId((prev) => (prev === card.id ? 'all' : card.id))
                      }
                    >
                      {isSelected ? 'All Cards' : 'Filter'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Card Transactions & Bill Payments Ledger */}
          <Card>
            <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle>Card Activity &amp; Bill Payments</CardTitle>
                <p className="text-xs text-foreground-muted mt-0.5">
                  {selectedCardId === 'all'
                    ? 'Showing all credit card spends and bill settlements'
                    : `Filtered to ${cards.find((c) => c.id === selectedCardId)?.name ?? 'card'}`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Card activity filter"
                  className="inline-flex border border-border bg-background p-0.5"
                >
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'spends', label: 'Spends' },
                      { id: 'payments', label: 'Bill Payments' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={activityTab === tab.id}
                      onClick={() => setActivityTab(tab.id)}
                      className={`px-2.5 py-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] transition-colors ${
                        activityTab === tab.id
                          ? 'bg-foreground text-background'
                          : 'text-foreground-secondary hover:text-foreground'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <Link
                  href={
                    selectedCardId === 'all' ? '/activity' : `/activity?accountId=${selectedCardId}`
                  }
                  className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-foreground-secondary hover:text-foreground"
                >
                  Full Ledger <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </CardHeader>

            {/* Card selector bar when multiple cards exist */}
            {cards.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-divider px-4 py-2.5 sm:px-5 bg-background/50">
                <button
                  type="button"
                  onClick={() => setSelectedCardId('all')}
                  className={`px-2.5 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] border transition-colors ${
                    selectedCardId === 'all'
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-surface text-foreground-secondary hover:text-foreground'
                  }`}
                >
                  All Cards ({cards.length})
                </button>
                {cards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCardId(c.id)}
                    className={`px-2.5 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] border transition-colors ${
                      selectedCardId === c.id
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-surface text-foreground-secondary hover:text-foreground'
                    }`}
                  >
                    {c.name}
                    {c.last4 ? ` · ${c.last4}` : ''}
                  </button>
                ))}
              </div>
            )}

            {txLoading ? (
              <div className="p-4">
                <ListSkeleton rows={3} />
              </div>
            ) : filteredTransactions.length === 0 ? (
              <CardContent>
                <EmptyState
                  code="No Card Activity"
                  title={
                    activityTab === 'payments'
                      ? 'No bill payments recorded yet'
                      : 'No card transactions yet'
                  }
                  description={
                    activityTab === 'payments'
                      ? 'Record a bill payment from your bank or UPI account to clear your card balance.'
                      : 'Record an expense against one of your credit cards to see it tracked here.'
                  }
                  action={
                    activityTab === 'payments' ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          openAction(
                            'card_bill',
                            selectedCardId !== 'all' ? { cardId: selectedCardId } : {},
                          )
                        }
                      >
                        Pay Credit Card Bill
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() =>
                          openAction(
                            'expense',
                            selectedCardId !== 'all'
                              ? { accountId: selectedCardId }
                              : cards[0]
                                ? { accountId: cards[0].id }
                                : {},
                          )
                        }
                      >
                        Record Card Spend
                      </Button>
                    )
                  }
                />
              </CardContent>
            ) : (
              <div className="divide-y divide-divider">
                {filteredTransactions.map((tx) => (
                  <TransactionRow key={tx.id} tx={tx} onReverse={handleReverse} />
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      <AccountEditor
        account={editingCard}
        onClose={() => setEditingCard(null)}
        onSaved={triggerRefresh}
      />
    </div>
  );
}
