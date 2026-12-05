import {
  addDays,
  getEvaluationWindowBounds,
  getIsoWeekday,
  getTodayIso,
  isMetricActiveOnDate,
  isValidIsoDate,
  listDatesInRange,
  parseIsoDate,
  toJalali,
} from '@/core/calendar';
import type {
  AppLanguage,
  CalendarSystem,
  CompositeLogValue,
  DailyLogEntry,
  IsoWeekday,
  ListLogValue,
  MetricDefinition,
  MetricLogValue,
  NumericSubCountValue,
} from '@/core/types/models';

export interface DateStripDay {
  isoDate: string;
  dayNumber: number;
  isoWeekday: IsoWeekday;
  shortWeekday: string;
  isToday: boolean;
  isSelected: boolean;
  isFuture: boolean;
}

const SHORT_WEEKDAY_FA: Record<IsoWeekday, string> = {
  6: 'ش',
  7: 'ی',
  1: 'د',
  2: 'س',
  3: 'چ',
  4: 'پ',
  5: 'ج',
};

const SHORT_WEEKDAY_EN: Record<IsoWeekday, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

export function resolveValidDateOrToday(paramDate?: string, todayIso: string = getTodayIso()): string {
  if (paramDate && isValidIsoDate(paramDate)) {
    return paramDate;
  }
  return todayIso;
}

/**
 * Builds the 7-day week strip containing `selectedDate` according to the active calendar:
 * - Jalali: Saturday -> Friday
 * - Gregorian: Monday -> Sunday
 */
export function buildWeekDateStrip(
  selectedDate: string,
  calendar: CalendarSystem,
  language: AppLanguage,
  todayIso: string = getTodayIso(),
): DateStripDay[] {
  const bounds = getEvaluationWindowBounds(selectedDate, 'weekly', calendar);
  const dates = listDatesInRange(bounds.start, bounds.end);

  return dates.map((isoDate) => {
    const { gy, gm, gd } = parseIsoDate(isoDate);
    const dayNumber = calendar === 'jalali' ? toJalali(gy, gm, gd).jd : gd;
    const isoWeekday = getIsoWeekday(isoDate);
    const shortWeekday =
      language === 'fa' ? SHORT_WEEKDAY_FA[isoWeekday] : SHORT_WEEKDAY_EN[isoWeekday];

    return {
      isoDate,
      dayNumber,
      isoWeekday,
      shortWeekday,
      isToday: isoDate === todayIso,
      isSelected: isoDate === selectedDate,
      isFuture: isoDate > todayIso,
    };
  });
}

export function shiftWeekDate(isoDate: string, deltaWeeks: number): string {
  return addDays(isoDate, deltaWeeks * 7);
}

export interface PartitionedDayMetrics {
  coreInputMetrics: MetricDefinition[];
  optionalInputMetrics: MetricDefinition[];
  formulaMetrics: MetricDefinition[];
  scheduledOtherDaysMetrics: MetricDefinition[];
}

/**
 * Separates a goal's active metrics into today's interactive inputs, optional/bonus inputs,
 * auto-calculated formula metrics, and weekday-restricted metrics that are inactive on `isoDate`.
 */
export function partitionMetricsForDate(
  metrics: MetricDefinition[],
  isoDate: string,
): PartitionedDayMetrics {
  const activeOnly = metrics
    .filter((m) => m.active)
    .sort((a, b) => a.order - b.order);

  const coreInputMetrics: MetricDefinition[] = [];
  const optionalInputMetrics: MetricDefinition[] = [];
  const formulaMetrics: MetricDefinition[] = [];
  const scheduledOtherDaysMetrics: MetricDefinition[] = [];

  for (const metric of activeOnly) {
    if (!isMetricActiveOnDate(metric, isoDate)) {
      scheduledOtherDaysMetrics.push(metric);
      continue;
    }
    if (metric.type === 'formula') {
      formulaMetrics.push(metric);
    } else if (metric.isOptional || metric.weight <= 0) {
      optionalInputMetrics.push(metric);
    } else {
      coreInputMetrics.push(metric);
    }
  }

  return {
    coreInputMetrics,
    optionalInputMetrics,
    formulaMetrics,
    scheduledOtherDaysMetrics,
  };
}

