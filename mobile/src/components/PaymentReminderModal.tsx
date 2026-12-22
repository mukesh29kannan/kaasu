import * as React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  BookUser,
  Check,
  Mail,
  MessageCircle,
  MessageSquare,
  Send,
  Share2,
  X,
} from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { CredBadge, EditorialHeading, Kicker, MoneyText, NeoPopButton } from '@/components/CredUI';
import { apiFetch } from '@/lib/api';
import { pickNativeContact } from '@/lib/contacts-picker';
import {
  buildPaymentReminderMessage,
  buildPaymentReminderSubject,
  normalizeWhatsAppPhone,
  openEmailReminder,
  openSmsReminder,
  openTelegramReminder,
  openWhatsAppReminder,
  shareReminderViaSystemSheet,
  type PaymentReminderTarget,
} from '@/lib/payment-reminder';
import { markPersonReminded } from '@/lib/reminder-storage';
import type { KaasuVibe } from '@/lib/tanglish';
import { FONTS } from '@/theme/tokens';

export function PaymentReminderModal({
  target,
  onClose,
}: {
  target: PaymentReminderTarget | null;
  onClose: () => void;
}) {
  const { colors, vibe: appVibe, showToast, triggerRefresh } = useApp();
  const [messageVibe, setMessageVibe] = React.useState<KaasuVibe>(appVibe);
  const [message, setMessage] = React.useState('');
  const [phoneInput, setPhoneInput] = React.useState('');
  const [savingPhone, setSavingPhone] = React.useState(false);

  React.useEffect(() => {
    if (!target) return;
    setMessageVibe(appVibe);
    setMessage(buildPaymentReminderMessage(target, appVibe));
    setPhoneInput(target.phone ?? '');
  }, [target, appVibe]);

  if (!target) return null;

  const normalizedPhone = normalizeWhatsAppPhone(phoneInput);
  const phoneChanged =
    Boolean(target.personId) && phoneInput.trim() !== (target.phone ?? '').trim();
  const subject = buildPaymentReminderSubject(target, messageVibe);

  function handleSwitchVibe(nextVibe: KaasuVibe) {
    if (!target) return;
    setMessageVibe(nextVibe);
    setMessage(buildPaymentReminderMessage(target, nextVibe));
  }

  async function handlePickContactPhone() {
    try {
      const picked = await pickNativeContact();
      if (!picked?.phone) {
        if (picked) showToast('Selected contact has no phone number', 'danger');
        return;
      }
      setPhoneInput(picked.phone);
      showToast(`Phone set to ${picked.phone}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open contacts', 'danger');
    }
  }

  async function handleSavePhoneToPerson() {
    if (!target?.personId) return;
    setSavingPhone(true);
    try {
      await apiFetch(`/api/people/${target.personId}`, {
        method: 'PATCH',
        body: JSON.stringify({ phone: phoneInput.trim() }),
      });
      showToast('Phone number saved');
      triggerRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save phone number', 'danger');
    } finally {
      setSavingPhone(false);
    }
  }

  function markHandled() {
    if (target?.personId) {
      void markPersonReminded(target.personId)
        .then(() => {
          showToast('Follow-up marked handled');
          triggerRefresh();
        })
        .catch(() => showToast('Could not sync reminder history.', 'danger'));
    }
  }

  async function handleWhatsApp() {
    const ok = await openWhatsAppReminder(message, phoneInput);
    if (!ok) {
      showToast('Could not open WhatsApp on this device', 'danger');
    }
  }

  async function handleEmail() {
    const ok = await openEmailReminder(subject, message, target?.email);
    if (!ok) {
      showToast('No email app available on this device', 'danger');
    }
  }

  async function handleSms() {
    const ok = await openSmsReminder(message, phoneInput);
    if (!ok) {
      showToast('Could not open Messages app', 'danger');
    }
  }

  async function handleTelegram() {
    const ok = await openTelegramReminder(message);
    if (!ok) {
      showToast('Could not open Telegram', 'danger');
    }
  }

  async function handleShare() {
    try {
      await shareReminderViaSystemSheet(subject, message);
    } catch {
      showToast('Could not open share sheet', 'danger');
    }
  }

  const secondaryChannels = [
    {
      label: 'Instagram / More',
      sub: 'Share sheet & copy',
      icon: Share2,
      onPress: () => void handleShare(),
    },
    {
      label: target.email ? 'Email' : 'Email (Pick)',
      sub: target.email || 'Choose recipient',
      icon: Mail,
      onPress: () => void handleEmail(),
    },
    {
      label: 'Telegram',
      sub: 'Prefilled message',
      icon: Send,
      onPress: () => void handleTelegram(),
    },
    {
      label: normalizedPhone ? 'SMS' : 'SMS (Pick)',
      sub: normalizedPhone ? `+${normalizedPhone}` : 'Choose contact',
      icon: MessageSquare,
      onPress: () => void handleSms(),
    },
  ];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.72)' }}
      >
        <View
          style={{
            maxHeight: '92%',
            backgroundColor: colors.surface,
            borderTopWidth: 1,
            borderColor: colors.borderStrong,
          }}
        >
          {/* Sheet Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 18,
              paddingVertical: 15,
              borderBottomWidth: 1,
              borderColor: colors.divider,
            }}
          >
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Kicker>PAYMENT REMINDER</Kicker>
              <EditorialHeading size={21} style={{ marginTop: 2 }}>
                Remind {target.personName}
              </EditorialHeading>
            </View>
            <Pressable
              onPress={onClose}
              style={{
                width: 36,
                height: 36,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 38 }}
            keyboardShouldPersistTaps="handled"
          >
            {/* Pending Amount & Contact Status */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.bg,
                padding: 14,
                gap: 10,
              }}
            >
              <View>
                <Kicker color={colors.income}>PENDING AMOUNT</Kicker>
                <MoneyText paise={target.totalRemainingPaise} tone="income" size={20} />
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <CredBadge
                  label={normalizedPhone ? 'DIRECT CHAT' : 'PICK CONTACT'}
                  tone={normalizedPhone ? 'success' : 'muted'}
                />
                <Text
                  style={{
                    fontFamily: FONTS.monoMedium,
                    fontSize: 10,
                    color: colors.inkMuted,
                  }}
                >
                  {normalizedPhone ? `+${normalizedPhone}` : 'No number set'}
                </Text>
              </View>
            </View>

            {/* Recipient Phone Number (Editable + Pick from Contacts) */}
            <View style={{ gap: 6 }}>
              <Kicker>WHATSAPP / SMS NUMBER</Kicker>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={phoneInput}
                  onChangeText={setPhoneInput}
                  keyboardType="phone-pad"
                  placeholder="+91 98765 43210 (optional)"
                  placeholderTextColor={colors.inkMuted}
                  style={{
                    flex: 1,
                    height: 44,
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.bg,
                    color: colors.ink,
                    fontFamily: FONTS.monoMedium,
                    fontSize: 13,
                    paddingHorizontal: 12,
                  }}
                />
                <Pressable
                  onPress={() => void handlePickContactPhone()}
                  accessibilityLabel="Pick from contacts"
                  style={{
                    height: 44,
                    paddingHorizontal: 12,
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.bg,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <BookUser size={15} color={colors.ink} />
                  <Text style={{ fontFamily: FONTS.monoBold, fontSize: 10, color: colors.ink }}>
                    CONTACTS
                  </Text>
                </Pressable>
              </View>
              {phoneChanged && (
                <NeoPopButton
                  title="Save Number to Person"
                  size="sm"
                  variant="secondary"
                  loading={savingPhone}
                  onPress={() => void handleSavePhoneToPerson()}
                  icon={<Check size={13} color={colors.ink} />}
                />
              )}
            </View>

            {/* Editable Prefilled Message */}
            <View style={{ gap: 6 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Kicker>PREFILLED MESSAGE (EDITABLE)</Kicker>
                <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: colors.border }}>
                  {(['classic', 'tanglish'] as const).map((v) => {
                    const active = messageVibe === v;
                    return (
                      <Pressable
                        key={v}
                        onPress={() => handleSwitchVibe(v)}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          backgroundColor: active ? colors.ink : colors.bg,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: FONTS.monoBold,
                            fontSize: 9.5,
                            color: active ? colors.bg : colors.inkMuted,
                          }}
                        >
                          {v === 'classic' ? 'EN' : 'TANGLISH'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <TextInput
                multiline
                value={message}
                onChangeText={setMessage}
                textAlignVertical="top"
                style={{
                  minHeight: 140,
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
            </View>

            {target.personId && (
              <NeoPopButton
                title="Mark follow-up handled"
                variant="secondary"
                onPress={markHandled}
              />
            )}
            <Text style={{ fontSize: 12, color: colors.inkSecondary }}>
              Sharing opens another app. Kaasu cannot verify delivery.
            </Text>
            {/* Primary WhatsApp Action */}
            <NeoPopButton
              title={
                normalizedPhone
                  ? `Open ${target.personName}'s WhatsApp`
                  : 'WhatsApp (Select Contact)'
              }
              onPress={() => void handleWhatsApp()}
              icon={<MessageCircle size={16} color={colors.primaryInk} />}
            />

            {/* Other Messaging Apps Grid */}
            <View style={{ gap: 8 }}>
              <Kicker>OR SEND VIA OTHER APPS</Kicker>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {secondaryChannels.map((ch) => {
                  const Icon = ch.icon;
                  return (
                    <Pressable
                      key={ch.label}
                      onPress={ch.onPress}
                      style={({ pressed }) => ({
                        width: '48.5%',
                        borderWidth: 1,
                        borderColor: colors.borderStrong,
                        backgroundColor: pressed ? colors.surfaceElevated : colors.bg,
                        padding: 12,
                        gap: 4,
                      })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                        <Icon size={14} color={colors.ink} />
                        <Text
                          numberOfLines={1}
                          style={{
                            fontFamily: FONTS.sansSemiBold,
                            fontSize: 12.5,
                            color: colors.ink,
                            flex: 1,
                          }}
                        >
                          {ch.label}
                        </Text>
                      </View>
                      <Text
                        numberOfLines={1}
                        style={{
                          fontFamily: FONTS.monoMedium,
                          fontSize: 9.5,
                          color: colors.inkMuted,
                        }}
                      >
                        {ch.sub}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
