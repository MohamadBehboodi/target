import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  FolderKanban,
  Layers,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, GoalIcon } from '@/shared/ui';
import { addDays, formatDisplayDate, getTodayIso } from '@/core/calendar';
import { db } from '@/core/storage';
import { seedHealthyLifestyleDemoLogs } from '@/core/seeds';
import { formatNumber, formatPercent } from '@/shared/utils/formatters';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import {
  buildDashboardAnalytics,
  type AnalyticsRangePreset,
} from './analyticsEngine';
import { RadialGauge } from './RadialGauge';
import { DashboardCharts } from './DashboardCharts';
import { GapAnalysisPanel } from './GapAnalysisPanel';
import { ActivityHeatmap } from './ActivityHeatmap';

const RANGE_PRESETS: AnalyticsRangePreset[] = [
  'today',
  '7d',
  'current_month',
  '30d',
  'custom',
];

export function DashboardPage() {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const calendar = useSettingsStore((s) => s.calendar);
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const todayIso = getTodayIso();
  const [selectedGoalId, setSelectedGoalId] = useState<string | 'all'>('all');
  const [preset, setPreset] = useState<AnalyticsRangePreset>('7d');
  const [customStart, setCustomStart] = useState<string>(() => addDays(todayIso, -13));
  const [customEnd, setCustomEnd] = useState<string>(todayIso);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const dbState = useLiveQuery(async () => {
    const [goals, metrics, logs] = await Promise.all([
      db.goals.orderBy('order').toArray(),
      db.metrics.toArray(),
      db.logs.toArray(),
    ]);
    return { goals, metrics, logs };
  }, []);

  const fmt = (n: number) =>
    formatNumber(n, { usePersianDigits: persianDigits, maxFractionDigits: 1 });
  const fmtPct = (n: number) => formatPercent(n, { usePersianDigits: persianDigits });

  const handleLoadDemo = async () => {
    setSeedingDemo(true);
    try {
      const res = await seedHealthyLifestyleDemoLogs({ days: 14 });
      setSelectedGoalId(res.goalId);
      setPreset('7d');
    } finally {
      setSeedingDemo(false);
    }
  };

  if (dbState === undefined) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">{t('common.loading')}</div>
    );
  }

  const activeGoals = dbState.goals.filter((g) => !g.archived);
  const effectiveGoalId: string | 'all' =
    selectedGoalId !== 'all' && !activeGoals.some((g) => g.id === selectedGoalId)
      ? 'all'
      : selectedGoalId;

  const selectedGoalObj =
    effectiveGoalId === 'all'
      ? null
      : (activeGoals.find((g) => g.id === effectiveGoalId) ?? null);

  const todayFormatted = formatDisplayDate(todayIso, calendar, language, {
    usePersianDigits: persianDigits,
    includeWeekday: true,
  });

  // Empty onboarding state when no goals exist
  if (activeGoals.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight">{t('dashboard.title')}</h1>
            <p className="text-sm text-muted-foreground">{t('dashboard.subtitle')}</p>
          </div>
          <Badge variant="outline" className="px-3 py-1 text-xs">
            {todayFormatted}
          </Badge>
        </div>

        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-4 py-14 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Sparkles className="h-8 w-8" />
            </div>
            <div className="max-w-lg space-y-2">
              <h2 className="text-lg font-bold">{t('dashboard.emptyTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t('dashboard.emptyDesc')}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button type="button" onClick={() => void handleLoadDemo()} disabled={seedingDemo}>
                <Sparkles className="h-4 w-4" />
                <span>
                  {seedingDemo
                    ? t('common.loading')
                    : t('dashboard.loadDemoButton')}
                </span>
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

  const analytics = buildDashboardAnalytics({
    goals: dbState.goals,
    metrics: dbState.metrics,
    logs: dbState.logs,
    selectedGoalId: effectiveGoalId,
    preset,
    customRange: { start: customStart, end: customEnd },
    calendar,
    language,
    persianDigits,
    todayIso,
  });

  const accentColor = selectedGoalObj?.color ?? '#0D9488';
  const hasAnyLogsAtAll = dbState.logs.length > 0;

  return (
    <div className="space-y-6">
      {/* Header + Quick Log CTA */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('dashboard.title')}</h1>
          <p className="text-sm text-muted-foreground">{todayFormatted}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!hasAnyLogsAtAll && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleLoadDemo()}
              disabled={seedingDemo}
            >
              <Sparkles className="h-4 w-4" />
              <span>{t('dashboard.loadDemoButton')}</span>
            </Button>
          )}
          <Button size="sm" asChild>
            <Link to="/log">
              <ClipboardCheck className="h-4 w-4" />
              <span>{t('nav.dailyLog')}</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Filters Row: Goal Switcher + Time Range Selector */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Goal switcher pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedGoalId('all')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              effectiveGoalId === 'all'
                ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                : 'border-border bg-background text-foreground hover:bg-accent'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t('dashboard.filters.allGoals')}</span>
          </button>

          {activeGoals.map((goal) => {
            const isSelected = effectiveGoalId === goal.id;
            return (
              <button
                key={goal.id}
                type="button"
                onClick={() => setSelectedGoalId(goal.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'border-transparent text-white shadow-sm'
                    : 'border-border bg-background text-foreground hover:bg-accent'
                }`}
                style={isSelected ? { backgroundColor: goal.color } : undefined}
              >
                <GoalIcon name={goal.icon} className="h-3.5 w-3.5" />
                <span>{goal.title}</span>
              </button>
            );
          })}
        </div>

        {/* Date range selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          {RANGE_PRESETS.map((p) => (
            <Button
              key={p}
              type="button"
              size="sm"
              variant={preset === p ? 'default' : 'outline'}
              onClick={() => setPreset(p)}
              className="h-8 text-xs"
            >
              {t(`dashboard.ranges.${p}`)}
            </Button>
          ))}
        </div>
      </div>

      {/* Custom Date Inputs */}
      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
          <label className="flex items-center gap-2">
            <span className="font-medium text-muted-foreground">{t('dashboard.ranges.from')}</span>
            <input
              type="date"
              value={customStart}
              max={todayIso}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="font-medium text-muted-foreground">{t('dashboard.ranges.to')}</span>
            <input
              type="date"
              value={customEnd}
              max={todayIso}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs"
            />
          </label>
        </div>
      )}

      {/* Hero KPI Overview Row: Radial Gauge + 4 KPI Summary Cards */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Radial Gauge Card */}
        <Card className="lg:col-span-4">
          <CardContent className="flex flex-col items-center justify-center gap-3 p-5 text-center">
            <RadialGauge
              score={analytics.overallScore}
              label={selectedGoalObj ? selectedGoalObj.title : t('dashboard.filters.allGoals')}
              color={accentColor}
            />
            {analytics.scoreDelta !== null ? (
              <Badge
                variant={analytics.scoreDelta >= 0 ? 'success' : 'destructive'}
                className="gap-1 tabular-nums"
              >
                {analytics.scoreDelta >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                <span>
                  {analytics.scoreDelta >= 0 ? '+' : ''}
                  {fmt(analytics.scoreDelta)}% {t('dashboard.kpis.vsPrevPeriod')}
                </span>
              </Badge>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t('dashboard.kpis.noPrevComparison')}
              </p>
            )}
          </CardContent>
        </Card>

        {/* 4 KPI Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          {/* Card 1: Streak */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription>{t('dashboard.kpis.streak')}</CardDescription>
              <Flame className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-extrabold tabular-nums">
                {fmt(analytics.streaks.currentStreak)}{' '}
                <span className="text-sm font-medium text-muted-foreground">
                  {t('dashboard.kpis.days')}
                </span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                {t('dashboard.kpis.bestStreak', { days: fmt(analytics.streaks.bestStreak) })}
              </p>
            </CardContent>
          </Card>

          {/* Card 2: Green Metrics Count */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription>{t('dashboard.kpis.greenMetrics')}</CardDescription>
              <CheckCircle2 className="h-4 w-4 text-success" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-extrabold text-success tabular-nums">
                {fmt(analytics.achievedCount)}{' '}
                <span className="text-sm font-medium text-muted-foreground">
                  / {fmt(analytics.totalCoreMetrics)}
                </span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                {t('dailyLog.status.warning')}: {fmt(analytics.warningCount)} •{' '}
                {t('dailyLog.status.missed')}: {fmt(analytics.missedCount)}
              </p>
            </CardContent>
          </Card>

          {/* Card 3: Active Logged Days */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription>{t('dashboard.kpis.rangeWindow')}</CardDescription>
              <ClipboardCheck className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <p className="text-base font-bold tabular-nums">
                {formatDisplayDate(analytics.range.current.start, calendar, language, {
                  usePersianDigits: persianDigits,
                  numericOnly: true,
                })}{' '}
                —{' '}
                {formatDisplayDate(analytics.range.current.end, calendar, language, {
                  usePersianDigits: persianDigits,
                  numericOnly: true,
                })}
              </p>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                {t('dashboard.kpis.loggedDays30d', {
                  days: fmt(analytics.streaks.activeDays),
                })}
              </p>
            </CardContent>
          </Card>

          {/* Card 4: Top Gap Bottleneck */}
          <Card className={analytics.topGap ? 'border-destructive/40' : 'border-success/40'}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription>{t('dashboard.kpis.topGap')}</CardDescription>
              <AlertTriangle
                className={`h-4 w-4 ${analytics.topGap ? 'text-destructive' : 'text-success'}`}
              />
            </CardHeader>
            <CardContent>
              {analytics.topGap ? (
                <Link
                  to={`/goals/${analytics.topGap.goalId}/metrics/${analytics.topGap.metricId}`}
                  className="block space-y-1 hover:underline"
                >
                  <p className="truncate text-sm font-bold text-destructive">
                    {analytics.topGap.metricTitle} ({fmtPct(analytics.topGap.achievementPercent)})
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {analytics.topGap.gapLabel}
                  </p>
                </Link>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-bold text-success">
                    {t('dashboard.kpis.noGapTitle')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('dashboard.kpis.noGapDesc')}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Gap & Deviation Analysis Panel */}
      <GapAnalysisPanel
        metricCards={analytics.metricCards}
        showGoalBadge={effectiveGoalId === 'all'}
      />

      {/* Interactive Recharts Suite (Trend + Radar + Diverging Gap Bar) */}
      <DashboardCharts
        trendSeries={analytics.trendSeries}
        gapBarData={analytics.gapBarData}
        radarData={analytics.radarData}
        accentColor={accentColor}
        isAllGoalsMode={effectiveGoalId === 'all'}
      />

      {/* GitHub-style Activity Heatmap */}
      <ActivityHeatmap weeks={analytics.heatmapWeeks} />
    </div>
  );
}
