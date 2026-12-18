import { describe, it, expect } from 'vitest';
import {
  addPaise,
  formatPaise,
  formatPaiseCompact,
  paiseToRupeeString,
  parseRupeesToPaise,
  subtractPaise,
  sumPaise,
} from '@/lib/money/paise';

describe('KAASU Paise Money Engine', () => {
  it('parses standard, Indian-grouped, and decimal rupee strings to exact integer paise', () => {
    expect(parseRupeesToPaise('1250.75')).toBe(125075);
    expect(parseRupeesToPaise('₹1,25,000.50')).toBe(12500050);
    expect(parseRupeesToPaise('₹ 10,000')).toBe(1000000);
    expect(parseRupeesToPaise('0.1')).toBe(10);
    expect(parseRupeesToPaise('0.01')).toBe(1);
    expect(parseRupeesToPaise('99.9')).toBe(9990);
    expect(parseRupeesToPaise('0', { allowZero: true })).toBe(0);
    expect(parseRupeesToPaise('-500.25', { allowNegative: true })).toBe(-50025);
  });

  it('prevents classic IEEE-754 floating-point drift (0.1 + 0.2 === 0.3)', () => {
    const a = parseRupeesToPaise('0.10');
    const b = parseRupeesToPaise('0.20');
    const sum = addPaise(a, b);
    expect(sum).toBe(30);
    expect(paiseToRupeeString(sum)).toBe('0.30');
    expect(formatPaise(sum)).toBe('₹0.30');
  });

  it('rejects invalid inputs, >2 decimal places, negatives by default, and unsafe overflow', () => {
    expect(() => parseRupeesToPaise('')).toThrow();
    expect(() => parseRupeesToPaise('abc')).toThrow();
    expect(() => parseRupeesToPaise('10.123')).toThrow();
    expect(() => parseRupeesToPaise('-100')).toThrow();
    expect(() => parseRupeesToPaise('0')).toThrow();
    expect(() => parseRupeesToPaise('1e10')).toThrow();
    expect(() => parseRupeesToPaise('99999999999999999999')).toThrow();
  });

  it('formats paise using Indian numbering system (en-IN)', () => {
    expect(formatPaise(125075)).toBe('₹1,250.75');
    expect(formatPaise(10000000)).toBe('₹1,00,000.00');
    expect(formatPaise(1234567890)).toBe('₹1,23,45,678.90');
    expect(formatPaise(-50050)).toBe('-₹500.50');
    expect(formatPaise(50000, { showDecimals: false })).toBe('₹500');
    expect(formatPaise(50050, { showDecimals: false })).toBe('₹500.50');
    expect(formatPaise(25000, { showSign: true })).toBe('+₹250.00');
  });

  it('formats compact Indian units for charts', () => {
    expect(formatPaiseCompact(500000)).toBe('₹5.0K');
    expect(formatPaiseCompact(15000000)).toBe('₹1.5L');
    expect(formatPaiseCompact(2500000000)).toBe('₹2.5Cr');
  });

  it('performs exact integer arithmetic', () => {
    expect(addPaise(100000, 25050)).toBe(125050);
    expect(subtractPaise(100000, 30000)).toBe(70000);
    expect(sumPaise([1000, 2000, 3050])).toBe(6050);
  });
});
