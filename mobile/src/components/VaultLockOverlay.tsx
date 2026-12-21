import * as React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Lock, ScanFace } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredCard, EditorialHeading, Kicker, NeoPopButton } from '@/components/CredUI';
import { FONTS } from '@/theme/tokens';

export function VaultLockOverlay() {
  const {
    user,
    colors,
    isLocked,
    isAppObscured,
    biometricLabel,
    unlockVault,
    signOut,
  } = useApp();
  const [authenticating, setAuthenticating] = React.useState(false);
  const autoTriggeredRef = React.useRef(false);

  const handleUnlock = React.useCallback(async () => {
    if (authenticating) return;
    setAuthenticating(true);
    try {
      await unlockVault();
    } finally {
      setAuthenticating(false);
    }
  }, [authenticating, unlockVault]);

  React.useEffect(() => {
    if (user && isLocked && !isAppObscured && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      const timer = setTimeout(() => {
        void handleUnlock();
      }, 220);
      return () => clearTimeout(timer);
    }
    if (!isLocked) {
      autoTriggeredRef.current = false;
    }
    return undefined;
  }, [user, isLocked, isAppObscured, handleUnlock]);

  if (!user || (!isLocked && !isAppObscured)) {
    return null;
  }

  return (
    <View
      style={[
        StyleSheet.absoluteFillObject,
        {
          backgroundColor: colors.bg,
          zIndex: 900,
        },
      ]}
    >
      <SafeAreaView
        style={{
          flex: 1,
          justifyContent: 'center',
          paddingHorizontal: 24,
          gap: 24,
        }}
      >
        <View style={{ alignItems: 'center', gap: 14 }}>
          <View
            style={{
              width: 60,
              height: 60,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={{
                fontFamily: FONTS.serifBold,
                fontSize: 28,
                color: colors.ink,
              }}
            >
              K.
            </Text>
          </View>
          <Kicker>{isLocked ? 'VAULT LOCKED' : 'KAASU VAULT · PROTECTED'}</Kicker>
        </View>

        {isLocked && (
          <CredCard accentCorners style={{ padding: 24, alignItems: 'center', gap: 18 }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {biometricLabel === 'Face ID' ? (
                <ScanFace size={24} color={colors.ink} />
              ) : (
                <Lock size={22} color={colors.ink} />
              )}
            </View>

            <View style={{ alignItems: 'center', gap: 6 }}>
              <EditorialHeading size={24} style={{ textAlign: 'center' }}>
                Unlock your ledger.
              </EditorialHeading>
              <Text
                style={{
                  fontFamily: FONTS.sansRegular,
                  fontSize: 13.5,
                  lineHeight: 19,
                  color: colors.inkSecondary,
                  textAlign: 'center',
                }}
              >
                Authenticate with {biometricLabel} or your{' '}
                {Platform.OS === 'ios' ? 'iPhone passcode' : 'device screen lock'} to access Kaasu.
              </Text>
            </View>

            <NeoPopButton
              title={`Unlock with ${biometricLabel}`}
              onPress={() => void handleUnlock()}
              loading={authenticating}
              style={{ width: '100%' }}
            />
          </CredCard>
        )}

        {isLocked && (
          <Pressable
            onPress={() => void signOut()}
            hitSlop={10}
            style={{ alignSelf: 'center', paddingVertical: 6 }}
          >
            <Kicker>SIGN OUT INSTEAD</Kicker>
          </Pressable>
        )}
      </SafeAreaView>
    </View>
  );
}
