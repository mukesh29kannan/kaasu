import { column, normalDate, normalMoney, readTable, type ImportIssue } from './table';
export const HOLDING_KINDS = ['mutual_fund', 'stock', 'etf', 'deposit', 'gold', 'other'] as const;
export type HoldingKind = (typeof HOLDING_KINDS)[number];
export const HOLDING_LABELS: Record<HoldingKind, string> = {
  mutual_fund: 'Mutual funds',
  stock: 'Stocks',
  etf: 'ETFs',
  deposit: 'Deposits',
  gold: 'Gold',
  other: 'Other assets',
};
export interface HoldingInput {
  name: string;
  kind: HoldingKind;
  source: string;
  identifier: string;
  units: string;
  costRupees: string;
  valueRupees: string;
  asOf: string;
}
export interface PortfolioDTO {
  revision: number;
  holdings: HoldingInput[];
}
export const HOLDINGS_TEMPLATE =
  'name,kind,source,identifier,units,cost,value,as_of\nExample Fund,mutual_fund,Personal folio,,12.345,1000,1250,2026-12-01';
export const identity = (h: HoldingInput) =>
  JSON.stringify([
    h.kind,
    h.source.trim().toLowerCase(),
    (h.identifier || h.name).trim().toLowerCase(),
  ]);
export const emptyHolding = (): HoldingInput => ({
  name: '',
  kind: 'mutual_fund',
  source: '',
  identifier: '',
  units: '',
  costRupees: '',
  valueRupees: '',
  asOf: '',
});
export function validateHolding(h: HoldingInput): HoldingInput {
  const name = h.name.trim(),
    source = h.source.trim(),
    identifier = h.identifier.trim(),
    units = h.units.trim();
  if (!name || name.length > 120 || !source || source.length > 80 || identifier.length > 40)
    throw new Error('Enter a name and a source (account or folio nickname).');
  if (!HOLDING_KINDS.includes(h.kind)) throw new Error('Choose a supported asset type.');
  if (units && (!/^\d{1,12}(?:\.\d{1,8})?$/.test(units) || !/[1-9]/.test(units)))
    throw new Error('Units must be positive, with up to eight decimal places.');
  const costRupees = h.costRupees.trim() ? normalMoney(h.costRupees, true) : '';
  const valueRupees = h.valueRupees.trim() ? normalMoney(h.valueRupees, true) : '';
  const asOf = valueRupees ? normalDate(h.asOf) : '';
  return { name, kind: h.kind, source, identifier, units, costRupees, valueRupees, asOf };
}
export function parseHoldings(text: string): { holdings: HoldingInput[]; issues: ImportIssue[] } {
  const [headers = [], ...rows] = readTable(text);
  const c = (aliases: string[]) => column(headers, aliases);
  const name = c([
      'name',
      'schemename',
      'securityname',
      'instrument',
      'scripname',
      'fund',
      'stock',
    ]),
    kind = c(['kind', 'type', 'assettype']),
    source = c(['source', 'account', 'folio', 'broker']),
    identifier = c(['identifier', 'isin', 'symbol', 'schemecode']),
    units = c(['units', 'quantity', 'qty']),
    cost = c(['cost', 'costrupees', 'investedvalue', 'investedamount', 'costbasis']),
    value = c(['value', 'valuerupees', 'marketvalue', 'currentvalue', 'valuation']),
    asOf = c(['asof', 'date', 'valuationdate']);
  if (name < 0 || kind < 0 || source < 0)
    throw new Error(
      'Use the holdings template with Name, Kind and Source. Cost, value and units are optional.',
    );
  const holdings: HoldingInput[] = [],
    issues: ImportIssue[] = [],
    seen = new Set<string>();
  rows.forEach((r, i) => {
    try {
      const h = validateHolding({
        name: r[name] ?? '',
        kind: (r[kind] ?? '').toLowerCase().replace(/\s+/g, '_') as HoldingKind,
        source: r[source] ?? '',
        identifier: r[identifier] ?? '',
        units: r[units] ?? '',
        costRupees: r[cost] ?? '',
        valueRupees: r[value] ?? '',
        asOf: r[asOf] ?? '',
      });
      const key = identity(h);
      if (seen.has(key)) throw new Error('Duplicate holding for the same source and identifier.');
      seen.add(key);
      holdings.push(h);
    } catch (e) {
      issues.push({ row: i + 2, message: e instanceof Error ? e.message : 'Invalid holding.' });
    }
  });
  return { holdings, issues };
}
export function summarizePortfolio(holdings: HoldingInput[]) {
  const paise = (n: string) => (n ? Number(n.replace('.', '')) : 0);
  let knownValue = 0,
    pairedCost = 0,
    pairedValue = 0,
    valued = 0,
    comparable = 0;
  const byKind: Partial<Record<HoldingKind, number>> = {};
  let oldestValuation: string | null = null;
  let newestValuation: string | null = null;
  for (const h of holdings) {
    if (h.valueRupees) {
      const v = paise(h.valueRupees);
      knownValue += v;
      valued++;
      if (!oldestValuation || h.asOf < oldestValuation) oldestValuation = h.asOf;
      if (!newestValuation || h.asOf > newestValuation) newestValuation = h.asOf;
      byKind[h.kind] = (byKind[h.kind] ?? 0) + v;
      if (h.costRupees) {
        pairedCost += paise(h.costRupees);
        pairedValue += v;
        comparable++;
      }
    }
  }
  return {
    knownValue,
    valued,
    comparable,
    pairedCost,
    pairedValue,
    gain: pairedValue - pairedCost,
    byKind,
    oldestValuation,
    newestValuation,
  };
}

/** Import is additive/update-only; never replace a known valuation with an older or missing one. */
export function portfolioImportPlan(existing: HoldingInput[], incoming: HoldingInput[]) {
  const current = new Map(existing.map((holding) => [identity(holding), holding]));
  return incoming.map((holding) => {
    const previous = current.get(identity(holding));
    let blockedReason: string | undefined;
    if (previous?.valueRupees && (!holding.valueRupees || holding.asOf < previous.asOf)) {
      blockedReason =
        'Existing valuation is newer or the import has no value. Keep the existing snapshot.';
    }
    return { holding, previous, blockedReason };
  });
}

export function mergePortfolioImport(existing: HoldingInput[], selected: HoldingInput[]) {
  const result = new Map(existing.map((holding) => [identity(holding), holding]));
  for (const item of portfolioImportPlan(existing, selected)) {
    if (item.blockedReason) throw new Error(item.blockedReason);
    result.set(identity(item.holding), item.holding);
  }
  if (result.size > 200) throw new Error('Keep at most 200 holdings in your portfolio.');
  return [...result.values()];
}
