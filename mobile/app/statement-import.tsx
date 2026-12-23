import * as React from 'react';
import { ScrollView, Text, View, Pressable, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredCard, EditorialHeading } from '@/components/CredUI';
import { apiFetch, createIdempotencyKey } from '@/lib/api';
import {
  parseStatement,
  summarizeStatementSelection,
  type StatementRow,
  type StatementFlag,
} from '@/lib/imports/table';
import { formatPaise } from '@/lib/paise';
import type { AccountDTO, CategoryDTO } from '@/types/finance';
export default function StatementImportScreen() {
  const { colors, triggerRefresh } = useApp(),
    router = useRouter();
  const [accounts, setAccounts] = React.useState<AccountDTO[]>([]),
    [account, setAccount] = React.useState(''),
    [csv, setCsv] = React.useState(''),
    [rows, setRows] = React.useState<StatementRow[]>([]),
    [flags, setFlags] = React.useState<StatementFlag[]>([]),
    [categories, setCategories] = React.useState<CategoryDTO[]>([]),
    [categoryByRow, setCategoryByRow] = React.useState<Record<number, string>>({}),
    [categoryOpen, setCategoryOpen] = React.useState<number | null>(null),
    [chosen, setChosen] = React.useState<number[]>([]),
    [issues, setIssues] = React.useState<string[]>([]),
    [confirmed, setConfirmed] = React.useState(false),
    [busy, setBusy] = React.useState(false),
    [error, setError] = React.useState(''),
    [result, setResult] = React.useState('');
  const key = React.useRef('');
  React.useEffect(() => {
    let alive = true;
    Promise.all([
      apiFetch<AccountDTO[]>('/api/accounts'),
      apiFetch<CategoryDTO[]>('/api/categories'),
    ])
      .then(([a, c]) => {
        if (alive) {
          setAccounts(a.filter((x) => !x.isArchived && x.type !== 'investment'));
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
    setChosen([]);
    setConfirmed(false);
    setCategoryByRow({});
    setCategoryOpen(null);
    setIssues([]);
    setError('');
    setResult('');
    key.current = '';
  };
  async function preview() {
    setBusy(true);
    clear();
    try {
      const p = parseStatement(csv);
      setIssues(p.issues.map((i) => 'Row ' + i.row + ': ' + i.message));
      if (!p.rows.length) throw new Error('No valid rows found.');
      const f = await apiFetch<StatementFlag[]>('/api/statement-import?mode=preview', {
        method: 'POST',
        body: JSON.stringify({ accountId: account, rows: p.rows }),
      });
      const refreshed = await apiFetch<AccountDTO[]>('/api/accounts');
      setAccounts(refreshed.filter((a) => !a.isArchived && a.type !== 'investment'));
      setRows(p.rows);
      setFlags(f);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to review.');
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setBusy(true);
    setError('');
    try {
      key.current ||= createIdempotencyKey();
      const r = await apiFetch<{ imported: number; skipped: number }>('/api/statement-import', {
        method: 'POST',
        idempotencyKey: key.current,
        body: JSON.stringify({
          accountId: account,
          rows: rows
            .filter((r) => chosen.includes(r.row))
            .map((r) => ({
              ...r,
              categoryId: categoryByRow[r.row] || undefined,
              allowPossibleDuplicate: flags.some((f) => f.row === r.row && f.possibleDuplicate),
            })),
        }),
      });
      clear();
      setCsv('');
      setResult(r.imported + ' recorded; ' + r.skipped + ' skipped.');
      triggerRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to import. Retry the same selection.');
    } finally {
      setBusy(false);
    }
  }
  const action = (label: string, fn: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={fn}
      style={{
        padding: 12,
        minHeight: 44,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        opacity: busy || disabled ? 0.5 : 1,
      }}
    >
      <Text style={{ color: colors.ink, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
  const destination = accounts.find((a) => a.id === account);
  const selection = summarizeStatementSelection(rows, chosen);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={10}
          onPress={() => router.back()}
        >
          <ChevronLeft color={colors.ink} />
        </Pressable>
        <EditorialHeading size={24}>Import statement</EditorialHeading>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12 }}
      >
        <Text style={{ color: colors.inkSecondary }}>
          Paste bank or credit card CSV/TSV rows. No bank login or inbox access required. Review at
          most 200 INR rows at a time.
        </Text>
        {error ? (
          <Text accessibilityRole="alert" style={{ color: colors.warning }}>
            {error}
          </Text>
        ) : null}
        {result ? <Text style={{ color: colors.ink }}>{result}</Text> : null}
        <CredCard style={{ padding: 14, gap: 12 }}>
          <Text style={{ color: colors.ink }}>Destination account</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {accounts.map((a) => (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: account === a.id }}
                disabled={busy}
                key={a.id}
                onPress={() => {
                  clear();
                  setAccount(a.id);
                }}
                style={{
                  padding: 10,
                  borderWidth: 1,
                  borderColor: account === a.id ? colors.ink : colors.border,
                }}
              >
                <Text style={{ color: colors.ink }}>{a.name}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ color: colors.inkSecondary }}>
            Header: date,description,type,amount or date,description,debit,credit. Use expense or
            income for type. Skip payments, transfers, repayments and refunds.
          </Text>
          <TextInput
            multiline
            accessibilityLabel="Statement CSV"
            editable={!busy}
            value={csv}
            onChangeText={(v) => {
              clear();
              setCsv(v);
            }}
            style={{
              padding: 12,
              minHeight: 120,
              textAlignVertical: 'top',
              borderWidth: 1,
              borderColor: colors.border,
              color: colors.ink,
            }}
          />
          {action('Review statement', () => void preview(), !csv.trim() || !account)}
        </CredCard>
        {issues.map((i, n) => (
          <Text key={n} style={{ color: colors.warning }}>
            {i}
          </Text>
        ))}
        {rows.length > 0 ? (
          <CredCard style={{ padding: 14, gap: 10 }}>
            <EditorialHeading size={20}>Select genuine transactions</EditorialHeading>
            <Text style={{ color: colors.inkSecondary }}>
              Debit and credit are not always spending or income. Do not import transfers or already
              reconciled entries.
            </Text>
            {action('Select unflagged', () => {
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
              key.current = '';
            })}
            {action('Clear selection', () => {
              setChosen([]);
              setConfirmed(false);
              key.current = '';
            })}
            {rows.map((r) => {
              const f = flags.find((x) => x.row === r.row),
                checked = chosen.includes(r.row);
              return (
                <View key={r.row} style={{ gap: 6 }}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{
                      checked,
                      disabled: !!f?.alreadyImported || !!f?.blockedReason || busy,
                    }}
                    disabled={busy || f?.alreadyImported || !!f?.blockedReason}
                    onPress={() => {
                      setChosen((x) => (checked ? x.filter((n) => n !== r.row) : [...x, r.row]));
                      setConfirmed(false);
                      key.current = '';
                    }}
                    style={{
                      padding: 10,
                      borderWidth: 1,
                      borderColor: checked ? colors.ink : colors.border,
                    }}
                  >
                    <Text style={{ color: colors.ink }}>
                      {checked ? '✓ ' : ''}
                      {r.description} · ₹{r.amountRupees}
                    </Text>
                    <Text style={{ color: colors.inkSecondary }}>
                      {r.date} · {r.type}
                      {f?.alreadyImported
                        ? ' · Already imported'
                        : f?.possibleDuplicate
                          ? ' · Possible duplicate — review'
                          : ''}
                    </Text>
                    {!f?.alreadyImported && (f?.blockedReason || f?.reviewReason) ? (
                      <Text style={{ color: colors.warning }}>
                        {f.blockedReason || f.reviewReason}
                      </Text>
                    ) : null}
                  </Pressable>
                  {checked && (
                    <>
                      {action(
                        'Category: ' +
                          (categories.find((c) => c.id === categoryByRow[r.row])?.name ??
                            'Uncategorized'),
                        () => setCategoryOpen(categoryOpen === r.row ? null : r.row),
                      )}
                      {categoryOpen === r.row && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {[
                            { id: '', name: 'Uncategorized' },
                            ...categories.filter((c) => c.kind === r.type),
                          ].map((c) => (
                            <Pressable
                              key={c.id}
                              accessibilityRole="radio"
                              accessibilityState={{
                                checked: (categoryByRow[r.row] || '') === c.id,
                              }}
                              disabled={busy}
                              onPress={() => {
                                setCategoryByRow((prev) => ({ ...prev, [r.row]: c.id }));
                                setCategoryOpen(null);
                                setConfirmed(false);
                                key.current = '';
                              }}
                              style={{
                                padding: 10,
                                minHeight: 44,
                                borderWidth: 1,
                                borderColor:
                                  (categoryByRow[r.row] || '') === c.id
                                    ? colors.ink
                                    : colors.border,
                              }}
                            >
                              <Text style={{ color: colors.ink }}>{c.name}</Text>
                            </Pressable>
                          ))}
                        </View>
                      )}
                    </>
                  )}
                </View>
              );
            })}
            {chosen.length > 0 && destination && (
              <View
                style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}
              >
                <EditorialHeading size={18}>Estimated ledger impact</EditorialHeading>
                <Text style={{ color: colors.ink }}>
                  Credits: {formatPaise(selection.incomePaise)}
                </Text>
                <Text style={{ color: colors.ink }}>
                  Debits: {formatPaise(selection.expensePaise)}
                </Text>
                <Text style={{ color: colors.ink }}>
                  Loaded balance: {formatPaise(destination.currentBalancePaise)}
                </Text>
                <Text style={{ color: colors.ink, fontWeight: '600' }}>
                  After selection:{' '}
                  {formatPaise(destination.currentBalancePaise + selection.deltaPaise)}
                </Text>
                <Text style={{ color: colors.inkSecondary }}>
                  An estimate from recorded balances, not live bank data. Negative card balances
                  represent amounts owed.
                </Text>
              </View>
            )}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: confirmed }}
              disabled={busy}
              onPress={() => setConfirmed((x) => !x)}
              style={{
                padding: 12,
                borderWidth: 1,
                borderColor: confirmed ? colors.ink : colors.border,
              }}
            >
              <Text style={{ color: colors.ink }}>
                {confirmed ? '✓ ' : ''}I reviewed these entries and opening balance. Selected
                entries should change the ledger and are not transfers or repayments.
              </Text>
            </Pressable>
            {action(
              'Record ' + chosen.length + ' transactions',
              () => void submit(),
              !confirmed || !chosen.length,
            )}
          </CredCard>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
