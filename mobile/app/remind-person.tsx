import * as React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '@/context/AppContext';

function readParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/**
 * Deep-link target for 10-day payment follow-up notifications:
 *   kaasu://remind-person?personId=<id>
 * Navigates straight to that person's ledger with ?openRemind=1 so the
 * Payment Reminder sheet pops open automatically.
 */
export default function RemindPersonDeepLinkScreen() {
  const { user, initializing, colors } = useApp();
  const router = useRouter();
  const params = useLocalSearchParams<{ personId?: string | string[] }>();
  const handledRef = React.useRef(false);

  React.useEffect(() => {
    if (initializing || handledRef.current) return;
    handledRef.current = true;

    if (!user) {
      router.replace('/(auth)/login');
      return;
    }

    const personId = readParam(params.personId)?.trim();
    if (!personId) {
      router.replace('/(tabs)/people');
      return;
    }

    router.replace({
      pathname: '/people/[id]',
      params: { id: personId, openRemind: '1' },
    });
  }, [initializing, user, params, router]);

  return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
}
