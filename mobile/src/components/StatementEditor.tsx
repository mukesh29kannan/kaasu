import * as React from 'react';
import { Text, View } from 'react-native';
import { CredInput, NeoPopButton, MoneyText } from './CredUI';
import { DatePickerField } from './DatePickerField';
import type { AccountDTO } from '@/types/finance';
import { useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/api';
import { formatDateIN } from '@/lib/paise';

export function StatementEditor({ card }: { card: AccountDTO }) {
  const { colors, showToast, triggerRefresh } = useApp();
  const [open, setOpen] = React.useState(false),
    [statementDate, setStatementDate] = React.useState(''),
    [dueDate, setDueDate] = React.useState(''),
    [remaining, setRemaining] = React.useState(''),
    [saving, setSaving] = React.useState(false);
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await apiFetch('/api/accounts/' + card.id, {
        method: 'PATCH',
        body: JSON.stringify({ statement: { statementDate, dueDate, remainingRupees: remaining } }),
      });
      showToast('Statement recorded');
      setOpen(false);
      triggerRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to record statement', 'danger');
    } finally {
      setSaving(false);
    }
  };
  return (
    <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 12 }}>
      {card.statement ? (
        <>
          <Text style={{ color: colors.inkSecondary }}>Recorded statement remaining</Text>
          <MoneyText paise={card.statement.remainingPaise} tone="warning" size={18} />
          <Text style={{ color: colors.inkSecondary, fontSize: 12 }}>
            Statement {formatDateIN(card.statement.statementDate)} · Due{' '}
            {formatDateIN(card.statement.dueDate)}
          </Text>
          <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
            Verified by you {formatDateIN(card.statement.recordedAt)}. Review after any payment or
            purchase.
          </Text>
          {card.statement.balanceAtRecordingPaise !== card.currentBalancePaise && (
            <Text style={{ color: colors.warning }}>Ledger changed. Verify statement.</Text>
          )}
        </>
      ) : (
        <Text style={{ fontSize: 12, color: colors.inkSecondary }}>
          No verified statement recorded. Outstanding includes any unbilled purchases.
        </Text>
      )}
      <NeoPopButton
        title={open ? 'Cancel' : 'Record statement'}
        variant="secondary"
        size="sm"
        onPress={() => setOpen((v) => !v)}
      />
      {open && (
        <>
          <DatePickerField
            label="Statement date"
            requiredMark
            value={statementDate}
            onChange={setStatementDate}
            maxDate={dueDate || undefined}
            disabled={saving}
          />
          <DatePickerField
            label="Actual due date"
            requiredMark
            value={dueDate}
            onChange={setDueDate}
            minDate={statementDate || undefined}
            disabled={saving}
          />
          <CredInput
            label="Remaining statement amount (INR)"
            keyboardType="decimal-pad"
            value={remaining}
            onChangeText={setRemaining}
            placeholder="0.00"
          />
          <NeoPopButton title="Save statement" loading={saving} onPress={() => void save()} />
        </>
      )}
    </View>
  );
}
