import * as React from 'react';
import { ScrollView, Text, View, Pressable, TextInput, Alert, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredCard, EditorialHeading } from '@/components/CredUI';
import { DatePickerField } from '@/components/DatePickerField';
import { apiFetch } from '@/lib/api';
import { formatPaise, toISODateIST } from '@/lib/paise';
import {
  HOLDING_KINDS,
  HOLDING_LABELS,
  emptyHolding,
  validateHolding,
  identity,
  parseHoldings,
  portfolioImportPlan,
  mergePortfolioImport,
  summarizePortfolio,
  type HoldingInput,
  type PortfolioDTO,
} from '@/lib/imports/portfolio';
export default function WealthScreen() {
  const { colors } = useApp();
  const router = useRouter();
  const [data, setData] = React.useState<PortfolioDTO | null>(null),
    [busy, setBusy] = React.useState(false),
    [error, setError] = React.useState(''),
    [status, setStatus] = React.useState('');
  const [draft, setDraft] = React.useState<HoldingInput | null>(null),
    [index, setIndex] = React.useState<number | null>(null),
    [csv, setCsv] = React.useState(''),
    [importing, setImporting] = React.useState(false),
    [preview, setPreview] = React.useState<HoldingInput[]>([]),
    [selected, setSelected] = React.useState<string[]>([]);
  const [issues, setIssues] = React.useState<string[]>([]);
  const generation = React.useRef(0);
  const load = React.useCallback(async () => {
    const id = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const next = await apiFetch<PortfolioDTO>('/api/wealth');
      if (id === generation.current) {
        setData(next);
        setDraft(null);
        setPreview([]);
        setSelected([]);
        setStatus('');
      }
    } catch (e) {
      if (id === generation.current)
        setError(e instanceof Error ? e.message : 'Unable to load portfolio.');
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }, []);
  React.useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load]);
  const save = async (holdings: HoldingInput[], mode: 'replace' | 'import' = 'replace') => {
    if (!data || busy) return false;
    setBusy(true);
    setError('');
    try {
      const next = await apiFetch<PortfolioDTO>('/api/wealth', {
        method: 'PUT',
        body: JSON.stringify({ revision: data.revision, holdings, mode }),
      });
      setData(next);
      setStatus('Portfolio saved.');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save. Pull down to reload.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const summary = data ? summarizePortfolio(data.holdings) : null;
  const importPlan = portfolioImportPlan(data?.holdings ?? [], preview);
  const action = (label: string, fn: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      onPress={fn}
      style={{
        padding: 12,
        minHeight: 44,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        opacity: disabled || busy ? 0.5 : 1,
      }}
    >
      <Text style={{ color: colors.ink, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
  const input = (key: keyof HoldingInput, label: string) => (
    <View key={key} style={{ gap: 5 }}>
      <Text style={{ color: colors.inkSecondary, fontSize: 12 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        editable={!busy}
        value={draft?.[key] ?? ''}
        onChangeText={(v) => setDraft((d) => (d ? { ...d, [key]: v } : null))}
        style={{
          borderWidth: 1,
          borderColor: colors.border,
          padding: 12,
          color: colors.ink,
          minHeight: 44,
        }}
      />
    </View>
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
        <EditorialHeading size={24}>Wealth</EditorialHeading>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 14 }}
        refreshControl={
          <RefreshControl
            refreshing={busy}
            onRefresh={() => {
              if (!busy) void load();
            }}
          />
        }
      >
        <Text style={{ color: colors.inkSecondary }}>
          Recorded investment snapshots, not live market quotes. Cash and investments stay separate.
        </Text>
        {error ? (
          <Text accessibilityRole="alert" style={{ color: colors.warning }}>
            {error}
          </Text>
        ) : null}
        {status ? <Text style={{ color: colors.inkSecondary }}>{status}</Text> : null}
        {summary && data ? (
          <CredCard style={{ padding: 16, gap: 8 }}>
            <Text style={{ color: colors.inkSecondary }}>Known portfolio value</Text>
            <EditorialHeading size={28}>
              {summary.valued ? formatPaise(summary.knownValue) : '—'}
            </EditorialHeading>
            <Text style={{ color: colors.inkSecondary }}>
              {summary.valued} of {data.holdings.length} holdings valued
            </Text>
            {summary.oldestValuation && (
              <Text style={{ color: colors.inkSecondary }}>
                Valuations as of {summary.oldestValuation}
                {summary.newestValuation !== summary.oldestValuation
                  ? ` – ${summary.newestValuation}`
                  : ''}
                . Mixed dates may not reflect a single day's portfolio value.
              </Text>
            )}
            <Text style={{ color: colors.ink }}>
              Unrealized change:{' '}
              {summary.comparable ? formatPaise(summary.gain, { showSign: true }) : '—'} (
              {summary.comparable} comparable holdings)
            </Text>
            {HOLDING_KINDS.filter((k) => (summary.byKind[k] ?? 0) > 0).map((k) => (
              <Text key={k} style={{ color: colors.inkSecondary }}>
                {HOLDING_LABELS[k]}: {formatPaise(summary.byKind[k] ?? 0)}
              </Text>
            ))}
          </CredCard>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {action(
            'Add holding',
            () => {
              setDraft(emptyHolding());
              setIndex(null);
              setImporting(false);
            },
            !data,
          )}
          {action(
            'Paste holdings CSV',
            () => {
              setImporting(!importing);
              setDraft(null);
            },
            !data,
          )}
        </View>
        {draft ? (
          <CredCard style={{ padding: 14, gap: 12 }}>
            <EditorialHeading size={20}>
              {index === null ? 'Add holding' : 'Edit holding'}
            </EditorialHeading>
            {input('name', 'Name')}
            {input('source', 'Account or folio nickname')}
            {input('identifier', 'ISIN / symbol (optional)')}
            <Text style={{ color: colors.inkSecondary }}>Asset type</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {HOLDING_KINDS.map((k) => (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: draft.kind === k }}
                  disabled={busy}
                  key={k}
                  onPress={() => setDraft((d) => (d ? { ...d, kind: k } : null))}
                  style={{
                    padding: 10,
                    borderWidth: 1,
                    borderColor: draft.kind === k ? colors.ink : colors.border,
                  }}
                >
                  <Text style={{ color: colors.ink }}>{HOLDING_LABELS[k]}</Text>
                </Pressable>
              ))}
            </View>
            {input('units', 'Units (optional)')}
            {input('costRupees', 'Total cost INR (optional)')}
            {input('valueRupees', 'Total value INR (optional)')}
            <DatePickerField
              label="Valuation date"
              requiredMark={!!draft.valueRupees.trim()}
              value={draft.asOf}
              onChange={(asOf) => setDraft((d) => (d ? { ...d, asOf } : null))}
              maxDate={toISODateIST()}
              disabled={busy}
            />
            <Text style={{ color: colors.inkSecondary }}>
              Do not enter full account numbers. Enter total values, not unit prices.
            </Text>
            {action('Save holding', async () => {
              if (!data) return;
              try {
                const h = validateHolding(draft);
                const next = [...data.holdings];
                if (index === null) next.push(h);
                else next[index] = h;
                if (await save(next)) setDraft(null);
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Invalid holding.');
              }
            })}
            {action('Cancel', () => setDraft(null))}
          </CredCard>
        ) : null}
        {importing ? (
          <CredCard style={{ padding: 14, gap: 12 }}>
            <Text style={{ color: colors.ink }}>
              Paste CSV or spreadsheet rows. Use header:
              name,kind,source,identifier,units,cost,value,as_of. Types: mutual_fund, stock, etf,
              deposit, gold, other.
            </Text>
            <TextInput
              accessibilityLabel="Holdings CSV"
              multiline
              editable={!busy}
              value={csv}
              onChangeText={(v) => {
                setCsv(v);
                setPreview([]);
                setSelected([]);
                setIssues([]);
              }}
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                color: colors.ink,
                minHeight: 120,
                padding: 10,
                textAlignVertical: 'top',
              }}
            />
            {action(
              'Review',
              () => {
                try {
                  const p = parseHoldings(csv);
                  setPreview(p.holdings);
                  setSelected(
                    portfolioImportPlan(data?.holdings ?? [], p.holdings)
                      .filter((item) => !item.blockedReason)
                      .map((item) => identity(item.holding)),
                  );
                  setIssues(p.issues.map((i) => 'Row ' + i.row + ': ' + i.message));
                  setError('');
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Invalid CSV.');
                }
              },
              !csv.trim(),
            )}
            {issues.map((i, n) => (
              <Text key={n} style={{ color: colors.warning }}>
                {i}
              </Text>
            ))}
            {importPlan.map(({ holding: h, previous, blockedReason }) => {
              const checked = selected.includes(identity(h));
              return (
                <Pressable
                  key={identity(h)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked, disabled: !!blockedReason || busy }}
                  disabled={busy || !!blockedReason}
                  onPress={() =>
                    setSelected((prev) =>
                      checked ? prev.filter((id) => id !== identity(h)) : [...prev, identity(h)],
                    )
                  }
                  style={{
                    padding: 10,
                    minHeight: 44,
                    borderWidth: 1,
                    borderColor: checked ? colors.ink : colors.border,
                  }}
                >
                  <Text style={{ color: colors.ink }}>
                    {checked ? '✓ ' : ''}
                    {h.name} · {h.source} · {h.valueRupees || 'Unvalued'} · {h.asOf}
                  </Text>
                  <Text style={{ color: colors.inkSecondary }}>
                    {previous ? 'Update existing' : 'New holding'}
                  </Text>
                  {blockedReason && <Text style={{ color: colors.warning }}>{blockedReason}</Text>}
                </Pressable>
              );
            })}
            {preview.length
              ? action(
                  'Confirm ' + selected.length + ' holdings',
                  async () => {
                    if (!data) return;
                    try {
                      const holdings = preview.filter((h) => selected.includes(identity(h)));
                      mergePortfolioImport(data.holdings, holdings);
                      if (await save(holdings, 'import')) {
                        setImporting(false);
                        setCsv('');
                        setPreview([]);
                        setSelected([]);
                      }
                    } catch (e) {
                      setError(e instanceof Error ? e.message : 'Unable to merge holdings.');
                    }
                  },
                  !selected.length,
                )
              : null}
            <Text style={{ color: colors.inkSecondary }}>
              Selected matching holdings are updated. Older or missing values cannot replace newer
              known valuations. Other holdings are kept.
            </Text>
          </CredCard>
        ) : null}
        {data?.holdings.map((h, i) => (
          <CredCard key={identity(h)} style={{ padding: 14, gap: 6 }}>
            <Text style={{ color: colors.ink, fontWeight: '600' }}>{h.name}</Text>
            <Text style={{ color: colors.inkSecondary }}>
              {HOLDING_LABELS[h.kind]} · {h.source}
            </Text>
            <EditorialHeading size={20}>
              {h.valueRupees ? formatPaise(Number(h.valueRupees.replace('.', ''))) : 'Unvalued'}
            </EditorialHeading>
            <Text style={{ color: colors.inkSecondary }}>
              {h.asOf || 'No valuation date'} ·{' '}
              {h.costRupees ? 'Cost ₹' + h.costRupees : 'Cost unknown'}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {action('Edit', () => {
                setDraft({ ...h });
                setIndex(i);
                setImporting(false);
              })}
              {action('Remove', () =>
                Alert.alert('Remove holding?', 'Only the recorded snapshot will be removed.', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: () => {
                      void save(data.holdings.filter((_, idx) => idx !== i));
                    },
                  },
                ]),
              )}
            </View>
          </CredCard>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
