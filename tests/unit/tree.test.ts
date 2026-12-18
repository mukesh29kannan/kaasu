import { describe, it, expect } from 'vitest';
import { balanceGrowth, treeHeight, treeStage } from '@/components/tree/growth';
import { buildTree, stride } from '@/components/tree/geometry';
import { calculateTotalCashBalance } from '@/lib/money/accounting';

describe('The balance tree', () => {
  it('scales continuously through deficits, zero, paise, and very large balances', () => {
    const balances = [
      Number.MIN_SAFE_INTEGER,
      -1000000,
      -100,
      -1,
      0,
      1,
      2,
      100,
      100000,
      1000000,
      999999999,
      Number.MAX_SAFE_INTEGER,
    ];
    let last = 0;
    for (const balance of balances) {
      const g = balanceGrowth(balance);
      expect(g).toBeGreaterThan(last);
      expect(g).toBeLessThan(1);
      expect(treeHeight(g)).toBeGreaterThan(treeHeight(last));
      last = g;
    }
    expect(treeStage(balanceGrowth(-1))).toBe('Dormant');
    expect(treeStage(balanceGrowth(0))).toBe('Sapling');
    expect(treeStage(balanceGrowth(1_000_000))).toBe('Leafy canopy');
    expect(treeStage(balanceGrowth(Number.MAX_SAFE_INTEGER))).toBe('Full canopy');
  });
  it('ignores archived accounts and internal transfers', () => {
    const size = (a: number, b: number) =>
      balanceGrowth(
        calculateTotalCashBalance([
          { id: 'a', openingBalancePaise: 0, currentBalancePaise: a, isArchived: false },
          { id: 'b', openingBalancePaise: 0, currentBalancePaise: b, isArchived: false },
          { id: 'c', openingBalancePaise: 0, currentBalancePaise: 9999999, isArchived: true },
        ]),
      );
    expect(size(12300, 0)).toBe(size(300, 12000));
    expect(size(12300, 0)).toBe(balanceGrowth(12300));
  });
  it('builds finite 3D triangles with bounded mobile memory and stable branch positions', () => {
    const tree = buildTree();
    expect(tree.length % (stride * 3)).toBe(0);
    expect(tree.byteLength).toBeLessThan(8 * 1024 * 1024);
    expect(tree.every(Number.isFinite)).toBe(true);
    expect(tree.slice(-30)).toEqual(buildTree().slice(-30));
    let min = 0,
      max = 0;
    for (let i = 2; i < tree.length; i += stride) {
      min = Math.min(min, tree[i]!);
      max = Math.max(max, tree[i]!);
    }
    expect(min).toBeLessThan(-0.25);
    expect(max).toBeGreaterThan(0.25);
  });
});
