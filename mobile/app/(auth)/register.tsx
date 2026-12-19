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
import { ApiError } from '@/lib/api';
import { FONTS } from '@/theme/tokens';

export default function RegisterScreen() {
  const { colors, copy, signUp } = useApp();
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit() {
    if (!name.trim() || !email.trim() || !password) {
      setError('Fill in all required fields.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await signUp(name, email, password);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Registration failed. Please check your details and try again.',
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
          <View style={{ gap: 8 }}>
            <Kicker>NEW VAULT MEMBERSHIP</Kicker>
            <EditorialHeading size={32}>Create your account.</EditorialHeading>
            <Text
              style={{
                fontFamily: FONTS.sansRegular,
                fontSize: 14,
                lineHeight: 20,
                color: colors.inkSecondary,
              }}
            >
              {copy.auth.registerSubtitle}
            </Text>
          </View>

          <CredCard accentCorners style={{ padding: 20, gap: 14 }}>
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
              label="Full Name"
              requiredMark
              placeholder="Your name"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
            />
            <CredInput
              label="Email"
              requiredMark
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <CredInput
              label="Password"
              requiredMark
              monoTag="MIN 8 CHARS"
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
            />
            <CredInput
              label="Confirm Password"
              requiredMark
              placeholder="••••••••"
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              autoCapitalize="none"
            />

            <NeoPopButton
              title="Create Account"
              onPress={() => void handleSubmit()}
              loading={submitting}
            />
          </CredCard>

          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
            <Text
              style={{
                fontFamily: FONTS.sansRegular,
                fontSize: 13.5,
                color: colors.inkSecondary,
              }}
            >
              Already have an account?
            </Text>
            <Link href="/(auth)/login" asChild>
              <Pressable hitSlop={8}>
                <Text
                  style={{
                    fontFamily: FONTS.sansBold,
                    fontSize: 13.5,
                    color: colors.ink,
                    textDecorationLine: 'underline',
                  }}
                >
                  Sign in
                </Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
