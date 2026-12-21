export interface ParsedSmsTransaction {
  type: 'expense' | 'income';
  amountRupees: string;
  bankName?: string;
  last4?: string;
  merchant?: string;
  description: string;
  notes: string;
  rawText: string;
}

export interface MatchableAccount {
  id: string;
  name: string;
  institution?: string;
  last4?: string;
  type: string;
  isDefault?: boolean;
  isArchived?: boolean;
}

const IGNORE_PATTERNS = [
  /\botp\b/i,
  /one[\s-]?time[\s-]?password/i,
  /verification\s*code/i,
  /\bcvv\b/i,
  /do\s+not\s+share/i,
  /\bdeclined\b/i,
  /\bfailed\b/i,
  /unsuccessful/i,
  /insufficient\s+(?:funds|balance)/i,
  /collect\s+request/i,
  /has\s+requested\s+(?:money|rs|₹|inr)/i,
  /will\s+be\s+debited/i,
  /auto[\s-]?debit\s+reminder/i,
  /statement\s+(?:is\s+)?generated/i,
  /pre[\s-]?approved/i,
  /minimum\s+(?:amount\s+)?due/i,
];

const BANK_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bhdfc\b/i, label: 'HDFC' },
  { pattern: /\bsbi\b|state\s+bank/i, label: 'SBI' },
  { pattern: /\bicici\b/i, label: 'ICICI' },
  { pattern: /\baxis\b/i, label: 'Axis' },
  { pattern: /\bkotak\b/i, label: 'Kotak' },
  { pattern: /\bidfc\b/i, label: 'IDFC First' },
  { pattern: /\bindusind\b/i, label: 'IndusInd' },
  { pattern: /\bfederal\b/i, label: 'Federal' },
  { pattern: /\byes\s*bank\b|\byesbnk\b/i, label: 'Yes Bank' },
  { pattern: /\bcanara\b/i, label: 'Canara' },
  { pattern: /\bpnb\b|punjab\s+national/i, label: 'PNB' },
  { pattern: /\bbob\b|bank\s+of\s+baroda/i, label: 'Bank of Baroda' },
  { pattern: /union\s+bank/i, label: 'Union Bank' },
  { pattern: /\brbl\b/i, label: 'RBL' },
  { pattern: /\bhsbc\b/i, label: 'HSBC' },
  { pattern: /\bamex\b|american\s+express/i, label: 'Amex' },
  { pattern: /one\s*card/i, label: 'OneCard' },
  { pattern: /\bjupiter\b/i, label: 'Jupiter' },
  { pattern: /\bpaytm\b/i, label: 'Paytm' },
  { pattern: /\bphonepe\b/i, label: 'PhonePe' },
  { pattern: /\bgpay\b|google\s*pay/i, label: 'GPay' },
  { pattern: /amazon\s*pay/i, label: 'Amazon Pay' },
];

const DEBIT_REGEX =
  /\b(debited|spent|paid|withdrawn|sent|deducted|purchase|purchased|charged|dr\.?)\b/i;
const CREDIT_REGEX = /\b(credited|received|deposited|refund|refunded|cashback|cr\.?)\b/i;

function cleanMerchant(raw: string): string | undefined {
  const cleaned = raw
    .replace(
      /\s+(?:on|at|ref|utr|upi|bal|avl|avbl|avail|if\s+not|not\s+you|call|sms|via|from|to)\b.*$/i,
      '',
    )
    .replace(/[.,;:\-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2) return undefined;
  if (/^\d+$/.test(cleaned)) return undefined;
  return cleaned.slice(0, 60);
}

function detectBankName(text: string, sender?: string): string | undefined {
  const combined = `${sender ?? ''} ${text}`;
  for (const entry of BANK_PATTERNS) {
    if (entry.pattern.test(combined)) {
      return entry.label;
    }
  }
  return undefined;
}

function detectLast4(text: string): string | undefined {
  const explicit = text.match(
    /(?:a\/c|acct?|account|card|ending|no\.?)\s*(?:no\.?\s*)?(?:ending\s*(?:with|in)?\s*)?(?:[xX*•-]{1,8})?(\d{4})\b/i,
  );
  if (explicit?.[1]) return explicit[1];

  const masked = text.match(/(?:[xX*•]{2,})(\d{4})\b/);
  if (masked?.[1]) return masked[1];

  return undefined;
}

function detectMerchant(text: string, type: 'expense' | 'income'): string | undefined {
  const patterns =
    type === 'expense'
      ? [
          /\bat\s+([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})/i,
          /\b(?:to|towards)\s+(?:vpa\s+)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})/i,
          /\binfo[:\s]+(?:upi\/[^/]*\/)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})/i,
        ]
      : [
          /\bfrom\s+(?:vpa\s+)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})/i,
          /\bby\s+(?:vpa\s+)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})/i,
          /\binfo[:\s]+(?:upi\/[^/]*\/)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})/i,
        ];

  for (const regex of patterns) {
    const m = text.match(regex);
    if (m?.[1]) {
      const candidate = cleanMerchant(m[1]);
      if (candidate && !/^(?:a\/c|acct|account|your|bank|card|upi|inr|rs)$/i.test(candidate)) {
        return candidate;
      }
    }
  }
  return undefined;
}

