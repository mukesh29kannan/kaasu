import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  HandCoins,
  Landmark,
  SlidersHorizontal,
} from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredBadge, MoneyText } from '@/components/CredUI';
import { formatDateIN } from '@/lib/paise';
import { FONTS } from '@/theme/tokens';
import type { TransactionDTO, TransactionType } from '@/types/finance';

const META: Record<
  TransactionType,
  { label: string; sign: '+' | '-' | ''; tone: 'income' | 'expense' | 'warning' | 'default' }
> = {
  income: { label: 'INCOME', sign: '+', tone: 'income' },
  expense: { label: 'EXPENSE', sign: '-', tone: 'default' },
  transfer: { label: 'TRANSFER', sign: '', tone: 'default' },
  money_lent: { label: 'LENT', sign: '-', tone: 'warning' },
  money_borrowed: { label: 'BORROWED', sign: '+', tone: 'default' },
  repayment_received: { label: 'REPAID IN', sign: '+', tone: 'income' },
  repayment_paid: { label: 'REPAID OUT', sign: '-', tone: 'warning' },
  emi_payment: { label: 'EMI', sign: '-', tone: 'warning' },
  adjustment: { label: 'ADJUST', sign: '', tone: 'default' },
};

export function TransactionItem({
  tx,
  onPress,
}: {
  tx: TransactionDTO;
  onPress?: (tx: TransactionDTO) => void;
}) {
  const { colors } = useApp();
  const meta = META[tx.type] ?? META.expense;
  const signedAmount =
    tx.type === 'adjustment' ? tx.amountPaise : meta.sign === '-' ? -tx.amountPaise : tx.amountPaise;

  const isCredit = tx.type === 'income' || tx.type === 'repayment_received';
  const iconColor = isCredit
    ? colors.bg
    : tx.type === 'expense'
      ? colors.expense
      : tx.type === 'emi_payment' || tx.type === 'money_lent' || tx.type === 'repayment_paid'
        ? colors.warning
        : colors.ink;

  const Icon =
    tx.type === 'income' || tx.type === 'repayment_received'
      ? ArrowDownLeft
      : tx.type === 'transfer'
        ? ArrowLeftRight
        : tx.type === 'emi_payment'
          ? Landmark
          : tx.type === 'adjustment'
            ? SlidersHorizontal
            : tx.type === 'money_lent' || tx.type === 'money_borrowed'
              ? HandCoins
              : ArrowUpRight;

  return (
    <Pressable
      onPress={onPress ? () => onPress(tx) : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 13,
        backgroundColor: pressed
          ? colors.surfaceElevated
          : tx.isReversed
            ? colors.bgSecondary
            : colors.surface,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1, minWidth: 0 }}>
        <View
          style={{
            width: 38,
            height: 38,
            borderWidth: 1,
            borderColor: isCredit ? colors.ink : colors.border,
            backgroundColor: isCredit ? colors.ink : colors.bg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={16} color={iconColor} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text
              numberOfLines={1}
              style={{
                fontFamily: FONTS.sansSemiBold,
                fontSize: 14,
                color: tx.isReversed ? colors.inkSecondary : colors.ink,
                textDecorationLine: tx.isReversed ? 'line-through' : 'none',
                flexShrink: 1,
              }}
            >
              {tx.description}
            </Text>
            {tx.isReversed && <CredBadge label="REVERSED" />}
          </View>
          <Text
            numberOfLines={1}
            style={{
              fontFamily: FONTS.sansRegular,
              fontSize: 11.5,
              color: colors.inkMuted,
              marginTop: 2,
            }}
          >
            {formatDateIN(tx.date)} · {tx.accountName ?? 'Account'}
            {tx.toAccountName ? ` → ${tx.toAccountName}` : ''}
            {tx.categoryName ? ` · ${tx.categoryName}` : ''}
            {tx.personName ? ` · ${tx.personName}` : ''}
          </Text>
        </View>
      </View>

      <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
        <MoneyText
          paise={signedAmount}
          showSign={tx.type !== 'transfer'}
          tone={tx.type === 'adjustment' ? 'auto' : meta.tone}
          size={14}
        />
        <Text
          style={{
            fontFamily: FONTS.monoBold,
            fontSize: 9.5,
            letterSpacing: 1.2,
            color: colors.inkMuted,
            marginTop: 2,
          }}
        >
          {meta.label}
        </Text>
      </View>
    </Pressable>
  );
}
