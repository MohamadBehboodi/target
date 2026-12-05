import type { DateRange } from '@/core/types/evaluation';
import type { CalendarSystem, EvaluationWindow, MetricDefinition } from '@/core/types/models';
import { addDays, formatIsoDate, getIsoWeekday, listDatesInRange, parseIsoDate } from './dateUtils';
import {
  getGregorianMonthLength,
  getJalaliMonthLength,
  toGregorian,
  toJalali,
} from './jalali';

/**
 * Computes canonical Gregorian start/end bounds (inclusive) for an evaluation window.
 * - Jalali weekly: Saturday (ISO 6) -> Friday (ISO 5)
 * - Gregorian weekly: Monday (ISO 1) -> Sunday (ISO 7)
 * - Jalali monthly: 1st -> 29/30/31 of the Jalali month converted to Gregorian ISO keys
 * - Gregorian monthly: 1st -> 28/29/30/31 of the Gregorian month
 * - Custom N-days: rolling N-day window ending on referenceDate
 */
export function getEvaluationWindowBounds(
  referenceDate: string,
  window: EvaluationWindow,
  calendar: CalendarSystem,
  customWindowDays?: number,
): DateRange {
  if (window === 'daily') {
    return { start: referenceDate, end: referenceDate };
  }

  if (window === 'weekly') {
    const isoDay = getIsoWeekday(referenceDate); // 1=Mon ... 5=Fri, 6=Sat, 7=Sun
    if (calendar === 'jalali') {
      // Saturday (6) -> offset 0; Sunday (7) -> offset 1; Monday (1) -> offset 2; ... Friday (5) -> offset 6
      const daysSinceSaturday = (isoDay + 1) % 7;
      const start = addDays(referenceDate, -daysSinceSaturday);
      const end = addDays(start, 6);
      return { start, end };
    }
    // Gregorian week: Monday (1) -> Sunday (7)
    const daysSinceMonday = isoDay - 1;
    const start = addDays(referenceDate, -daysSinceMonday);
    const end = addDays(start, 6);
    return { start, end };
  }

  if (window === 'monthly') {
    const { gy, gm, gd } = parseIsoDate(referenceDate);
    if (calendar === 'jalali') {
      const j = toJalali(gy, gm, gd);
      const monthLen = getJalaliMonthLength(j.jy, j.jm);
      const startG = toGregorian(j.jy, j.jm, 1);
      const endG = toGregorian(j.jy, j.jm, monthLen);
      return {
        start: formatIsoDate(startG.gy, startG.gm, startG.gd),
        end: formatIsoDate(endG.gy, endG.gm, endG.gd),
      };
    }
    const monthLen = getGregorianMonthLength(gy, gm);
    return {
      start: formatIsoDate(gy, gm, 1),
      end: formatIsoDate(gy, gm, monthLen),
    };
  }

  // custom_days
  const n = Math.max(1, Math.floor(customWindowDays ?? 14));
  return {
    start: addDays(referenceDate, -(n - 1)),
    end: referenceDate,
  };
}

export function isMetricActiveOnDate(metric: MetricDefinition, isoDate: string): boolean {
  if (!metric.active) return false;
  if (!metric.activeWeekdays || metric.activeWeekdays.length === 0) return true;
  const weekday = getIsoWeekday(isoDate);
  return metric.activeWeekdays.includes(weekday);
}

export function listActiveDatesInRange(metric: MetricDefinition, range: DateRange): string[] {
  return listDatesInRange(range.start, range.end).filter((d) => isMetricActiveOnDate(metric, d));
}

export function isWindowCompleted(windowEnd: string, referenceDate: string): boolean {
  return referenceDate > windowEnd;
}
