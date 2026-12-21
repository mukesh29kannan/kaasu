import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { ExtensionStorage } from '@bacons/apple-targets';
import { calculateCreditCardSummary, formatPaise, getIstNow } from '@/lib/paise';
import { getVaultTier } from '@/lib/tanglish';
import type { DashboardSummaryDTO } from '@/types/finance';

const WIDGET_SNAPSHOT_KEY = 'kaasu_widget_snapshot';
const WIDGET_KEYCHAIN_SERVICE = 'in.kaasu.widget';
const WIDGET_PRIVACY_KEY = 'kaasu_widget_hide_balances';
const WIDGET_KIND = 'KaasuVaultWidget';
const DEFAULT_APP_GROUP = 'group.in.kaasu.native';

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

interface ProvisionedInfo {
  appGroups: string[];
  keychainGroups: string[];
  teamPrefix: string | null;
}

let cachedProvisioned: ProvisionedInfo | null = null;
let lastSyncInfo: {
  channel: 'app-group+keychain' | 'keychain' | 'app-group' | 'none';
  updatedAt: string | null;
} = {
  channel: 'none',
  updatedAt: null,
};

export interface WidgetSnapshotPayload {
  balanceText: string;
  tier: string;
  incomeText: string;
  spentText: string;
  cardDueText: string;
  hasCardDue: boolean;
  updatedAt: string;
  isSignedIn: boolean;
}

function decodeBase64ToLatin1(input: string): string {
  const clean = input.replace(/[^A-Za-z0-9+/=]/g, '');
  let output = '';
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_ALPHABET.indexOf(clean[i] ?? '');
    const c2 = BASE64_ALPHABET.indexOf(clean[i + 1] ?? '');
    const c3 = clean[i + 2] === '=' ? -1 : BASE64_ALPHABET.indexOf(clean[i + 2] ?? '');
    const c4 = clean[i + 3] === '=' ? -1 : BASE64_ALPHABET.indexOf(clean[i + 3] ?? '');
    if (c1 < 0 || c2 < 0) break;

    const b1 = (c1 << 2) | (c2 >> 4);
    output += String.fromCharCode(b1 & 0xff);

    if (c3 >= 0) {
      const b2 = ((c2 & 0x0f) << 4) | (c3 >> 2);
      output += String.fromCharCode(b2 & 0xff);
    }
    if (c4 >= 0) {
      const b3 = ((c3 & 0x03) << 6) | c4;
      output += String.fromCharCode(b3 & 0xff);
    }
  }
  return output;
}

function extractPlistStringArray(xml: string, key: string): string[] {
  const escaped = key.replace(/\./g, '\\.');
  const values = new Set<string>();

  const arrayMatch = xml.match(
    new RegExp(`<key>\\s*${escaped}\\s*</key>\\s*<array>([\\s\\S]*?)</array>`),
  );
  if (arrayMatch?.[1]) {
    const stringRegex = /<string>\s*([^<]+?)\s*<\/string>/g;
    let m: RegExpExecArray | null = stringRegex.exec(arrayMatch[1]);
    while (m) {
      if (m[1]) values.add(m[1].trim());
      m = stringRegex.exec(arrayMatch[1]);
    }
  }

  const singleMatch = xml.match(
    new RegExp(`<key>\\s*${escaped}\\s*</key>\\s*<string>\\s*([^<]+?)\\s*</string>`),
  );
  if (singleMatch?.[1]) {
    values.add(singleMatch[1].trim());
  }

  return Array.from(values);
}

