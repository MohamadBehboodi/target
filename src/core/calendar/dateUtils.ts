import type { AppLanguage, CalendarSystem, IsoWeekday } from '@/core/types/models';
import { toPersianDigits } from '@/shared/utils/formatters';
import {
  GREGORIAN_MONTH_NAMES_EN,
  GREGORIAN_MONTH_NAMES_FA,
  JALALI_MONTH_NAMES_EN,
  JALALI_MONTH_NAMES_FA,
  toJalali,
  type GregorianDate,
} from './jalali';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const WEEKDAY_NAMES_FA: Record<IsoWeekday, string> = {
  1: 'دوشنبه',
  2: 'سه‌شنبه',
  3: 'چهارشنبه',
  4: 'پنج‌شنبه',
  5: 'جمعه',
  6: 'شنبه',
  7: 'یکشنبه',
};

const WEEKDAY_NAMES_EN: Record<IsoWeekday, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
  7: 'Sunday',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isValidIsoDate(isoDate: string): boolean {
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function parseIsoDate(isoDate: string): GregorianDate {
  if (!isValidIsoDate(isoDate)) {
    throw new Error(`Invalid canonical ISO date (expected YYYY-MM-DD): "${isoDate}"`);
  }
  const parts = isoDate.split('-');
  return {
    gy: Number(parts[0]),
    gm: Number(parts[1]),
    gd: Number(parts[2]),
  };
}

export function formatIsoDate(gy: number, gm: number, gd: number): string {
  return `${String(gy).padStart(4, '0')}-${pad2(gm)}-${pad2(gd)}`;
}

export function toUtcDate(isoDate: string): Date {
  const { gy, gm, gd } = parseIsoDate(isoDate);
  return new Date(Date.UTC(gy, gm - 1, gd));
}

export function fromUtcDate(date: Date): string {
  return formatIsoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function getTodayIso(now: Date = new Date()): string {
  return formatIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addDays(isoDate: string, deltaDays: number): string {
  const utc = toUtcDate(isoDate);
  utc.setUTCDate(utc.getUTCDate() + deltaDays);
  return fromUtcDate(utc);
}

export function diffDays(startIso: string, endIso: string): number {
  const startMs = toUtcDate(startIso).getTime();
  const endMs = toUtcDate(endIso).getTime();
  return Math.round((endMs - startMs) / 86_400_000);
}

/**
 * Returns ISO weekday 1..7 (1=Mon, ..., 4=Thu, 5=Fri, 6=Sat, 7=Sun).
 * Matches IsoWeekday in Target Architecture Section 5.
 */
export function getIsoWeekday(isoDate: string): IsoWeekday {
  const utcDay = toUtcDate(isoDate).getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  return (utcDay === 0 ? 7 : utcDay) as IsoWeekday;
}

export function getWeekdayName(weekday: IsoWeekday, language: AppLanguage = 'fa'): string {
  return language === 'fa' ? WEEKDAY_NAMES_FA[weekday] : WEEKDAY_NAMES_EN[weekday];
}

export function listDatesInRange(startIso: string, endIso: string): string[] {
  const totalDays = diffDays(startIso, endIso);
  if (totalDays < 0) return [];
  const dates: string[] = [];
  for (let i = 0; i <= totalDays; i += 1) {
    dates.push(addDays(startIso, i));
  }
  return dates;
}

export function formatMonthHeader(
  isoDate: string,
  calendar: CalendarSystem,
  language: AppLanguage = 'fa',
  usePersianDigits = language === 'fa',
): string {
  const { gy, gm, gd } = parseIsoDate(isoDate);
  let text: string;
  if (calendar === 'jalali') {
    const j = toJalali(gy, gm, gd);
    const months = language === 'fa' ? JALALI_MONTH_NAMES_FA : JALALI_MONTH_NAMES_EN;
    const monthName = months[j.jm - 1] ?? '';
    text = `${monthName} ${j.jy}`;
  } else {
    const months = language === 'fa' ? GREGORIAN_MONTH_NAMES_FA : GREGORIAN_MONTH_NAMES_EN;
    const monthName = months[gm - 1] ?? '';
    text = `${monthName} ${gy}`;
  }
  return usePersianDigits ? toPersianDigits(text) : text;
}

export function formatDisplayDate(
  isoDate: string,
  calendar: CalendarSystem,
  language: AppLanguage = 'fa',
  options?: { usePersianDigits?: boolean; includeWeekday?: boolean; numericOnly?: boolean },
): string {
  const usePersian = options?.usePersianDigits ?? language === 'fa';
  const { gy, gm, gd } = parseIsoDate(isoDate);
  const weekday = getIsoWeekday(isoDate);

  let core: string;
  if (calendar === 'jalali') {
    const j = toJalali(gy, gm, gd);
    if (options?.numericOnly) {
      core = `${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`;
    } else {
      const months = language === 'fa' ? JALALI_MONTH_NAMES_FA : JALALI_MONTH_NAMES_EN;
      const monthName = months[j.jm - 1] ?? '';
      core = `${j.jd} ${monthName} ${j.jy}`;
    }
  } else if (options?.numericOnly) {
    core = `${gy}-${pad2(gm)}-${pad2(gd)}`;
  } else {
    const months = language === 'fa' ? GREGORIAN_MONTH_NAMES_FA : GREGORIAN_MONTH_NAMES_EN;
    const monthName = months[gm - 1] ?? '';
    core = language === 'fa' ? `${gd} ${monthName} ${gy}` : `${monthName} ${gd}, ${gy}`;
  }

  const withWeekday = options?.includeWeekday
    ? `${getWeekdayName(weekday, language)}، ${core}`
    : core;

  return usePersian ? toPersianDigits(withWeekday) : withWeekday;
}
