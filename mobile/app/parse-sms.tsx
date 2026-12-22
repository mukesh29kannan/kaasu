import * as React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '@/context/AppContext';
import { apiFetch } from '@/lib/api';
import { readCachedJson } from '@/lib/offline-queue';
import { matchAccountFromSms, parseTransactionSms } from '@/lib/sms-parser';
import type { AccountDTO } from '@/types/finance';

function readParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/**
 * Deep-link target for iOS Shortcuts Automation & external SMS triggers:
 *   kaasu://parse-sms?text=<URL-encoded bank SMS>&sender=<optional sender>
 * Automatically parses credit/debit amount, matches bank account if found,
 * and opens the prefilled transaction modal for category & notes selection.
 */
export default function ParseSmsDeepLinkScreen() {
  const { user, initializing, colors, openModal, showToast } = useApp();
  const router = useRouter();
  const params = useLocalSearchParams<{
    text?: string | string[];
    sender?: string | string[];
  }>();
  const handledRef = React.useRef(false);

  React.useEffect(() => {
    if (initializing || handledRef.current) return;
    handledRef.current = true;

    if (!user) {
      router.replace('/(auth)/login');
      return;
    }

    const rawText = readParam(params.text)?.trim() ?? '';
    const sender = readParam(params.sender)?.trim();

    if (!rawText) {
      router.replace('/sms-alerts');
      return;
    }

    const parsed = parseTransactionSms(rawText, sender);
    if (!parsed) {
      showToast('No credit/debit transaction found in that SMS', 'danger');
      router.replace('/sms-alerts');
      return;
    }

    (async () => {
      let accounts: AccountDTO[] = [];
      try {
        accounts = await apiFetch<AccountDTO[]>('/api/accounts');
      } catch {
        accounts = (await readCachedJson<AccountDTO[]>('accounts')) ?? [];
      }

      const matched = matchAccountFromSms(parsed, accounts);
      openModal(parsed.type, {
        amount: parsed.amountRupees,
        description: parsed.description,
        accountId: matched?.id,
        notes: parsed.notes,
        importedSms: true,
      });
      router.replace('/(tabs)');
    })();
  }, [initializing, user, params, openModal, showToast, router]);

  return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
}
