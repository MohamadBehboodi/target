import {
  getEvaluationWindowBounds,
  isMetricActiveOnDate,
  isWindowCompleted,
  listActiveDatesInRange,
} from '@/core/calendar';
import type { EvaluationOptions, GoalEvaluationSummary } from '@/core/types/evaluation';
import type {
  AppLanguage,
  CompositeLogValue,
  DailyLogEntry,
  EvaluationResult,
  ListLogValue,
  MetricDefinition,
  MetricLogValue,
  NumericSubCountValue,
  SubItemMissStat,
} from '@/core/types/models';
import { formatNumber } from '@/shared/utils/formatters';
import { evaluateFormulaExpression } from './formulaEvaluator';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampPercent(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return round2(Math.min(100, Math.max(0, n)));
}

function fmtVal(value: number, unit: string | undefined, usePersianDigits: boolean): string {
  const numStr = formatNumber(round2(value), { usePersianDigits, maxFractionDigits: 2 });
  return unit ? `${numStr} ${unit}` : numStr;
}

function extractNumericLog(value: MetricLogValue): NumericSubCountValue | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { total: value };
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'total' in value &&
    typeof value.total === 'number' &&
    Number.isFinite(value.total)
  ) {
    return {
      total: value.total,
      subCounts: value.subCounts,
    };
  }
  return null;
}

function extractListLog(value: MetricLogValue): ListLogValue | null {
  if (
    typeof value === 'object' &&
    value !== null &&
    'selected' in value &&
    Array.isArray(value.selected)
  ) {
    const custom =
      'customOutOfList' in value && Array.isArray(value.customOutOfList)
        ? value.customOutOfList.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : [];
    const selected = value.selected.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    return { selected, customOutOfList: custom };
  }
  return null;
}

function extractCompositeLog(value: MetricLogValue): CompositeLogValue | null {
  if (
    typeof value === 'object' &&
    value !== null &&
    'completedIds' in value &&
    Array.isArray(value.completedIds)
  ) {
    return {
      completedIds: value.completedIds.filter((id): id is string => typeof id === 'string'),
      values: 'values' in value ? value.values : undefined,
    };
  }
  return null;
}

