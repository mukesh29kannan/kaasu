import * as React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import {
  CredCard,
  CredInput,
  EditorialHeading,
  Kicker,
  NeoPopButton,
} from '@/components/CredUI';
import { apiFetch, ApiError } from '@/lib/api';
import { FONTS } from '@/theme/tokens';

export default function ForgotPasswordScreen() {
  const { colors } = useApp();
  const router = useRouter();
  const [email, setEmail] = React.useState('');
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit() {
    if (!email.trim()) {
      setError('Enter your registered email address.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        skipAuthRedirect: true,
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to send reset link.');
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
            gap: 20,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable
            onPress={() => router.back()}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
          >
            <ArrowLeft size={16} color={colors.inkSecondary} />
            <Kicker>BACK TO SIGN IN</Kicker>
          </Pressable>

          <View style={{ gap: 8 }}>
            <EditorialHeading size={30}>Reset your password.</EditorialHeading>
            <Text
              style={{
                fontFamily: FONTS.sansRegular,
                fontSize: 14,
                lineHeight: 20,
                color: colors.inkSecondary,
              }}
            >
              Enter the email linked to your Kaasu vault to request a password reset link.
            </Text>
          </View>

          <CredCard accentCorners style={{ padding: 20, gap: 16 }}>
            {sent ? (
              <View style={{ gap: 12 }}>
                <Kicker color={colors.income}>REQUEST RECEIVED</Kicker>
                <Text
                  style={{
                    fontFamily: FONTS.sansRegular,
                    fontSize: 14,
                    lineHeight: 21,
                    color: colors.ink,
                  }}
                >
                  If an account exists for {email.trim()}, a password reset link has been generated.
                </Text>
                <NeoPopButton
                  title="Return to Sign In"
                  variant="secondary"
                  onPress={() => router.replace('/(auth)/login')}
                />
              </View>
            ) : (
              <>
                {error && (
                  <View
                    style={{
                      borderWidth: 1,
                      borderColor: colors.danger,
                      backgroundColor: 'rgba(232,110,120,0.1)',
                      padding: 12,
                    }}
                  >
                    <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12.5, color: colors.danger }}>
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
                />
                <NeoPopButton
                  title="Send Reset Link"
                  onPress={() => void handleSubmit()}
                  loading={submitting}
                />
              </>
            )}
          </CredCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