function extractProvisioningInfo(rawText: string): ProvisionedInfo {
  const plistStart = rawText.indexOf('<plist');
  const plistEnd = rawText.indexOf('</plist>');
  if (plistStart === -1 || plistEnd === -1 || plistEnd <= plistStart) {
    return { appGroups: [], keychainGroups: [], teamPrefix: null };
  }
  const xml = rawText.slice(plistStart, plistEnd + '</plist>'.length);

  const appGroups = extractPlistStringArray(xml, 'com.apple.security.application-groups');
  const rawKeychainGroups = extractPlistStringArray(xml, 'keychain-access-groups');

  let teamPrefix: string | null = null;
  const appIdPrefixes = extractPlistStringArray(xml, 'ApplicationIdentifierPrefix');
  const teamIds = extractPlistStringArray(xml, 'TeamIdentifier');
  const appIdentifiers = extractPlistStringArray(xml, 'application-identifier');

  const candidatePrefix = appIdPrefixes[0] || teamIds[0] || appIdentifiers[0]?.split('.')[0] || null;
  if (candidatePrefix) {
    teamPrefix = candidatePrefix.replace(/\.+$/, '');
  }

  const keychainGroups = new Set<string>();
  for (const grp of rawKeychainGroups) {
    if (!grp || grp.endsWith('.*') || grp === '*') continue;
    const expanded = teamPrefix ? grp.replace(/\$\(AppIdentifierPrefix\)/g, `${teamPrefix}.`) : grp;
    if (!expanded.includes('$(')) {
      keychainGroups.add(expanded);
    }
  }

  return {
    appGroups,
    keychainGroups: Array.from(keychainGroups),
    teamPrefix,
  };
}

