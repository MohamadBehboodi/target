import { describe, expect, it } from 'vitest';
import { formatNumber, formatPercent, toPersianDigits } from './formatters';

describe('formatters', () => {
  it('converts ASCII digits to Persian digits', () => {
    expect(toPersianDigits('1405/09/14')).toBe('۱۴۰۵/۰۹/۱۴');
    expect(toPersianDigits(7.5)).toBe('۷.۵');
  });

  it('formats numbers with optional Persian digits', () => {
    expect(formatNumber(1250.5, { usePersianDigits: true })).toBe('۱,۲۵۰.۵');
    expect(formatNumber(1250.5, { usePersianDigits: false })).toBe('1,250.5');
  });

  it('formats percentages cleanly', () => {
    expect(formatPercent(87.6, { usePersianDigits: true })).toBe('۸۸%');
    expect(formatPercent(87.6, { usePersianDigits: false })).toBe('88%');
  });
});
