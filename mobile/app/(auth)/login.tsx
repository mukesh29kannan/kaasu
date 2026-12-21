import * as React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppContext';
import {
  CredCard,
  CredInput,
  EditorialHeading,
  Kicker,
  NeoPopButton,
} from '@/components/CredUI';
import { ApiError, getApiBaseUrl, setApiBaseUrl } from '@/lib/api';
import { FONTS } from '@/theme/tokens';

export default function LoginScreen() {
  const { colors, copy, signIn } = useApp();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [showServerConfig, setShowServerConfig] = React.useState(false);
  const [serverUrl, setServerUrl] = React.useState(getApiBaseUrl());

  async function handleSubmit() {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      if (showServerConfig && serverUrl.trim()) {
        await setApiBaseUrl(serverUrl);
      }
      await signIn(email, password);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not sign in. Check your connection and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingHorizontal: 20,
            paddingVertical: 32,
            gap: 24,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* CRED Brand Monogram */}
          <View style={{ gap: 10 }}>
            <View
              style={{
                width: 48,
                height: 48,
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
                  fontSize: 22,
                  color: colors.ink,
                }}
              >
                K.
              </Text>
            </View>
            <Kicker>KAASU VAULT · NATIVE iOS</Kicker>
            <EditorialHeading size={34}>Sign in to your ledger.</EditorialHeading>
            <Text
              style={{
                fontFamily: FONTS.sansRegular,
                fontSize: 14,
                lineHeight: 20,
                color: colors.inkSecondary,
              }}
            >
              {copy.auth.loginSubtitle}
            </Text>
          </View>

          <CredCard accentCorners style={{ padding: 20, gap: 16 }}>
            {error && (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.danger,
                  backgroundColor: 'rgba(232,110,120,0.1)',
                  padding: 12,
                }}
              >
                <Text
                  style={{
                    fontFamily: FONTS.sansMedium,
                    fontSize: 12.5,
                    color: colors.danger,
                  }}
                >
                  {error}
                </Text>
              </View>
            )}

            <CredInput
              label="Email"
              requiredMark
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
            />

            <CredInput
              label="Password"
              requiredMark
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password"
              textContentType="password"
            />

            <View style={{ alignItems: 'flex-end' }}>
              <Link href="/(auth)/forgot-password" asChild>
                <Pressable hitSlop={8}>
                  <Text
                    style={{
                      fontFamily: FONTS.monoBold,
                      fontSize: 10.5,
                      letterSpacing: 1.2,
                      textTransform: 'uppercase',
                      color: colors.inkSecondary,
                    }}
                  >
                    FORGOT PASSWORD?
                  </Text>
                </Pressable>
              </Link>
            </View>

            <NeoPopButton
              title="Continue"
              onPress={() => void handleSubmit()}
              loading={submitting}
            />
          </CredCard>

          <View style={{ alignItems: 'center', gap: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text
                style={{
                  fontFamily: FONTS.sansRegular,
                  fontSize: 13.5,
                  color: colors.inkSecondary,
                }}
              >
                New to Kaasu?
              </Text>
              <Link href="/(auth)/register" asChild>
                <Pressable hitSlop={8}>
                  <Text
                    style={{
                      fontFamily: FONTS.sansBold,
                      fontSize: 13.5,
                      color: colors.ink,
                      textDecorationLine: 'underline',
                    }}
                  >
                    Create account
                  </Text>
                </Pressable>
              </Link>
            </View>

            <Pressable onPress={() => setShowServerConfig((v) => !v)} hitSlop={8}>
              <Kicker>
                {showServerConfig ? 'HIDE API SERVER' : `SERVER · ${getApiBaseUrl().replace(/^https?:\/\//, '')}`}
              </Kicker>
            </Pressable>

            {showServerConfig && (
              <View style={{ width: '100%' }}>
                <CredInput
                  label="Kaasu API Server URL"
                  placeholder="https://kaasu-one-beta.vercel.app"
                  value={serverUrl}
                  onChangeText={setServerUrl}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
