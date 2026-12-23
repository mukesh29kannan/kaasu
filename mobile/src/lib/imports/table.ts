/** Bounded CSV/TSV reader: quoted fields, escaped quotes and embedded newlines. */
export function readTable(text: string, maxRows = 200): string[][] {
  if (text.length > 350_000) throw new Error('File is too large. Use a smaller CSV or TSV export.');
  const input = text.replace(/^\uFEFF/, '');
  const delimiter = (input.split(/\r?\n/, 1)[0] ?? '').includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [],
    field = '',
    quoted = false,
    closed = false;
  const push = () => {
    row.push(field.trim());
    field = '';
    closed = false;
  };
  const end = () => {
    push();
    if (row.some(Boolean)) rows.push(row);
    row = [];
    if (rows.length > maxRows + 1)
      throw new Error('Use at most ' + maxRows + ' data rows per file.');
  };
  for (let i = 0; i < input.length; i++) {
    const ch = input.charAt(i);
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else field += ch;
    } else if (ch === delimiter) push();
    else if (ch === '\n' || ch === '\r') {
      end();
      if (ch === '\r' && input[i + 1] === '\n') i++;
    } else if (ch === '"' && !field.trim() && !closed) {
      field = '';
      quoted = true;
    } else if (closed && ch.trim()) throw new Error('Unexpected text after a quoted field.');
    else if (!closed) field += ch;
  }
  if (quoted) throw new Error('A quoted field was not closed.');
  if (field || row.length) end();
  if (rows.length < 2) throw new Error('Include a header and at least one data row.');
  const width = rows[0]!.length;
  if (width < 2 || width > 50 || rows.some((r) => r.length !== width))
    throw new Error('The rows do not have consistent columns. Check the export format.');
  return rows;
}
export const headerKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
export function column(headers: string[], aliases: string[]) {
  return headers.findIndex((h) => aliases.includes(headerKey(h)));
}
export function normalDate(value: string): string {
  const dmy = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(value.trim());
  const iso = dmy
    ? dmy[3] + '-' + dmy[2]!.padStart(2, '0') + '-' + dmy[1]!.padStart(2, '0')
    : value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error('Use YYYY-MM-DD or DD/MM/YYYY.');
  const parsed = new Date(iso + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso)
    throw new Error('Invalid date.');
  return iso;
}
export function normalMoney(value: string, allowZero = false): string {
  const raw = value.trim().replace(/^(?:INR\s*|₹\s*)/i, '');
  if (
    raw.includes(',') &&
    !/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(raw)
  )
    throw new Error('Invalid digit grouping.');
  const v = raw.replace(/,/g, '');
  if (!/^\d{1,11}(?:\.\d{1,2})?$/.test(v) || (!allowZero && !/[1-9]/.test(v)))
    throw new Error('Use a positive INR amount with up to two decimal places.');
  const [whole, frac = ''] = v.split('.');
  return String(Number(whole)) + '.' + frac.padEnd(2, '0');
}
export interface StatementRow {
  row: number;
  date: string;
  type: 'expense' | 'income';
  amountRupees: string;
  description: string;
  occurrence: number;
}

export interface StatementFlag {
  row: number;
  alreadyImported: boolean;
  possibleDuplicate: boolean;
  /** Excluded from bulk selection; classification must be reviewed individually. */
  reviewReason?: string;
  /** Unsupported financial operation, never import as ordinary income/expense. */
  blockedReason?: string;
}

export function statementReviewReason(description: string): string | undefined {
  // Conservative, explicit words only. Never infer that every UPI/NEFT is a transfer.
  if (
    /\b(?:self transfer|own account|card (?:bill )?payment|credit card payment|loan repayment|emi|refund|reversal|opening balance)\b/i.test(
      description,
    )
  ) {
    return 'Check if this is a transfer, repayment, refund or adjustment.';
  }
  return undefined;
}

