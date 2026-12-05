import {
  addDays,
  diffDays,
  formatDisplayDate,
  getEvaluationWindowBounds,
  getTodayIso,
  isMetricActiveOnDate,
  listDatesInRange,
  parseIsoDate,
  toJalali,
} from '@/core/calendar';
import { evaluateGoal, evaluateMetric } from '@/core/engine';
import type { DateRange, GoalEvaluationSummary } from '@/core/types/evaluation';
import type {
  AppLanguage,
  CalendarSystem,
  DailyLogEntry,
  EvaluationResult,
  Goal,
  MetricDefinition,
  MetricLogValue,
} from '@/core/types/models';
import { formatNumber, toPersianDigits } from '@/shared/utils/formatters';

export type AnalyticsRangePreset = 'today' | '7d' | 'current_month' | '30d' | 'custom';

export interface ResolvedAnalyticsRange {
  current: DateRange;
  previous: DateRange;
  dayCount: number;
}

export interface DailyTrendPoint {
  date: string;
  shortLabel: string;
  fullLabel: string;
  score: number;
  loggedCount: number;
}

export interface StreakStats {
  currentStreak: number;
  bestStreak: number;
  activeDays: number;
}

export interface HeatmapCell {
  isoDate: string;
  score: number | null;
  level: 0 | 1 | 2 | 3 | 4;
  hasLogs: boolean;
  displayDate: string;
  isFuture: boolean;
}

export interface HeatmapWeekColumn {
  weekStart: string;
  monthLabel?: string;
  days: HeatmapCell[];
}

export interface GapBarDatum {
  metricId: string;
  goalId: string;
  title: string;
  shortTitle: string;
  deviationPercent: number; // Negative = deficit/gap, >=0 = met/surplus
  achievementPercent: number;
  status: EvaluationResult['status'];
  gapLabel: string;
}

export interface RadarDatum {
  id: string;
  label: string;
  score: number;
  fullMark: number;
}

export interface DashboardAnalyticsBundle {
  range: ResolvedAnalyticsRange;
  overallScore: number;
  previousScore: number | null;
  scoreDelta: number | null;
  achievedCount: number;
  warningCount: number;
  missedCount: number;
  pendingCount: number;
  totalCoreMetrics: number;
  streaks: StreakStats;
  topGap: (EvaluationResult & { goalId: string; goalTitle: string }) | null;
  metricCards: Array<{
    goal: Goal;
    metric: MetricDefinition;
    result: EvaluationResult;
  }>;
  trendSeries: DailyTrendPoint[];
  gapBarData: GapBarDatum[];
  radarData: RadarDatum[];
  heatmapWeeks: HeatmapWeekColumn[];
}

export interface MetricDrilldownPoint {
  date: string;
  shortLabel: string;
  fullLabel: string;
  logged: boolean;
  achievementPercent: number;
  numericValue: number | null;
  gapValue: number;
  status: EvaluationResult['status'];
  actualSummary: string;
  gapLabel: string;
  note?: string;
}

