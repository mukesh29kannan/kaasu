import * as React from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ArrowLeft, Download, LogOut, ShieldAlert } from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import {
  CredBadge,
  CredCard,
  CredInput,
  EditorialHeading,
  Kicker,
  MoneyText,
  NeoPopButton,
} from '@/components/CredUI';
import { apiFetch, apiFetchText, ApiError, getApiBaseUrl } from '@/lib/api';
import { paiseToRupeeString, toISODateIST } from '@/lib/paise';
import {
  getHideWidgetBalances,
  getWidgetSyncStatus,
  setHideWidgetBalances,
  syncDashboardToWidget,
} from '@/lib/widget-sync';
import { FONTS } from '@/theme/tokens';
import type { AccountDTO, DashboardSummaryDTO, UserSettingsDTO } from '@/types/finance';

export default function SettingsScreen() {
  const {
    colors,
    theme,
    setTheme,
    vibe,
    setVibe,
    showPaise,
    setShowPaise,
    biometricAvailable,
    biometricLabel,
    biometricLockEnabled,
    setBiometricLockEnabled,
    refreshCounter,
    triggerRefresh,
    showToast,
    signOut,
    updateUserName,
  } = useApp();
  const router = useRouter();

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [exporting, setExporting] = React.useState<'csv' | 'json' | null>(null);
  const [name, setName] = React.useState('');
  const [budgetRupees, setBudgetRupees] = React.useState('');
  const [accounts, setAccounts] = React.useState<AccountDTO[]>([]);
  const [hideWidgetBalances, setHideWidgetBalancesState] = React.useState(false);
  const [syncingWidget, setSyncingWidget] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const [sRes, aRes, widgetHidden] = await Promise.all([
        apiFetch<UserSettingsDTO>('/api/settings'),
        apiFetch<AccountDTO[]>('/api/accounts?includeArchived=true'),
        getHideWidgetBalances(),
      ]);
      setName(sRes.name);
      setBudgetRupees(
        sRes.monthlyBudgetPaise !== null && sRes.monthlyBudgetPaise !== undefined
          ? paiseToRupeeString(sRes.monthlyBudgetPaise)
          : '',
      );
      setShowPaise(sRes.showPaise);
      setAccounts(aRes);
      setHideWidgetBalancesState(widgetHidden);
    } finally {
      setLoading(false);
    }
  }, [setShowPaise]);

  async function handleToggleWidgetPrivacy(next: boolean) {
    setHideWidgetBalancesState(next);
    await setHideWidgetBalances(next);
    try {
      const summary = await apiFetch<DashboardSummaryDTO>('/api/dashboard');
      await syncDashboardToWidget(summary, showPaise);
    } catch {
      // Non-blocking
    }
    showToast(next ? 'Widget balances masked' : 'Widget balances visible');
  }

  React.useEffect(() => {
    void load();
  }, [load, refreshCounter]);

  async function handleSyncWidgetNow() {
    setSyncingWidget(true);
    try {
      const summary = await apiFetch<DashboardSummaryDTO>('/api/dashboard');
      await syncDashboardToWidget(summary, showPaise);
      const status = getWidgetSyncStatus();
      showToast(`Widget synced (${status.channel})`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Widget sync failed', 'danger');
    } finally {
      setSyncingWidget(false);
    }
  }

  async function handleSaveProfile() {
    if (name.trim().length < 2) {
      showToast('Name must be at least 2 characters', 'danger');
      return;
    }
    setSaving(true);
    try {
      const updated = await apiFetch<UserSettingsDTO>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          showPaise,
          theme,
          monthlyBudgetRupees: budgetRupees.trim() || '',
        }),
      });
      updateUserName(updated.name);
      setShowPaise(updated.showPaise);
      showToast('Settings saved');
      triggerRefresh();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not save settings', 'danger');
    } finally {
      setSaving(false);
    }
  }

  async function handleSetDefaultAccount(accId: string) {
    try {
      await apiFetch(`/api/accounts/${accId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isDefault: true }),
      });
      showToast('Default account updated');
      triggerRefresh();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'danger');
    }
  }

  async function handleToggleArchive(acc: AccountDTO) {
    try {
      await apiFetch(`/api/accounts/${acc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: !acc.isArchived }),
      });
      showToast(acc.isArchived ? 'Account restored' : 'Account archived');
      triggerRefresh();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'danger');
    }
  }

  async function handleExport(format: 'csv' | 'json') {
    setExporting(format);
    try {
      const content = await apiFetchText(`/api/export?format=${format}`);
      const stamp = toISODateIST();
      const fileUri = `${FileSystem.cacheDirectory}kaasu-export-${stamp}.${format}`;
      await FileSystem.writeAsStringAsync(fileUri, content, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: format === 'csv' ? 'text/csv' : 'application/json',
          dialogTitle: `Share Kaasu ${format.toUpperCase()} Export`,
        });
      } else {
        showToast(`Saved export to ${fileUri}`);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Export failed', 'danger');
    } finally {
      setExporting(null);
    }
  }

  function handleRevokeSessions() {
    Alert.alert(
      'Revoke all sessions?',
      'This signs out all web and mobile devices immediately, including this phone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke All',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiFetch('/api/settings/revoke-sessions', { method: 'POST' });
              await signOut();
            } catch (err) {
              showToast(
                err instanceof ApiError ? err.message : 'Failed to revoke sessions',
                'danger',
              );
            }
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          style={{
            width: 36,
            height: 36,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ArrowLeft size={17} color={colors.ink} />
        </Pressable>
        <View>
          <Kicker>PREFERENCES & SECURITY</Kicker>
          <EditorialHeading size={22}>Settings</EditorialHeading>
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={colors.ink} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 44, gap: 18 }}>
          {/* Profile & Budget */}
          <CredCard accentCorners style={{ padding: 16, gap: 14 }}>
            <Kicker>PROFILE & BUDGET</Kicker>
            <CredInput label="Display Name" value={name} onChangeText={setName} />
            <CredInput
              label="Monthly Expense Budget (₹)"
              monoTag="OPTIONAL"
              keyboardType="decimal-pad"
              value={budgetRupees}
              onChangeText={setBudgetRupees}
              placeholder="e.g. 40000"
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: colors.ink }}>
                  Show Paise (.00)
                </Text>
                <Text
                  style={{ fontFamily: FONTS.sansRegular, fontSize: 12, color: colors.inkMuted }}
                >
                  Display exact decimal paise across balances.
                </Text>
              </View>
              <Switch value={showPaise} onValueChange={setShowPaise} />
            </View>
            <NeoPopButton
              title="Save Changes"
              onPress={() => void handleSaveProfile()}
              loading={saving}
            />
          </CredCard>

          {/* Biometric Lock & Home Widgets */}
          <CredCard accentCorners style={{ padding: 16, gap: 14 }}>
            <Kicker>SECURITY & HOME WIDGETS</Kicker>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: colors.ink }}>
                  {biometricLabel} Vault Lock
                </Text>
                <Text
                  style={{ fontFamily: FONTS.sansRegular, fontSize: 12, color: colors.inkMuted }}
                >
                  {biometricAvailable
                    ? `Require ${biometricLabel} when reopening Kaasu and shield balances in App Switcher.`
                    : `Set up ${biometricLabel} in ${Platform.OS === 'ios' ? 'iOS' : 'Android'} Settings to enable biometric lock.`}
                </Text>
              </View>
              <Switch
                value={biometricLockEnabled}
                onValueChange={(next) => void setBiometricLockEnabled(next)}
              />
            </View>

            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: colors.divider,
                paddingTop: 12,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: colors.ink }}>
                  Hide Widget Balances
                </Text>
                <Text
                  style={{ fontFamily: FONTS.sansRegular, fontSize: 12, color: colors.inkMuted }}
                >
                  Mask ₹ amounts on Home Screen & Lock Screen widgets as ₹••••••.
                </Text>
              </View>
              <Switch
                value={hideWidgetBalances}
                onValueChange={(next) => void handleToggleWidgetPrivacy(next)}
              />
            </View>

            <NeoPopButton
              title="Sync Widget Now"
              variant="secondary"
              size="sm"
              loading={syncingWidget}
              onPress={() => void handleSyncWidgetNow()}
            />
          </CredCard>

          {/* Appearance & Kaasu Vibe */}
          <CredCard style={{ padding: 16, gap: 14 }}>
            <Kicker>APPEARANCE & VIBE</Kicker>
            <View style={{ gap: 8 }}>
              <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 13, color: colors.ink }}>
                Theme
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['dark', 'light'] as const).map((t) => {
                  const active = theme === t;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => setTheme(t)}
                      style={{
                        flex: 1,
                        paddingVertical: 11,
                        alignItems: 'center',
                        borderWidth: 1,
                        borderColor: active ? colors.ink : colors.border,
                        backgroundColor: active ? colors.ink : colors.bg,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: FONTS.monoBold,
                          fontSize: 11,
                          color: active ? colors.bg : colors.inkSecondary,
                        }}
                      >
                        {t === 'dark' ? 'OBSIDIAN DARK' : 'CHALK LIGHT'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 13, color: colors.ink }}>
                Kaasu Vibe
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['classic', 'tanglish'] as const).map((v) => {
                  const active = vibe === v;
                  return (
                    <Pressable
                      key={v}
                      onPress={() => setVibe(v)}
                      style={{
                        flex: 1,
                        paddingVertical: 11,
                        alignItems: 'center',
                        borderWidth: 1,
                        borderColor: active ? colors.ink : colors.border,
                        backgroundColor: active ? colors.ink : colors.bg,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: FONTS.monoBold,
                          fontSize: 11,
                          color: active ? colors.bg : colors.inkSecondary,
                        }}
                      >
                        {v === 'classic' ? 'CLASSIC' : 'TANGLISH'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </CredCard>

          {/* Accounts */}
          <CredCard style={{ padding: 16, gap: 12 }}>
            <Kicker>ACCOUNTS ({accounts.length})</Kicker>
            {accounts.map((acc, idx) => (
              <View
                key={acc.id}
                style={{
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: colors.divider,
                  paddingTop: idx === 0 ? 0 : 12,
                  gap: 8,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text
                        style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: colors.ink }}
                      >
                        {acc.name}
                      </Text>
                      {acc.isDefault && <CredBadge label="DEFAULT" tone="default" />}
                      {acc.isArchived && <CredBadge label="ARCHIVED" />}
                    </View>
                    <Kicker>{acc.type.replace('_', ' ').toUpperCase()}</Kicker>
                  </View>
                  <MoneyText paise={acc.currentBalancePaise} size={14} />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {!acc.isDefault && !acc.isArchived && acc.type !== 'credit_card' && (
                    <Pressable
                      onPress={() => void handleSetDefaultAccount(acc.id)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderWidth: 1,
                        borderColor: colors.borderStrong,
                      }}
                    >
                      <Kicker color={colors.ink}>SET DEFAULT</Kicker>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => void handleToggleArchive(acc)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Kicker>{acc.isArchived ? 'RESTORE' : 'ARCHIVE'}</Kicker>
                  </Pressable>
                </View>
              </View>
            ))}
          </CredCard>

          {/* Data Export */}
          <CredCard style={{ padding: 16, gap: 12 }}>
            <Kicker>EXPORT BACKUP</Kicker>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <NeoPopButton
                title="Export CSV"
                size="sm"
                variant="secondary"
                loading={exporting === 'csv'}
                onPress={() => void handleExport('csv')}
                icon={<Download size={14} color={colors.ink} />}
                style={{ flex: 1 }}
              />
              <NeoPopButton
                title="Export JSON"
                size="sm"
                variant="secondary"
                loading={exporting === 'json'}
                onPress={() => void handleExport('json')}
                icon={<Download size={14} color={colors.ink} />}
                style={{ flex: 1 }}
              />
            </View>
          </CredCard>

          {/* API Endpoint */}
          <CredCard style={{ padding: 16, gap: 10 }}>
            <Kicker>CLOUD SYNC SERVER</Kicker>
            <Text
              style={{ fontFamily: FONTS.sansRegular, color: colors.inkSecondary, fontSize: 12 }}
              selectable
            >
              {getApiBaseUrl()}
            </Text>
            <Text
              style={{ fontFamily: FONTS.sansRegular, color: colors.inkSecondary, fontSize: 12 }}
            >
              The signed-in server cannot be changed. This protects your account credentials.
            </Text>
          </CredCard>

          {/* Security & Sign Out */}
          <CredCard style={{ padding: 16, gap: 12 }}>
            <Kicker>SESSION SECURITY</Kicker>
            <NeoPopButton
              title="Revoke All Sessions"
              variant="danger"
              size="sm"
              onPress={handleRevokeSessions}
              icon={<ShieldAlert size={14} color={colors.danger} />}
            />
            <NeoPopButton
              title="Sign Out"
              variant="outline"
              size="sm"
              onPress={() => void signOut()}
              icon={<LogOut size={14} color={colors.ink} />}
            />
          </CredCard>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
