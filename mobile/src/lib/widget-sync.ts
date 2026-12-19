import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { ExtensionStorage } from '@bacons/apple-targets';
import { calculateCreditCardSummary, formatPaise, getIstNow } from '@/lib/paise';
import { getVaultTier } from '@/lib/tanglish';
import type { DashboardSummaryDTO } from '@/types/finance';

const WIDGET_SNAPSHOT_KEY = 'kaasu_widget_snapshot';
const WIDGET_PRIVACY_KEY = 'kaasu_widget_hide_balances';
const DEFAULT_APP_GROUP = 'group.in.kaasu.native';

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

function getAppGroupIds(): string[] {
  const ids = new Set<string>([DEFAULT_APP_GROUP]);
  if (Application.applicationId) {
    ids.add(`group.${Application.applicationId}`);
  }
  return Array.from(ids);
}

function writeSnapshotToWidget(payload: WidgetSnapshotPayload) {
  if (Platform.OS !== 'ios') return;
  const serialized = JSON.stringify(payload);
  for (const groupId of getAppGroupIds()) {
    try {
      const storage = new ExtensionStorage(groupId);
      storage.set(WIDGET_SNAPSHOT_KEY, serialized);
    } catch {
      // Ignore if suite is unavailable in simulator/dev environments
    }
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
    writeSnapshotToWidget({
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
  writeSnapshotToWidget({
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
  writeSnapshotToWidget({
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
