import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAndroidSmsBridge } from '@/lib/widget-sync';
import type { ObligationDTO } from '@/types/finance';

const STORAGE_KEY = 'kaasu_ten_day_reminder_log_v1';

export async function readLastRemindedMap(): Promise<Record<string, number>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, number>;
  } catch {
    return {};
  }
}

export async function markPersonReminded(
  personId: string,
  timestampMs: number = Date.now(),
): Promise<Record<string, number>> {
  const current = await readLastRemindedMap();
  const next = { ...current, [personId]: timestampMs };
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Non-blocking
  }
  return next;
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
      if (ob.direction !== 'lent' || ob.remainingAmountPaise <= 0) continue;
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
