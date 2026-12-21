import { formatPaise } from '@/lib/money/paise';
import { formatDateIN } from '@/lib/utils/date';
import type { ObligationDTO } from '@/types/finance';

export interface PaymentReminderTarget {
  personName: string;
  phone?: string;
  email?: string;
  totalRemainingPaise: number;
  obligations?: ObligationDTO[];
}

export const INSTAGRAM_DIRECT_WEB_URL = 'https://www.instagram.com/direct/inbox/';

/**
 * Normalizes a saved phone string into international digits for WhatsApp `wa.me/<digits>`.
 * Defaults 10-digit Indian mobile numbers (and 0-prefixed 11-digit numbers) to country code 91.
 * Returns null if no valid phone number is present (so WhatsApp opens the contact picker).
 */
export function normalizeWhatsAppPhone(rawPhone?: string): string | null {
  if (!rawPhone) return null;
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  if (!hasPlus && digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (!hasPlus && digits.length === 11 && digits.startsWith('0')) {
    digits = `91${digits.slice(1)}`;
  } else if (!hasPlus && digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    digits = `91${digits}`;
  }

  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}

export function buildPaymentReminderSubject(target: PaymentReminderTarget): string {
  const totalText = formatPaise(target.totalRemainingPaise);
  return `Payment Reminder — ${totalText} pending`;
}

export function buildPaymentReminderMessage(target: PaymentReminderTarget): string {
  const name = target.personName.trim() || 'there';
  const totalText = formatPaise(target.totalRemainingPaise);
  const openRecords = (target.obligations ?? []).filter(
    (o) => o.direction === 'lent' && o.remainingAmountPaise > 0,
  );

  const lines: string[] = [
    `Hi ${name},`,
    '',
    `Gentle reminder regarding the pending amount of ${totalText}.`,
  ];

  if (openRecords.length === 1) {
    const rec = openRecords[0]!;
    lines.push('', 'Details:');
    lines.push(`• Pending Amount: ${formatPaise(rec.remainingAmountPaise)}`);
    lines.push(
      `• Original Lent: ${formatPaise(rec.originalAmountPaise)} (on ${formatDateIN(rec.date)})`,
    );
    if (rec.repaidAmountPaise > 0) {
      lines.push(`• Repaid So Far: ${formatPaise(rec.repaidAmountPaise)}`);
    }
    if (rec.expectedRepaymentDate) {
      const overdueTag = rec.status === 'overdue' ? ' (Overdue)' : '';
      lines.push(`• Due Date: ${formatDateIN(rec.expectedRepaymentDate)}${overdueTag}`);
    }
    if (rec.notes?.trim()) {
      lines.push(`• Note: ${rec.notes.trim()}`);
    }
  } else if (openRecords.length > 1) {
    lines.push('', `Breakdown (${openRecords.length} pending entries):`);
    for (const rec of openRecords.slice(0, 8)) {
      const parts = [
        `${formatPaise(rec.remainingAmountPaise)} pending`,
        `lent ${formatPaise(rec.originalAmountPaise)} on ${formatDateIN(rec.date)}`,
      ];
      if (rec.repaidAmountPaise > 0) {
        parts.push(`repaid ${formatPaise(rec.repaidAmountPaise)}`);
      }
      if (rec.expectedRepaymentDate) {
        const overdueTag = rec.status === 'overdue' ? ' - Overdue' : '';
        parts.push(`due ${formatDateIN(rec.expectedRepaymentDate)}${overdueTag}`);
      }
      if (rec.notes?.trim()) {
        parts.push(rec.notes.trim());
      }
      lines.push(`• ${parts.join(' · ')}`);
    }
    lines.push(`Total Pending: ${totalText}`);
  } else {
    lines.push('', `• Total Pending: ${totalText}`);
  }

  lines.push('', 'Please settle this at your earliest convenience. Thank you!');
  return lines.join('\n');
}

export function buildWhatsAppUrl(message: string, phone?: string): string {
  const digits = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildMailtoUrl(subject: string, message: string, email?: string): string {
  const to = email?.trim() ?? '';
  const qs = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  return `mailto:${to}?${qs}`;
}

export function buildSmsUrl(message: string, phone?: string): string {
  const digits = normalizeWhatsAppPhone(phone);
  const recipient = digits ? `+${digits}` : '';
  return `sms:${recipient}?body=${encodeURIComponent(message)}`;
}

export function buildTelegramUrl(message: string): string {
  return `https://t.me/share/url?url=&text=${encodeURIComponent(message)}`;
}
