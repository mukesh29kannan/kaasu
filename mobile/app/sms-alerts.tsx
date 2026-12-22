import * as React from 'react';
import {
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  MessageSquareText,
  RefreshCw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredBadge, CredCard, EditorialHeading, Kicker, NeoPopButton } from '@/components/CredUI';
import { apiFetch } from '@/lib/api';
import { readCachedJson, writeCachedJson } from '@/lib/offline-queue';
import { matchAccountFromSms, parseTransactionSms } from '@/lib/sms-parser';
import { getAndroidSmsBridge } from '@/lib/widget-sync';
import { FONTS } from '@/theme/tokens';
import type { AccountDTO } from '@/types/finance';

interface DetectedSmsAlert {
  id: string;
  type: 'expense' | 'income';
  amountRupees: string;
  description: string;
  notes: string;
  bankName?: string;
  last4?: string;
  matchedAccountId?: string;
  matchedAccountName?: string;
  sender: string;
  receivedAtMs: number;
}

const IOS_SHORTCUT_URL_TEMPLATE = 'kaasu://parse-sms?text=';

export default function SmsAlertsScreen() {
  const { colors, refreshCounter, openModal, showToast } = useApp();
  const router = useRouter();
  const isAndroid = Platform.OS === 'android';
  const autoDetectAvailable = isAndroid && Constants.expoConfig?.extra?.smsAutoDetect === true;

  const [accounts, setAccounts] = React.useState<AccountDTO[]>([]);
  const [autoDetectEnabled, setAutoDetectEnabled] = React.useState(false);
  const [pendingAlerts, setPendingAlerts] = React.useState<DetectedSmsAlert[]>([]);
  const [scannedAlerts, setScannedAlerts] = React.useState<DetectedSmsAlert[]>([]);
  const [scanning, setScanning] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [smsInput, setSmsInput] = React.useState('');

  const loadState = React.useCallback(async () => {
    try {
      let accList: AccountDTO[] = [];
      try {
        accList = await apiFetch<AccountDTO[]>('/api/accounts');
        void writeCachedJson('accounts', accList);
      } catch {
        accList = (await readCachedJson<AccountDTO[]>('accounts')) ?? [];
      }
      setAccounts(accList);

      if (autoDetectAvailable) {
        const bridge = getAndroidSmsBridge();
        if (bridge) {
          const active = accList
            .filter((a) => !a.isArchived)
            .map((a) => ({
              id: a.id,
              name: a.name,
              institution: a.institution ?? '',
              last4: a.last4 ?? '',
              type: a.type,
            }));
          bridge.setAccounts(JSON.stringify(active));
          const [enabled, rawAlerts] = await Promise.all([
            bridge.isEnabled(),
            bridge.getPendingAlerts(),
          ]);
          setAutoDetectEnabled(Boolean(enabled));
          const parsed = JSON.parse(rawAlerts || '[]') as DetectedSmsAlert[];
          setPendingAlerts(Array.isArray(parsed) ? parsed : []);
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadState();
  }, [loadState, refreshCounter]);

  async function requestAndroidSmsPermissions(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    const perms: Array<
      (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS]
    > = [PermissionsAndroid.PERMISSIONS.RECEIVE_SMS, PermissionsAndroid.PERMISSIONS.READ_SMS];
    if (typeof Platform.Version === 'number' && Platform.Version >= 33) {
      perms.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }
    const granted = await PermissionsAndroid.requestMultiple(perms);
    const hasReceive =
      granted[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS] === PermissionsAndroid.RESULTS.GRANTED;
    return hasReceive;
  }

  async function handleToggleAutoDetect(next: boolean) {
    if (!autoDetectAvailable) return;
    const bridge = getAndroidSmsBridge();
    if (!bridge) {
      showToast('SMS bridge unavailable in this build', 'danger');
      return;
    }

    if (next) {
      const ok = await requestAndroidSmsPermissions();
      if (!ok) {
        showToast('SMS permission is required for auto-detection', 'danger');
        setAutoDetectEnabled(false);
        return;
      }
    }

    bridge.setEnabled(next);
    setAutoDetectEnabled(next);
    showToast(
      next ? 'SMS Auto-Detect enabled — bank alerts will notify you' : 'SMS Auto-Detect paused',
    );
  }

  async function handleScanInbox() {
    if (!autoDetectAvailable) return;
    const bridge = getAndroidSmsBridge();
    if (!bridge) {
      showToast('SMS bridge unavailable in this build', 'danger');
      return;
    }
    const ok = await requestAndroidSmsPermissions();
    if (!ok) {
      showToast('Grant SMS permission to scan bank alerts', 'danger');
      return;
    }
    setScanning(true);
    try {
      const raw = await bridge.scanRecentSms(60);
      const list = JSON.parse(raw || '[]') as DetectedSmsAlert[];
      setScannedAlerts(Array.isArray(list) ? list : []);
      showToast(
        list.length > 0
          ? `Found ${list.length} bank/UPI transaction SMS`
          : 'No bank debit/credit SMS found in recent inbox',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not scan SMS inbox', 'danger');
    } finally {
      setScanning(false);
    }
  }

  function handleReviewAlert(alert: DetectedSmsAlert, isPending: boolean) {
    const matched =
      alert.matchedAccountId ||
      matchAccountFromSms({ bankName: alert.bankName, last4: alert.last4 }, accounts)?.id;

    openModal(alert.type, {
      amount: alert.amountRupees,
      description: alert.description,
      accountId: matched,
      notes: alert.notes,
      smsAlertId: isPending ? alert.id : undefined,
      importedSms: true,
    });
  }

  function handleDismissPending(id: string) {
    getAndroidSmsBridge()?.dismissAlert(id);
    setPendingAlerts((prev) => prev.filter((a) => a.id !== id));
  }

  const liveParsed = React.useMemo(
    () => (smsInput.trim().length >= 10 ? parseTransactionSms(smsInput) : null),
    [smsInput],
  );
  const liveMatchedAccount = React.useMemo(
    () => (liveParsed ? matchAccountFromSms(liveParsed, accounts) : null),
    [liveParsed, accounts],
  );

  function handleUseParsedSms() {
    if (!liveParsed) {
      showToast('Paste a bank debit or credit SMS with an INR amount', 'danger');
      return;
    }
    openModal(liveParsed.type, {
      amount: liveParsed.amountRupees,
      description: liveParsed.description,
      accountId: liveMatchedAccount?.id,
      notes: liveParsed.notes,
      importedSms: true,
    });
    setSmsInput('');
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
        <View style={{ flex: 1 }}>
          <Kicker>SMS AUTO-DETECT</Kicker>
          <EditorialHeading size={21}>Transaction Alerts</EditorialHeading>
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={colors.ink} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 42, gap: 16 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Android Native Background SMS Auto-Detect */}
          {autoDetectAvailable ? (
            <CredCard accentCorners style={{ padding: 16, gap: 14 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Bell size={14} color={autoDetectEnabled ? colors.income : colors.inkMuted} />
                    <Kicker color={autoDetectEnabled ? colors.income : colors.inkMuted}>
                      BACKGROUND SMS LISTENER
                    </Kicker>
                  </View>
                  <Text
                    style={{
                      fontFamily: FONTS.sansSemiBold,
                      fontSize: 14.5,
                      color: colors.ink,
                      marginTop: 4,
                    }}
                  >
                    Auto-Detect Debit & Credit SMS
                  </Text>
                  <Text
                    style={{
                      fontFamily: FONTS.sansRegular,
                      fontSize: 12,
                      color: colors.inkMuted,
                      marginTop: 2,
                    }}
                  >
                    Reads incoming bank & UPI alerts on-device, matches your bank account, and sends
                    a tap-to-log notification.
                  </Text>
                </View>
                <Switch
                  value={autoDetectEnabled}
                  onValueChange={(val) => void handleToggleAutoDetect(val)}
                />
              </View>

              <NeoPopButton
                title="Scan Recent SMS Inbox"
                size="sm"
                variant="secondary"
                loading={scanning}
                onPress={() => void handleScanInbox()}
                icon={<RefreshCw size={13} color={colors.ink} />}
              />
            </CredCard>
          ) : isAndroid ? (
            <CredCard style={{ padding: 16, gap: 8 }}>
              <Kicker>PRIVATE SMS IMPORT</Kicker>
              <Text style={{ color: colors.inkSecondary }}>
                Paste an alert below. This build does not read your SMS inbox or monitor incoming
                messages.
              </Text>
            </CredCard>
          ) : (
            /* iOS Shortcuts Automation Guide */
            <CredCard accentCorners style={{ padding: 16, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} color={colors.income} />
                <Kicker color={colors.income}>iOS SHORTCUTS AUTOMATION</Kicker>
              </View>
              <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 14, color: colors.ink }}>
                Auto-trigger Kaasu when Bank SMS arrives
              </Text>
              <Text
                style={{
                  fontFamily: FONTS.sansRegular,
                  fontSize: 12.5,
                  lineHeight: 18,
                  color: colors.inkSecondary,
                }}
              >
                iOS blocks apps from reading SMS directly, so use Apple Shortcuts:
                {'\n'}1. Open Shortcuts → Automation → + → Message.
                {'\n'}2. Set &ldquo;Message Contains&rdquo; to debited (and a second one for
                credited).
                {'\n'}3. Add action: Open URL → {IOS_SHORTCUT_URL_TEMPLATE}[Shortcut Input].
              </Text>
              <NeoPopButton
                title="Share / Copy Shortcut URL"
                size="sm"
                variant="secondary"
                icon={<Share2 size={13} color={colors.ink} />}
                onPress={() =>
                  void Share.share({
                    message: IOS_SHORTCUT_URL_TEMPLATE,
                    title: 'Kaasu SMS Shortcut URL',
                  })
                }
              />
            </CredCard>
          )}

          {/* Android Pending Incoming Alerts */}
          {autoDetectAvailable && pendingAlerts.length > 0 && (
            <View style={{ gap: 8 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Kicker color={colors.warning}>DETECTED ALERTS ({pendingAlerts.length})</Kicker>
                <Pressable
                  onPress={() => {
                    getAndroidSmsBridge()?.clearPendingAlerts();
                    setPendingAlerts([]);
                  }}
                >
                  <Kicker color={colors.ink}>CLEAR ALL</Kicker>
                </Pressable>
              </View>
              {pendingAlerts.map((alert) => (
                <CredCard key={alert.id} style={{ padding: 14, gap: 10 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <CredBadge
                          label={alert.type === 'income' ? 'CREDITED' : 'DEBITED'}
                          tone={alert.type === 'income' ? 'success' : 'danger'}
                        />
                        {alert.bankName && (
                          <Kicker>
                            {alert.bankName}
                            {alert.last4 ? ` ••${alert.last4}` : ''}
                          </Kicker>
                        )}
                      </View>
                      <Text
                        style={{
                          fontFamily: FONTS.sansSemiBold,
                          fontSize: 14.5,
                          color: colors.ink,
                          marginTop: 6,
                        }}
                      >
                        ₹{alert.amountRupees} · {alert.description}
                      </Text>
                      <Text
                        style={{
                          fontFamily: FONTS.monoMedium,
                          fontSize: 10.5,
                          color: colors.inkMuted,
                          marginTop: 2,
                        }}
                      >
                        {alert.matchedAccountName
                          ? `Matched: ${alert.matchedAccountName}`
                          : 'Bank not auto-matched — pick on review'}
                      </Text>
                    </View>
                    <Pressable hitSlop={8} onPress={() => handleDismissPending(alert.id)}>
                      <X size={15} color={colors.inkMuted} />
                    </Pressable>
                  </View>
                  <NeoPopButton
                    title="Review, Pick Category & Save"
                    size="sm"
                    onPress={() => handleReviewAlert(alert, true)}
                  />
                </CredCard>
              ))}
            </View>
          )}

          {/* Android Scanned Recent Inbox Alerts */}
          {autoDetectAvailable && scannedAlerts.length > 0 && (
            <View style={{ gap: 8 }}>
              <Kicker>RECENT INBOX MATCHES ({scannedAlerts.length})</Kicker>
              {scannedAlerts.slice(0, 15).map((alert) => (
                <CredCard key={alert.id} style={{ padding: 14, gap: 8 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <CredBadge
                      label={alert.type === 'income' ? 'CREDITED' : 'DEBITED'}
                      tone={alert.type === 'income' ? 'success' : 'danger'}
                    />
                    <Text style={{ fontFamily: FONTS.monoBold, fontSize: 14, color: colors.ink }}>
                      ₹{alert.amountRupees}
                    </Text>
                  </View>
                  <Text
                    style={{ fontFamily: FONTS.sansSemiBold, fontSize: 13.5, color: colors.ink }}
                  >
                    {alert.description}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={{ fontFamily: FONTS.monoMedium, fontSize: 10.5, color: colors.inkMuted }}
                  >
                    {alert.matchedAccountName
                      ? `Account: ${alert.matchedAccountName}`
                      : alert.bankName
                        ? `Detected: ${alert.bankName}${alert.last4 ? ` ••${alert.last4}` : ''}`
                        : alert.sender}
                  </Text>
                  <NeoPopButton
                    title="Prefill & Log"
                    size="sm"
                    variant="secondary"
                    onPress={() => handleReviewAlert(alert, false)}
                  />
                </CredCard>
              ))}
            </View>
          )}

          {/* Universal Paste & Parse Bank SMS (Android + iOS) */}
          <CredCard style={{ padding: 16, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MessageSquareText size={14} color={colors.ink} />
              <Kicker>PASTE & PARSE BANK SMS</Kicker>
            </View>
            <TextInput
              multiline
              value={smsInput}
              onChangeText={setSmsInput}
              placeholder="Paste any HDFC / SBI / ICICI / UPI debit or credit SMS here..."
              placeholderTextColor={colors.inkMuted}
              textAlignVertical="top"
              style={{
                minHeight: 96,
                borderWidth: 1,
                borderColor: colors.borderStrong,
                backgroundColor: colors.bg,
                color: colors.ink,
                fontFamily: FONTS.monoMedium,
                fontSize: 12,
                lineHeight: 18,
                padding: 12,
              }}
            />

            {liveParsed ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: liveParsed.type === 'income' ? colors.income : colors.borderStrong,
                  backgroundColor: colors.bg,
                  padding: 12,
                  gap: 6,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <CredBadge
                    label={liveParsed.type === 'income' ? 'CREDITED · INCOME' : 'DEBITED · EXPENSE'}
                    tone={liveParsed.type === 'income' ? 'success' : 'danger'}
                  />
                  <Text style={{ fontFamily: FONTS.monoBold, fontSize: 16, color: colors.ink }}>
                    ₹{liveParsed.amountRupees}
                  </Text>
                </View>
                <Text style={{ fontFamily: FONTS.sansSemiBold, fontSize: 13.5, color: colors.ink }}>
                  {liveParsed.description}
                </Text>
                <Text
                  style={{ fontFamily: FONTS.monoMedium, fontSize: 10.5, color: colors.inkMuted }}
                >
                  {liveMatchedAccount
                    ? `Matched Account: ${liveMatchedAccount.name}`
                    : liveParsed.bankName
                      ? `Bank: ${liveParsed.bankName}${liveParsed.last4 ? ` ••${liveParsed.last4}` : ''} (pick account next)`
                      : 'Bank not detected — pick account next'}
                </Text>
              </View>
            ) : smsInput.trim().length >= 10 ? (
              <Text style={{ fontFamily: FONTS.monoMedium, fontSize: 11, color: colors.inkMuted }}>
                No debit/credit INR transaction detected yet (OTPs & declined alerts are ignored).
              </Text>
            ) : null}

            <NeoPopButton
              title="Open Prefilled Entry"
              onPress={handleUseParsedSms}
              disabled={!liveParsed}
            />
          </CredCard>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