export function summarizeStatementSelection(rows: StatementRow[], chosen: number[]) {
  const selection = new Set(chosen);
  let incomePaise = 0;
  let expensePaise = 0;
  for (const row of rows) {
    if (!selection.has(row.row)) continue;
    const paise = Number(normalMoney(row.amountRupees).replace('.', ''));
    if (row.type === 'income') incomePaise += paise;
    else expensePaise += paise;
  }
  return { incomePaise, expensePaise, deltaPaise: incomePaise - expensePaise };
}
export interface ImportIssue {
  row: number;
  message: string;
}
export const STATEMENT_TEMPLATE =
  'date,description,type,amount\n2026-12-01,Groceries,expense,250.00\n2026-12-02,Salary,income,1000.00';
export function parseStatement(text: string): { rows: StatementRow[]; issues: ImportIssue[] } {
  const [headers = [], ...data] = readTable(text);
  const date = column(headers, [
    'date',
    'dateist',
    'transactiondate',
    'txndate',
    'valuedate',
    'postingdate',
  ]);
  const desc = column(headers, [
    'description',
    'narration',
    'particulars',
    'transactiondescription',
    'details',
    'remarks',
    'merchant',
  ]);
  const type = column(headers, ['type', 'transactiontype', 'drcr', 'debitcredit']);
  const amount = column(headers, ['amount', 'amountinr', 'transactionamount']);
  const debit = column(headers, [
    'debit',
    'debitamount',
    'withdrawal',
    'withdrawalamt',
    'withdrawalamount',
    'dr',
  ]);
  const credit = column(headers, [
    'credit',
    'creditamount',
    'deposit',
    'depositamt',
    'depositamount',
    'cr',
  ]);
  const status = column(headers, ['status']);
  if (date < 0 || desc < 0 || !((type >= 0 && amount >= 0) || (debit >= 0 && credit >= 0)))
    throw new Error(
      'Use Date, Description, Type, Amount — or Date, Description, Debit, Credit. Download the template.',
    );
  const rows: StatementRow[] = [],
    issues: ImportIssue[] = [];
  const seen = new Map<string, number>();
  data.forEach((r, i) => {
    try {
      const d = normalDate(r[date] ?? '');
      const description = (r[desc] ?? '').trim();
      if (!description || description.length > 200)
        throw new Error('Description must be 1–200 characters.');
      if (
        status >= 0 &&
        r[status] &&
        !['posted', 'completed', 'success', 'successful'].includes(r[status]!.toLowerCase())
      )
        throw new Error('Not a posted transaction.');
      let kind: StatementRow['type'], money: string;
      if (type >= 0 && amount >= 0) {
        const t = (r[type] ?? '').toLowerCase();
        if (['expense', 'debit', 'dr', 'withdrawal'].includes(t)) kind = 'expense';
        else if (['income', 'credit', 'cr', 'deposit'].includes(t)) kind = 'income';
        else
          throw new Error(
            'Only ordinary income and expenses are supported. Record transfers and repayments separately.',
          );
        money = normalMoney(r[amount] ?? '');
      } else {
        const read = (v: string) => (!v || v === '-' ? '0.00' : normalMoney(v, true));
        const dr = read(r[debit] ?? ''),
          cr = read(r[credit] ?? '');
        if ((dr === '0.00') === (cr === '0.00'))
          throw new Error('Specify exactly one debit or credit amount.');
        kind = dr !== '0.00' ? 'expense' : 'income';
        money = kind === 'expense' ? dr : cr;
      }
      const key = JSON.stringify([d, kind, money, description.toLowerCase()]);
      const occurrence = (seen.get(key) ?? 0) + 1;
      seen.set(key, occurrence);
      rows.push({ row: i + 2, date: d, type: kind, amountRupees: money, description, occurrence });
    } catch (e) {
      issues.push({ row: i + 2, message: e instanceof Error ? e.message : 'Invalid row.' });
    }
  });
  return { rows, issues };
}
