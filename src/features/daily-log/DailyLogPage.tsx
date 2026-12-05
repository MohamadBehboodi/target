import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, Card, CardContent, GoalIcon } from '@/shared/ui';
import { evaluateGoal } from '@/core/engine';
import { getEvaluationWindowBounds, getTodayIso, getWeekdayName } from '@/core/calendar';
import { db, logRepository } from '@/core/storage';
import { loadHealthyLifestyleSeed } from '@/core/seeds';
import { platformBridge } from '@/core/platform/platformBridge';
import type { DailyLogEntry, EvaluationResult, MetricDefinition, MetricLogValue } from '@/core/types/models';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { formatNumber, formatPercent } from '@/shared/utils/formatters';
import { DateStrip } from './DateStrip';
import { MetricLogCard } from './MetricLogCard';
import {
  getRequiredLogFetchRange,
  partitionMetricsForDate,
  resolveValidDateOrToday,
} from './dailyLogUtils';

export function DailyLogPage() {
  const { date: dateParam } = useParams<{ date?: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const language = useSettingsStore((s) => s.language);
  const calendar = useSettingsStore((s) => s.calendar);
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const selectedDate = resolveValidDateOrToday(dateParam, getTodayIso());
  const [selectedGoalId, setSelectedGoalId] = useState<string>('');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const goals = useLiveQuery(
    async () => {
      const all = await db.goals.orderBy('order').toArray();
      return all.filter((g) => !g.archived);
    },
    [],
  );

  // Auto-select first active goal when goals load
  useEffect(() => {
    if (!goals || goals.length === 0) return;
    if (!selectedGoalId || !goals.some((g) => g.id === selectedGoalId)) {
      const first = goals[0];
      if (first) setSelectedGoalId(first.id);
    }
  }, [goals, selectedGoalId]);

  const activeGoal = useMemo(
    () => goals?.find((g) => g.id === selectedGoalId) ?? null,
    [goals, selectedGoalId],
  );

  // Load metrics, evaluation-window logs, and week strip dots reactively from Dexie
  const logBundle = useLiveQuery(async () => {
    if (!selectedGoalId) {
      return {
        metrics: [] as MetricDefinition[],
        windowLogs: [] as DailyLogEntry[],
        loggedDatesInWeek: new Set<string>(),
      };
    }

    const metrics = await db.metrics.where('goalId').equals(selectedGoalId).sortBy('order');
    const fetchRange = getRequiredLogFetchRange(metrics, selectedDate, calendar);
    const weekBounds = getEvaluationWindowBounds(selectedDate, 'weekly', calendar);

    const minStart = fetchRange.start < weekBounds.start ? fetchRange.start : weekBounds.start;
    const maxEnd = fetchRange.end > weekBounds.end ? fetchRange.end : weekBounds.end;

    const allRangeLogs = await db.logs
      .where('[goalId+date]')
      .between([selectedGoalId, minStart], [selectedGoalId, maxEnd], true, true)
      .toArray();

    const loggedDatesInWeek = new Set<string>();
    for (const entry of allRangeLogs) {
      if (entry.date >= weekBounds.start && entry.date <= weekBounds.end) {
        loggedDatesInWeek.add(entry.date);
      }
    }

    return { metrics, windowLogs: allRangeLogs, loggedDatesInWeek };
  }, [selectedGoalId, selectedDate, calendar]);

  const metrics = logBundle?.metrics ?? [];
  const windowLogs = logBundle?.windowLogs ?? [];
  const loggedDatesInWeek = logBundle?.loggedDatesInWeek ?? new Set<string>();

  const partitioned = useMemo(
    () => partitionMetricsForDate(metrics, selectedDate),
    [metrics, selectedDate],
  );

  const todayLogsByMetricId = useMemo(() => {
    const map = new Map<string, DailyLogEntry>();
    for (const entry of windowLogs) {
      if (entry.date === selectedDate) {
        map.set(entry.metricId, entry);
      }
    }
    return map;
  }, [windowLogs, selectedDate]);

  const goalSummary = useMemo(() => {
    if (!selectedGoalId) return null;
    return evaluateGoal(selectedGoalId, metrics, windowLogs, {
      referenceDate: selectedDate,
      calendar,
      language,
      persianDigits,
    });
  }, [selectedGoalId, metrics, windowLogs, selectedDate, calendar, language, persianDigits]);

  const evalByMetricId = useMemo(() => {
    const map = new Map<string, EvaluationResult>();
    for (const res of goalSummary?.metricResults ?? []) {
      map.set(res.metricId, res);
    }
    return map;
  }, [goalSummary]);

  const handleSelectDate = (isoDate: string) => {
    navigate(`/log/${isoDate}`);
  };

  const handleSaveMetricValue = async (
    metricId: string,
    value: MetricLogValue,
    note?: string,
  ) => {
    if (!selectedGoalId) return;
    await logRepository.upsert({
      goalId: selectedGoalId,
      metricId,
      date: selectedDate,
      value,
      note,
    });
    setLastSavedAt(new Date().toISOString());
    void platformBridge.triggerHaptic('light');
  };

  const handleClearMetricLog = async (metricId: string) => {
    await logRepository.deleteByMetricAndDate(metricId, selectedDate);
    setLastSavedAt(new Date().toISOString());
  };

  const handleQuickLoadSeed = async () => {
    setSeeding(true);
    try {
      const res = await loadHealthyLifestyleSeed({ skipIfTitleExists: true });
      setSelectedGoalId(res.goal.id);
    } finally {
      setSeeding(false);
    }
  };

  const fmt = (n: number) => formatNumber(n, { usePersianDigits: persianDigits });
  const fmtPct = (n: number) => formatPercent(n, { usePersianDigits: persianDigits });

  // Loading state
  if (goals === undefined) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">{t('common.loading')}</div>
    );
  }

  // Empty state: no goals exist yet
  if (goals.length === 0) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('dailyLog.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('dailyLog.subtitle')}</p>
        </div>

        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-4 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <ClipboardCheck className="h-7 w-7" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h2 className="text-lg font-semibold">{t('dailyLog.emptyNoGoalsTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t('dailyLog.emptyNoGoalsDesc')}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                onClick={() => void handleQuickLoadSeed()}
                disabled={seeding}
              >
                <Sparkles className="h-4 w-4" />
                <span>{t('goals.actions.loadSeed')}</span>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/goals">
                  <FolderKanban className="h-4 w-4" />
                  <span>{t('nav.goals')}</span>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const totalInteractiveToday =
    partitioned.coreInputMetrics.length + partitioned.optionalInputMetrics.length;
  const loggedInteractiveToday = [
    ...partitioned.coreInputMetrics,
    ...partitioned.optionalInputMetrics,
  ].filter((m) => todayLogsByMetricId.has(m.id)).length;

  const overallScore = goalSummary?.overallScore ?? 0;
  const scoreBadgeVariant =
    overallScore >= 85 ? 'success' : overallScore >= 60 ? 'warning' : 'destructive';

  return (
    <div className="space-y-5">
      {/* Page Header + Saved Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('dailyLog.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('dailyLog.subtitle')}</p>
        </div>
        {lastSavedAt && (
          <Badge variant="success" className="gap-1.5 px-3 py-1">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{t('dailyLog.autoSaved')}</span>
          </Badge>
        )}
      </div>

      {/* Goal Switcher Pills */}
      <div className="flex flex-wrap gap-2">
        {goals.map((goal) => {
          const active = goal.id === selectedGoalId;
          return (
            <button
              key={goal.id}
              type="button"
              onClick={() => setSelectedGoalId(goal.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'border-transparent text-white shadow-sm'
                  : 'border-border bg-card text-foreground hover:bg-accent'
              }`}
              style={active ? { backgroundColor: goal.color } : undefined}
            >
              <GoalIcon name={goal.icon} className="h-4 w-4" />
              <span>{goal.title}</span>
            </button>
          );
        })}
      </div>

      {/* Horizontal Jalali / Gregorian Date Strip */}
      <DateStrip
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
        loggedDates={loggedDatesInWeek}
      />

      {/* Live Daily Score & Progress Bar */}
      {activeGoal && goalSummary && (
        <Card className="overflow-hidden">
          <div className="h-1.5 w-full" style={{ backgroundColor: activeGoal.color }} />
          <CardContent className="space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs text-muted-foreground">{t('dailyLog.liveScoreTitle')}</p>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-extrabold tabular-nums">
                    {fmtPct(overallScore)}
                  </span>
                  <Badge variant={scoreBadgeVariant}>
                    {t('dailyLog.loggedProgress', {
                      done: fmt(loggedInteractiveToday),
                      total: fmt(totalInteractiveToday),
                    })}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="success" className="tabular-nums">
                  {t('dailyLog.status.achieved')}: {fmt(goalSummary.achievedCount)}
                </Badge>
                <Badge variant="warning" className="tabular-nums">
                  {t('dailyLog.status.warning')}: {fmt(goalSummary.warningCount)}
                </Badge>
                <Badge variant="destructive" className="tabular-nums">
                  {t('dailyLog.status.missed')}: {fmt(goalSummary.missedCount)}
                </Badge>
              </div>
            </div>

            {/* Progress bar */}
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(0, overallScore))}%`,
                  backgroundColor: activeGoal.color,
                }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Core Active Metrics Form */}
      {totalInteractiveToday === 0 && partitioned.formulaMetrics.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 py-10 text-center">
            <p className="text-sm font-semibold">{t('dailyLog.noMetricsForDay')}</p>
            {activeGoal && (
              <Button variant="outline" size="sm" asChild>
                <Link to={`/goals/${activeGoal.id}`}>{t('goals.actions.manageMetrics')}</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Core metrics */}
          {partitioned.coreInputMetrics.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-muted-foreground">
                {t('dailyLog.sections.core')} ({fmt(partitioned.coreInputMetrics.length)})
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {partitioned.coreInputMetrics.map((metric) => {
                  const evaluation = evalByMetricId.get(metric.id);
                  if (!evaluation) return null;
                  return (
                    <MetricLogCard
                      key={`${metric.id}-${selectedDate}`}
                      metric={metric}
                      log={todayLogsByMetricId.get(metric.id)}
                      evaluation={evaluation}
                      onSaveValue={(val, note) => handleSaveMetricValue(metric.id, val, note)}
                      onClearLog={() => handleClearMetricLog(metric.id)}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {/* Optional / Bonus metrics */}
          {partitioned.optionalInputMetrics.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-muted-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>
                  {t('dailyLog.sections.optional')} ({fmt(partitioned.optionalInputMetrics.length)})
                </span>
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {partitioned.optionalInputMetrics.map((metric) => {
                  const evaluation = evalByMetricId.get(metric.id);
                  if (!evaluation) return null;
                  return (
                    <MetricLogCard
                      key={`${metric.id}-${selectedDate}`}
                      metric={metric}
                      log={todayLogsByMetricId.get(metric.id)}
                      evaluation={evaluation}
                      onSaveValue={(val, note) => handleSaveMetricValue(metric.id, val, note)}
                      onClearLog={() => handleClearMetricLog(metric.id)}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {/* Auto-calculated Formula metrics */}
          {partitioned.formulaMetrics.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-muted-foreground">
                {t('dailyLog.sections.formula')} ({fmt(partitioned.formulaMetrics.length)})
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {partitioned.formulaMetrics.map((metric) => {
                  const evaluation = evalByMetricId.get(metric.id);
                  if (!evaluation) return null;
                  return (
                    <MetricLogCard
                      key={`${metric.id}-${selectedDate}`}
                      metric={metric}
                      evaluation={evaluation}
                      onSaveValue={async () => {}}
                      onClearLog={async () => {}}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {/* Subtle notice for weekday-restricted metrics not active on selectedDate */}
          {partitioned.scheduledOtherDaysMetrics.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
              <CalendarClock className="h-4 w-4 shrink-0 text-primary" />
              <span>{t('dailyLog.otherDaysScheduled')}:</span>
              {partitioned.scheduledOtherDaysMetrics.map((m) => (
                <Badge key={m.id} variant="outline" className="text-[11px]">
                  {m.title} (
                  {(m.activeWeekdays ?? [])
                    .map((d) => getWeekdayName(d, language))
                    .join(language === 'fa' ? '، ' : ', ')}
                  )
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
