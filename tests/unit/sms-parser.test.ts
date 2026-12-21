import { describe, expect, it } from 'vitest';
import { matchAccountFromSms, parseTransactionSms } from '@/lib/sms/sms-parser';

describe('SMS transaction parser', () => {
  it('parses HDFC debit UPI SMS with bank, last4, amount, and merchant', () => {
    const parsed = parseTransactionSms(
      'Amt Sent Rs.450.50 From HDFC Bank A/C *4821 To SWIGGY On 21-12-26 Ref 123456',
      'AD-HDFCBK',
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('expense');
    expect(parsed?.amountRupees).toBe('450.50');
    expect(parsed?.bankName).toBe('HDFC');
    expect(parsed?.last4).toBe('4821');
    expect(parsed?.description).toBe('SWIGGY');
  });

  it('parses SBI credit SMS as income', () => {
    const parsed = parseTransactionSms(
      'Dear UPI user, Rs 25,000.00 credited to your SBI A/c XX9012 from ACME CORP on 21Dec26.',
      'VM-SBIINB',
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('income');
    expect(parsed?.amountRupees).toBe('25000');
    expect(parsed?.bankName).toBe('SBI');
    expect(parsed?.last4).toBe('9012');
    expect(parsed?.description).toBe('ACME CORP');
  });

  it('parses ICICI credit card spend SMS', () => {
    const parsed = parseTransactionSms(
      'INR 1,299.00 spent on ICICI Bank Card XX7711 at AMAZON INDIA on 21-Dec-26.',
      'AX-ICICIB',
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.type).toBe('expense');
    expect(parsed?.amountRupees).toBe('1299');
    expect(parsed?.bankName).toBe('ICICI');
    expect(parsed?.last4).toBe('7711');
    expect(parsed?.description).toBe('AMAZON INDIA');
  });

  it('ignores OTPs, failed txns, and promotional alerts', () => {
    expect(
      parseTransactionSms(
        'Your OTP is 482910 for Rs.500.00 transaction. Do not share with anyone.',
      ),
    ).toBeNull();
    expect(
      parseTransactionSms('Your transaction of Rs.1,000 was declined due to insufficient funds.'),
    ).toBeNull();
    expect(
      parseTransactionSms('Pre-approved loan of Rs.5,00,000 ready! Click here to claim.'),
    ).toBeNull();
  });

  it('matches accounts by last4 first, then institution/name', () => {
    const accounts = [
      { id: '1', name: 'HDFC Savings', institution: 'HDFC Bank', last4: '4821', type: 'bank' },
      {
        id: '2',
        name: 'ICICI Amazon Pay',
        institution: 'ICICI',
        last4: '7711',
        type: 'credit_card',
      },
      { id: '3', name: 'SBI Salary', institution: 'SBI', type: 'bank' },
    ];

    expect(matchAccountFromSms({ bankName: 'HDFC', last4: '4821' }, accounts)?.id).toBe('1');
    expect(matchAccountFromSms({ bankName: 'SBI' }, accounts)?.id).toBe('3');
    expect(matchAccountFromSms({ bankName: 'Kotak', last4: '0000' }, accounts)).toBeNull();
  });
});
