import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system';
import { ExtensionStorage } from '@bacons/apple-targets';
import { calculateCreditCardSummary, formatPaise, getIstNow } from '@/lib/paise';
import { getVaultTier } from '@/lib/tanglish';
import type { DashboardSummaryDTO } from '@/types/finance';

const WIDGET_SNAPSHOT_KEY = 'kaasu_widget_snapshot';
const WIDGET_PRIVACY_KEY = 'kaasu_widget_hide_balances';
const WIDGET_KIND = 'KaasuVaultWidget';
const DEFAULT_APP_GROUP = 'group.in.kaasu.native';

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

let cachedProvisionedGroups: string[] | null = null;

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

function extractAppGroupsFromProvisioningProfile(rawText: string): string[] {
  const plistStart = rawText.indexOf('<plist');
  const plistEnd = rawText.indexOf('</plist>');
  if (plistStart === -1 || plistEnd === -1 || plistEnd <= plistStart) {
    return [];
  }
  const xml = rawText.slice(plistStart, plistEnd + '</plist>'.length);
  const groups = new Set<string>();

  const arrayMatch = xml.match(
    /<key>\s*com\.apple\.security\.application-groups\s*<\/key>\s*<array>([\s\S]*?)<\/array>/,
  );
  if (arrayMatch?.[1]) {
    const stringRegex = /<string>\s*([^<]+?)\s*<\/string>/g;
    let m: RegExpExecArray | null = stringRegex.exec(arrayMatch[1]);
    while (m) {
      if (m[1]) groups.add(m[1].trim());
      m = stringRegex.exec(arrayMatch[1]);
    }
  }

  const singleMatch = xml.match(
    /<key>\s*com\.apple\.security\.application-groups\s*<\/key>\s*<string>\s*([^<]+?)\s*<\/string>/,
  );
  if (singleMatch?.[1]) {
    groups.add(singleMatch[1].trim());
  }

  return Array.from(groups);
}

async function readProvisionedAppGroups(): Promise<string[]> {
  if (cachedProvisionedGroups !== null) {
    return cachedProvisionedGroups;
  }
  if (Platform.OS !== 'ios' || !FileSystem.bundleDirectory) {
    cachedProvisionedGroups = [];
    return cachedProvisionedGroups;
  }
  try {
    const profileUri = `${FileSystem.bundleDirectory}embedded.mobileprovision`;
    const base64 = await FileSystem.readAsStringAsync(profileUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const decoded = decodeBase64ToLatin1(base64);
    cachedProvisionedGroups = extractAppGroupsFromProvisioningProfile(decoded);
  } catch {
    cachedProvisionedGroups = [];
  }
  return cachedProvisionedGroups;
}

async function getAppGroupIds(): Promise<string[]> {
  const ids = new Set<string>();

  // 1. Exact runtime App Groups provisioned by Xcode / AltStore / SideStore / Sideloadly / Cert
  const provisioned = await readProvisionedAppGroups();
  for (const id of provisioned) {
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

async function writeSnapshotToWidget(payload: WidgetSnapshotPayload): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const serialized = JSON.stringify(payload);
  const groupIds = await getAppGroupIds();

  for (const groupId of groupIds) {
    try {
      const storage = new ExtensionStorage(groupId);
      storage.set(WIDGET_SNAPSHOT_KEY, serialized);
    } catch {
      // Ignore if suite is unavailable in simulator/dev environments
    }
  }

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
