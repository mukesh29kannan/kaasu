import { Platform } from 'react-native';
import * as Contacts from 'expo-contacts';

export interface PickedContact {
  name: string;
  phone?: string;
  email?: string;
}

function cleanPhone(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || undefined;
}

/**
 * Opens the native iOS / Android Contact Picker and returns the chosen contact's
 * name, primary phone number, and primary email address.
 * Returns null if the user cancels. Throws on denied permission.
 */
export async function pickNativeContact(): Promise<PickedContact | null> {
  if (Platform.OS === 'android') {
    const { status } = await Contacts.requestPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('Contacts permission is required to select from your contact list.');
    }
  }

  const contact = await Contacts.presentContactPickerAsync();
  if (!contact) return null;

  const fullName =
    contact.name?.trim() ||
    [contact.firstName, contact.lastName].filter(Boolean).join(' ').trim() ||
    '';

  const primaryPhone =
    contact.phoneNumbers?.find((p) => p.isPrimary)?.number ||
    contact.phoneNumbers?.[0]?.number;
  const primaryEmail =
    contact.emails?.find((e) => e.isPrimary)?.email || contact.emails?.[0]?.email;

  return {
    name: fullName,
    phone: cleanPhone(primaryPhone),
    email: primaryEmail?.trim() || undefined,
  };
}
