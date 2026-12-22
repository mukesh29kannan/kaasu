'use client';

import * as React from 'react';
import {
  Check,
  Copy,
  Instagram,
  Mail,
  MessageCircle,
  MessageSquare,
  Send,
  Share2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, SheetDialogContent } from '@/components/ui/dialog';
import { FieldLabel, Input, Textarea } from '@/components/ui/input';
import { MoneyDisplay } from '@/components/ui/money-display';
import { ContactPickerButton } from '@/components/people/contact-picker-button';
import { useQuickActions } from '@/components/layout/quick-action-context';
import { useKaasuVibe } from '@/lib/copy/use-kaasu-vibe';
import type { KaasuVibe } from '@/lib/copy/tanglish';
import { apiFetch } from '@/lib/api/client';
import {
  buildMailtoUrl,
  buildPaymentReminderMessage,
  buildPaymentReminderSubject,
  buildSmsUrl,
  buildTelegramUrl,
  buildWhatsAppUrl,
  INSTAGRAM_DIRECT_WEB_URL,
  normalizeWhatsAppPhone,
  type PaymentReminderTarget,
} from '@/lib/reminders/payment-reminder';
import { markPersonReminded } from '@/lib/reminders/reminder-storage';

export function PaymentReminderDialog({
  target,
  onClose,
}: {
  target: PaymentReminderTarget | null;
  onClose: () => void;
}) {
  const { triggerRefresh } = useQuickActions();
  const { vibe: appVibe } = useKaasuVibe();
  const [messageVibe, setMessageVibe] = React.useState<KaasuVibe>(appVibe);
  const [message, setMessage] = React.useState('');
  const [phoneInput, setPhoneInput] = React.useState('');
  const [savingPhone, setSavingPhone] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!target) return;
    setMessageVibe(appVibe);
    setMessage(buildPaymentReminderMessage(target, appVibe));
    setPhoneInput(target.phone ?? '');
    setCopied(false);
  }, [target, appVibe]);

  if (!target) return null;

  const normalizedPhone = normalizeWhatsAppPhone(phoneInput);
  const phoneChanged =
    Boolean(target.personId) && phoneInput.trim() !== (target.phone ?? '').trim();
  const subject = buildPaymentReminderSubject(target, messageVibe);

  const handleSwitchVibe = (nextVibe: KaasuVibe) => {
    setMessageVibe(nextVibe);
    setMessage(buildPaymentReminderMessage(target, nextVibe));
  };
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyMessage = async (toastText = 'Reminder message copied') => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      toast.success(toastText);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy message');
    }
  };

  const handleSavePhone = async () => {
    if (!target.personId) return;
    setSavingPhone(true);
    try {
      await apiFetch(`/api/people/${target.personId}`, {
        method: 'PATCH',
        body: JSON.stringify({ phone: phoneInput.trim() }),
      });
      toast.success('Phone number saved');
      triggerRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save phone number');
    } finally {
      setSavingPhone(false);
    }
  };

  const openExternal = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const markHandled = () => {
    if (target.personId) {
      void markPersonReminded(target.personId)
        .then(() => triggerRefresh())
        .catch(() => toast.error('Could not sync reminder history.'));
    }
  };

  const handleWhatsApp = () => {
    openExternal(buildWhatsAppUrl(message, phoneInput));
  };

  const handleInstagram = async () => {
    await copyMessage('Message copied — paste it in Instagram DM');
    openExternal(INSTAGRAM_DIRECT_WEB_URL);
  };

  const handleTelegram = () => {
    openExternal(buildTelegramUrl(message));
  };

  const handleEmail = () => {
    window.location.href = buildMailtoUrl(subject, message, target.email);
  };

  const handleSms = () => {
    window.location.href = buildSmsUrl(message, phoneInput);
  };

  const handleWebShare = async () => {
    try {
      await navigator.share({ title: subject, text: message });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetDialogContent
        systemTag="Payment Reminder"
        title={`Remind ${target.personName}`}
        subtitle={
          normalizedPhone
            ? `Direct chat ready for +${normalizedPhone}`
            : 'No phone number set — enter/pick one for direct chat, or pick a contact inside WhatsApp.'
        }
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 border border-border bg-background px-4 py-3">
            <div>
              <p className="editorial-eyebrow">Pending Amount</p>
              <MoneyDisplay
                paise={target.totalRemainingPaise}
                tone="info"
                className="mt-1 block text-xl font-semibold"
              />
            </div>
            <div className="flex flex-col items-end gap-1">
              {normalizedPhone ? (
                <Badge variant="success">Direct Chat Ready</Badge>
              ) : (
                <Badge variant="mono">Pick Contact</Badge>
              )}
              {target.email && (
                <span className="font-mono text-[10px] text-foreground-muted">{target.email}</span>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <FieldLabel htmlFor="reminder-phone">WhatsApp / SMS Phone Number</FieldLabel>
            <div className="flex items-center gap-2">
              <Input
                id="reminder-phone"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+91 98765 43210 (optional)"
                className="font-mono text-xs"
              />
              <ContactPickerButton
                label="Contacts"
                onSelect={(picked) => {
                  if (picked.phone) setPhoneInput(picked.phone);
                  else toast.error('Selected contact has no phone number');
                }}
              />
            </div>
            {phoneChanged && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={savingPhone}
                onClick={() => void handleSavePhone()}
              >
                <Check className="h-3.5 w-3.5" />
                Save number to {target.personName}
              </Button>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <FieldLabel htmlFor="reminder-message" className="mb-0">
                Prefilled Message (Editable)
              </FieldLabel>
              <div className="inline-flex border border-border bg-background p-0.5">
                {(['classic', 'tanglish'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => handleSwitchVibe(v)}
                    className={`px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] transition-colors ${
                      messageVibe === v
                        ? 'bg-foreground text-background'
                        : 'text-foreground-muted hover:text-foreground'
                    }`}
                  >
                    {v === 'classic' ? 'English' : 'Tanglish'}
                  </button>
                ))}
              </div>
            </div>
            <Textarea
              id="reminder-message"
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="font-mono text-xs leading-relaxed"
            />
          </div>

          {target.personId && (
            <Button type="button" variant="outline" className="w-full" onClick={markHandled}>
              Mark follow-up handled
            </Button>
          )}
          <p className="text-xs text-foreground-muted">
            Sharing opens another app; Kaasu does not verify delivery. Mark it handled only after
            following up.
          </p>
          <Button type="button" variant="primary" className="w-full" onClick={handleWhatsApp}>
            <MessageCircle className="h-4 w-4" />
            {normalizedPhone
              ? `Open ${target.personName}'s WhatsApp Chat`
              : 'Send via WhatsApp (Select Contact)'}
          </Button>

          <div className="grid grid-cols-2 gap-2.5">
            <Button type="button" variant="secondary" size="sm" onClick={handleInstagram}>
              <Instagram className="h-3.5 w-3.5" />
              Instagram DM
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleEmail}>
              <Mail className="h-3.5 w-3.5" />
              Email{target.email ? '' : ' (Pick)'}
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleTelegram}>
              <Send className="h-3.5 w-3.5" />
              Telegram
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleSms}>
              <MessageSquare className="h-3.5 w-3.5" />
              SMS / Text
            </Button>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => void copyMessage()}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Text'}
            </Button>
            {canNativeShare && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => void handleWebShare()}
              >
                <Share2 className="h-3.5 w-3.5" />
                More Apps
              </Button>
            )}
          </div>
        </div>
      </SheetDialogContent>
    </Dialog>
  );
}
