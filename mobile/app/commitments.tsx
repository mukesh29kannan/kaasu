import * as React from 'react';
import { ScrollView, Text, View, Pressable, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CommitmentsList } from '@/components/CommitmentsList';
import { EditorialHeading } from '@/components/CredUI';
import { apiFetch } from '@/lib/api';
import { readCachedJson } from '@/lib/offline-queue';
import type { DashboardSummaryDTO } from '@/types/finance';

export default function CommitmentsScreen() {
  const { colors, refreshCounter } = useApp();
  const router = useRouter();
  const [data, setData] = React.useState<DashboardSummaryDTO | null>(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const generation = React.useRef(0);
  const load = React.useCallback(async () => {
    const id = ++generation.current;
    setLoading(true);
    setError('');
    try {
      const next = await apiFetch<DashboardSummaryDTO>('/api/dashboard');
      if (id === generation.current) setData(next);
    } catch {
      const cached = await readCachedJson<DashboardSummaryDTO>('dashboard');
      if (id === generation.current) {
        setData(cached);
        setError(
          cached
            ? 'Showing previously recorded data; refresh when online.'
            : 'Unable to load commitments. Pull down to retry.',
        );
      }
    } finally {
      if (id === generation.current) setLoading(false);
    }
  }, []);
  React.useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load, refreshCounter]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={10}
          onPress={() => router.back()}
        >
          <ChevronLeft color={colors.ink} />
        </Pressable>
        <EditorialHeading size={24}>What is coming up</EditorialHeading>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
      >
        <Text style={{ color: colors.inkSecondary }}>
          Recorded card statements, installments and repayments. Kaasu records payments; it does not
          send money. The next 12 upcoming EMIs are shown; use Loans for full schedules.
        </Text>
        {error ? (
          <Text accessibilityRole="alert" style={{ color: colors.warning }}>
            {error}
          </Text>
        ) : null}
        {data ? <CommitmentsList data={data} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
