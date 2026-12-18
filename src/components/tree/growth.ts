/** A bounded visual scale, independent of budgeting or income. ₹10,000 is the midpoint
 * of the positive range. A deficit still leaves a small living tree. */
export function balanceGrowth(paise: number) {
  const ratio = Math.sqrt(Math.abs(paise) / 1_000_000);
  const fraction = ratio / (1 + ratio);
  return 0.24 + (paise < 0 ? -0.2 : 0.76) * fraction;
}

export function treeStage(growth: number) {
  if (growth < 0.24) return 'Dormant';
  if (growth < 0.4) return 'Sapling';
  if (growth < 0.62) return 'Young tree';
  if (growth < 0.86) return 'Leafy canopy';
  return 'Full canopy';
}

export const treeHeight = (growth: number) => 0.11 + 0.89 * Math.sqrt(growth);
