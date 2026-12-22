import { Linking, Platform, Share } from 'react-native';
import { formatDateIN, formatPaise } from '@/lib/paise';
import type { KaasuVibe } from '@/lib/tanglish';
import type { ObligationDTO } from '@/types/finance';

export interface PaymentReminderTarget {
  personId?: string;
  personName: string;
  phone?: string;
  email?: string;
  totalRemainingPaise: number;
  obligations?: ObligationDTO[];
}

/**
 * Normalizes a phone number into international digits for WhatsApp deep links.
 * Strips invisible Unicode directional marks (common when picked from iOS/Android Contacts)
 * and defaults 10-digit (and 0-prefixed 11-digit) Indian numbers to country code 91.
 * Returns null if no valid phone number is present (WhatsApp will open contact picker).
 */
export function normalizeWhatsAppPhone(rawPhone?: string): string | null {
  if (!rawPhone) return null;
  const trimmed = rawPhone.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '').trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  if (!hasPlus && digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (!hasPlus && digits.length === 11 && digits.startsWith('0')) {
    digits = `91${digits.slice(1)}`;
  } else if (!hasPlus && digits.length === 10) {
    digits = `91${digits}`;
  }

  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}

export function buildPaymentReminderSubject(
  target: PaymentReminderTarget,
  vibe: KaasuVibe = 'classic',
): string {
  const totalText = formatPaise(target.totalRemainingPaise);
  return vibe === 'tanglish'
    ? `Chinna friendly reminder — ${totalText} pending`
    : `Quick friendly nudge — ${totalText} pending`;
}

export function buildPaymentReminderMessage(
  target: PaymentReminderTarget,
  vibe: KaasuVibe = 'classic',
): string {
  const isTanglish = vibe === 'tanglish';
  const name = target.personName.trim() || (isTanglish ? 'machan' : 'there');
  const totalText = formatPaise(target.totalRemainingPaise);
  const openRecords = (target.obligations ?? []).filter(
    (o) => o.direction === 'lent' && o.remainingAmountPaise > 0,
  );

  const lines: string[] = [
    `Hey ${name}! 👋`,
    '',
    isTanglish
      ? `Oru chinna friendly reminder — ${totalText} innum en wallet-ku thirumbi varala 😄`
      : `Quick friendly nudge — ${totalText} is still waiting to find its way back to my wallet 😄`,
  ];

  if (openRecords.length === 1) {
    const rec = openRecords[0]!;
    const noteText = rec.notes?.trim();
    const detail = noteText
      ? `${formatPaise(rec.remainingAmountPaise)} — ${noteText}`
      : `${formatPaise(rec.remainingAmountPaise)} (${formatDateIN(rec.date)})`;
    const extras: string[] = [];
    if (rec.repaidAmountPaise > 0) {
      extras.push(
        isTanglish
          ? `${formatPaise(rec.repaidAmountPaise)} already vandhuduchu`
          : `${formatPaise(rec.repaidAmountPaise)} already received`,
      );
    }
    if (rec.expectedRepaymentDate) {
      extras.push(
        `due ${formatDateIN(rec.expectedRepaymentDate)}${rec.status === 'overdue' ? ' · overdue' : ''}`,
      );
    }
    lines.push('', `• ${detail}${extras.length > 0 ? ` (${extras.join(' · ')})` : ''}`);
  } else if (openRecords.length > 1) {
    lines.push('');
    for (const rec of openRecords.slice(0, 8)) {
      const noteText = rec.notes?.trim();
      const label = noteText
        ? `${formatPaise(rec.remainingAmountPaise)} — ${noteText}`
        : `${formatPaise(rec.remainingAmountPaise)} (${formatDateIN(rec.date)})`;
      lines.push(`• ${label}`);
    }
    lines.push(`Total: ${totalText}`);
  } else {
    lines.push('', `• Pending: ${totalText}`);
  }

  lines.push(
    '',
    isTanglish
      ? 'Time kidaikum bodhu settle pannidunga, en bank account romba happy aagum! Thanks 🙌'
      : 'Whenever you get a minute to settle up, my bank account will send you good vibes! Thanks 🙌',
  );
  return lines.join('\n');
}

export const REMINDER_INTERVAL_DAYS = 10;
const DAY_MS = 86_400_000;

