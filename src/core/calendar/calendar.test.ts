import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  formatDisplayDate,
  formatMonthHeader,
  getEvaluationWindowBounds,
  getIsoWeekday,
  getJalaliMonthLength,
  isJalaliLeapYear,
  isMetricActiveOnDate,
  toGregorian,
  toJalali,
} from './index';
import type { MetricDefinition } from '@/core/types/models';

describe('Jalali <-> Gregorian calendar conversion', () => {
  it('converts key Iranian calendar dates accurately including leap year 1403', () => {
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(isJalaliLeapYear(1404)).toBe(false);
    expect(isJalaliLeapYear(1405)).toBe(false);

    expect(getJalaliMonthLength(1403, 12)).toBe(30);
    expect(getJalaliMonthLength(1404, 12)).toBe(29);
    expect(getJalaliMonthLength(1405, 1)).toBe(31);
    expect(getJalaliMonthLength(1405, 9)).toBe(30);

    // 1403-01-01 = 2024-03-20
    expect(toJalali(2024, 3, 20)).toEqual({ jy: 1403, jm: 1, jd: 1 });
    expect(toGregorian(1403, 1, 1)).toEqual({ gy: 2024, gm: 3, gd: 20 });

    // 1403-12-30 (leap day) = 2025-03-20
    expect(toJalali(2025, 3, 20)).toEqual({ jy: 1403, jm: 12, jd: 30 });
    expect(toGregorian(1403, 12, 30)).toEqual({ gy: 2025, gm: 3, gd: 20 });

    // 1405-09-14 = 2026-12-05 (Saturday)
    expect(toJalali(2026, 12, 5)).toEqual({ jy: 1405, jm: 9, jd: 14 });
    expect(toGregorian(1405, 9, 14)).toEqual({ gy: 2026, gm: 12, gd: 5 });
  });

  it('formats Persian month headers and dates cleanly', () => {
    expect(formatMonthHeader('2026-12-05', 'jalali', 'fa', true)).toBe('آذر ۱۴۰۵');
    expect(formatDisplayDate('2026-12-05', 'jalali', 'fa', { includeWeekday: true })).toBe(
      'شنبه، ۱۴ آذر ۱۴۰۵',
    );
    expect(formatDisplayDate('2026-12-05', 'gregorian', 'en', { usePersianDigits: false })).toBe(
      'December 5, 2026',
    );
  });
});

describe('Evaluation window bounds & weekday scheduling', () => {
  it('calculates Jalali weekly window as Saturday to Friday', () => {
    // 2026-12-09 is Wednesday (ISO 3)
    expect(getIsoWeekday('2026-12-09')).toBe(3);
    const jalaliWeek = getEvaluationWindowBounds('2026-12-09', 'weekly', 'jalali');
    expect(jalaliWeek).toEqual({ start: '2026-12-05', end: '2026-12-11' });
    expect(getIsoWeekday(jalaliWeek.start)).toBe(6); // Saturday
    expect(getIsoWeekday(jalaliWeek.end)).toBe(5);   // Friday
  });

  it('calculates Gregorian weekly window as Monday to Sunday', () => {
    const gregWeek = getEvaluationWindowBounds('2026-12-09', 'weekly', 'gregorian');
    expect(gregWeek).toEqual({ start: '2026-12-07', end: '2026-12-13' });
    expect(getIsoWeekday(gregWeek.start)).toBe(1); // Monday
    expect(getIsoWeekday(gregWeek.end)).toBe(7);   // Sunday
  });

  it('calculates Jalali monthly window accurately across Gregorian month boundary', () => {
    // Azar 1405 spans 2026-11-22 (1 Azar) to 2026-12-21 (30 Azar)
    const azarBounds = getEvaluationWindowBounds('2026-12-05', 'monthly', 'jalali');
    expect(azarBounds).toEqual({ start: '2026-11-22', end: '2026-12-21' });
    expect(diffDays(azarBounds.start, azarBounds.end) + 1).toBe(30);
  });

  it('calculates custom_days rolling window', () => {
    const bounds = getEvaluationWindowBounds('2026-12-15', 'custom_days', 'jalali', 14);
    expect(bounds).toEqual({ start: addDays('2026-12-15', -13), end: '2026-12-15' });
    expect(diffDays(bounds.start, bounds.end) + 1).toBe(14);
  });

  it('checks weekday-restricted metrics (Thursday / Friday lunches)', () => {
    const thursdayMetric: MetricDefinition = {
      id: 'm-thu',
      goalId: 'g-1',
      key: 'thursday_lunch',
      title: 'ناهار پنج‌شنبه‌ها',
      type: 'whitelist',
      window: 'weekly',
      activeWeekdays: [4],
      weight: 1,
      rule: { items: ['چلو جوجه کبابی'] },
      order: 0,
      active: true,
      createdAt: '2026-12-01T00:00:00Z',
    };

    expect(isMetricActiveOnDate(thursdayMetric, '2026-12-10')).toBe(true);  // Thursday
    expect(isMetricActiveOnDate(thursdayMetric, '2026-12-11')).toBe(false); // Friday
    expect(isMetricActiveOnDate(thursdayMetric, '2026-12-05')).toBe(false); // Saturday
  });
});
