import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { BellRing, Clock } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredBadge, CredCard, Kicker, MoneyText, NeoPopButton } from '@/components/CredUI';
import { PaymentReminderModal } from '@/components/PaymentReminderModal';
import { apiFetch } from '@/lib/api';
import { readCachedJson, writeCachedJson } from '@/lib/offline-queue';
import {
  computeDueTenDayReminders,
  REMINDER_INTERVAL_DAYS,
  type DueReminderPerson,
  type PaymentReminderTarget,
} from '@/lib/payment-reminder';
import {
  markPersonReminded,
  readLastRemindedMap,
  syncTenDayRemindersToNative,
} from '@/lib/reminder-storage';
import { FONTS } from '@/theme/tokens';
import type { ObligationDTO } from '@/types/finance';

export function TenDayReminderBanner() {
  const { colors, refreshCounter, showToast } = useApp();
  const [obligations, setObligations] = React.useState<ObligationDTO[]>([]);
  const [lastRemindedMap, setLastRemindedMap] = React.useState<Record<string, number>>({});
  const [remindTarget, setRemindTarget] = React.useState<PaymentReminderTarget | null>(null);

  const load = React.useCallback(async () => {
    const [savedMap, fetched] = await Promise.all([
      readLastRemindedMap(),
      apiFetch<ObligationDTO[]>('/api/lending')
        .then((res) => {
          void writeCachedJson('lending_obligations', res);
          return res;
        })
        .catch(async () => (await readCachedJson<ObligationDTO[]>('lending_obligations')) ?? []),
    ]);
    setLastRemindedMap(savedMap);
    setObligations(fetched);
    syncTenDayRemindersToNative(fetched, savedMap);
  }, []);

  React.useEffect(() => {
    void load();
  }, [load, refreshCounter]);

  const dueList = React.useMemo(
    () => computeDueTenDayReminders(obligations, lastRemindedMap),
    [obligations, lastRemindedMap],
  );

  async function handleSnooze(person: DueReminderPerson) {
    try {
      const next = await markPersonReminded(person.personId);
      setLastRemindedMap(next);
      syncTenDayRemindersToNative(obligations, next);
      showToast('Reminder snoozed for 10 days');
    } catch {
      showToast('Unable to sync snooze. Try again.', 'danger');
    }
  }

  if (dueList.length === 0) return null;

  return (
    <>
      <CredCard style={{ padding: 14, borderColor: colors.warning, gap: 10 }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <BellRing size={16} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Kicker color={colors.warning}>{REMINDER_INTERVAL_DAYS}-DAY FOLLOW-UP CHECK</Kicker>
              <Text
                style={{
                  fontFamily: FONTS.sansRegular,
                  fontSize: 12,
                  color: colors.inkSecondary,
                  marginTop: 2,
                }}
              >
                {dueList.length === 1
                  ? `${dueList[0]!.personName} has an unpaid balance from ${dueList[0]!.daysUnpaid}d ago. Send a nudge?`
                  : `${dueList.length} people have unpaid balances past ${REMINDER_INTERVAL_DAYS} days. Send a nudge?`}
              </Text>
            </View>
          </View>
          <CredBadge label={`${dueList.length} DUE`} tone="warning" />
        </View>

        <View style={{ gap: 8 }}>
          {dueList.slice(0, 3).map((person) => (
            <View
              key={person.personId}
              style={{
                borderTopWidth: 1,
                borderTopColor: colors.divider,
                paddingTop: 10,
                gap: 8,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text
                    style={{ fontFamily: FONTS.sansSemiBold, fontSize: 13.5, color: colors.ink }}
                  >
                    {person.personName}
                  </Text>
                  <Text
                    style={{
                      fontFamily: FONTS.monoMedium,
                      fontSize: 10.5,
                      color: colors.inkMuted,
                      marginTop: 1,
                    }}
                  >
                    {person.daysUnpaid}d unpaid
                    {person.obligations[0]?.notes ? ` · ${person.obligations[0].notes}` : ''}
                  </Text>
                </View>
                <MoneyText paise={person.totalRemainingPaise} tone="income" size={14} />
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <NeoPopButton
                  title="Send Reminder"
                  size="sm"
                  onPress={() =>
                    setRemindTarget({
                      personId: person.personId,
                      personName: person.personName,
                      phone: person.phone,
                      email: person.email,
                      totalRemainingPaise: person.totalRemainingPaise,
                      obligations: person.obligations,
                    })
                  }
                  style={{ flex: 1 }}
                />
                <Pressable
                  onPress={() => void handleSnooze(person)}
                  style={{
                    paddingHorizontal: 12,
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.bg,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <Clock size={12} color={colors.inkMuted} />
                  <Text style={{ fontFamily: FONTS.monoBold, fontSize: 10, color: colors.ink }}>
                    10D
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </CredCard>

      <PaymentReminderModal
        target={remindTarget}
        onClose={() => {
          setRemindTarget(null);
          void readLastRemindedMap().then((next) => {
            setLastRemindedMap(next);
            syncTenDayRemindersToNative(obligations, next);
          });
        }}
      />
    </>
  );
}
