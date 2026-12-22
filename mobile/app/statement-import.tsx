import * as React from 'react';
import { ScrollView, Text, View, Pressable, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredCard, EditorialHeading } from '@/components/CredUI';
import { apiFetch, createIdempotencyKey } from '@/lib/api';
import { parseStatement, type StatementRow } from '@/lib/imports/table';
import type { AccountDTO } from '@/types/finance';
type Flag = { row: number; alreadyImported: boolean; possibleDuplicate: boolean };
export default function StatementImportScreen() {
  const { colors, triggerRefresh } = useApp(),
    router = useRouter();
  const [accounts, setAccounts] = React.useState<AccountDTO[]>([]),
    [account, setAccount] = React.useState(''),
    [csv, setCsv] = React.useState(''),
    [rows, setRows] = React.useState<StatementRow[]>([]),
    [flags, setFlags] = React.useState<Flag[]>([]),
    [chosen, setChosen] = React.useState<number[]>([]),
    [issues, setIssues] = React.useState<string[]>([]),
    [confirmed, setConfirmed] = React.useState(false),
    [busy, setBusy] = React.useState(false),
    [error, setError] = React.useState(''),
    [result, setResult] = React.useState('');
  const key = React.useRef('');
  React.useEffect(() => {
    let alive = true;
    apiFetch<AccountDTO[]>('/api/accounts')
      .then((a) => {
        if (alive) setAccounts(a.filter((x) => !x.isArchived && x.type !== 'investment'));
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
    setIssues([]);
    setError('');
    key.current = '';
  };
  async function preview() {
    setBusy(true);
    clear();
    try {
      const p = parseStatement(csv);
      setIssues(p.issues.map((i) => 'Row ' + i.row + ': ' + i.message));
      if (!p.rows.length) throw new Error('No valid rows found.');
      const f = await apiFetch<Flag[]>('/api/statement-import?mode=preview', {
        method: 'POST',
        body: JSON.stringify({ accountId: account, rows: p.rows }),
      });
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
                flags.filter((f) => !f.alreadyImported && !f.possibleDuplicate).map((f) => f.row),
              );
              setConfirmed(false);
              key.current = '';
            })}
            {rows.map((r) => {
              const f = flags.find((x) => x.row === r.row),
                checked = chosen.includes(r.row);
              return (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked, disabled: !!f?.alreadyImported }}
                  key={r.row}
                  disabled={busy || f?.alreadyImported}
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
                </Pressable>
              );
            })}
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
