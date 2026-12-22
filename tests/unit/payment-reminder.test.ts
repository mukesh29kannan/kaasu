import { describe, expect, it } from 'vitest';
import {
  buildMailtoUrl,
  buildPaymentReminderMessage,
  buildTelegramUrl,
  buildWhatsAppUrl,
  computeDueTenDayReminders,
  normalizeWhatsAppPhone,
} from '@/lib/reminders/payment-reminder';
import { parseVCardText } from '@/lib/contacts/web-contact-picker';

describe('payment reminder utilities', () => {
  it('normalizes Indian, international, and Unicode-wrapped phone numbers for WhatsApp', () => {
    expect(normalizeWhatsAppPhone('9876543210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('09876543210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('+91 98765-43210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('\u202A+91 98765 43210\u202C')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('+1 (415) 555-2671')).toBe('14155552671');
    expect(normalizeWhatsAppPhone('')).toBeNull();
    expect(normalizeWhatsAppPhone(undefined)).toBeNull();
  });

  it('builds direct WhatsApp chat URL when phone exists and picker URL when missing', () => {
    const direct = buildWhatsAppUrl('Hi Rahul', '9876543210');
    expect(direct).toBe('https://api.whatsapp.com/send?phone=919876543210&text=Hi%20Rahul');

    const picker = buildWhatsAppUrl('Hi Rahul');
    expect(picker).toBe('https://api.whatsapp.com/send?text=Hi%20Rahul');
  });

  it('parses vCard contact text cleanly', () => {
    const parsed = parseVCardText(
      'BEGIN:VCARD\nVERSION:3.0\nFN:Arjun Krishnan\nTEL;TYPE=CELL:\u202A+91 98765 43210\u202C\nEMAIL:arjun@example.com\nEND:VCARD',
    );
    expect(parsed).toEqual({
      name: 'Arjun Krishnan',
      phone: '+91 98765 43210',
      email: 'arjun@example.com',
    });
  });

  it('builds engaging reminder message with amount and note without using lend/lent words', () => {
    const msg = buildPaymentReminderMessage({
      personName: 'Rahul',
      totalRemainingPaise: 500000,
      obligations: [
        {
          id: 'ob1',
          direction: 'lent',
          personId: 'p1',
          accountId: 'a1',
          originalAmountPaise: 750000,
          repaidAmountPaise: 250000,
          remainingAmountPaise: 500000,
          date: '2026-11-12T06:30:00.000Z',
          expectedRepaymentDate: '2026-12-10T06:30:00.000Z',
          status: 'overdue',
          notes: 'Goa trip split',
          createdAt: '2026-11-12T06:30:00.000Z',
          updatedAt: '2026-11-12T06:30:00.000Z',
        },
      ],
    });

    expect(msg).toContain('Hey Rahul!');
    expect(msg).toContain('₹5,000.00');
    expect(msg).toContain('Goa trip split');
    expect(msg.toLowerCase()).not.toContain('lend');
    expect(msg.toLowerCase()).not.toContain('lent');

    const tanglishMsg = buildPaymentReminderMessage(
      {
        personName: 'Rahul',
        totalRemainingPaise: 500000,
        obligations: [
          {
            id: 'ob1',
            direction: 'lent',
            personId: 'p1',
            accountId: 'a1',
            originalAmountPaise: 500000,
            repaidAmountPaise: 0,
            remainingAmountPaise: 500000,
            date: '2026-11-12T06:30:00.000Z',
            status: 'active',
            notes: 'Goa trip split',
            createdAt: '2026-11-12T06:30:00.000Z',
            updatedAt: '2026-11-12T06:30:00.000Z',
          },
        ],
      },
      'tanglish',
    );
    expect(tanglishMsg).toContain('Hey Rahul!');
    expect(tanglishMsg).toContain('Oru chinna friendly reminder');
    expect(tanglishMsg).toContain('₹5,000.00 — Goa trip split');
    expect(tanglishMsg.toLowerCase()).not.toContain('lend');
    expect(tanglishMsg.toLowerCase()).not.toContain('lent');
    expect(tanglishMsg.toLowerCase()).not.toContain('kadan');
  });

  it('triggers 10-day reminders for unpaid entries and respects 10-day snooze/reminded cooldown', () => {
    const nowMs = new Date('2026-12-21T12:00:00.000Z').getTime();
    const elevenDaysAgo = new Date(nowMs - 11 * 86_400_000).toISOString();
    const fiveDaysAgo = new Date(nowMs - 5 * 86_400_000).toISOString();

    const obs = [
      {
        id: 'ob-old',
        direction: 'lent' as const,
        personId: 'p-old',
        personName: 'Rahul',
        accountId: 'a1',
        originalAmountPaise: 500000,
        repaidAmountPaise: 0,
        remainingAmountPaise: 500000,
        date: elevenDaysAgo,
        status: 'active' as const,
        notes: 'Goa trip split',
        createdAt: elevenDaysAgo,
        updatedAt: elevenDaysAgo,
      },
      {
        id: 'ob-recent',
        direction: 'lent' as const,
        personId: 'p-recent',
        personName: 'Asha',
        accountId: 'a1',
        originalAmountPaise: 100000,
        repaidAmountPaise: 0,
        remainingAmountPaise: 100000,
        date: fiveDaysAgo,
        status: 'active' as const,
        createdAt: fiveDaysAgo,
        updatedAt: fiveDaysAgo,
      },
    ];

    const future = obs.map((ob) => ({ ...ob, expectedRepaymentDate: '2027-01-01T12:00:00.000Z' }));
    expect(computeDueTenDayReminders(future, {}, nowMs)).toHaveLength(0);

    const firstPass = computeDueTenDayReminders(obs, {}, nowMs);
    expect(firstPass).toHaveLength(1);
    expect(firstPass[0]?.personId).toBe('p-old');
    expect(firstPass[0]?.daysUnpaid).toBe(11);

    // Snoozed 2 days ago -> suppressed
    const suppressed = computeDueTenDayReminders(obs, { 'p-old': nowMs - 2 * 86_400_000 }, nowMs);
    expect(suppressed).toHaveLength(0);

    // Last reminded 10+ days ago -> due again!
    const dueAgain = computeDueTenDayReminders(obs, { 'p-old': nowMs - 10 * 86_400_000 }, nowMs);
    expect(dueAgain).toHaveLength(1);
  });

  it('builds mailto and telegram reminder URLs', () => {
    expect(buildMailtoUrl('Payment Reminder', 'Hello', 'rahul@example.com')).toBe(
      'mailto:rahul@example.com?subject=Payment%20Reminder&body=Hello',
    );
    expect(buildTelegramUrl('Hello')).toBe('https://t.me/share/url?url=&text=Hello');
  });
});
