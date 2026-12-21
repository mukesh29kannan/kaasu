'use client';

import * as React from 'react';
import { BookUser } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  parseVCardText,
  pickWebContact,
  supportsWebContactPicker,
  type WebPickedContact,
} from '@/lib/contacts/web-contact-picker';

export function ContactPickerButton({
  onSelect,
  label = 'Select from Contact List',
  size = 'sm',
  className,
}: {
  onSelect: (contact: WebPickedContact) => void;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [picking, setPicking] = React.useState(false);

  const handleClick = async () => {
    if (supportsWebContactPicker()) {
      setPicking(true);
      try {
        const picked = await pickWebContact();
        if (picked) {
          onSelect(picked);
          toast.success(`Imported ${picked.name || 'contact'}`);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not access contacts');
      } finally {
        setPicking(false);
      }
      return;
    }

    // Desktop browsers without navigator.contacts fall back to selecting a .vcf vCard
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseVCardText(text);
      if (!parsed) {
        toast.error('Could not read contact details from that file');
        return;
      }
      onSelect(parsed);
      toast.success(`Imported ${parsed.name || 'contact'}`);
    } catch {
      toast.error('Failed to read contact file');
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".vcf,text/vcard,text/x-vcard"
        className="hidden"
        onChange={handleFileChange}
      />
      <Button
        type="button"
        variant="secondary"
        size={size}
        loading={picking}
        onClick={() => void handleClick()}
        className={className}
      >
        <BookUser className="h-3.5 w-3.5" />
        {label}
      </Button>
    </>
  );
}