/**
 * Computes the earliest start and latest end date needed across all active metrics of a goal
 * so we fetch all relevant logs (daily, weekly, monthly, custom_days) in a single IndexedDB query.
 */
export function getRequiredLogFetchRange(
  metrics: MetricDefinition[],
  referenceDate: string,
  calendar: CalendarSystem,
): { start: string; end: string } {
  let start = referenceDate;
  let end = referenceDate;

  for (const metric of metrics) {
    if (!metric.active) continue;
    const bounds = getEvaluationWindowBounds(
      referenceDate,
      metric.window,
      calendar,
      metric.customWindowDays,
    );
    if (bounds.start < start) start = bounds.start;
    if (bounds.end > end) end = bounds.end;
  }

  return { start, end };
}

export function getNumericLogShape(
  value: MetricLogValue | undefined,
  fallback = 0,
): NumericSubCountValue {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { total: value, subCounts: {} };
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
      subCounts: value.subCounts ? { ...value.subCounts } : {},
    };
  }
  return { total: fallback, subCounts: {} };
}

export function getListLogShape(value: MetricLogValue | undefined): ListLogValue {
  if (
    typeof value === 'object' &&
    value !== null &&
    'selected' in value &&
    Array.isArray(value.selected)
  ) {
    const customOutOfList =
      'customOutOfList' in value && Array.isArray(value.customOutOfList)
        ? [...value.customOutOfList]
        : [];
    return {
      selected: [...value.selected],
      customOutOfList,
    };
  }
  return { selected: [], customOutOfList: [] };
}

export function getCompositeLogShape(value: MetricLogValue | undefined): CompositeLogValue {
  if (
    typeof value === 'object' &&
    value !== null &&
    'completedIds' in value &&
    Array.isArray(value.completedIds)
  ) {
    return {
      completedIds: [...value.completedIds],
      values: value.values ? { ...value.values } : undefined,
    };
  }
  return { completedIds: [] };
}

/**
 * Updates a sub-limit count inside a numeric_max entry while ensuring total >= sum(subCounts).
 */
export function applySubLimitDelta(
  current: NumericSubCountValue,
  subId: string,
  delta: number,
): NumericSubCountValue {
  const nextSubs: Record<string, number> = { ...(current.subCounts ?? {}) };
  const prevSub = nextSubs[subId] ?? 0;
  const nextSub = Math.max(0, Number((prevSub + delta).toFixed(2)));
  nextSubs[subId] = nextSub;

  const actualDelta = nextSub - prevSub;
  const subSum = Object.values(nextSubs).reduce((acc, n) => acc + (Number.isFinite(n) ? n : 0), 0);
  const nextTotal = Math.max(subSum, Math.max(0, Number((current.total + actualDelta).toFixed(2))));

  return {
    total: nextTotal,
    subCounts: nextSubs,
  };
}

/**
 * Computes sensible min/max slider bounds for numeric_min and numeric_range metrics.
 */
export function getNumericSliderBounds(metric: MetricDefinition): {
  min: number;
  max: number;
  step: number;
} {
  const step = metric.rule.step && metric.rule.step > 0 ? metric.rule.step : 1;
  if (metric.type === 'numeric_range') {
    const lo = metric.rule.minValue ?? 0;
    const hi = metric.rule.maxValue ?? lo + 10;
    const span = Math.max(hi - lo, step * 4);
    return {
      min: Math.max(0, Math.floor((lo - span * 0.5) / step) * step),
      max: Math.ceil((hi + span * 0.5) / step) * step,
      step,
    };
  }
  const target = metric.rule.minValue ?? metric.rule.maxValue ?? 10;
  const max = Math.max(step * 10, Math.ceil((target * 1.6) / step) * step);
  return { min: 0, max, step };
}

/**
 * Merges a single optimistic/updated DailyLogEntry into an array of existing logs
 * so live evaluation updates immediately while typing or tapping.
 */
export function mergeLogIntoList(
  logs: DailyLogEntry[],
  updated: DailyLogEntry,
): DailyLogEntry[] {
  const idx = logs.findIndex(
    (entry) => entry.metricId === updated.metricId && entry.date === updated.date,
  );
  if (idx === -1) return [...logs, updated];
  const next = [...logs];
  next[idx] = updated;
  return next;
}