export interface MetricDrilldownBundle {
  range: ResolvedAnalyticsRange;
  summary: EvaluationResult;
  previousPercent: number | null;
  percentDelta: number | null;
  dailySeries: MetricDrilldownPoint[];
  loggedDaysCount: number;
  achievedDaysCount: number;
  currentStreak: number;
  bestStreak: number;
  bestDay: MetricDrilldownPoint | null;
  worstDay: MetricDrilldownPoint | null;
  historyEntries: Array<{
    log: DailyLogEntry;
    displayDate: string;
    formattedValue: string;
    status: EvaluationResult['status'];
    achievementPercent: number;
  }>;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function formatShortAxisDate(
  isoDate: string,
  calendar: CalendarSystem,
  usePersianDigits: boolean,
): string {
  const { gy, gm, gd } = parseIsoDate(isoDate);
  let raw: string;
  if (calendar === 'jalali') {
    const j = toJalali(gy, gm, gd);
    raw = `${j.jm}/${j.jd}`;
  } else {
    raw = `${gm}/${gd}`;
  }
  return usePersianDigits ? toPersianDigits(raw) : raw;
}

function truncateLabel(text: string, maxLen = 16): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

/**
 * Resolves a dashboard preset or custom date range along with its matching comparison previous window.
 */
export function resolveAnalyticsRange(
  preset: AnalyticsRangePreset,
  calendar: CalendarSystem,
  todayIso: string = getTodayIso(),
  customRange?: DateRange,
): ResolvedAnalyticsRange {
  if (preset === 'today') {
    const prevDay = addDays(todayIso, -1);
    return {
      current: { start: todayIso, end: todayIso },
      previous: { start: prevDay, end: prevDay },
      dayCount: 1,
    };
  }

  if (preset === '7d') {
    const start = addDays(todayIso, -6);
    return {
      current: { start, end: todayIso },
      previous: { start: addDays(start, -7), end: addDays(start, -1) },
      dayCount: 7,
    };
  }

  if (preset === '30d') {
    const start = addDays(todayIso, -29);
    return {
      current: { start, end: todayIso },
      previous: { start: addDays(start, -30), end: addDays(start, -1) },
      dayCount: 30,
    };
  }

  if (preset === 'current_month') {
    const currentMonth = getEvaluationWindowBounds(todayIso, 'monthly', calendar);
    const prevMonthRef = addDays(currentMonth.start, -1);
    const prevMonth = getEvaluationWindowBounds(prevMonthRef, 'monthly', calendar);
    const clampedEnd = currentMonth.end > todayIso ? todayIso : currentMonth.end;
    const dayCount = Math.max(1, diffDays(currentMonth.start, clampedEnd) + 1);
    return {
      current: { start: currentMonth.start, end: clampedEnd },
      previous: prevMonth,
      dayCount,
    };
  }

  // custom
  const rawStart = customRange?.start ?? addDays(todayIso, -6);
  const rawEnd = customRange?.end ?? todayIso;
  const start = rawStart <= rawEnd ? rawStart : rawEnd;
  const end = rawStart <= rawEnd ? rawEnd : rawStart;
  const dayCount = Math.max(1, diffDays(start, end) + 1);

  return {
    current: { start, end },
    previous: { start: addDays(start, -dayCount), end: addDays(start, -1) },
    dayCount,
  };
}

/**
 * Evaluates a set of goals for a specific range and returns weighted combined score.
 */
function evaluateGoalSetForRange(
  goals: Goal[],
  metrics: MetricDefinition[],
  logs: DailyLogEntry[],
  range: DateRange,
  calendar: CalendarSystem,
  language: AppLanguage,
  persianDigits: boolean,
): {
  summaries: Map<string, GoalEvaluationSummary>;
  combinedScore: number;
  hasAnyLogs: boolean;
} {
  const summaries = new Map<string, GoalEvaluationSummary>();
  let totalWeighted = 0;
  let totalWeights = 0;

  const rangeLogs = logs.filter((l) => l.date >= range.start && l.date <= range.end);

  for (const goal of goals) {
    const goalMetrics = metrics.filter((m) => m.goalId === goal.id && m.active);
    const goalLogs = logs.filter((l) => l.goalId === goal.id);
    const summary = evaluateGoal(goal.id, goalMetrics, goalLogs, {
      referenceDate: range.end,
      calendar,
      language,
      persianDigits,
      windowOverride: range,
    });
    summaries.set(goal.id, summary);
    if (summary.totalWeight > 0) {
      totalWeighted += summary.overallScore * summary.totalWeight;
      totalWeights += summary.totalWeight;
    }
  }

  return {
    summaries,
    combinedScore: totalWeights > 0 ? round1(totalWeighted / totalWeights) : 0,
    hasAnyLogs: rangeLogs.length > 0,
  };
}

function scoreToHeatmapLevel(score: number | null, hasLogs: boolean): 0 | 1 | 2 | 3 | 4 {
  if (!hasLogs || score === null) return 0;
  if (score >= 90) return 4;
  if (score >= 75) return 3;
  if (score >= 50) return 2;
  return 1;
}

/**
 * Computes day-by-day compliance scores for an array of dates.
 */
function evaluateDailyScores(
  dates: string[],
  goals: Goal[],
  metrics: MetricDefinition[],
  logs: DailyLogEntry[],
  calendar: CalendarSystem,
  language: AppLanguage,
  persianDigits: boolean,
): DailyTrendPoint[] {
  const logsByDate = new Map<string, DailyLogEntry[]>();
  for (const entry of logs) {
    const arr = logsByDate.get(entry.date);
    if (arr) arr.push(entry);
    else logsByDate.set(entry.date, [entry]);
  }

  return dates.map((date) => {
    const dayLogs = logsByDate.get(date) ?? [];
    let weightedSum = 0;
    let weightTotal = 0;

    for (const goal of goals) {
      const goalMetrics = metrics.filter((m) => m.goalId === goal.id && m.active);
      if (goalMetrics.length === 0) continue;
      const goalLogs = logs.filter((l) => l.goalId === goal.id);
      const summary = evaluateGoal(goal.id, goalMetrics, goalLogs, {
        referenceDate: date,
        calendar,
        language,
        persianDigits,
      });
      if (summary.totalWeight > 0) {
        weightedSum += summary.overallScore * summary.totalWeight;
        weightTotal += summary.totalWeight;
      }
    }

    const score = dayLogs.length === 0 ? 0 : weightTotal > 0 ? round1(weightedSum / weightTotal) : 0;

    return {
      date,
      shortLabel: formatShortAxisDate(date, calendar, persianDigits),
      fullLabel: formatDisplayDate(date, calendar, language, {
        usePersianDigits: persianDigits,
        includeWeekday: true,
      }),
      score,
      loggedCount: dayLogs.length,
    };
  });
}

/**
 * Computes current & best streak from chronological daily points.
 * A day counts toward streak if at least one metric was logged and daily score >= 60%.
 */
export function computeStreaksFromPoints(
  points: Array<{ date: string; loggedCount: number; score: number }>,
  todayIso: string,
): StreakStats {
  let bestStreak = 0;
  let running = 0;
  let activeDays = 0;

  for (const p of points) {
    if (p.loggedCount > 0) activeDays += 1;
    if (p.loggedCount > 0 && p.score >= 60) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (p.date < todayIso) {
      running = 0;
    }
  }

  // Current streak: count backwards from today (allowing today to still be in-progress)
  let currentStreak = 0;
  for (let i = points.length - 1; i >= 0; i -= 1) {
    const p = points[i];
    if (!p) continue;
    if (p.date === todayIso && p.loggedCount === 0) {
      continue; // Today not logged yet shouldn't immediately break yesterday's active streak
    }
    if (p.loggedCount > 0 && p.score >= 60) {
      currentStreak += 1;
    } else {
      break;
    }
  }

  return { currentStreak, bestStreak, activeDays };
}

/**
 * Builds an 8-week (56-day) GitHub-style Activity Heatmap aligned to the active calendar's week start.
 */
export function buildHeatmapGrid(
  goals: Goal[],
  metrics: MetricDefinition[],
  logs: DailyLogEntry[],
  calendar: CalendarSystem,
  language: AppLanguage,
  persianDigits: boolean,
  todayIso: string = getTodayIso(),
  weeksCount = 8,
): HeatmapWeekColumn[] {
  const currentWeek = getEvaluationWindowBounds(todayIso, 'weekly', calendar);
  const gridStart = addDays(currentWeek.start, -(weeksCount - 1) * 7);
  const gridEnd = currentWeek.end;
  const allDates = listDatesInRange(gridStart, gridEnd);

  const pastOrTodayDates = allDates.filter((d) => d <= todayIso);
  const dailyPoints = evaluateDailyScores(
    pastOrTodayDates,
    goals,
    metrics,
    logs,
    calendar,
    language,
    persianDigits,
  );
  const pointByDate = new Map(dailyPoints.map((p) => [p.date, p]));

  const columns: HeatmapWeekColumn[] = [];
  for (let w = 0; w < weeksCount; w += 1) {
    const weekDates = allDates.slice(w * 7, w * 7 + 7);
    const weekStart = weekDates[0] ?? gridStart;
    const days: HeatmapCell[] = weekDates.map((isoDate) => {
      const isFuture = isoDate > todayIso;
      const point = pointByDate.get(isoDate);
      const hasLogs = Boolean(point && point.loggedCount > 0);
      const score = !isFuture && point ? point.score : null;
      return {
        isoDate,
        score,
        level: isFuture ? 0 : scoreToHeatmapLevel(score, hasLogs),
        hasLogs,
        displayDate: formatDisplayDate(isoDate, calendar, language, {
          usePersianDigits: persianDigits,
          includeWeekday: true,
        }),
        isFuture,
      };
    });

    columns.push({ weekStart, days });
  }

  return columns;
}

/**
 * Master pure analytics builder for the Dashboard screen (supports single goal OR "all" goals overview).
 */
export function buildDashboardAnalytics(params: {
  goals: Goal[];
  metrics: MetricDefinition[];
  logs: DailyLogEntry[];
  selectedGoalId: string | 'all';
  preset: AnalyticsRangePreset;
  customRange?: DateRange;
  calendar: CalendarSystem;
  language: AppLanguage;
  persianDigits: boolean;
  todayIso?: string;
}): DashboardAnalyticsBundle {
  const todayIso = params.todayIso ?? getTodayIso();
  const activeGoals = params.goals.filter((g) => !g.archived);
  const scopedGoals =
    params.selectedGoalId === 'all'
      ? activeGoals
      : activeGoals.filter((g) => g.id === params.selectedGoalId);

  const scopedGoalIds = new Set(scopedGoals.map((g) => g.id));
  const scopedMetrics = params.metrics.filter((m) => scopedGoalIds.has(m.goalId) && m.active);
  const scopedLogs = params.logs.filter((l) => scopedGoalIds.has(l.goalId));

  const range = resolveAnalyticsRange(params.preset, params.calendar, todayIso, params.customRange);

  const currentEval = evaluateGoalSetForRange(
    scopedGoals,
    scopedMetrics,
    scopedLogs,
    range.current,
    params.calendar,
    params.language,
    params.persianDigits,
  );

  const prevEval = evaluateGoalSetForRange(
    scopedGoals,
    scopedMetrics,
    scopedLogs,
    range.previous,
    params.calendar,
    params.language,
    params.persianDigits,
  );

  const previousScore = prevEval.hasAnyLogs ? prevEval.combinedScore : null;
  const scoreDelta =
    previousScore !== null ? round1(currentEval.combinedScore - previousScore) : null;

  let achievedCount = 0;
  let warningCount = 0;
  let missedCount = 0;
  let pendingCount = 0;

  const goalById = new Map(scopedGoals.map((g) => [g.id, g]));
  const metricById = new Map(scopedMetrics.map((m) => [m.id, m]));
  const metricCards: DashboardAnalyticsBundle['metricCards'] = [];
  const topGapCandidates: Array<EvaluationResult & { goalId: string; goalTitle: string }> = [];

  for (const goal of scopedGoals) {
    const summary = currentEval.summaries.get(goal.id);
    if (!summary) continue;

    achievedCount += summary.achievedCount;
    warningCount += summary.warningCount;
    missedCount += summary.missedCount;
    pendingCount += summary.pendingCount;

    for (const result of summary.metricResults) {
      const metric = metricById.get(result.metricId);
      const ownerGoal = goalById.get(goal.id);
      if (!metric || !ownerGoal) continue;

      metricCards.push({ goal: ownerGoal, metric, result });

      if (!result.isBonus && result.achievementPercent < 100) {
        topGapCandidates.push({
          ...result,
          goalId: ownerGoal.id,
          goalTitle: ownerGoal.title,
        });
      }
    }
  }

  topGapCandidates.sort((a, b) => {
    const aPending = a.status === 'pending' ? 1 : 0;
    const bPending = b.status === 'pending' ? 1 : 0;
    if (aPending !== bPending) return aPending - bPending;
    if (a.achievementPercent !== b.achievementPercent) {
      return a.achievementPercent - b.achievementPercent;
    }
    return (b.weight ?? 1) - (a.weight ?? 1);
  });

  // Daily trend chart points (for 'today' preset, show last 7 days so the trend chart stays meaningful)
  const trendRange: DateRange =
    range.dayCount === 1
      ? { start: addDays(range.current.end, -6), end: range.current.end }
      : range.current;
  const trendDates = listDatesInRange(trendRange.start, trendRange.end);
  const trendSeries = evaluateDailyScores(
    trendDates,
    scopedGoals,
    scopedMetrics,
    scopedLogs,
    params.calendar,
    params.language,
    params.persianDigits,
  );

  // Streaks over last 30 days
  const streakDates = listDatesInRange(addDays(todayIso, -29), todayIso);
  const streakPoints = evaluateDailyScores(
    streakDates,
    scopedGoals,
    scopedMetrics,
    scopedLogs,
    params.calendar,
    params.language,
    params.persianDigits,
  );
  const streaks = computeStreaksFromPoints(streakPoints, todayIso);

  // Gap Bar Chart (diverging around 0: negative = gap below standard, positive = achieved/overachieved)
  const gapBarData: GapBarDatum[] = metricCards
    .filter((item) => !item.result.isBonus)
    .map(({ goal, metric, result }) => {
      let deviationPercent: number;
      if (result.status === 'pending') {
        deviationPercent = 0;
      } else if (result.achievementPercent >= 100) {
        const bonusOver = Math.min(25, Math.max(0, round1(result.rawPercent - 100)));
        deviationPercent = bonusOver > 0 ? bonusOver : 5; // Small positive green bar for on-target
      } else {
        deviationPercent = round1(result.achievementPercent - 100); // -100 .. -0.1
      }

      return {
        metricId: metric.id,
        goalId: goal.id,
        title: metric.title,
        shortTitle: truncateLabel(metric.title, 18),
        deviationPercent,
        achievementPercent: result.achievementPercent,
        status: result.status,
        gapLabel: result.gapLabel,
      };
    });

  // Radar Chart: compare Goals when viewing "all" (and >=2 goals), otherwise compare Metrics
  let radarData: RadarDatum[];
  if (params.selectedGoalId === 'all' && scopedGoals.length >= 2) {
    radarData = scopedGoals.map((goal) => ({
      id: goal.id,
      label: truncateLabel(goal.title, 14),
      score: round1(currentEval.summaries.get(goal.id)?.overallScore ?? 0),
      fullMark: 100,
    }));
  } else {
    radarData = metricCards.slice(0, 8).map(({ metric, result }) => ({
      id: metric.id,
      label: truncateLabel(metric.title, 14),
      score: round1(result.achievementPercent),
      fullMark: 100,
    }));
  }

  // Activity Heatmap (8 weeks)
  const heatmapWeeks = buildHeatmapGrid(
    scopedGoals,
    scopedMetrics,
    scopedLogs,
    params.calendar,
    params.language,
    params.persianDigits,
    todayIso,
    8,
  );

  return {
    range,
    overallScore: currentEval.combinedScore,
    previousScore,
    scoreDelta,
    achievedCount,
    warningCount,
    missedCount,
    pendingCount,
    totalCoreMetrics: achievedCount + warningCount + missedCount + pendingCount,
    streaks,
    topGap: topGapCandidates[0] ?? null,
    metricCards,
    trendSeries,
    gapBarData,
    radarData,
    heatmapWeeks,
  };
}

export function formatRawLogValue(
  metric: MetricDefinition,
  value: MetricLogValue,
  language: AppLanguage,
  persianDigits: boolean,
): string {
  const fmt = (n: number) =>
    formatNumber(n, { usePersianDigits: persianDigits, maxFractionDigits: 2 });
  const unit = metric.rule.unit ? ` ${metric.rule.unit}` : '';

  if (typeof value === 'number') {
    return `${fmt(value)}${unit}`;
  }
  if (typeof value === 'boolean') {
    return value
      ? language === 'fa'
        ? 'انجام شد'
        : 'Done'
      : language === 'fa'
        ? 'انجام نشد'
        : 'Skipped';
  }
  if (typeof value === 'object' && value !== null) {
    if ('total' in value && typeof value.total === 'number') {
      const base = `${fmt(value.total)}${unit}`;
      const subParts = Object.entries(value.subCounts ?? {})
        .filter(([, count]) => count > 0)
        .map(([subId, count]) => {
          const label = metric.rule.subLimits?.find((s) => s.id === subId)?.label ?? subId;
          return `${label}: ${fmt(count)}`;
        });
      return subParts.length > 0 ? `${base} (${subParts.join('، ')})` : base;
    }
    if ('selected' in value && Array.isArray(value.selected)) {
      const parts = [...value.selected, ...(value.customOutOfList ?? [])];
      if (parts.length === 0) {
        return language === 'fa' ? 'روز پاک (۰ مورد)' : 'Clean day (0 items)';
      }
      return parts.join(language === 'fa' ? '، ' : ', ');
    }
    if ('completedIds' in value && Array.isArray(value.completedIds)) {
      const total = metric.rule.subItems?.length ?? 0;
      return language === 'fa'
        ? `${fmt(value.completedIds.length)} از ${fmt(total)} بخش`
        : `${value.completedIds.length} / ${total} parts`;
    }
  }
  return '—';
}

/**
 * Pure analytics builder for the Metric Drill-Down screen (/goals/:goalId/metrics/:metricId).
 */
export function buildMetricDrilldown(params: {
  metric: MetricDefinition;
  goalMetrics: MetricDefinition[];
  goalLogs: DailyLogEntry[];
  preset: AnalyticsRangePreset;
  customRange?: DateRange;
  calendar: CalendarSystem;
  language: AppLanguage;
  persianDigits: boolean;
  todayIso?: string;
}): MetricDrilldownBundle {
  const todayIso = params.todayIso ?? getTodayIso();
  const range = resolveAnalyticsRange(params.preset, params.calendar, todayIso, params.customRange);

  const evalMetricForWindow = (win: DateRange): EvaluationResult => {
    if (params.metric.type === 'formula') {
      const goalSummary = evaluateGoal(params.metric.goalId, params.goalMetrics, params.goalLogs, {
        referenceDate: win.end,
        calendar: params.calendar,
        language: params.language,
        persianDigits: params.persianDigits,
        windowOverride: win,
      });
      const found = goalSummary.metricResults.find((r) => r.metricId === params.metric.id);
      if (found) return found;
    }
    return evaluateMetric(params.metric, params.goalLogs, {
      referenceDate: win.end,
      calendar: params.calendar,
      language: params.language,
      persianDigits: params.persianDigits,
      windowOverride: win,
    });
  };

  const summary = evalMetricForWindow(range.current);
  const prevSummary = evalMetricForWindow(range.previous);
  const previousPercent = prevSummary.status === 'pending' ? null : prevSummary.achievementPercent;
  const percentDelta =
    previousPercent !== null ? round1(summary.achievementPercent - previousPercent) : null;

  const metricLogs = params.goalLogs.filter((l) => l.metricId === params.metric.id);
  const logByDate = new Map(metricLogs.map((l) => [l.date, l]));

  const seriesRange: DateRange =
    range.dayCount === 1
      ? { start: addDays(range.current.end, -6), end: range.current.end }
      : range.current;
  const dates = listDatesInRange(seriesRange.start, seriesRange.end);

  const dailySeries: MetricDrilldownPoint[] = dates.map((date) => {
    const dayLog = logByDate.get(date);
    const dayEval = evalMetricForWindow({ start: date, end: date });
    const logged = dayLog !== undefined || (params.metric.type === 'formula' && dayEval.status !== 'pending');

    return {
      date,
      shortLabel: formatShortAxisDate(date, params.calendar, params.persianDigits),
      fullLabel: formatDisplayDate(date, params.calendar, params.language, {
        usePersianDigits: params.persianDigits,
        includeWeekday: true,
      }),
      logged,
      achievementPercent: logged ? dayEval.achievementPercent : 0,
      numericValue: logged && dayEval.numericValue !== undefined ? dayEval.numericValue : null,
      gapValue: logged ? dayEval.gapValue : 0,
      status: logged ? dayEval.status : 'pending',
      actualSummary: dayEval.actualSummary,
      gapLabel: dayEval.gapLabel,
      note: dayLog?.note,
    };
  });

  const loggedPoints = dailySeries.filter((p) => p.logged);
  const achievedDaysCount = loggedPoints.filter((p) => p.status === 'achieved').length;

  let bestDay: MetricDrilldownPoint | null = null;
  let worstDay: MetricDrilldownPoint | null = null;
  for (const p of loggedPoints) {
    if (
      !bestDay ||
      p.achievementPercent > bestDay.achievementPercent ||
      (p.achievementPercent === bestDay.achievementPercent &&
        (p.numericValue ?? 0) > (bestDay.numericValue ?? 0))
    ) {
      bestDay = p;
    }
    if (
      !worstDay ||
      p.achievementPercent < worstDay.achievementPercent ||
      (p.achievementPercent === worstDay.achievementPercent &&
        (p.numericValue ?? 0) < (worstDay.numericValue ?? 0))
    ) {
      worstDay = p;
    }
  }

  // Metric-level streak over active dates in the series
  let bestStreak = 0;
  let running = 0;
  for (const p of dailySeries) {
    if (!isMetricActiveOnDate(params.metric, p.date)) continue;
    if (p.logged && p.status === 'achieved') {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (p.date < todayIso) {
      running = 0;
    }
  }

  let currentStreak = 0;
  for (let i = dailySeries.length - 1; i >= 0; i -= 1) {
    const p = dailySeries[i];
    if (!p || !isMetricActiveOnDate(params.metric, p.date)) continue;
    if (p.date === todayIso && !p.logged) continue;
    if (p.logged && p.status === 'achieved') {
      currentStreak += 1;
    } else {
      break;
    }
  }

  // Reverse chronological log history table within selected range
  const rangeLogs = metricLogs
    .filter((l) => l.date >= range.current.start && l.date <= range.current.end)
    .sort((a, b) => b.date.localeCompare(a.date));

  const historyEntries = rangeLogs.map((log) => {
    const dayEval = evalMetricForWindow({ start: log.date, end: log.date });
    return {
      log,
      displayDate: formatDisplayDate(log.date, params.calendar, params.language, {
        usePersianDigits: params.persianDigits,
        includeWeekday: true,
      }),
      formattedValue: formatRawLogValue(
        params.metric,
        log.value,
        params.language,
        params.persianDigits,
      ),
      status: dayEval.status,
      achievementPercent: dayEval.achievementPercent,
    };
  });

  return {
    range,
    summary,
    previousPercent,
    percentDelta,
    dailySeries,
    loggedDaysCount: loggedPoints.length,
    achievedDaysCount,
    currentStreak,
    bestStreak,
    bestDay,
    worstDay,
    historyEntries,
  };
}
