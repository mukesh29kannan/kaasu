'use client';
import { useEffect, useState } from 'react';
import { Plus, Download, FileUp, Trash2, Edit3, RefreshCw } from 'lucide-react';
import { PageIntro } from '@/components/ui/page-intro';
import { Button } from '@/components/ui/button';
import { Input, Select, FieldLabel, Textarea } from '@/components/ui/input';
import { MoneyDisplay } from '@/components/ui/money-display';
import { apiFetch } from '@/lib/api/client';
import {
  HOLDING_KINDS,
  HOLDING_LABELS,
  HOLDINGS_TEMPLATE,
  emptyHolding,
  identity,
  parseHoldings,
  portfolioImportPlan,
  mergePortfolioImport,
  summarizePortfolio,
  validateHolding,
  type HoldingInput,
  type PortfolioDTO,
} from '@/lib/imports/portfolio';
import type { ImportIssue } from '@/lib/imports/table';
import { useConfirm } from '@/components/providers/confirm-provider';
import { toISODateIST } from '@/lib/utils/date';
export default function WealthPage() {
  const [portfolio, setPortfolio] = useState<PortfolioDTO | null>(null);
  const [draft, setDraft] = useState<HoldingInput>(emptyHolding);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<HoldingInput[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [issues, setIssues] = useState<ImportIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const confirm = useConfirm();
  async function load() {
    setBusy(true);
    setError('');
    try {
      setPortfolio(await apiFetch<PortfolioDTO>('/api/wealth'));
      // Revisions and row indexes may change on reload. Never apply an old draft to a new row.
      setForm(false);
      setPreview([]);
      setSelected([]);
      setStatus('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load holdings.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const summary = portfolio ? summarizePortfolio(portfolio.holdings) : null;
  const importPlan = portfolioImportPlan(portfolio?.holdings ?? [], preview);
  function field(key: keyof HoldingInput, value: string) {
    setDraft((d) => ({ ...d, [key]: value }));
  }
  async function save(holdings: HoldingInput[], mode: 'replace' | 'import' = 'replace') {
    if (!portfolio || busy) return false;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const next = await apiFetch<PortfolioDTO>('/api/wealth', {
        method: 'PUT',
        body: JSON.stringify({ revision: portfolio.revision, holdings, mode }),
      });
      setPortfolio(next);
      setStatus('Portfolio saved.');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  function begin(index?: number) {
    setError('');
    setEditing(index ?? null);
    setDraft(index === undefined ? emptyHolding() : { ...portfolio!.holdings[index]! });
    setForm(true);
    setImportOpen(false);
  }
  function readPreview() {
    setStatus('');
    setError('');
    setPreview([]);
    setSelected([]);
    setIssues([]);
    try {
      const result = parseHoldings(csv);
      setIssues(result.issues);
      setPreview(result.holdings);
      setSelected(
        portfolioImportPlan(portfolio?.holdings ?? [], result.holdings)
          .filter((item) => !item.blockedReason)
          .map((item) => identity(item.holding)),
      );
      if (!result.holdings.length) throw new Error('No valid holdings found.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to read CSV.');
    }
  }
  function download() {
    const a = document.createElement('a');
    const url = URL.createObjectURL(new Blob([HOLDINGS_TEMPLATE], { type: 'text/csv' }));
    a.href = url;
    a.download = 'kaasu-holdings-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <PageIntro>
        <div>
          <h1 className="page-heading">Wealth</h1>
          <p className="text-sm text-foreground-secondary mt-2">
            Your investments in one place. Values are snapshots you enter or import, not live market
            quotes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => void load()} disabled={busy}>
            <RefreshCw size={14} /> Reload
          </Button>
          <Button
            variant="outline"
            disabled={!portfolio || busy}
            onClick={() => {
              setImportOpen((x) => !x);
              setForm(false);
              setError('');
            }}
          >
            <FileUp size={16} /> Import
          </Button>
          <Button disabled={!portfolio || busy} onClick={() => begin()}>
            <Plus size={16} /> Holding
          </Button>
        </div>
      </PageIntro>
      {error && (
        <p role="alert" className="border border-border p-4 text-danger text-sm">
          {error}{' '}
          <button className="underline" onClick={() => void load()} disabled={busy}>
            Reload portfolio
          </button>
        </p>
      )}
      {status && (
        <p role="status" className="text-sm text-foreground-secondary">
          {status}
        </p>
      )}
      {summary && portfolio && (
        <section className="border border-border bg-surface p-4 sm:p-6 space-y-5">
          <div>
            <p className="text-sm text-foreground-secondary">Known portfolio value</p>
            <p className="mt-2 text-3xl sm:text-4xl">
              {summary.valued ? (
                <MoneyDisplay paise={summary.knownValue} />
              ) : (
                <span className="text-foreground-secondary">—</span>
              )}
            </p>
            <p className="text-xs text-foreground-secondary mt-1">
              {summary.valued} of {portfolio.holdings.length} holdings have recorded values. Cash
              accounts and this portfolio are separate.
            </p>
            {summary.oldestValuation && (
              <p className="text-xs text-foreground-secondary mt-1">
                Valuations as of {summary.oldestValuation}
                {summary.newestValuation !== summary.oldestValuation
                  ? ` – ${summary.newestValuation}`
                  : ''}
                . Mixed dates may not reflect a single day&apos;s portfolio value.
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-divider pt-4">
            <div>
              <p className="text-xs text-foreground-secondary">
                Recorded cost (comparable holdings)
              </p>
              <p className="text-xl mt-1">
                {summary.comparable ? <MoneyDisplay paise={summary.pairedCost} /> : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-foreground-secondary">
                Unrealized change ({summary.comparable} holdings)
              </p>
              <p className="text-xl mt-1">
                {summary.comparable ? (
                  <MoneyDisplay paise={summary.gain} showSign tone="auto" />
                ) : (
                  '—'
                )}
              </p>
            </div>
          </div>
          {summary.knownValue > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold">Recorded allocation</h2>
              {HOLDING_KINDS.filter((k) => (summary.byKind[k] ?? 0) > 0).map((k) => (
                <div key={k} className="space-y-1">
                  <div className="flex gap-2 justify-between text-xs">
                    <span>{HOLDING_LABELS[k]}</span>
                    <MoneyDisplay paise={summary.byKind[k] ?? 0} />
                  </div>
                  <div className="h-1.5 bg-surface-elevated">
                    <div
                      className="h-full bg-foreground"
                      style={{ width: ((summary.byKind[k] ?? 0) / summary.knownValue) * 100 + '%' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      {form && portfolio && (
        <form
          className="border border-border bg-surface p-4 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const h = validateHolding(draft);
              const holdings = [...portfolio.holdings];
              if (editing === null) holdings.push(h);
              else holdings[editing] = h;
              if (await save(holdings)) setForm(false);
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Invalid holding.');
            }
          }}
        >
          <h2 className="font-editorial font-bold text-lg">
            {editing === null ? 'Add holding' : 'Edit holding'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                ['name', 'Name'],
                ['source', 'Source / folio nickname'],
                ['identifier', 'ISIN or symbol (optional)'],
                ['units', 'Units (optional)'],
                ['costRupees', 'Total cost INR (optional)'],
                ['valueRupees', 'Total value INR (optional)'],
                ['asOf', 'Valuation date'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <FieldLabel htmlFor={'holding-' + key}>{label}</FieldLabel>
                <Input
                  id={'holding-' + key}
                  required={
                    key === 'name' || key === 'source' || (key === 'asOf' && !!draft.valueRupees)
                  }
                  type={key === 'asOf' ? 'date' : 'text'}
                  inputMode={
                    ['units', 'costRupees', 'valueRupees'].includes(key) ? 'decimal' : undefined
                  }
                  max={key === 'asOf' ? toISODateIST(new Date()) : undefined}
                  value={draft[key]}
                  disabled={busy}
                  onChange={(e) => field(key, e.target.value)}
                />
              </div>
            ))}
            <div>
              <FieldLabel htmlFor="holding-kind">Asset type</FieldLabel>
              <Select
                id="holding-kind"
                value={draft.kind}
                disabled={busy}
                onChange={(e) => field('kind', e.target.value)}
              >
                {HOLDING_KINDS.map((k) => (
                  <option value={k} key={k}>
                    {HOLDING_LABELS[k]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <p className="text-xs text-foreground-secondary">
            Enter the total cost and current value for this holding, not a single share or unit
            price. Do not include full account numbers.
          </p>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              Save holding
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setForm(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {importOpen && portfolio && (
        <section className="border border-border bg-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-editorial font-bold text-lg">Import holdings</h2>
            <Button variant="outline" onClick={download}>
              <Download size={14} /> Template
            </Button>
          </div>
          <p className="text-sm text-foreground-secondary">
            Copy holdings from a broker or CAS statement into the template, or paste a CSV/TSV. Only
            your selected holdings are saved. PDF documents are not parsed directly.
          </p>
          <div>
            <FieldLabel htmlFor="wealth-file">CSV or TSV</FieldLabel>
            <Input
              id="wealth-file"
              type="file"
              accept=".csv,.tsv,.txt"
              disabled={busy}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setBusy(true);
                  setError('');
                  setPreview([]);
                  setSelected([]);
                  setIssues([]);
                  try {
                    if (f.size > 350000) throw new Error('Use a file under 350 KB.');
                    setCsv(await f.text());
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Cannot read file.');
                  } finally {
                    e.target.value = '';
                    setBusy(false);
                  }
                }
              }}
            />
          </div>
          <div>
            <FieldLabel htmlFor="wealth-csv">Paste spreadsheet rows</FieldLabel>
            <Textarea
              id="wealth-csv"
              rows={5}
              value={csv}
              disabled={busy}
              onChange={(e) => {
                setCsv(e.target.value);
                setPreview([]);
                setSelected([]);
                setIssues([]);
              }}
              placeholder="name,kind,source,identifier,units,cost,value,as_of"
            />
          </div>
          <Button variant="outline" disabled={!csv.trim() || busy} onClick={readPreview}>
            Review holdings
          </Button>
          {issues.length > 0 && (
            <div role="status" className="space-y-1 text-sm">
              <p>{issues.length} excluded rows</p>
              {issues.map((i) => (
                <p key={i.row}>
                  Row {i.row}: {i.message}
                </p>
              ))}
            </div>
          )}
          {preview.length > 0 && (
            <div className="space-y-3 border-t border-divider pt-4">
              <h3 className="font-semibold">{selected.length} holdings ready</h3>
              <p className="text-sm text-foreground-secondary">
                Select the holdings to update. Older or missing valuations never replace known newer
                snapshots. Other holdings are retained.
              </p>
              {importPlan.map(({ holding: h, previous, blockedReason }) => (
                <label
                  key={identity(h)}
                  className="flex items-start gap-3 border-b border-divider pb-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="mt-1 size-4 shrink-0 accent-foreground"
                    disabled={busy || !!blockedReason}
                    checked={selected.includes(identity(h))}
                    onChange={(e) =>
                      setSelected((prev) =>
                        e.target.checked
                          ? [...prev, identity(h)]
                          : prev.filter((id) => id !== identity(h)),
                      )
                    }
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {h.name} · {h.source}
                    <br />
                    <span className="text-xs text-foreground-secondary">
                      {previous ? 'Update existing' : 'New holding'} {h.asOf}
                    </span>
                    {blockedReason && (
                      <span className="block text-xs text-warning">{blockedReason}</span>
                    )}
                  </span>
                  <span className="font-mono shrink-0">
                    {h.valueRupees ? '₹' + h.valueRupees : 'Unvalued'}
                  </span>
                </label>
              ))}
              <Button
                disabled={busy || !selected.length}
                onClick={async () => {
                  try {
                    const holdings = preview.filter((h) => selected.includes(identity(h)));
                    mergePortfolioImport(portfolio.holdings, holdings);
                    if (await save(holdings, 'import')) {
                      setImportOpen(false);
                      setPreview([]);
                      setSelected([]);
                      setCsv('');
                    }
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Unable to merge holdings.');
                  }
                }}
              >
                Confirm import
              </Button>
            </div>
          )}
        </section>
      )}
      <section className="space-y-3">
        <h2 className="font-editorial text-lg font-bold">Holdings</h2>
        {portfolio?.holdings.length === 0 && (
          <div className="border border-border p-5 text-sm text-foreground-secondary">
            Add an investment or import your holdings to get started. No connection or subscription
            required.
          </div>
        )}
        {portfolio?.holdings.map((h, i) => (
          <div key={identity(h)} className="border border-border bg-surface p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold break-words">{h.name}</p>
                <p className="text-xs text-foreground-secondary break-words">
                  {HOLDING_LABELS[h.kind]} · {h.source} {h.identifier ? '· ' + h.identifier : ''}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p>
                  {h.valueRupees ? (
                    <MoneyDisplay paise={Number(h.valueRupees.replace('.', ''))} />
                  ) : (
                    'Unvalued'
                  )}
                </p>
                <p className="text-xs text-foreground-secondary">{h.asOf || 'No valuation date'}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 items-center justify-between">
              <span className="text-xs text-foreground-secondary">
                {h.units ? h.units + ' units · ' : ''}
                {h.costRupees ? 'Cost ₹' + h.costRupees : 'Cost unknown'}
              </span>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => begin(i)}>
                  <Edit3 size={14} /> Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await confirm({
                        title: 'Remove holding?',
                        message:
                          'This removes only the recorded portfolio snapshot, not any financial transaction.',
                        confirmLabel: 'Remove',
                      })
                    )
                      await save(portfolio.holdings.filter((_, idx) => idx !== i));
                  }}
                >
                  <Trash2 size={14} /> Remove
                </Button>
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
