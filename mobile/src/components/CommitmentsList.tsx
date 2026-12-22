import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CredCard, EditorialHeading, MoneyText, NeoPopButton } from './CredUI';
import { useApp } from '@/context/AppContext';
import { getCommitments } from '@/lib/commitments';
import { formatDateIN, toISODateIST } from '@/lib/paise';
import type { DashboardSummaryDTO } from '@/types/finance';
import { FONTS } from '@/theme/tokens';

export function CommitmentsList({
  data,
  compact = false,
}: {
  data: DashboardSummaryDTO;
  compact?: boolean;
}) {
  const { colors } = useApp();
  const router = useRouter();
  const list = getCommitments(data);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <EditorialHeading size={20}>Commitments</EditorialHeading>
        {compact && (
          <NeoPopButton
            title="View all"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/commitments')}
          />
        )}
      </View>
      <CredCard>
        {list.length === 0 ? (
          <Text style={{ padding: 15, color: colors.inkSecondary, fontFamily: FONTS.sansRegular }}>
            No dated commitments recorded yet.
          </Text>
        ) : (
          (compact ? list.slice(0, 3) : list).map((item, i) => {
            const day = item.date.length === 10 ? item.date : toISODateIST(new Date(item.date));
            return (
              <Pressable
                accessibilityRole="button"
                key={item.id}
                onPress={() => {
                  if (item.kind === 'card') router.push('/(tabs)/cards');
                  else if (item.kind === 'emi')
                    router.push({ pathname: '/loans/[id]', params: { id: item.targetId } });
                  else router.push({ pathname: '/people/[id]', params: { id: item.targetId } });
                }}
                style={{
                  padding: 14,
                  gap: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: colors.divider,
                }}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ fontFamily: FONTS.sansSemiBold, color: colors.ink, fontSize: 14 }}>
                    {item.title}
                  </Text>
                  <Text
                    style={{
                      fontFamily: FONTS.sansRegular,
                      color: colors.inkSecondary,
                      fontSize: 12,
                    }}
                  >
                    {item.detail} · {formatDateIN(item.date)}
                  </Text>
                  {(item.needsReview || day <= toISODateIST()) && (
                    <Text style={{ color: colors.warning, fontSize: 12 }}>
                      {item.needsReview
                        ? 'Verify statement'
                        : day === toISODateIST()
                          ? 'Today'
                          : 'Past date'}
                    </Text>
                  )}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <MoneyText
                    paise={item.amountPaise}
                    tone={item.direction === 'receive' ? 'income' : 'default'}
                    size={15}
                  />
                  <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
                    {item.direction === 'receive' ? 'To receive' : 'To pay'}
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}
      </CredCard>
    </View>
  );
}
