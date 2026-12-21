import * as React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { CloudOff, RefreshCw, X } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredCard, Kicker, NeoPopButton } from '@/components/CredUI';
import { FONTS } from '@/theme/tokens';

export function OfflineQueueBanner() {
  const { colors, pendingQueue, isSyncingQueue, syncOfflineQueue, removePendingAction } = useApp();

  if (pendingQueue.length === 0) return null;

  return (
    <CredCard
      style={{
        padding: 14,
        borderColor: colors.warning,
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
          <CloudOff size={16} color={colors.warning} />
          <View style={{ flex: 1 }}>
            <Kicker color={colors.warning}>
              OFFLINE QUEUE · {pendingQueue.length} PENDING
            </Kicker>
            <Text
              style={{
                fontFamily: FONTS.sansRegular,
                fontSize: 12,
                color: colors.inkSecondary,
                marginTop: 2,
              }}
            >
              Saved locally and will sync automatically when online.
            </Text>
          </View>
        </View>
        <NeoPopButton
          title="Sync"
          size="sm"
          variant="secondary"
          loading={isSyncingQueue}
          onPress={() => void syncOfflineQueue()}
          icon={<RefreshCw size={12} color={colors.ink} />}
        />
      </View>

      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.divider,
          paddingTop: 8,
          gap: 6,
        }}
      >
        {pendingQueue.slice(0, 4).map((item) => (
          <View
            key={item.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                fontFamily: FONTS.monoMedium,
                fontSize: 11,
                color: colors.ink,
              }}
            >
              • {item.label}
            </Text>
            <Pressable
              hitSlop={8}
              accessibilityLabel={`Discard ${item.label}`}
              onPress={() =>
                Alert.alert(
                  'Discard offline entry?',
                  `"${item.label}" will be removed from the offline queue and will not be synced.`,
                  [
                    { text: 'Keep', style: 'cancel' },
                    {
                      text: 'Discard',
                      style: 'destructive',
                      onPress: () => void removePendingAction(item.id),
                    },
                  ],
                )
              }
            >
              <X size={13} color={colors.inkMuted} />
            </Pressable>
          </View>
        ))}
        {pendingQueue.length > 4 && (
          <Kicker>+{pendingQueue.length - 4} MORE QUEUED</Kicker>
        )}
      </View>
    </CredCard>
  );
}
