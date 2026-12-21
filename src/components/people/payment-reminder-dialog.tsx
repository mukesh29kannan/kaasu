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
import { FieldLabel, Textarea } from '@/components/ui/input';
import { MoneyDisplay } from '@/components/ui/money-display';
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

export function PaymentReminderDialog({
  target,
  onClose,
}: {
  target: PaymentReminderTarget | null;
  onClose: () => void;
}) {
  const [message, setMessage] = React.useState('');
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!target) return;
    setMessage(buildPaymentReminderMessage(target));
    setCopied(false);
  }, [target]);

  if (!target) return null;

  const normalizedPhone = normalizeWhatsAppPhone(target.phone);
  const subject = buildPaymentReminderSubject(target);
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

  const openExternal = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleWhatsApp = () => {
    openExternal(buildWhatsAppUrl(message, target.phone));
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
    window.location.href = buildSmsUrl(message, target.phone);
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
            : 'No phone number saved — choose recipient in WhatsApp or another app.'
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

          <div>
            <FieldLabel htmlFor="reminder-message">Prefilled Message (Editable)</FieldLabel>
            <Textarea
              id="reminder-message"
              rows={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="font-mono text-xs leading-relaxed"
            />
          </div>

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
