import { describe, expect, it } from 'vitest';
import {
  buildMailtoUrl,
  buildPaymentReminderMessage,
  buildTelegramUrl,
  buildWhatsAppUrl,
  normalizeWhatsAppPhone,
} from '@/lib/reminders/payment-reminder';

describe('payment reminder utilities', () => {
  it('normalizes Indian and international phone numbers for WhatsApp', () => {
    expect(normalizeWhatsAppPhone('9876543210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('09876543210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('+91 98765-43210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('+1 (415) 555-2671')).toBe('14155552671');
    expect(normalizeWhatsAppPhone('')).toBeNull();
    expect(normalizeWhatsAppPhone(undefined)).toBeNull();
  });

  it('builds direct WhatsApp chat URL when phone exists and picker URL when missing', () => {
    const direct = buildWhatsAppUrl('Hi Rahul', '9876543210');
    expect(direct).toBe('https://wa.me/919876543210?text=Hi%20Rahul');

    const picker = buildWhatsAppUrl('Hi Rahul');
    expect(picker).toBe('https://wa.me/?text=Hi%20Rahul');
  });

  it('builds detailed prefilled reminder messages with lending breakdown', () => {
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

    expect(msg).toContain('Hi Rahul,');
    expect(msg).toContain('₹5,000.00');
    expect(msg).toContain('₹7,500.00');
    expect(msg).toContain('₹2,500.00');
    expect(msg).toContain('(Overdue)');
    expect(msg).toContain('Goa trip split');
  });

  it('builds mailto and telegram reminder URLs', () => {
    expect(buildMailtoUrl('Payment Reminder', 'Hello', 'rahul@example.com')).toBe(
      'mailto:rahul@example.com?subject=Payment%20Reminder&body=Hello',
    );
    expect(buildTelegramUrl('Hello')).toBe('https://t.me/share/url?url=&text=Hello');
  });
});
