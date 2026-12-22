import { Platform } from 'react-native';
import { apiFetch } from '@/lib/api';
import { readCachedJson, writeCachedJson } from '@/lib/offline-queue';
import { getAndroidSmsBridge } from '@/lib/widget-sync';
import type { ObligationDTO } from '@/types/finance';

export async function readLastRemindedMap(): Promise<Record<string, number>> {
  try {
    const map = await apiFetch<Record<string, number>>('/api/reminders');
    await writeCachedJson('reminders', map);
    return map;
  } catch {
    return (await readCachedJson<Record<string, number>>('reminders')) ?? {};
  }
}
export async function markPersonReminded(personId: string): Promise<Record<string, number>> {
  const map = await apiFetch<Record<string, number>>('/api/reminders', {
    method: 'POST',
    body: JSON.stringify({ personId }),
  });
  await writeCachedJson('reminders', map);
  return map;
}

/**
 * Syncs unpaid receivable summaries to Android's native 10-day reminder scheduler
 * so local notifications fire automatically every 10 days for unpaid balances.
 */
export function syncTenDayRemindersToNative(
  obligations: ObligationDTO[],
  lastRemindedMap: Record<string, number>,
): void {
  if (Platform.OS !== 'android') return;
  try {
    const byPerson = new Map<
      string,
      { personId: string; personName: string; totalRemainingPaise: number; oldestDateMs: number }
    >();
    for (const ob of obligations) {
      if (
        ob.direction !== 'lent' ||
        ob.remainingAmountPaise <= 0 ||
        (ob.expectedRepaymentDate && new Date(ob.expectedRepaymentDate).getTime() > Date.now())
      )
        continue;
      const dateMs = new Date(ob.date).getTime();
      const prev = byPerson.get(ob.personId);
      if (!prev) {
        byPerson.set(ob.personId, {
          personId: ob.personId,
          personName: ob.personName || 'Person',
          totalRemainingPaise: ob.remainingAmountPaise,
          oldestDateMs: dateMs,
        });
      } else {
        prev.totalRemainingPaise += ob.remainingAmountPaise;
        if (dateMs < prev.oldestDateMs) prev.oldestDateMs = dateMs;
      }
    }

    const payload = Array.from(byPerson.values()).map((item) => ({
      ...item,
      lastRemindedMs: lastRemindedMap[item.personId] ?? 0,
    }));

    getAndroidSmsBridge()?.syncLendingReminders?.(JSON.stringify(payload));
  } catch {
    // Non-blocking
  }
}
