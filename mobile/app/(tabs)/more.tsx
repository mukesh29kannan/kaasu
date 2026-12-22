import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeftRight,
  BarChart3,
  ChevronRight,
  CreditCard,
  Landmark,
  MessageSquareText,
  Moon,
  Plus,
  ScanFace,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredCard, EditorialHeading, Kicker } from '@/components/CredUI';
import { FONTS } from '@/theme/tokens';

export default function MoreScreen() {
  const {
    user,
    colors,
    theme,
    toggleTheme,
    vibe,
    setVibe,
    biometricLabel,
    biometricLockEnabled,
    setBiometricLockEnabled,
    openModal,
  } = useApp();
  const router = useRouter();

  const navItems = [
    {title:'Wealth',subtitle:'Track investment holdings and valuations',icon:BarChart3,onPress:()=>router.push('/wealth')},
    {title:'Import statement',subtitle:'Review CSV or spreadsheet transactions',icon:MessageSquareText,onPress:()=>router.push('/statement-import')},
    {
      title: 'Commitments',
      subtitle: 'Card statements, EMIs and repayments',
      icon: Landmark,
      onPress: () => router.push('/commitments'),
    },
    {
      title: 'SMS Auto-Detect',
      subtitle: 'Auto-read credit/debit SMS alerts & prefill entries',
      icon: MessageSquareText,
      onPress: () => router.push('/sms-alerts'),
    },
    {
      title: 'Global Search',
      subtitle: 'Jump to transactions, people, loans, and categories',
      icon: Search,
      onPress: () => router.push('/search'),
    },
    {
      title: 'Loans & EMIs',
      subtitle: 'Installment schedules, principal, overdue EMIs',
      icon: Landmark,
      onPress: () => router.push('/loans'),
    },
    {
      title: 'Insights & Analytics',
      subtitle: 'Monthly cashflow, budget tracker, category breakdown',
      icon: BarChart3,
      onPress: () => router.push('/insights'),
    },
    {
      title: 'Settings & Export',
      subtitle: 'Profile, monthly budget, accounts, CSV/JSON backup',
      icon: Settings,
      onPress: () => router.push('/settings'),
    },
  ];

  const quickTools = [
    {
      label: 'Transfer Between Accounts',
      icon: ArrowLeftRight,
      onPress: () => openModal('transfer'),
    },
    {
      label: 'Balance Adjustment',
      icon: SlidersHorizontal,
      onPress: () => openModal('adjustment'),
    },
    { label: 'Add Bank / Cash / UPI Account', icon: Plus, onPress: () => openModal('account') },
    { label: 'Add Credit Card', icon: CreditCard, onPress: () => openModal('credit_card') },
    { label: 'Add Loan / EMI', icon: Landmark, onPress: () => openModal('loan') },
  ];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View
        style={{
          paddingHorizontal: 18,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Kicker>KAASU COMMAND CENTRE</Kicker>
        <EditorialHeading size={24}>More</EditorialHeading>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36, gap: 18 }}>
        {/* User Profile Strip */}
        <CredCard accentCorners style={{ padding: 16, gap: 4 }}>
          <Kicker>SIGNED IN MEMBER</Kicker>
          <EditorialHeading size={20}>{user?.name || 'Kaasu Member'}</EditorialHeading>
          <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 12, color: colors.inkMuted }}>
            {user?.email}
          </Text>
        </CredCard>

        {/* Primary Sections */}
        <View style={{ gap: 8 }}>
          <Kicker>SECTIONS</Kicker>
          <CredCard>
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Pressable
                  key={item.title}
                  onPress={item.onPress}
                  style={({ pressed }) => ({
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: colors.divider,
                    padding: 15,
                    backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  })}
                >
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderWidth: 1,
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.bg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={17} color={colors.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{ fontFamily: FONTS.sansSemiBold, fontSize: 15, color: colors.ink }}
                    >
                      {item.title}
                    </Text>
                    <Text
                      style={{
                        fontFamily: FONTS.sansRegular,
                        fontSize: 12,
                        color: colors.inkMuted,
                      }}
                    >
                      {item.subtitle}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={colors.inkMuted} />
                </Pressable>
              );
            })}
          </CredCard>
        </View>

        {/* Quick Actions */}
        <View style={{ gap: 8 }}>
          <Kicker>QUICK ENTRIES</Kicker>
          <CredCard>
            {quickTools.map((tool, idx) => {
              const Icon = tool.icon;
              return (
                <Pressable
                  key={tool.label}
                  onPress={tool.onPress}
                  style={({ pressed }) => ({
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: colors.divider,
                    paddingHorizontal: 15,
                    paddingVertical: 13,
                    backgroundColor: pressed ? colors.surfaceElevated : colors.surface,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  })}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                    <Icon size={16} color={colors.inkSecondary} />
                    <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 14, color: colors.ink }}>
                      {tool.label}
                    </Text>
                  </View>
                  <ChevronRight size={15} color={colors.inkMuted} />
                </Pressable>
              );
            })}
          </CredCard>
        </View>

        {/* Instant Appearance & Vibe Toggles */}
        <View style={{ gap: 8 }}>
          <Kicker>QUICK PREFERENCES</Kicker>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={toggleTheme} style={{ flex: 1 }}>
              <CredCard style={{ padding: 14, gap: 8 }}>
                {theme === 'dark' ? (
                  <Moon size={16} color={colors.ink} />
                ) : (
                  <Sun size={16} color={colors.ink} />
                )}
                <Kicker>APPEARANCE</Kicker>
                <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 13.5, color: colors.ink }}>
                  {theme === 'dark' ? 'Obsidian Dark' : 'Chalk Light'}
                </Text>
              </CredCard>
            </Pressable>
            <Pressable
              onPress={() => setVibe(vibe === 'tanglish' ? 'classic' : 'tanglish')}
              style={{ flex: 1 }}
            >
              <CredCard style={{ padding: 14, gap: 8 }}>
                <Sparkles size={16} color={colors.ink} />
                <Kicker>KAASU VIBE</Kicker>
                <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 13.5, color: colors.ink }}>
                  {vibe === 'tanglish' ? 'Tanglish' : 'Classic English'}
                </Text>
              </CredCard>
            </Pressable>
          </View>
          <Pressable onPress={() => void setBiometricLockEnabled(!biometricLockEnabled)}>
            <CredCard
              style={{
                padding: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <ScanFace size={18} color={biometricLockEnabled ? colors.income : colors.ink} />
                <View>
                  <Kicker>{biometricLabel.toUpperCase()} VAULT LOCK</Kicker>
                  <Text
                    style={{
                      fontFamily: FONTS.sansSemiBold,
                      fontSize: 13.5,
                      color: colors.ink,
                      marginTop: 2,
                    }}
                  >
                    {biometricLockEnabled ? 'Enabled · Protected' : 'Off · Tap to enable'}
                  </Text>
                </View>
              </View>
              <Kicker color={biometricLockEnabled ? colors.income : colors.inkMuted}>
                {biometricLockEnabled ? 'ON' : 'OFF'}
              </Kicker>
            </CredCard>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