function filterLogsInWindow(
  logs: DailyLogEntry[],
  metricId: string,
  start: string,
  end: string,
): DailyLogEntry[] {
  return logs
    .filter((entry) => entry.metricId === metricId && entry.date >= start && entry.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function buildBaseResult(
  metric: MetricDefinition,
  windowStart: string,
  windowEnd: string,
  isActiveOnDate: boolean,
): Pick<
  EvaluationResult,
  'metricId' | 'metricKey' | 'metricTitle' | 'metricType' | 'weight' | 'isBonus' | 'isActiveOnDate' | 'windowStart' | 'windowEnd'
> {
  return {
    metricId: metric.id,
    metricKey: metric.key,
    metricTitle: metric.title,
    metricType: metric.type,
    weight: metric.weight,
    isBonus: Boolean(metric.isOptional) || metric.weight <= 0,
    isActiveOnDate,
    windowStart,
    windowEnd,
  };
}

function evaluateNumericMin(
  metric: MetricDefinition,
  logs: DailyLogEntry[],
  windowStart: string,
  windowEnd: string,
  lang: AppLanguage,
  usePersian: boolean,
  isActiveOnDate: boolean,
): EvaluationResult {
  const base = buildBaseResult(metric, windowStart, windowEnd, isActiveOnDate);
  const target = metric.rule.minValue ?? 0;
  const unit = metric.rule.unit;
  const targetSummary =
    lang === 'fa'
      ? `حداقل ${fmtVal(target, unit, usePersian)}`
      : `Min ${fmtVal(target, unit, usePersian)}`;

  const parsedEntries = logs
    .map((entry) => ({ date: entry.date, parsed: extractNumericLog(entry.value) }))
    .filter((item): item is { date: string; parsed: NumericSubCountValue } => item.parsed !== null);

  if (parsedEntries.length === 0) {
    return {
      ...base,
      achievementPercent: 0,
      rawPercent: 0,
      numericValue: 0,
      status: 'pending',
      actualSummary: lang === 'fa' ? 'ثبت نشده' : 'Not logged',
      targetSummary,
      gapValue: round2(-target),
      totalDeficit: round2(-target),
      gapLabel: lang === 'fa' ? 'هنوز ثبتی انجام نشده' : 'No log yet',
    };
  }

  const isMultiDayDailyMetric = metric.window === 'daily' && windowStart !== windowEnd;

  if (isMultiDayDailyMetric) {
    let sumRawPercent = 0;
    let sumCappedPercent = 0;
    let sumActual = 0;
    let totalDeficit = 0;

    for (const item of parsedEntries) {
      const actual = item.parsed.total;
      sumActual += actual;
      const dayRaw = target > 0 ? (actual / target) * 100 : 100;
      sumRawPercent += dayRaw;
      sumCappedPercent += Math.min(100, Math.max(0, dayRaw));
      if (actual < target) {
        totalDeficit += actual - target;
      }
    }

    const avgActual = round2(sumActual / parsedEntries.length);
    const rawPercent = round2(sumRawPercent / parsedEntries.length);
    const achievementPercent = clampPercent(sumCappedPercent / parsedEntries.length);
    const roundedDeficit = round2(totalDeficit);

    const status: EvaluationResult['status'] =
      achievementPercent >= 100 ? 'achieved' : achievementPercent >= 80 ? 'warning' : 'missed';

    const gapLabel =
      roundedDeficit < 0
        ? lang === 'fa'
          ? `${fmtVal(Math.abs(roundedDeficit), unit, usePersian)} مجموع کسری`
          : `${fmtVal(Math.abs(roundedDeficit), unit, usePersian)} total deficit`
        : lang === 'fa'
          ? 'بدون کسری در این بازه'
          : 'No deficit in window';

    return {
      ...base,
      achievementPercent,
      rawPercent,
      numericValue: avgActual,
      status,
      actualSummary:
        lang === 'fa'
          ? `میانگین ${fmtVal(avgActual, unit, usePersian)}`
          : `Avg ${fmtVal(avgActual, unit, usePersian)}`,
      targetSummary,
      gapValue: roundedDeficit,
      totalDeficit: roundedDeficit,
      gapLabel,
    };
  }

  // Single-day daily metric OR cumulative weekly/monthly numeric_min
  const actual =
    metric.window === 'daily'
      ? (parsedEntries[parsedEntries.length - 1]?.parsed.total ?? 0)
      : parsedEntries.reduce((acc, item) => acc + item.parsed.total, 0);

  const rawPercent = target > 0 ? round2((actual / target) * 100) : 100;
  const achievementPercent = clampPercent(rawPercent);
  const gapValue = round2(actual - target);
  const totalDeficit = gapValue < 0 ? gapValue : 0;

  const status: EvaluationResult['status'] =
    achievementPercent >= 100 ? 'achieved' : achievementPercent >= 80 ? 'warning' : 'missed';

  const gapLabel =
    gapValue < 0
      ? lang === 'fa'
        ? `${fmtVal(Math.abs(gapValue), unit, usePersian)} کسری`
        : `${fmtVal(Math.abs(gapValue), unit, usePersian)} deficit`
      : gapValue > 0
        ? lang === 'fa'
          ? `${fmtVal(gapValue, unit, usePersian)} بیشتر از هدف`
          : `${fmtVal(gapValue, unit, usePersian)} above target`
        : lang === 'fa'
          ? 'دقیقاً مطابق استاندارد'
          : 'On target';

  return {
    ...base,
    achievementPercent,
    rawPercent,
    numericValue: round2(actual),
    status,
    actualSummary: fmtVal(actual, unit, usePersian),
    targetSummary,
    gapValue,
    totalDeficit,
    gapLabel,
  };
}

function evaluateNumericMax(
  metric: MetricDefinition,
  logs: DailyLogEntry[],
  windowStart: string,
  windowEnd: string,
  lang: AppLanguage,
  usePersian: boolean,
  isActiveOnDate: boolean,
): EvaluationResult {
  const base = buildBaseResult(metric, windowStart, windowEnd, isActiveOnDate);
  const maxAllowed = metric.rule.maxValue ?? 0;
  const unit = metric.rule.unit;
  const targetSummary =
    lang === 'fa'
      ? `حداکثر ${fmtVal(maxAllowed, unit, usePersian)}`
      : `Max ${fmtVal(maxAllowed, unit, usePersian)}`;

  let totalUsed = 0;
  const subTotals: Record<string, number> = {};

  for (const entry of logs) {
    const parsed = extractNumericLog(entry.value);
    if (!parsed) continue;
    totalUsed += parsed.total;
    if (parsed.subCounts) {
      for (const [subId, count] of Object.entries(parsed.subCounts)) {
        if (typeof count === 'number' && Number.isFinite(count)) {
          subTotals[subId] = (subTotals[subId] ?? 0) + count;
        }
      }
    }
  }

  const subLimitStatuses = (metric.rule.subLimits ?? []).map((sub) => {
    const used = round2(subTotals[sub.id] ?? 0);
    return {
      id: sub.id,
      label: sub.label,
      used,
      max: sub.maxAllowed,
      exceeded: used > sub.maxAllowed,
    };
  });

  const exceededSubLimits = subLimitStatuses.filter((s) => s.exceeded);

  let rawPercent: number;
  if (totalUsed <= maxAllowed) {
    rawPercent = 100;
  } else if (maxAllowed <= 0) {
    rawPercent = 0;
  } else {
    rawPercent = round2(Math.max(0, 100 - ((totalUsed - maxAllowed) / maxAllowed) * 100));
  }

  // Apply explicit penalty for any exceeded sub-limit (e.g. fast_food > 1 inside eating_out <= 2)
  if (exceededSubLimits.length > 0) {
    let subPenalty = 0;
    for (const sub of exceededSubLimits) {
      const denom = Math.max(sub.max, 1);
      subPenalty += ((sub.used - sub.max) / denom) * 25;
    }
    rawPercent = round2(Math.max(0, rawPercent - subPenalty));
  }

  const achievementPercent = clampPercent(rawPercent);
  const remaining = round2(maxAllowed - totalUsed);

  let status: EvaluationResult['status'];
  if (totalUsed > maxAllowed || exceededSubLimits.length > 0) {
    status = 'missed';
  } else if (totalUsed === maxAllowed) {
    status = 'warning';
  } else {
    status = 'achieved';
  }

  let gapLabel: string;
  if (totalUsed > maxAllowed) {
    const over = Math.abs(remaining);
    gapLabel =
      lang === 'fa'
        ? `${fmtVal(over, unit, usePersian)} اضافه مصرف بیش از سقف مجاز`
        : `${fmtVal(over, unit, usePersian)} over limit`;
  } else if (exceededSubLimits.length > 0) {
    const breachedNames = exceededSubLimits.map((s) => s.label).join(lang === 'fa' ? '، ' : ', ');
    gapLabel =
      lang === 'fa'
        ? `تخطی از زیرسقف مجاز (${breachedNames})`
        : `Sub-limit exceeded (${breachedNames})`;
  } else if (remaining === 0) {
    gapLabel = lang === 'fa' ? 'سقف مجاز تکمیل شده (۰ سهمیه باقی‌مانده)' : 'Quota reached (0 remaining)';
  } else {
    gapLabel =
      lang === 'fa'
        ? `${fmtVal(remaining, unit, usePersian)} سهمیه باقی‌مانده`
        : `${fmtVal(remaining, unit, usePersian)} remaining`;
  }

  return {
    ...base,
    achievementPercent,
    rawPercent,
    numericValue: round2(totalUsed),
    status,
    actualSummary:
      lang === 'fa'
        ? `${fmtVal(totalUsed, unit, usePersian)} از ${fmtVal(maxAllowed, undefined, usePersian)}`
        : `${fmtVal(totalUsed, unit, usePersian)} / ${fmtVal(maxAllowed, undefined, usePersian)}`,
    targetSummary,
    gapValue: remaining,
    totalDeficit: remaining < 0 ? remaining : 0,
    gapLabel,
    subLimitStatuses: subLimitStatuses.length > 0 ? subLimitStatuses : undefined,
  };
}

function evaluateNumericRange(
  metric: MetricDefinition,
  logs: DailyLogEntry[],
  windowStart: string,
  windowEnd: string,
  lang: AppLanguage,
  usePersian: boolean,
  isActiveOnDate: boolean,
): EvaluationResult {
  const base = buildBaseResult(metric, windowStart, windowEnd, isActiveOnDate);
  const minVal = metric.rule.minValue ?? 0;
  const maxVal = metric.rule.maxValue ?? minVal;
  const unit = metric.rule.unit;

  const targetSummary =
    lang === 'fa'
      ? `${fmtVal(minVal, undefined, usePersian)} تا ${fmtVal(maxVal, unit, usePersian)}`
      : `${fmtVal(minVal, undefined, usePersian)}–${fmtVal(maxVal, unit, usePersian)}`;

  const parsedEntries = logs
    .map((entry) => extractNumericLog(entry.value))
    .filter((v): v is NumericSubCountValue => v !== null);

  if (parsedEntries.length === 0) {
    return {
      ...base,
      achievementPercent: 0,
      rawPercent: 0,
      numericValue: 0,
      status: 'pending',
      actualSummary: lang === 'fa' ? 'ثبت نشده' : 'Not logged',
      targetSummary,
      gapValue: 0,
      gapLabel: lang === 'fa' ? 'هنوز ثبتی انجام نشده' : 'No log yet',
    };
  }

  const scoreSingle = (actual: number) => {
    if (actual >= minVal && actual <= maxVal) {
      return { percent: 100, deviationRatio: 0, gap: 0 };
    }
    if (actual < minVal) {
      const gap = round2(actual - minVal); // negative
      const deviationRatio = (minVal - actual) / Math.max(Math.abs(minVal), 1);
      return { percent: clampPercent((1 - deviationRatio) * 100), deviationRatio, gap };
    }
    const gap = round2(actual - maxVal); // positive
    const deviationRatio = (actual - maxVal) / Math.max(Math.abs(maxVal), 1);
    return { percent: clampPercent((1 - deviationRatio) * 100), deviationRatio, gap };
  };

  if (metric.window === 'daily' && windowStart !== windowEnd) {
    let totalPct = 0;
    let totalDevRatio = 0;
    let inRangeDays = 0;
    let sumActual = 0;
    let netGap = 0;

    for (const item of parsedEntries) {
      sumActual += item.total;
      const s = scoreSingle(item.total);
      totalPct += s.percent;
      totalDevRatio += s.deviationRatio;
      netGap += s.gap;
      if (s.deviationRatio === 0) inRangeDays += 1;
    }

    const avgActual = round2(sumActual / parsedEntries.length);
    const achievementPercent = clampPercent(totalPct / parsedEntries.length);
    const avgDev = totalDevRatio / parsedEntries.length;
    const status: EvaluationResult['status'] =
      inRangeDays === parsedEntries.length ? 'achieved' : avgDev <= 0.1 ? 'warning' : 'missed';

    return {
      ...base,
      achievementPercent,
      rawPercent: achievementPercent,
      numericValue: avgActual,
      status,
      actualSummary:
        lang === 'fa'
          ? `میانگین ${fmtVal(avgActual, unit, usePersian)}`
          : `Avg ${fmtVal(avgActual, unit, usePersian)}`,
      targetSummary,
      gapValue: round2(netGap),
      gapLabel:
        lang === 'fa'
          ? `${formatNumber(inRangeDays, { usePersianDigits: usePersian })} از ${formatNumber(parsedEntries.length, { usePersianDigits: usePersian })} روز درون بازه`
          : `${inRangeDays} of ${parsedEntries.length} days in range`,
    };
  }

  const actual =
    metric.window === 'daily'
      ? (parsedEntries[parsedEntries.length - 1]?.total ?? 0)
      : parsedEntries.reduce((acc, item) => acc + item.total, 0);

  const single = scoreSingle(actual);
  const status: EvaluationResult['status'] =
    single.deviationRatio === 0 ? 'achieved' : single.deviationRatio <= 0.1 ? 'warning' : 'missed';

  const gapLabel =
    single.gap < 0
      ? lang === 'fa'
        ? `${fmtVal(Math.abs(single.gap), unit, usePersian)} کمتر از حد پایین`
        : `${fmtVal(Math.abs(single.gap), unit, usePersian)} below min`
      : single.gap > 0
        ? lang === 'fa'
          ? `${fmtVal(single.gap, unit, usePersian)} بیشتر از حد بالا`
          : `${fmtVal(single.gap, unit, usePersian)} above max`
        : lang === 'fa'
          ? 'درون بازه مجاز'
          : 'Within range';

  return {
    ...base,
    achievementPercent: single.percent,
    rawPercent: single.percent,
    numericValue: round2(actual),
    status,
    actualSummary: fmtVal(actual, unit, usePersian),
    targetSummary,
    gapValue: single.gap,
    gapLabel,
  };
}

function evaluateWhitelist(
  metric: MetricDefinition,
  logs: DailyLogEntry[],
  windowStart: string,
  windowEnd: string,
  lang: AppLanguage,
  usePersian: boolean,
  isActiveOnDate: boolean,
): EvaluationResult {
  const base = buildBaseResult(metric, windowStart, windowEnd, isActiveOnDate);
  const allowedSet = new Set((metric.rule.items ?? []).map((item) => item.trim()));
  const targetSummary =
    lang === 'fa' ? '۱۰۰٪ مطابق لیست مجاز' : '100% within allowed list';

  const outOfListItems: Array<{ date: string; item: string }> = [];
  let allowedCount = 0;
  let totalItems = 0;

  for (const entry of logs) {
    const parsed = extractListLog(entry.value);
    if (!parsed) continue;

    for (const item of parsed.selected) {
      totalItems += 1;
      if (allowedSet.size === 0 || allowedSet.has(item.trim())) {
        allowedCount += 1;
      } else {
        outOfListItems.push({ date: entry.date, item });
      }
    }

    for (const custom of parsed.customOutOfList) {
      totalItems += 1;
      outOfListItems.push({ date: entry.date, item: custom });
    }
  }

  if (totalItems === 0) {
    return {
      ...base,
      achievementPercent: 0,
      rawPercent: 0,
      numericValue: 0,
      status: 'pending',
      actualSummary: lang === 'fa' ? 'ثبت نشده' : 'Not logged',
      targetSummary,
      gapValue: 0,
      gapLabel: lang === 'fa' ? 'هنوز موردی ثبت نشده' : 'No entry logged yet',
      outOfListItems: [],
    };
  }

  const isSingleDay = windowStart === windowEnd;
  let achievementPercent: number;
  if (isSingleDay && outOfListItems.length > 0) {
    // Per Section 6: in daily mode, logging an out-of-list item sets that day's score to 0
    achievementPercent = 0;
  } else {
    achievementPercent = clampPercent((allowedCount / totalItems) * 100);
  }

  const outRatio = outOfListItems.length / totalItems;
  let status: EvaluationResult['status'];
  if (outOfListItems.length === 0) {
    status = 'achieved';
  } else if (!isSingleDay && outRatio <= 0.15) {
    status = 'warning';
  } else {
    status = 'missed';
  }

  const gapLabel =
    outOfListItems.length === 0
      ? lang === 'fa'
        ? '۰ مورد خارج از لیست مجاز'
        : '0 out-of-list items'
      : lang === 'fa'
        ? `${formatNumber(outOfListItems.length, { usePersianDigits: usePersian })} مورد خارج از لیست مجاز`
        : `${outOfListItems.length} out-of-list item(s)`;

  return {
    ...base,
    achievementPercent,
    rawPercent: achievementPercent,
    numericValue: achievementPercent,
    status,
    actualSummary:
      lang === 'fa'
        ? `${formatNumber(allowedCount, { usePersianDigits: usePersian })} از ${formatNumber(totalItems, { usePersianDigits: usePersian })} مورد مجاز`
        : `${allowedCount} of ${totalItems} allowed`,
    targetSummary,
    gapValue: -outOfListItems.length,
    gapLabel,
    outOfListItems,
  };
}

function evaluateBlacklist(
  metric: MetricDefinition,
  logs: DailyLogEntry[],
  windowStart: string,
  windowEnd: string,
  lang: AppLanguage,
  usePersian: boolean,
  isActiveOnDate: boolean,
): EvaluationResult {
  const base = buildBaseResult(metric, windowStart, windowEnd, isActiveOnDate);
  const targetSummary = lang === 'fa' ? '۰ مورد از لیست غیرمجاز' : '0 prohibited items';

  if (logs.length === 0) {
    return {
      ...base,
      achievementPercent: 0,
      rawPercent: 0,
      numericValue: 0,
      status: 'pending',
      actualSummary: lang === 'fa' ? 'ثبت نشده' : 'Not logged',
      targetSummary,
      gapValue: 0,
      gapLabel: lang === 'fa' ? 'هنوز ثبتی انجام نشده' : 'No entry logged yet',
      outOfListItems: [],
      cleanStreakDays: 0,
      violationCounts: {},
    };
  }

  const violations: Array<{ date: string; item: string }> = [];
  const violationCounts: Record<string, number> = {};
  let cleanDays = 0;
  let currentStreak = 0;

  for (const entry of logs) {
    const parsed = extractListLog(entry.value);
    if (!parsed) continue;
    const dayViolations = [...parsed.selected, ...parsed.customOutOfList];
    if (dayViolations.length === 0) {
      cleanDays += 1;
      currentStreak += 1;
    } else {
      currentStreak = 0;
      for (const item of dayViolations) {
        violations.push({ date: entry.date, item });
        violationCounts[item] = (violationCounts[item] ?? 0) + 1;
      }
    }
  }

  const totalLoggedDays = logs.length;
  const achievementPercent = clampPercent((cleanDays / totalLoggedDays) * 100);
  const violatedDayRatio = (totalLoggedDays - cleanDays) / totalLoggedDays;

  let status: EvaluationResult['status'];
  if (violations.length === 0) {
    status = 'achieved';
  } else if (totalLoggedDays > 1 && violatedDayRatio <= 0.15) {
    status = 'warning';
  } else {
    status = 'missed';
  }

  const gapLabel =
    violations.length === 0
      ? lang === 'fa'
        ? `${formatNumber(currentStreak, { usePersianDigits: usePersian })} روز پاک متوالی`
        : `${currentStreak} clean day streak`
      : lang === 'fa'
        ? `${formatNumber(violations.length, { usePersianDigits: usePersian })} مورد نقض استاندارد`
        : `${violations.length} prohibited item(s) logged`;

  return {
    ...base,
    achievementPercent,
    rawPercent: achievementPercent,
    numericValue: violations.length,
    status,
    actualSummary:
      lang === 'fa'
        ? `${formatNumber(cleanDays, { usePersianDigits: usePersian })} از ${formatNumber(totalLoggedDays, { usePersianDigits: usePersian })} روز پاک`
        : `${cleanDays}/${totalLoggedDays} clean days`,
    targetSummary,
    gapValue: -violations.length,
    gapLabel,
    outOfListItems: violations,
    cleanStreakDays: currentStreak,
    violationCounts,
  };
}

function evaluateCompositeChecklist(
  metric: MetricDefinition,
  logs: DailyLogEntry[],
  windowStart: string,
  windowEnd: string,
  lang: AppLanguage,
  usePersian: boolean,
  isActiveOnDate: boolean,
): EvaluationResult {
  const base = buildBaseResult(metric, windowStart, windowEnd, isActiveOnDate);
  const subItems = metric.rule.subItems ?? [];
  const totalSubWeight = subItems.reduce((acc, s) => acc + Math.max(0, s.weight), 0);
  const targetSummary =
    lang === 'fa'
      ? `تکمیل هر ${formatNumber(subItems.length, { usePersianDigits: usePersian })} بخش`
      : `Complete all ${subItems.length} parts`;

  const parsedEntries = logs
    .map((entry) => extractCompositeLog(entry.value))
    .filter((v): v is CompositeLogValue => v !== null);

  if (parsedEntries.length === 0 || subItems.length === 0 || totalSubWeight <= 0) {
    return {
      ...base,
      achievementPercent: 0,
      rawPercent: 0,
      numericValue: 0,
      status: 'pending',
      actualSummary: lang === 'fa' ? 'ثبت نشده' : 'Not logged',
      targetSummary,
      gapValue: -100,
      gapLabel: lang === 'fa' ? 'هنوز ثبتی انجام نشده' : 'No log yet',
      compositeMisses: [],
    };
  }

  const missCounts: Record<string, number> = {};
  for (const sub of subItems) {
    missCounts[sub.id] = 0;
  }

  let sumPct = 0;
  for (const entry of parsedEntries) {
    const completedSet = new Set(entry.completedIds);
    let completedWeight = 0;
    for (const sub of subItems) {
      if (completedSet.has(sub.id)) {
        completedWeight += Math.max(0, sub.weight);
      } else {
        missCounts[sub.id] = (missCounts[sub.id] ?? 0) + 1;
      }
    }
    sumPct += (completedWeight / totalSubWeight) * 100;
  }

  const achievementPercent = clampPercent(sumPct / parsedEntries.length);
  const status: EvaluationResult['status'] =
    achievementPercent >= 100 ? 'achieved' : achievementPercent >= 60 ? 'warning' : 'missed';

  const compositeMisses: SubItemMissStat[] = subItems
    .map((sub) => ({
      id: sub.id,
      label: sub.label,
      missedCount: missCounts[sub.id] ?? 0,
      totalLoggedDays: parsedEntries.length,
    }))
    .filter((stat) => stat.missedCount > 0)
    .sort((a, b) => b.missedCount - a.missedCount);

  const topMiss = compositeMisses[0];
  let gapLabel: string;
  if (!topMiss) {
    gapLabel = lang === 'fa' ? 'تمامی بخش‌ها کامل انجام شده' : 'All sub-items completed';
  } else if (parsedEntries.length === 1) {
    const missingNames = compositeMisses.map((m) => m.label).join(lang === 'fa' ? '، ' : ', ');
    gapLabel = lang === 'fa' ? `بخش انجام‌نشده: ${missingNames}` : `Skipped: ${missingNames}`;
  } else {
    gapLabel =
      lang === 'fa'
        ? `بیشترین حذف: ${topMiss.label} (${formatNumber(topMiss.missedCount, { usePersianDigits: usePersian })} روز)`
        : `Most skipped: ${topMiss.label} (${topMiss.missedCount} days)`;
  }

  return {
    ...base,
    achievementPercent,
    rawPercent: achievementPercent,
    numericValue: achievementPercent,
    status,
    actualSummary: `${formatNumber(Math.round(achievementPercent), { usePersianDigits: usePersian })}%`,
    targetSummary,
    gapValue: round2(achievementPercent - 100),
    gapLabel,
    compositeMisses,
  };
}

function evaluateBoolean(
  metric: MetricDefinition,
  logs: DailyLogEntry[],
  windowStart: string,
  windowEnd: string,
  referenceDate: string,
  lang: AppLanguage,
  usePersian: boolean,
  isActiveOnDate: boolean,
  explicitWindowEnded?: boolean,
): EvaluationResult {
  const base = buildBaseResult(metric, windowStart, windowEnd, isActiveOnDate);
  const windowEnded = explicitWindowEnded ?? isWindowCompleted(windowEnd, referenceDate);

  if (metric.window === 'daily' && windowStart === windowEnd) {
    const targetSummary = lang === 'fa' ? 'انجام روزانه' : 'Complete daily';
    const latest = logs[logs.length - 1];
    if (!latest || typeof latest.value !== 'boolean') {
      return {
        ...base,
        achievementPercent: 0,
        rawPercent: 0,
        numericValue: 0,
        status: 'pending',
        actualSummary: lang === 'fa' ? 'ثبت نشده' : 'Not logged',
        targetSummary,
        gapValue: -1,
        gapLabel: lang === 'fa' ? 'هنوز ثبت نشده' : 'Not logged yet',
      };
    }

    const done = latest.value;
    return {
      ...base,
      achievementPercent: done ? 100 : 0,
      rawPercent: done ? 100 : 0,
      numericValue: done ? 1 : 0,
      status: done ? 'achieved' : 'missed',
      actualSummary: done
        ? lang === 'fa'
          ? 'انجام شده'
          : 'Done'
        : lang === 'fa'
          ? 'انجام نشده'
          : 'Not done',
      targetSummary,
      gapValue: done ? 0 : -1,
      gapLabel: done
        ? lang === 'fa'
          ? 'هدف روزانه محقق شد'
          : 'Daily goal achieved'
        : lang === 'fa'
          ? 'انجام نشده'
          : 'Missed',
    };
  }

  // Multi-day (weekly/monthly/custom_days) or multi-day daily range
  const targetCount =
    metric.window === 'daily'
      ? Math.max(1, listActiveDatesInRange(metric, { start: windowStart, end: windowEnd }).length)
      : Math.max(1, metric.rule.targetCountPerWindow ?? 1);

  const doneCount = logs.filter((entry) => entry.value === true).length;
  const rawPercent = round2((doneCount / targetCount) * 100);
  const achievementPercent = clampPercent(rawPercent);
  const gapValue = doneCount - targetCount; // negative if still remaining

  let status: EvaluationResult['status'];
  if (doneCount >= targetCount) {
    status = 'achieved';
  } else if (!windowEnded) {
    status = 'warning';
  } else {
    status = 'missed';
  }

  const remaining = Math.max(0, targetCount - doneCount);
  const gapLabel =
    remaining === 0
      ? lang === 'fa'
        ? 'هدف بازه کامل محقق شد'
        : 'Window target achieved'
      : lang === 'fa'
        ? `${formatNumber(remaining, { usePersianDigits: usePersian })} بار تا تحقق هدف باقی مانده`
        : `${remaining} more needed to reach target`;

  return {
    ...base,
    achievementPercent,
    rawPercent,
    numericValue: doneCount,
    status,
    actualSummary:
      lang === 'fa'
        ? `${formatNumber(doneCount, { usePersianDigits: usePersian })} از ${formatNumber(targetCount, { usePersianDigits: usePersian })} بار`
        : `${doneCount} / ${targetCount}`,
    targetSummary:
      lang === 'fa'
        ? `حداقل ${formatNumber(targetCount, { usePersianDigits: usePersian })} بار در بازه`
        : `At least ${targetCount}x per window`,
    gapValue,
    gapLabel,
  };
}

function evaluateFormula(
  metric: MetricDefinition,
  scope: Record<string, number>,
  windowStart: string,
  windowEnd: string,
  lang: AppLanguage,
  usePersian: boolean,
  isActiveOnDate: boolean,
): EvaluationResult {
  const base = buildBaseResult(metric, windowStart, windowEnd, isActiveOnDate);
  const expression = metric.rule.expression ?? '';
  const threshold = metric.rule.targetThreshold ?? 100;
  const operator = metric.rule.formulaOperator ?? '>=';
  const unit = metric.rule.unit;

  const targetSummary = `${operator} ${fmtVal(threshold, unit, usePersian)}`;
  const evaluated = evaluateFormulaExpression(expression, scope);

  if (!evaluated.ok) {
    return {
      ...base,
      achievementPercent: 0,
      rawPercent: 0,
      numericValue: 0,
      status: 'pending',
      actualSummary: lang === 'fa' ? 'قابل محاسبه نیست' : 'Unavailable',
      targetSummary,
      gapValue: 0,
      gapLabel: evaluated.error ?? (lang === 'fa' ? 'خطا در ارزیابی فرمول' : 'Formula error'),
    };
  }

  const calculated = round2(evaluated.value);
  let rawPercent: number;
  let gapValue: number;

  if (operator === '>=') {
    rawPercent =
      threshold === 0
        ? calculated >= 0
          ? 100
          : 0
        : round2((calculated / threshold) * 100);
    gapValue = round2(calculated - threshold);
  } else if (operator === '<=') {
    rawPercent =
      calculated <= threshold
        ? 100
        : round2(Math.max(0, 100 - ((calculated - threshold) / Math.max(Math.abs(threshold), 1)) * 100));
    gapValue = round2(threshold - calculated);
  } else {
    const dev = Math.abs(calculated - threshold) / Math.max(Math.abs(threshold), 1);
    rawPercent = round2(Math.max(0, (1 - dev) * 100));
    gapValue = round2(calculated - threshold);
  }

  const achievementPercent = clampPercent(rawPercent);
  const status: EvaluationResult['status'] =
    achievementPercent >= 100 ? 'achieved' : achievementPercent >= 80 ? 'warning' : 'missed';

  const gapLabel =
    status === 'achieved'
      ? lang === 'fa'
        ? 'آستانه فرمول محقق شد'
        : 'Formula threshold achieved'
      : lang === 'fa'
        ? `فاصله از آستانه: ${fmtVal(Math.abs(gapValue), unit, usePersian)}`
        : `Gap from threshold: ${fmtVal(Math.abs(gapValue), unit, usePersian)}`;

  return {
    ...base,
    achievementPercent,
    rawPercent,
    numericValue: calculated,
    status,
    actualSummary: fmtVal(calculated, unit, usePersian),
    targetSummary,
    gapValue,
    gapLabel,
  };
}

/**
 * Evaluates a single MetricDefinition against DailyLogEntries for the target window.
 * Pure function — zero React or database dependencies.
 */
export function evaluateMetric(
  metric: MetricDefinition,
  allLogs: DailyLogEntry[],
  options: EvaluationOptions,
  formulaScope: Record<string, number> = {},
): EvaluationResult {
  const lang: AppLanguage = options.language ?? 'fa';
  const usePersian = options.persianDigits ?? lang === 'fa';
  const bounds =
    options.windowOverride ??
    getEvaluationWindowBounds(
      options.referenceDate,
      metric.window,
      options.calendar,
      metric.customWindowDays,
    );

  const isActiveOnDate = isMetricActiveOnDate(metric, options.referenceDate);
  const windowLogs = filterLogsInWindow(allLogs, metric.id, bounds.start, bounds.end);

  switch (metric.type) {
    case 'numeric_min':
      return evaluateNumericMin(metric, windowLogs, bounds.start, bounds.end, lang, usePersian, isActiveOnDate);
    case 'numeric_max':
      return evaluateNumericMax(metric, windowLogs, bounds.start, bounds.end, lang, usePersian, isActiveOnDate);
    case 'numeric_range':
      return evaluateNumericRange(metric, windowLogs, bounds.start, bounds.end, lang, usePersian, isActiveOnDate);
    case 'whitelist':
      return evaluateWhitelist(metric, windowLogs, bounds.start, bounds.end, lang, usePersian, isActiveOnDate);
    case 'blacklist':
      return evaluateBlacklist(metric, windowLogs, bounds.start, bounds.end, lang, usePersian, isActiveOnDate);
    case 'composite_checklist':
      return evaluateCompositeChecklist(metric, windowLogs, bounds.start, bounds.end, lang, usePersian, isActiveOnDate);
    case 'boolean':
      return evaluateBoolean(
        metric,
        windowLogs,
        bounds.start,
        bounds.end,
        options.referenceDate,
        lang,
        usePersian,
        isActiveOnDate,
        options.isWindowEnded,
      );
    case 'formula':
      return evaluateFormula(metric, formulaScope, bounds.start, bounds.end, lang, usePersian, isActiveOnDate);
  }
}

/**
 * Evaluates an entire Goal and computes its weighted OverallGoalScore per Section 6:
 *   OverallGoalScore = Sum(metric.achievementPercent * metric.weight) / Sum(metric.weight)
 * Rules:
 *   1. Optional metrics (isOptional === true) or weight === 0 are excluded from denominator.
 *   2. Weekday-restricted metrics only count when active on referenceDate (or when a multi-day range includes an active weekday).
 *   3. Formula metrics are evaluated in a second pass using the scope built from all non-formula metrics.
 */
export function evaluateGoal(
  goalId: string,
  metrics: MetricDefinition[],
  logs: DailyLogEntry[],
  options: EvaluationOptions,
): GoalEvaluationSummary {
  const activeMetrics = metrics
    .filter((m) => m.goalId === goalId && m.active)
    .sort((a, b) => a.order - b.order);

  const nonFormulaMetrics = activeMetrics.filter((m) => m.type !== 'formula');
  const formulaMetrics = activeMetrics.filter((m) => m.type === 'formula');

  const resultsById = new Map<string, EvaluationResult>();
  const formulaScope: Record<string, number> = {};

  for (const metric of nonFormulaMetrics) {
    const res = evaluateMetric(metric, logs, options);
    resultsById.set(metric.id, res);
    formulaScope[metric.key] = res.numericValue ?? res.achievementPercent;
    formulaScope[`${metric.key}_pct`] = res.achievementPercent;
    formulaScope[`${metric.key}_raw`] = res.rawPercent;
    formulaScope[`${metric.key}_gap`] = res.gapValue;
  }

  for (const metric of formulaMetrics) {
    const res = evaluateMetric(metric, logs, options, formulaScope);
    resultsById.set(metric.id, res);
    formulaScope[metric.key] = res.numericValue ?? res.achievementPercent;
    formulaScope[`${metric.key}_pct`] = res.achievementPercent;
  }

  const metricResults: EvaluationResult[] = activeMetrics
    .map((m) => resultsById.get(m.id))
    .filter((r): r is EvaluationResult => r !== undefined);

  let weightedSum = 0;
  let totalWeight = 0;
  let achievedCount = 0;
  let warningCount = 0;
  let missedCount = 0;
  let pendingCount = 0;
  let bonusAchievedCount = 0;

  const gapCandidates: EvaluationResult[] = [];

  for (const metric of activeMetrics) {
    const result = resultsById.get(metric.id);
    if (!result) continue;

    // Check weekday applicability
    const appliesInRange =
      options.windowOverride !== undefined
        ? listActiveDatesInRange(metric, options.windowOverride).length > 0
        : isMetricActiveOnDate(metric, options.referenceDate);

    if (!appliesInRange) {
      continue;
    }

    const isOptionalOrZero = Boolean(metric.isOptional) || metric.weight <= 0;
    if (isOptionalOrZero) {
      if (result.status === 'achieved') {
        bonusAchievedCount += 1;
      }
      continue;
    }

    weightedSum += result.achievementPercent * metric.weight;
    totalWeight += metric.weight;

    if (result.status === 'achieved') achievedCount += 1;
    else if (result.status === 'warning') warningCount += 1;
    else if (result.status === 'missed') missedCount += 1;
    else pendingCount += 1;

    if (result.achievementPercent < 100) {
      gapCandidates.push(result);
    }
  }

  const overallScore = totalWeight > 0 ? round2(weightedSum / totalWeight) : 0;

  // Pick topGap: prioritize missed/warning logged metrics with lowest achievementPercent (tie-break by higher weight)
  gapCandidates.sort((a, b) => {
    const aPending = a.status === 'pending' ? 1 : 0;
    const bPending = b.status === 'pending' ? 1 : 0;
    if (aPending !== bPending) return aPending - bPending;
    if (a.achievementPercent !== b.achievementPercent) {
      return a.achievementPercent - b.achievementPercent;
    }
    return (b.weight ?? 1) - (a.weight ?? 1);
  });

  return {
    goalId,
    referenceDate: options.referenceDate,
    overallScore,
    totalWeight,
    achievedCount,
    warningCount,
    missedCount,
    pendingCount,
    bonusAchievedCount,
    metricResults,
    topGap: gapCandidates[0] ?? null,
  };
}
