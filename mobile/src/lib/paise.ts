import type { AccountDTO } from '@/types/finance';

/**
 * Exact integer-paise INR formatting — zero floating-point money arithmetic.
 */
export function formatPaise(
  paise: number,
  options: { showDecimals?: boolean; showSign?: boolean } = {},
): string {
  const { showDecimals = true, showSign = false } = options;
  const safe = Math.trunc(Number.isFinite(paise) ? paise : 0);
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;

  const formattedRupees = formatIndianGrouping(rupees);
  const sign = negative ? '-' : showSign && safe > 0 ? '+' : '';

  if (showDecimals) {
    return `${sign}₹${formattedRupees}.${String(remPaise).padStart(2, '0')}`;
  }
  if (remPaise === 0) {
    return `${sign}₹${formattedRupees}`;
  }
  return `${sign}₹${formattedRupees}.${String(remPaise).padStart(2, '0')}`;
}

function formatIndianGrouping(whole: number): string {
  const s = String(Math.abs(Math.trunc(whole)));
  if (s.length <= 3) return s;
  const lastThree = s.slice(-3);
  const rest = s.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

export function paiseToRupeeString(paise: number): string {
  const safe = Math.trunc(Number.isFinite(paise) ? paise : 0);
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${negative ? '-' : ''}${rupees}${rem > 0 ? `.${String(rem).padStart(2, '0')}` : ''}`;
}

export function getCreditCardOutstandingPaise(currentBalancePaise: number): number {
  return currentBalancePaise < 0 ? -currentBalancePaise : 0;
}

export function getCreditCardAvailableLimitPaise(
  creditLimitPaise: number | null | undefined,
  currentBalancePaise: number,
): number | null {
  if (creditLimitPaise === null || creditLimitPaise === undefined) return null;
  return Math.max(0, creditLimitPaise + currentBalancePaise);
}

export function getCreditCardUtilizationPercent(
  creditLimitPaise: number | null | undefined,
  currentBalancePaise: number,
): number | null {
  if (!creditLimitPaise || creditLimitPaise <= 0) return null;
  return Math.round((getCreditCardOutstandingPaise(currentBalancePaise) / creditLimitPaise) * 100);
}

export function calculateCreditCardSummary(accounts: readonly AccountDTO[]) {
  const cards = accounts.filter((a) => !a.isArchived && a.type === 'credit_card');
  let totalOutstandingPaise = 0;
  let totalCreditLimitPaise = 0;
  let totalAvailableLimitPaise = 0;
  let allLimitsKnown = cards.length > 0;

  for (const card of cards) {
    totalOutstandingPaise += getCreditCardOutstandingPaise(card.currentBalancePaise);
    if (typeof card.creditLimitPaise === 'number' && card.creditLimitPaise > 0) {
      totalCreditLimitPaise += card.creditLimitPaise;
      totalAvailableLimitPaise +=
        getCreditCardAvailableLimitPaise(card.creditLimitPaise, card.currentBalancePaise) ?? 0;
    } else {
      allLimitsKnown = false;
    }
  }

  return {
    activeCardCount: cards.length,
    totalOutstandingPaise,
    totalCreditLimitPaise,
    totalAvailableLimitPaise: allLimitsKnown ? totalAvailableLimitPaise : null,
    utilizationPercent:
      allLimitsKnown && totalCreditLimitPaise > 0
        ? Math.round((totalOutstandingPaise / totalCreditLimitPaise) * 100)
        : null,
  };
}

export function getIstNow(): Date {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  return new Date(utcMs + 330 * 60_000); // UTC+5:30 IST
}

export function getIstHour(): number {
  return getIstNow().getHours();
}

export function toISODateIST(date: Date = new Date()): string {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60_000;
  const ist = new Date(utcMs + 330 * 60_000);
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, '0');
  const d = String(ist.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatDateIN(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return String(input);
  const utcMs = d.getTime() + d.getTimezoneOffset() * 60_000;
  const ist = new Date(utcMs + 330 * 60_000);
  return `${String(ist.getDate()).padStart(2, '0')} ${MONTHS_SHORT[ist.getMonth()]} ${ist.getFullYear()}`;
}

export function getNextCardDueInfo(
  dueDay: number | null | undefined,
): { label: string; daysUntilDue: number } | null {
  if (!dueDay || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return null;
  const ist = getIstNow();
  const year = ist.getFullYear();
  const month = ist.getMonth();
  const todayDay = ist.getDate();

  const clamp = (y: number, m: number, d: number) => Math.min(d, new Date(y, m + 1, 0).getDate());
  const thisMonthDay = clamp(year, month, dueDay);
  let targetY = year;
  let targetM = month;
  let targetD = thisMonthDay;
  if (thisMonthDay < todayDay) {
    targetM += 1;
    if (targetM > 11) {
      targetM = 0;
      targetY += 1;
    }
    targetD = clamp(targetY, targetM, dueDay);
  }
  const startToday = new Date(year, month, todayDay);
  const dueDate = new Date(targetY, targetM, targetD);
  const daysUntilDue = Math.round((dueDate.getTime() - startToday.getTime()) / 86_400_000);
  const label = `${String(targetD).padStart(2, '0')} ${MONTHS_SHORT[targetM]!.toUpperCase()}`;
  return { label, daysUntilDue };
}