async function readProvisionedInfo(): Promise<ProvisionedInfo> {
  if (cachedProvisioned !== null) {
    return cachedProvisioned;
  }
  if (Platform.OS !== 'ios' || !FileSystem.bundleDirectory) {
    cachedProvisioned = { appGroups: [], keychainGroups: [], teamPrefix: null };
    return cachedProvisioned;
  }
  try {
    const profileUri = `${FileSystem.bundleDirectory}embedded.mobileprovision`;
    const base64 = await FileSystem.readAsStringAsync(profileUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const decoded = decodeBase64ToLatin1(base64);
    cachedProvisioned = extractProvisioningInfo(decoded);
  } catch {
    cachedProvisioned = { appGroups: [], keychainGroups: [], teamPrefix: null };
  }
  return cachedProvisioned;
}

async function getAppGroupIds(): Promise<string[]> {
  const ids = new Set<string>();
  const info = await readProvisionedInfo();

  // 1. Exact runtime App Groups provisioned by Xcode / AltStore / SideStore / Sideloadly / Cert
  for (const id of info.appGroups) {
    if (id) ids.add(id);
  }

  // 2. Configured entitlements from Expo config
  const configured = Constants.expoConfig?.ios?.entitlements?.[
    'com.apple.security.application-groups'
  ] as string[] | undefined;
  if (Array.isArray(configured)) {
    for (const id of configured) {
      if (typeof id === 'string' && id.trim()) ids.add(id.trim());
    }
  }

  // 3. Bundle-ID derived & default fallback groups
  if (Application.applicationId) {
    ids.add(`group.${Application.applicationId}`);
  }
  ids.add(DEFAULT_APP_GROUP);

  return Array.from(ids);
}

async function getKeychainAccessGroups(): Promise<string[]> {
  const groups = new Set<string>();
  const info = await readProvisionedInfo();

  for (const grp of info.keychainGroups) {
    groups.add(grp);
  }

  if (info.teamPrefix) {
    groups.add(`${info.teamPrefix}.in.kaasu.shared`);
    if (Application.applicationId) {
      groups.add(`${info.teamPrefix}.${Application.applicationId}`);
    }
    groups.add(`${info.teamPrefix}.in.kaasu.native`);
  }

  return Array.from(groups);
}

async function writeSnapshotToWidget(payload: WidgetSnapshotPayload): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const serialized = JSON.stringify(payload);
  const [groupIds, keychainGroups] = await Promise.all([
    getAppGroupIds(),
    getKeychainAccessGroups(),
  ]);

  let wroteAppGroup = false;
  for (const groupId of groupIds) {
    try {
      const storage = new ExtensionStorage(groupId);
      storage.set(WIDGET_SNAPSHOT_KEY, serialized);
      wroteAppGroup = true;
    } catch {
      // Ignore if suite is unavailable on this device
    }
  }

  // Channel 2: Shared iOS Keychain (works even on free Apple ID sideloads without App Groups!)
  let wroteKeychain = false;
  for (const accessGroup of keychainGroups) {
    try {
      await SecureStore.setItemAsync(WIDGET_SNAPSHOT_KEY, serialized, {
        keychainService: WIDGET_KEYCHAIN_SERVICE,
        accessGroup,
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      wroteKeychain = true;
    } catch {
      // Try next candidate group
    }
  }

  // Fallback default keychain write (no explicit accessGroup)
  if (!wroteKeychain) {
    try {
      await SecureStore.setItemAsync(WIDGET_SNAPSHOT_KEY, serialized, {
        keychainService: WIDGET_KEYCHAIN_SERVICE,
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      wroteKeychain = true;
    } catch {
      // Non-blocking
    }
  }

  lastSyncInfo = {
    channel:
      wroteAppGroup && wroteKeychain
        ? 'app-group+keychain'
        : wroteKeychain
          ? 'keychain'
          : wroteAppGroup
            ? 'app-group'
            : 'none',
    updatedAt: payload.updatedAt,
  };

  try {
    ExtensionStorage.reloadWidget(WIDGET_KIND);
  } catch {
    // Non-blocking
  }
  try {
    ExtensionStorage.reloadWidget();
  } catch {
    // Non-blocking
  }
}

export function getWidgetSyncStatus() {
  return lastSyncInfo;
}

export async function getHideWidgetBalances(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(WIDGET_PRIVACY_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function setHideWidgetBalances(hidden: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(WIDGET_PRIVACY_KEY, hidden ? '1' : '0');
  } catch {
    // Ignore storage error
  }
}

export async function syncDashboardToWidget(
  summary: DashboardSummaryDTO,
  showPaise: boolean,
): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const hidden = await getHideWidgetBalances();
  const cardSummary = calculateCreditCardSummary(summary.accounts);
  const ist = getIstNow();
  const hh = String(ist.getHours()).padStart(2, '0');
  const mm = String(ist.getMinutes()).padStart(2, '0');

  if (hidden) {
    await writeSnapshotToWidget({
      balanceText: '₹••••••',
      tier: 'PRIVACY MODE',
      incomeText: '₹••••',
      spentText: '₹••••',
      cardDueText: cardSummary.totalOutstandingPaise > 0 ? 'BILL DUE' : 'ALL CLEAR',
      hasCardDue: cardSummary.totalOutstandingPaise > 0,
      updatedAt: `SYNCED ${hh}:${mm}`,
      isSignedIn: true,
    });
    return;
  }

  const fmt = (paise: number) => formatPaise(paise, { showDecimals: showPaise });
  await writeSnapshotToWidget({
    balanceText: fmt(summary.totalAvailableBalancePaise),
    tier: getVaultTier(summary.totalAvailableBalancePaise),
    incomeText: formatPaise(summary.currentMonthIncomePaise, { showDecimals: false }),
    spentText: formatPaise(summary.currentMonthExpensePaise, { showDecimals: false }),
    cardDueText:
      cardSummary.totalOutstandingPaise > 0
        ? formatPaise(cardSummary.totalOutstandingPaise, { showDecimals: false })
        : 'ALL CLEAR',
    hasCardDue: cardSummary.totalOutstandingPaise > 0,
    updatedAt: `SYNCED ${hh}:${mm}`,
    isSignedIn: true,
  });
}

export function clearWidgetSnapshot(): void {
  void writeSnapshotToWidget({
    balanceText: '—',
    tier: 'KAASU VAULT',
    incomeText: '₹0',
    spentText: '₹0',
    cardDueText: 'ALL CLEAR',
    hasCardDue: false,
    updatedAt: 'OPEN APP',
    isSignedIn: false,
  });
}
