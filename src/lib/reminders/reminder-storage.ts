const STORAGE_KEY = 'kaasu_ten_day_reminder_log_v1';

export function readLastRemindedMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, number>;
  } catch {
    return {};
  }
}

export function markPersonReminded(
  personId: string,
  timestampMs: number = Date.now(),
): Record<string, number> {
  const current = readLastRemindedMap();
  const next = { ...current, [personId]: timestampMs };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Non-blocking
    }
  }
  return next;
}