/**
 * Parses an Indian bank / card / UPI SMS alert into a structured credit or debit entry.
 * Returns null if the message is an OTP, promo, declined txn, or non-transactional alert.
 */
export function parseTransactionSms(rawText: string, sender?: string): ParsedSmsTransaction | null {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  if (normalized.length < 10) return null;

  for (const ignore of IGNORE_PATTERNS) {
    if (ignore.test(normalized)) return null;
  }

  // Must contain an INR currency amount
  const amountMatch = normalized.match(/(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  if (!amountMatch?.[1]) return null;

  const numericStr = amountMatch[1].replace(/,/g, '');
  const numericVal = Number(numericStr);
  if (!Number.isFinite(numericVal) || numericVal <= 0 || numericVal > 100_000_000) {
    return null;
  }

  const debitMatch = normalized.match(DEBIT_REGEX);
  const creditMatch = normalized.match(CREDIT_REGEX);
  if (!debitMatch && !creditMatch) return null;

  // Determine direction: if both appear (e.g. "Debited from your A/c ... credited to merchant"),
  // prefer whichever appears first or explicit "your a/c ... debited/credited".
  let type: 'expense' | 'income';
  if (debitMatch && !creditMatch) {
    type = 'expense';
  } else if (creditMatch && !debitMatch) {
    type = 'income';
  } else {
    const dIdx = debitMatch?.index ?? Number.MAX_SAFE_INTEGER;
    const cIdx = creditMatch?.index ?? Number.MAX_SAFE_INTEGER;
    type = dIdx <= cIdx ? 'expense' : 'income';
  }

  const bankName = detectBankName(normalized, sender);
  const last4 = detectLast4(normalized);
  const merchant = detectMerchant(normalized, type);

  const amountRupees = numericStr.includes('.')
    ? numericVal.toFixed(2).replace(/\.00$/, '')
    : String(Math.round(numericVal));

  const description =
    merchant ||
    (type === 'expense'
      ? bankName
        ? `${bankName} Debit`
        : 'SMS Expense'
      : bankName
        ? `${bankName} Credit`
        : 'SMS Income');

  const snippet = normalized.length > 160 ? `${normalized.slice(0, 157)}...` : normalized;
  const notes = `SMS${sender ? ` (${sender})` : ''}: ${snippet}`;

  return {
    type,
    amountRupees,
    bankName,
    last4,
    merchant,
    description,
    notes,
    rawText: normalized,
  };
}

/**
 * Matches a parsed SMS transaction to one of the user's active accounts using:
 * 1. Exact last-4 digits match (highest confidence)
 * 2. Institution / account name match against detected bank name
 */
export function matchAccountFromSms<T extends MatchableAccount>(
  parsed: Pick<ParsedSmsTransaction, 'bankName' | 'last4'>,
  accounts: T[],
): T | null {
  const active = accounts.filter((a) => !a.isArchived);
  if (active.length === 0) return null;

  if (parsed.last4) {
    const byLast4 = active.find((a) => a.last4?.trim() === parsed.last4);
    if (byLast4) return byLast4;
  }

  if (parsed.bankName) {
    const needle = parsed.bankName.toLowerCase();
    const byInstitution = active.find(
      (a) => a.institution?.toLowerCase().includes(needle) || a.name.toLowerCase().includes(needle),
    );
    if (byInstitution) return byInstitution;
  }

  return null;
}
