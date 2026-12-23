'use client';
import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { FileUp, Download, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea, FieldLabel } from '@/components/ui/input';
import { PageIntro } from '@/components/ui/page-intro';
import { MoneyDisplay } from '@/components/ui/money-display';
import { apiFetch, createIdempotencyKey } from '@/lib/api/client';
import { useQuickActions } from '@/components/layout/quick-action-context';
import {
  parseStatement,
  STATEMENT_TEMPLATE,
  summarizeStatementSelection,
  type StatementFlag,
  type StatementRow,
  type ImportIssue,
} from '@/lib/imports/table';
import type { AccountDTO, CategoryDTO } from '@/types/finance';
export default function StatementImportPage() {
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [account, setAccount] = useState('');
  const [text, setText] = useState('');
  const [rows, setRows] = useState<StatementRow[]>([]);
  const [issues, setIssues] = useState<ImportIssue[]>([]);
  const [flags, setFlags] = useState<StatementFlag[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [categoryByRow, setCategoryByRow] = useState<Record<number, string>>({});
  const [chosen, setChosen] = useState<number[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const retry = useRef('');
  const { triggerRefresh } = useQuickActions();
  useEffect(() => {
    let alive = true;
    Promise.all([
      apiFetch<AccountDTO[]>('/api/accounts'),
      apiFetch<CategoryDTO[]>('/api/categories'),
    ])
      .then(([a, c]) => {
        if (alive) {
          const list = a.filter((x) => !x.isArchived && x.type !== 'investment');
          setAccounts(list);
          setCategories(c.filter((x) => !x.isArchived));
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, []);
  const clear = () => {
    setRows([]);
    setFlags([]);
    setIssues([]);
    setChosen([]);
    setConfirmed(false);
    setCategoryByRow({});
    retry.current = '';
    setResult('');
    setError('');
  };
  async function preview() {
    setBusy(true);
    clear();
    try {
      const parsed = parseStatement(text);
      setIssues(parsed.issues);
      if (!parsed.rows.length) throw new Error('No valid rows found.');
      const next = await apiFetch<StatementFlag[]>('/api/statement-import?mode=preview', {
        method: 'POST',
        body: JSON.stringify({ accountId: account, rows: parsed.rows }),
      });
      const refreshed = await apiFetch<AccountDTO[]>('/api/accounts');
      setAccounts(refreshed.filter((a) => !a.isArchived && a.type !== 'investment'));
      setRows(parsed.rows);
      setFlags(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to preview.');
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setBusy(true);
    setError('');
    try {
      const payload = rows
        .filter((r) => chosen.includes(r.row))
        .map((r) => ({
          ...r,
          categoryId: categoryByRow[r.row] || undefined,
          allowPossibleDuplicate: flags.some((f) => f.row === r.row && f.possibleDuplicate),
        }));
      retry.current ||= createIdempotencyKey();
      const saved = await apiFetch<{ imported: number; skipped: number }>('/api/statement-import', {
        method: 'POST',
        idempotencyKey: retry.current,
        body: JSON.stringify({ accountId: account, rows: payload }),
      });
      clear();
      setText('');
      setResult(
        saved.imported +
          ' transactions recorded. ' +
          saved.skipped +
          ' previously imported rows skipped.',
      );
      triggerRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed. Retry the same selection.');
    } finally {
      setBusy(false);
    }
  }
  function download() {
    const a = document.createElement('a');
    const url = URL.createObjectURL(new Blob([STATEMENT_TEMPLATE], { type: 'text/csv' }));
    a.href = url;
    a.download = 'kaasu-statement-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  const destination = accounts.find((a) => a.id === account);
  const selection = summarizeStatementSelection(rows, chosen);
  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageIntro>
        <div>
          <h1 className="page-heading">Import statement</h1>
          <p className="text-sm text-foreground-secondary mt-2">
            Bring in bank or card activity without connecting your bank or giving Kaasu your
            password.
          </p>
        </div>
        <Button variant="outline" onClick={download}>
          <Download size={15} /> Template
        </Button>
      </PageIntro>
      {result && (
        <div role="status" className="border border-border bg-surface p-4 space-y-2">
          <p className="flex gap-2 items-center">
            <CheckCircle2 size={18} />
            {result}
          </p>
          <Link className="underline text-sm" href="/activity">
            View transactions
          </Link>
        </div>
      )}
      <section className="border border-border bg-surface p-4 space-y-4">
        <div>
          <FieldLabel htmlFor="import-account">Destination account</FieldLabel>
          <Select
            id="import-account"
            value={account}
            disabled={busy}
            onChange={(e) => {
              clear();
              setAccount(e.target.value);
            }}
          >
            <option value="">Choose account</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.type.replace('_', ' ')})
              </option>
            ))}
          </Select>
          {accounts.length === 0 && !error && (
            <p className="text-xs text-foreground-secondary mt-2">
              No active account available?{' '}
              <Link href="/settings" className="underline">
                Add an account
              </Link>{' '}
              first.
            </p>
          )}
        </div>
        <div>
          <FieldLabel htmlFor="import-file">CSV or TSV file</FieldLabel>
          <Input
            id="import-file"
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setBusy(true);
              clear();
              try {
                if (file.size > 350000) throw new Error('Use a file under 350 KB.');
                setText(await file.text());
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Unable to open file.');
              } finally {
                e.target.value = '';
                setBusy(false);
              }
            }}
          />
        </div>
        <div>
          <FieldLabel htmlFor="statement-text">Or paste rows from a spreadsheet</FieldLabel>
          <Textarea
            id="statement-text"
            rows={5}
            placeholder="date,description,type,amount"
            value={text}
            disabled={busy}
            onChange={(e) => {
              clear();
              setText(e.target.value);
            }}
          />
        </div>
        <p className="text-xs text-foreground-secondary">
          Use up to 200 INR rows at a time. Only ordinary income and expenses are supported. Skip
          own-account transfers, card payments, loan payments, refunds and opening balances; record
          those using the appropriate Kaasu action. Original files stay on your device.
        </p>
        <Button disabled={busy || !account || !text.trim()} onClick={preview}>
          <FileUp size={16} />
          {busy ? 'Working…' : 'Review statement'}
        </Button>
      </section>
      {error && (
        <p role="alert" className="border border-border p-3 text-sm text-danger">
          {error}
        </p>
      )}
      {issues.length > 0 && (
        <section className="border border-border p-4 text-sm space-y-2">
          <h2 className="font-semibold">{issues.length} rows excluded</h2>
          {issues.map((i) => (
            <p key={i.row}>
              Row {i.row}: {i.message}
            </p>
          ))}
        </section>
      )}
      {rows.length > 0 && (
        <section className="border border-border bg-surface p-4 space-y-4">
          <h2 className="font-editorial font-bold text-lg">Review before recording</h2>
          <p className="text-sm text-foreground-secondary">
            Debit and credit are suggestions, not automatic spending classifications. Select only
            genuine income or expenses that have not been recorded. Possible duplicates need
            individual review.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => {
                setChosen(
                  flags
                    .filter(
                      (f) =>
                        !f.alreadyImported &&
                        !f.possibleDuplicate &&
                        !f.reviewReason &&
                        !f.blockedReason,
                    )
                    .map((f) => f.row),
                );
                setConfirmed(false);
                retry.current = '';
              }}
            >
              Select unflagged
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setChosen([]);
                setConfirmed(false);
                retry.current = '';
              }}
            >
              Clear selection
            </Button>
          </div>
          <div className="divide-y divide-divider">
            {rows.map((r) => {
              const f = flags.find((x) => x.row === r.row);
              return (
                <div key={r.row} className="py-3 space-y-2">
                  <label className="flex gap-3 items-start cursor-pointer">
                    <input
                      className="mt-1 min-w-4 w-4 h-4 accent-foreground"
                      type="checkbox"
                      checked={chosen.includes(r.row)}
                      disabled={busy || f?.alreadyImported || !!f?.blockedReason}
                      onChange={(e) => {
                        setChosen((a) =>
                          e.target.checked ? [...a, r.row] : a.filter((x) => x !== r.row),
                        );
                        setConfirmed(false);
                        retry.current = '';
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium break-words">{r.description}</p>
                      <p className="text-xs text-foreground-secondary">
                        {r.date} · {r.type}
                      </p>
                      {f?.alreadyImported ? (
                        <p className="text-xs text-foreground-secondary">
                          Already imported — skipped
                        </p>
                      ) : f?.blockedReason ? (
                        <p className="text-xs text-warning">{f.blockedReason}</p>
                      ) : f?.possibleDuplicate ? (
                        <p className="text-xs text-warning">
                          Possible duplicate — select only if genuinely separate
                        </p>
                      ) : null}
                      {!f?.alreadyImported && !f?.blockedReason && f?.reviewReason && (
                        <p className="text-xs text-warning">{f.reviewReason}</p>
                      )}
                    </div>
                    <span className="font-mono text-sm shrink-0">₹{r.amountRupees}</span>
                  </label>
                  {chosen.includes(r.row) && (
                    <div className="ml-7 max-w-xs">
                      <FieldLabel htmlFor={`row-category-${r.row}`}>
                        Category for row {r.row}
                      </FieldLabel>
                      <Select
                        id={`row-category-${r.row}`}
                        value={categoryByRow[r.row] || ''}
                        disabled={busy}
                        onChange={(e) => {
                          setCategoryByRow((prev) => ({ ...prev, [r.row]: e.target.value }));
                          setConfirmed(false);
                          retry.current = '';
                        }}
                      >
                        <option value="">Uncategorized</option>
                        {categories
                          .filter((c) => c.kind === r.type)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </Select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {chosen.length > 0 && destination && (
            <div className="border-t border-divider pt-4 space-y-3">
              <h3 className="font-semibold text-sm">Estimated ledger impact</h3>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-foreground-secondary">Selected credits</dt>
                  <dd>
                    <MoneyDisplay paise={selection.incomePaise} tone="income" />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-foreground-secondary">Selected debits</dt>
                  <dd>
                    <MoneyDisplay paise={selection.expensePaise} tone="expense" />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-foreground-secondary">Loaded account balance</dt>
                  <dd>
                    <MoneyDisplay paise={destination.currentBalancePaise} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-foreground-secondary">After selected rows</dt>
                  <dd>
                    <MoneyDisplay paise={destination.currentBalancePaise + selection.deltaPaise} />
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-foreground-secondary">
                Estimate based on the loaded ledger, not a bank balance. Negative card balances
                represent amounts owed.
              </p>
            </div>
          )}
          <label className="flex gap-3 text-sm items-start">
            <input
              type="checkbox"
              className="w-4 h-4 mt-1 accent-foreground"
              checked={confirmed}
              disabled={busy}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{' '}
            I reviewed the selected entries, account and opening balance. These entries should
            change the ledger balance, and are not transfers or payments between my accounts.
          </label>
          <Button disabled={busy || !confirmed || !chosen.length} onClick={submit}>
            Record {chosen.length} transactions
          </Button>
        </section>
      )}
    </div>
  );
}
