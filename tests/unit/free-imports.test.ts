import { describe, it, expect } from 'vitest';
import {
  parseStatement,
  normalMoney,
  readTable,
  statementReviewReason,
  summarizeStatementSelection,
} from '@/lib/imports/table';
import {
  parseHoldings,
  summarizePortfolio,
  validateHolding,
  emptyHolding,
  portfolioImportPlan,
  mergePortfolioImport,
} from '@/lib/imports/portfolio';
import { parseStatement as nativeParse } from '../../mobile/src/lib/imports/table';
import { parseHoldings as nativeHoldings } from '../../mobile/src/lib/imports/portfolio';
describe('free local statement and holdings import', () => {
  it('parses quoted CSV and Indian debit/credit statement with skipped unsupported rows', () => {
    const text =
      'Date,Narration,Debit,Credit\r\n01/12/2026,"Groceries, local","1,250.50",\r\n02/12/2026,Salary,,500.25\r\n31/02/2026,bad,50,\r\n03/12/2026,ambiguous,5,10';
    const parsed = parseStatement(text);
    expect(parsed.rows.map((r) => [r.date, r.type, r.amountRupees, r.description])).toEqual([
      ['2026-12-01', 'expense', '1250.50', 'Groceries, local'],
      ['2026-12-02', 'income', '500.25', 'Salary'],
    ]);
    expect(parsed.issues).toHaveLength(2);
    expect(nativeParse(text)).toEqual(parsed);
  });
  it('rejects uncertain or malformed money and transfer records', () => {
    expect(() => normalMoney('1,2')).toThrow();
    expect(() => normalMoney('1.234')).toThrow();
    expect(normalMoney('1,25,000.2')).toBe('125000.20');
    expect(
      parseStatement('date,description,type,amount\n2026-12-01,Card payment,transfer,100').issues,
    ).toHaveLength(1);
    expect(() => readTable('a,b\n"not closed,2')).toThrow();
  });
  it('preserves occurrence for legitimate same-amount repeated transactions', () => {
    const r = parseStatement(
      'date,description,type,amount\n2026-12-01,Tea,expense,10\n2026-12-01,Tea,expense,10',
    );
    expect(r.rows.map((x) => x.occurrence)).toEqual([1, 2]);
  });
  it('keeps unknown portfolio values unknown and does not fabricate gain', () => {
    const text =
      'name,kind,source,identifier,units,cost,value,as_of\nFund,mutual_fund,Folio A,ABC,10.1234,100,120,2026-12-01\nShares,stock,Broker B,,2,,400,2026-12-02\nOther,gold,Personal,,,50,,';
    const p = parseHoldings(text);
    expect(p.issues).toHaveLength(0);
    expect(nativeHoldings(text)).toEqual(p);
    expect(summarizePortfolio(p.holdings)).toMatchObject({
      knownValue: 52000,
      valued: 2,
      comparable: 1,
      gain: 2000,
    });
    expect(() =>
      validateHolding({
        ...emptyHolding(),
        name: 'Fund',
        source: 'Folio',
        valueRupees: '5',
        asOf: '2026-02-30',
      }),
    ).toThrow();
  });
  it('rejects duplicate holding identity and preserves zero valuation', () => {
    const p = parseHoldings(
      'name,kind,source,identifier,units,cost,value,as_of\nStock,stock,Account,ID,1,10,0,2026-12-01\nStock,stock,Account,ID,2,20,30,2026-12-01',
    );
    expect(p.holdings).toHaveLength(1);
    expect(p.issues).toHaveLength(1);
    expect(summarizePortfolio(p.holdings)).toMatchObject({ valued: 1, gain: -1000, knownValue: 0 });
  });
  it('summarizes selected statement amounts without counting excluded rows', () => {
    const { rows } = parseStatement(
      'date,description,type,amount\n2026-01-01,Salary,income,500.50\n2026-01-01,Tea,expense,10.25\n2026-01-02,Card payment,expense,42',
    );
    expect(summarizeStatementSelection(rows, [2, 3])).toEqual({
      incomePaise: 50050,
      expensePaise: 1025,
      deltaPaise: 49025,
    });
    expect(statementReviewReason(rows[2]!.description)).toBeDefined();
    expect(statementReviewReason('UPI Grocery')).toBeUndefined();
  });
  it('keeps newer portfolio valuations, supports selected additions, and reports valuation dates', () => {
    const holding = validateHolding({
      ...emptyHolding(),
      name: 'Fund',
      source: 'Folio',
      valueRupees: '120',
      asOf: '2026-12-01',
    });
    const outdated = { ...holding, asOf: '2026-11-01', valueRupees: '100.00' };
    const missing = { ...holding, valueRupees: '', asOf: '' };
    const fresh = { ...holding, asOf: '2026-12-02', valueRupees: '130.00' };
    const other = { ...holding, name: 'Other', asOf: '2026-10-01' };
    expect(
      portfolioImportPlan([holding], [outdated, missing]).every((item) => item.blockedReason),
    ).toBe(true);
    expect(() => mergePortfolioImport([holding], [outdated])).toThrow(/newer/);
    const merged = mergePortfolioImport([holding, other], [fresh]);
    expect(merged).toEqual([fresh, other]);
    expect(summarizePortfolio(merged)).toMatchObject({
      oldestValuation: '2026-10-01',
      newestValuation: '2026-12-02',
    });
  });
});
