import * as React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp, type ModalKind } from '@/context/AppContext';

const ALLOWED_TX_TYPES = new Set<NonNullable<ModalKind>>([
  'expense',
  'income',
  'transfer',
  'adjustment',
]);

function readParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/**
 * Deep-link target for iOS WidgetKit shortcuts:
 *   kaasu://new-transaction?type=expense&amount=250&categoryId=...&description=...
 * Opens the QuickActionModals sheet prefilled with any drafted amount/category
 * and immediately replaces the route with the Home tabs screen.
 */
export default function NewTransactionDeepLinkScreen() {
  const { user, initializing, colors, openModal } = useApp();
  const router = useRouter();
  const params = useLocalSearchParams<{
    type?: string | string[];
    amount?: string | string[];
    description?: string | string[];
    categoryId?: string | string[];
    accountId?: string | string[];
    notes?: string | string[];
    smsAlertId?: string | string[];
  }>();
  const handledRef = React.useRef(false);

  React.useEffect(() => {
    if (initializing || handledRef.current) return;
    handledRef.current = true;

    if (!user) {
      router.replace('/(auth)/login');
      return;
    }

    const rawType = readParam(params.type)?.toLowerCase() ?? 'expense';
    const txType: NonNullable<ModalKind> = ALLOWED_TX_TYPES.has(
      rawType as NonNullable<ModalKind>,
    )
      ? (rawType as NonNullable<ModalKind>)
      : 'expense';

    const rawAmount = readParam(params.amount)?.trim();
    const validAmount =
      rawAmount && /^\d+(?:\.\d{1,2})?$/.test(rawAmount) && Number(rawAmount) > 0
        ? rawAmount
        : undefined;

    openModal(txType, {
      amount: validAmount,
      description: readParam(params.description)?.trim() || undefined,
      categoryId: readParam(params.categoryId)?.trim() || undefined,
      accountId: readParam(params.accountId)?.trim() || undefined,
      notes: readParam(params.notes)?.trim() || undefined,
      smsAlertId: readParam(params.smsAlertId)?.trim() || undefined,
    });

    router.replace('/(tabs)');
  }, [initializing, user, params, openModal, router]);

  return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
}