export interface DueReminderPerson {
  personId: string;
  personName: string;
  phone?: string;
  email?: string;
  totalRemainingPaise: number;
  daysUnpaid: number;
  obligations: ObligationDTO[];
}

export function computeDueTenDayReminders(
  obligations: ObligationDTO[],
  lastRemindedMap: Record<string, number>,
  nowMs: number = Date.now(),
  personFallback?: Map<string, { name: string; phone?: string; email?: string }>,
): DueReminderPerson[] {
  const byPerson = new Map<string, ObligationDTO[]>();
  for (const ob of obligations) {
    if (ob.direction !== 'lent' || ob.remainingAmountPaise <= 0) continue;
    if (ob.expectedRepaymentDate && new Date(ob.expectedRepaymentDate).getTime() > nowMs) continue;
    const list = byPerson.get(ob.personId) ?? [];
    list.push(ob);
    byPerson.set(ob.personId, list);
  }

  const due: DueReminderPerson[] = [];
  const intervalMs = REMINDER_INTERVAL_DAYS * DAY_MS;

  for (const [personId, list] of byPerson.entries()) {
    const oldestMs = list.reduce(
      (min, item) => Math.min(min, new Date(item.date).getTime()),
      Number.MAX_SAFE_INTEGER,
    );
    if (!Number.isFinite(oldestMs)) continue;

    const ageMs = nowMs - oldestMs;
    if (ageMs < intervalMs) continue;

    const lastNudgeMs = lastRemindedMap[personId] ?? 0;
    if (lastNudgeMs > 0 && nowMs - lastNudgeMs < intervalMs) continue;

    const fallback = personFallback?.get(personId);
    const first = list[0]!;
    const totalRemainingPaise = list.reduce((sum, item) => sum + item.remainingAmountPaise, 0);

    due.push({
      personId,
      personName: first.personName || fallback?.name || 'Person',
      phone: first.personPhone || fallback?.phone,
      email: first.personEmail || fallback?.email,
      totalRemainingPaise,
      daysUnpaid: Math.floor(ageMs / DAY_MS),
      obligations: list,
    });
  }

  return due.sort(
    (a, b) => b.daysUnpaid - a.daysUnpaid || b.totalRemainingPaise - a.totalRemainingPaise,
  );
}

async function openWithFallback(primaryUrl: string, fallbackUrl?: string): Promise<boolean> {
  try {
    await Linking.openURL(primaryUrl);
    return true;
  } catch {
    if (fallbackUrl) {
      try {
        await Linking.openURL(fallbackUrl);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export async function openWhatsAppReminder(message: string, phone?: string): Promise<boolean> {
  const digits = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  const nativeUrl = digits
    ? `whatsapp://send?phone=${digits}&text=${encoded}`
    : `whatsapp://send?text=${encoded}`;
  const webUrl = digits
    ? `https://api.whatsapp.com/send?phone=${digits}&text=${encoded}`
    : `https://api.whatsapp.com/send?text=${encoded}`;
  try {
    const canOpenNative = await Linking.canOpenURL(nativeUrl);
    if (canOpenNative) {
      await Linking.openURL(nativeUrl);
      return true;
    }
  } catch {
    // Fall through to api.whatsapp.com universal link
  }
  return openWithFallback(webUrl, nativeUrl);
}

export async function openTelegramReminder(message: string): Promise<boolean> {
  const encoded = encodeURIComponent(message);
  return openWithFallback(
    `tg://msg?text=${encoded}`,
    `https://t.me/share/url?url=&text=${encoded}`,
  );
}

export async function openEmailReminder(
  subject: string,
  message: string,
  email?: string,
): Promise<boolean> {
  const to = email?.trim() ?? '';
  const url = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  return openWithFallback(url);
}

export async function openSmsReminder(message: string, phone?: string): Promise<boolean> {
  const digits = normalizeWhatsAppPhone(phone);
  const recipient = digits ? `+${digits}` : '';
  const separator = Platform.OS === 'ios' ? '&' : '?';
  const url = `sms:${recipient}${separator}body=${encodeURIComponent(message)}`;
  return openWithFallback(url);
}

export async function shareReminderViaSystemSheet(subject: string, message: string): Promise<void> {
  await Share.share({
    title: subject,
    message,
  });
}
