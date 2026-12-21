export interface WebPickedContact {
  name?: string;
  phone?: string;
  email?: string;
}

interface NavigatorWithContacts extends Navigator {
  contacts?: {
    select: (
      properties: Array<'name' | 'tel' | 'email'>,
      options?: { multiple?: boolean },
    ) => Promise<Array<{ name?: string[]; tel?: string[]; email?: string[] }>>;
  };
}

export function cleanContactPhone(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || undefined;
}

export function supportsWebContactPicker(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as NavigatorWithContacts;
  return Boolean(nav.contacts && typeof nav.contacts.select === 'function');
}

export async function pickWebContact(): Promise<WebPickedContact | null> {
  const nav = navigator as NavigatorWithContacts;
  if (!nav.contacts?.select) return null;
  const selected = await nav.contacts.select(['name', 'tel', 'email'], { multiple: false });
  const first = selected?.[0];
  if (!first) return null;
  return {
    name: first.name?.[0]?.trim() || undefined,
    phone: cleanContactPhone(first.tel?.[0]),
    email: first.email?.[0]?.trim() || undefined,
  };
}

/**
 * Parses a standard .vcf (vCard) file as a desktop fallback when the browser
 * Contact Picker API is not available.
 */
export function parseVCardText(rawVcf: string): WebPickedContact | null {
  const unfolded = rawVcf.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const fnMatch = unfolded.match(/^FN(?:;[^:]*)?:(.+)$/im);
  const telMatch = unfolded.match(/^TEL(?:;[^:]*)?:(.+)$/im);
  const emailMatch = unfolded.match(/^EMAIL(?:;[^:]*)?:(.+)$/im);

  const name = fnMatch?.[1]?.trim() || undefined;
  const phone = cleanContactPhone(telMatch?.[1]);
  const email = emailMatch?.[1]?.trim() || undefined;

  if (!name && !phone && !email) return null;
  return { name, phone, email };
}
