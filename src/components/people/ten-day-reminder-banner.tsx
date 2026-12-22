'use client';

import * as React from 'react';
import { BellRing, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MoneyDisplay } from '@/components/ui/money-display';
import { PaymentReminderDialog } from '@/components/people/payment-reminder-dialog';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { apiFetch, readCachedGet } from '@/lib/api/client';
import {
  computeDueTenDayReminders,
  REMINDER_INTERVAL_DAYS,
  type DueReminderPerson,
  type PaymentReminderTarget,
} from '@/lib/reminders/payment-reminder';
import { markPersonReminded, readLastRemindedMap } from '@/lib/reminders/reminder-storage';
import type { ObligationDTO } from '@/types/finance';

export function TenDayReminderBanner() {
  const { refreshCounter } = useQuickActions();
  const [obligations, setObligations] = React.useState<ObligationDTO[]>(
    () => readCachedGet<ObligationDTO[]>('/api/lending') ?? [],
  );
  const [lastRemindedMap, setLastRemindedMap] = React.useState<Record<string, number>>({});
  const [remindersLoaded, setRemindersLoaded] = React.useState(false);
  const [remindTarget, setRemindTarget] = React.useState<PaymentReminderTarget | null>(null);

  React.useEffect(() => {
    let alive = true;
    void apiFetch<ObligationDTO[]>('/api/lending')
      .then((res) => {
        if (alive) setObligations(res);
      })
      .catch(() => {});
    void readLastRemindedMap()
      .then((map) => {
        if (alive) {
          setLastRemindedMap(map);
          setRemindersLoaded(true);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [refreshCounter]);

  const dueList = React.useMemo(
    () => computeDueTenDayReminders(obligations, lastRemindedMap),
    [obligations, lastRemindedMap],
  );

  const handleSnooze = async (person: DueReminderPerson) => {
    try {
      const next = await markPersonReminded(person.personId);
      setLastRemindedMap(next);
      toast.success('Reminder snoozed for 10 days');
    } catch {
      toast.error('Unable to sync snooze. Try again.');
    }
  };

  if (!remindersLoaded || dueList.length === 0) return null;

  return (
    <>
      <section
        aria-label="10-day payment follow-up reminders"
        className="border border-warning/60 bg-surface p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-warning shrink-0" />
            <div>
              <p className="editorial-eyebrow text-warning">
                {REMINDER_INTERVAL_DAYS}-Day Follow-Up Check
              </p>
              <p className="text-xs text-foreground-secondary mt-0.5">
                {dueList.length === 1
                  ? `${dueList[0]!.personName} still has an unpaid balance from ${dueList[0]!.daysUnpaid} days ago. Want to send a reminder?`
                  : `${dueList.length} people still have unpaid balances past ${REMINDER_INTERVAL_DAYS} days. Want to send a reminder?`}
              </p>
            </div>
          </div>
          <Badge variant="warning">{dueList.length} Due</Badge>
        </div>

        <div className="divide-y divide-divider border-t border-divider pt-1">
          {dueList.slice(0, 4).map((person) => (
            <div
              key={person.personId}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">
                  {person.personName}
                </p>
                <p className="font-mono text-[11px] text-foreground-muted mt-0.5">
                  <MoneyDisplay
                    paise={person.totalRemainingPaise}
                    tone="info"
                    className="text-xs font-semibold"
                  />{' '}
                  · {person.daysUnpaid} days unpaid
                  {person.obligations[0]?.notes ? ` · ${person.obligations[0].notes}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    setRemindTarget({
                      personId: person.personId,
                      personName: person.personName,
                      phone: person.phone,
                      email: person.email,
                      totalRemainingPaise: person.totalRemainingPaise,
                      obligations: person.obligations,
                    })
                  }
                >
                  Send Reminder
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleSnooze(person)}>
                  <Clock className="h-3 w-3" />
                  Snooze 10d
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <PaymentReminderDialog
        target={remindTarget}
        onClose={() => {
          setRemindTarget(null);
          void readLastRemindedMap()
            .then(setLastRemindedMap)
            .catch(() => {});
        }}
      />
    </>
  );
}
