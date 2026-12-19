'use client';

import Link from 'next/link';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ChevronRight, Minus, Plus } from 'lucide-react';
import { Dialog, DialogTrigger, SheetDialogContent } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/money-display';
import { CurrencyTicker } from '@/components/animata/ticker';
import { SwipeButton } from '@/components/animata/swipe-button';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { getVaultMoodLine } from '@/lib/copy/tanglish';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';
import { balanceGrowth } from './growth';
import type { DashboardSummaryDTO } from '@/types/finance';

function vaultTierLabel(paise: number): string {
  if (paise < 0) return 'TIER 00 · DEFICIT';
  if (paise === 0) return 'TIER 01 · BASELINE';
  if (paise < 500_000) return 'TIER 02 · BUILDING';
  if (paise < 2_500_000) return 'TIER 03 · STEADY RESERVE';
  if (paise < 10_000_000) return 'TIER 04 · HIGH LIQUIDITY';
  return 'TIER 05 · BLACK RESERVE';
}

export function BalancePanel({ data }: { data: DashboardSummaryDTO }) {
  const { openAction } = useQuickActions();
  const { vibe } = useKaasuVibe();
  const total = data.totalAvailableBalancePaise;
  const growth = balanceGrowth(total);
  const tier = vaultTierLabel(total);
  const moodLine = getVaultMoodLine(vibe, total);
  const saved = data.currentMonthIncomePaise - data.currentMonthExpensePaise;
  const wide = Math.max(data.currentMonthIncomePaise, data.currentMonthExpensePaise) >= 10000000;
  const liquidAccounts = data.accounts.filter((a) => a.type !== 'credit_card');
  const visibleAccounts = liquidAccounts.slice(0, 3);

  return (
    <section className="grove" aria-label="Account overview">
      <div className="grove-scene vault-grid" data-renderer="vault" data-target={growth}>
        {/* Left: Editorial Balance Monolith */}
        <div className="grove-copy">
          <div className="vault-eyebrow-row">
            <p className="vault-eyebrow">Available balance</p>
            <span className="vault-rule" aria-hidden="true" />
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-foreground-muted">
              {liquidAccounts.length} {liquidAccounts.length === 1 ? 'account' : 'accounts'}
            </span>
          </div>

          <div className="grove-total" aria-live="polite" data-long={Math.abs(total) > 999999999}>
            <CurrencyTicker paise={total} />
          </div>

          <Dialog>
            <DialogTrigger className="tree-info" aria-label="About your balance vault">
              <span aria-hidden="true" className="h-1.5 w-1.5 bg-foreground shrink-0" />
              <span>{tier}</span>
              <ChevronRight size={13} />
            </DialogTrigger>
            <SheetDialogContent title="Kaasu Vault" subtitle={tier} systemTag="LIQUIDITY SUMMARY">
              <div className="space-y-4 text-sm leading-relaxed text-foreground-secondary">
                <p>
                  Available balance aggregates active liquid accounts in integer paise. Transfers
                  between your own accounts keep liquidity unchanged.
                </p>
                <p>
                  Borrowed funds increase cash on hand while remaining tracked independently under
                  Borrowing so obligations are never hidden.
                </p>
                <div className="divide-y divide-divider border border-border bg-background px-3.5 text-foreground">
                  {liquidAccounts.map((account) => (
                    <Link
                      key={account.id}
                      href={'/activity?accountId=' + account.id}
                      className="flex items-center justify-between gap-4 py-3.5 hover:text-foreground transition-colors"
                    >
                      <span className="break-words min-w-0 text-sm font-medium">
                        {account.name}
                      </span>
                      <MoneyDisplay className="text-right" paise={account.currentBalancePaise} />
                    </Link>
                  ))}
                  <p className="flex justify-between gap-4 py-3.5 text-sm font-bold uppercase tracking-[0.08em]">
                    Total <MoneyDisplay paise={total} />
                  </p>
                </div>
              </div>
            </SheetDialogContent>
          </Dialog>
          <p className="mt-2.5 text-xs text-foreground-muted leading-snug max-w-sm">{moodLine}</p>
        </div>

        {/* Right: CRED Option A Pure Vault Monolith Card */}
        <div className="vault-aside">
          <div className="vault-aside-header">
            <span className="cred-kicker">KAASU VAULT</span>
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-foreground-muted">
              {data.systemStatus.monthLabel}
            </span>
          </div>

          {visibleAccounts.length === 0 ? (
            <p className="py-2 text-xs text-foreground-muted">
              Add your first bank, UPI, or cash account to begin.
            </p>
          ) : (
            <div className="vault-aside-list">
              {visibleAccounts.map((account) => (
                <Link
                  key={account.id}
                  href={`/activity?accountId=${account.id}`}
                  className="vault-aside-row text-foreground-secondary"
                >
                  <span className="truncate text-xs font-semibold uppercase tracking-[0.1em]">
                    {account.name}
                  </span>
                  <MoneyDisplay
                    paise={account.currentBalancePaise}
                    className="text-xs font-bold shrink-0"
                  />
                </Link>
              ))}
              {liquidAccounts.length > 3 && (
                <Link
                  href="/settings"
                  className="pt-2 inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-foreground-muted hover:text-foreground"
                >
                  +{liquidAccounts.length - 3} more accounts <ArrowRight size={11} />
                </Link>
              )}
            </div>
          )}

          <SwipeButton
            tone="ivory"
            onClick={() => openAction('expense')}
            className="w-full h-11 mt-1"
          >
            New Entry
          </SwipeButton>
        </div>
      </div>

      {/* Grounded Monthly Cashflow Strip */}
      <dl className="grove-month" aria-label={data.systemStatus.monthLabel} data-wide={wide}>
        <div>
          <dt>
            <ArrowDownLeft size={13} /> Income
          </dt>
          <dd>
            <MoneyDisplay paise={data.currentMonthIncomePaise} />
          </dd>
        </div>
        <div>
          <dt>
            <ArrowUpRight size={13} /> Spent
          </dt>
          <dd>
            <MoneyDisplay paise={data.currentMonthExpensePaise} />
          </dd>
        </div>
        <div>
          <dt>{saved >= 0 ? <Plus size={12} /> : <Minus size={12} />} Net savings</dt>
          <dd>
            <MoneyDisplay tone="auto" paise={saved} showSign />
          </dd>
        </div>
      </dl>
    </section>
  );
}
