import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  ClipboardCheck,
  Flame,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui';
import { formatDisplayDate, getTodayIso } from '@/core/calendar';
import { db } from '@/core/storage';
import { formatNumber, formatPercent } from '@/shared/utils/formatters';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import {
  buildMetricDrilldown,
  type AnalyticsRangePreset,
  type MetricDrilldownPoint,
} from '@/features/dashboard/analyticsEngine';

interface DrillTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: MetricDrilldownPoint }>;
}

function DrillChartTooltip({ active, payload }: DrillTooltipProps) {
  const language = useSettingsStore((s) => s.language);
  const persianDigits = useSettingsStore((s) => s.persianDigits);
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div
      dir={language === 'fa' ? 'rtl' : 'ltr'}
      className="rounded-xl border border-border bg-card/95 p-3 text-xs shadow-lg backdrop-blur-sm"
    >
      <p className="font-bold">{point.fullLabel}</p>
      <p className="mt-1 font-semibold text-primary tabular-nums">
        {point.actualSummary} ({formatPercent(point.achievementPercent, { usePersianDigits: persianDigits })})
      </p>
      <p className="mt-0.5 text-muted-foreground">{point.gapLabel}</p>
    </div>
  );
}

const DRILL_PRESETS: AnalyticsRangePreset[] = ['7d', 'current_month', '30d'];

export function MetricDetailPage() {
  const { goalId, metricId } = useParams<{ goalId: string; metricId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const language = useSettingsStore((s) => s.language);
  const calendar = useSettingsStore((s) => s.calendar);
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const [preset, setPreset] = useState<AnalyticsRangePreset>('30d');

  const data = useLiveQuery(async () => {
    if (!goalId || !metricId) return null;
    const [goal, metric, goalMetrics, goalLogs] = await Promise.all([
      db.goals.get(goalId),
      db.metrics.get(metricId),
      db.metrics.where('goalId').equals(goalId).toArray(),
      db.logs.where('goalId').equals(goalId).toArray(),
    ]);
    return { goal, metric, goalMetrics, goalLogs };
  }, [goalId, metricId]);

  const BackIcon = language === 'fa' ? ArrowRight : ArrowLeft;
  const fmt = (n: number) =>
    formatNumber(n, { usePersianDigits: persianDigits, maxFractionDigits: 2 });
  const fmtPct = (n: number) => formatPercent(n, { usePersianDigits: persianDigits });

  if (data === undefined) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">{t('common.loading')}</div>
    );
  }

  if (!data || !data.goal || !data.metric) {
    return (
      <Card>
        <CardContent className="space-y-4 py-12 text-center">
          <p className="text-base font-semibold">{t('metricDetail.notFound')}</p>
          <Button variant="outline" onClick={() => navigate('/')}>
            <BackIcon className="h-4 w-4" />
            <span>{t('nav.dashboard')}</span>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { goal, metric, goalMetrics, goalLogs } = data;
  const drilldown = buildMetricDrilldown({
    metric,
    goalMetrics,
    goalLogs,
    preset,
    calendar,
    language,
    persianDigits,
    todayIso: getTodayIso(),
  });

  const isNumericValueChart =
    metric.type === 'numeric_min' || metric.type === 'numeric_range';
  const chartDataKey = isNumericValueChart ? 'numericValue' : 'achievementPercent';
  const referenceLineValue =
    metric.type === 'numeric_min'
      ? metric.rule.minValue
      : metric.type === 'numeric_range'
        ? metric.rule.minValue
        : 100;

  return (
    <div className="space-y-6">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
            <BackIcon className="h-4 w-4" />
            <span>{t('common.previous')}</span>
          </Button>
          <Badge variant="outline">{goal.title}</Badge>
        </div>

        <div className="flex items-center gap-1.5">
          {DRILL_PRESETS.map((p) => (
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

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{metric.title}</h1>
            <Badge variant="secondary">
              {t(`metricBuilder.types.${metric.type}.label`)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {drilldown.summary.targetSummary} • {drilldown.summary.gapLabel}
          </p>
        </div>

        <Button size="sm" asChild>
          <Link to="/log">
            <ClipboardCheck className="h-4 w-4" />
            <span>{t('nav.dailyLog')}</span>
          </Link>
        </Button>
      </div>

      {/* Metric KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>{t('dashboard.charts.achievement')}</CardDescription>
            <BarChart3 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-extrabold tabular-nums">
                {fmtPct(drilldown.summary.achievementPercent)}
              </span>
              {drilldown.percentDelta !== null && (
                <Badge
                  variant={drilldown.percentDelta >= 0 ? 'success' : 'destructive'}
                  className="text-[11px] tabular-nums"
                >
                  {drilldown.percentDelta >= 0 ? '+' : ''}
                  {fmt(drilldown.percentDelta)}%
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{drilldown.summary.actualSummary}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>{t('dashboard.kpis.streak')}</CardDescription>
            <Flame className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-extrabold tabular-nums">
              {fmt(drilldown.currentStreak)}{' '}
              <span className="text-sm font-medium text-muted-foreground">
                {t('dashboard.kpis.days')}
              </span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {t('dashboard.kpis.bestStreak', { days: fmt(drilldown.bestStreak) })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>{t('metricDetail.bestDay')}</CardDescription>
            <Award className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            {drilldown.bestDay ? (
              <>
                <p className="text-base font-bold text-success tabular-nums">
                  {drilldown.bestDay.actualSummary}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{drilldown.bestDay.fullLabel}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">—</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>{t('metricDetail.worstDay')}</CardDescription>
            {drilldown.worstDay && drilldown.worstDay.status === 'achieved' ? (
              <TrendingUp className="h-4 w-4 text-success" />
            ) : (
              <TrendingDown className="h-4 w-4 text-destructive" />
            )}
          </CardHeader>
          <CardContent>
            {drilldown.worstDay ? (
              <>
                <p className="text-base font-bold tabular-nums">
                  {drilldown.worstDay.actualSummary}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{drilldown.worstDay.fullLabel}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">—</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Daily Trend / Deviation Bar Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t('metricDetail.chartTitle')}</CardTitle>
          <CardDescription>{t('metricDetail.chartDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div dir="ltr" className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={drilldown.dailySeries}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={isNumericValueChart ? ['auto', 'auto'] : [0, 100]}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<DrillChartTooltip />} />
                {referenceLineValue !== undefined && (
                  <ReferenceLine
                    y={referenceLineValue}
                    stroke="#0D9488"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                  />
                )}
                <Bar dataKey={chartDataKey} radius={[6, 6, 0, 0]} maxBarSize={32}>
                  {drilldown.dailySeries.map((entry) => (
                    <Cell
                      key={entry.date}
                      fill={
                        !entry.logged
                          ? '#CBD5E1'
                          : entry.status === 'achieved'
                            ? '#10B981'
                            : entry.status === 'warning'
                              ? '#F59E0B'
                              : '#EF4444'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Type-Specific Deep Breakdown (Out-of-List Table / Sub-limits / Composite Misses) */}
      {drilldown.summary.outOfListItems && drilldown.summary.outOfListItems.length > 0 && (
        <Card className="border-destructive/35">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <span>{t('metricDetail.outOfListTableTitle')}</span>
            </CardTitle>
            <CardDescription>{t('metricDetail.outOfListTableDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-start text-xs text-muted-foreground">
                    <th className="py-2 text-start font-medium">{t('metricDetail.colDate')}</th>
                    <th className="py-2 text-start font-medium">{t('metricDetail.colItem')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {drilldown.summary.outOfListItems.map((row, idx) => (
                    <tr key={`${row.date}-${row.item}-${idx}`}>
                      <td className="py-2.5 text-xs tabular-nums">
                        <Link
                          to={`/log/${row.date}`}
                          className="text-primary hover:underline"
                        >
                          {formatDisplayDate(row.date, calendar, language, {
                            usePersianDigits: persianDigits,
                            includeWeekday: true,
                          })}
                        </Link>
                      </td>
                      <td className="py-2.5 font-medium text-destructive">{row.item}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {drilldown.summary.compositeMisses && drilldown.summary.compositeMisses.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t('metricDetail.compositeMissTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {drilldown.summary.compositeMisses.map((miss) => (
              <div
                key={miss.id}
                className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-4 py-2.5 text-sm"
              >
                <span className="font-medium">{miss.label}</span>
                <Badge variant="warning" className="tabular-nums">
                  {fmt(miss.missedCount)} / {fmt(miss.totalLoggedDays)}{' '}
                  {t('dashboard.gapPanel.timesMissed')}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Full Reverse-Chronological Log History Table */}
      <Card>
        <CardHeader>
          <CardTitle>{t('metricDetail.historyTitle')}</CardTitle>
          <CardDescription>{t('metricDetail.historyDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          {drilldown.historyEntries.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('metricDetail.noHistory')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 text-start font-medium">{t('metricDetail.colDate')}</th>
                    <th className="py-2 text-start font-medium">{t('metricDetail.colValue')}</th>
                    <th className="py-2 text-start font-medium">{t('metricDetail.colStatus')}</th>
                    <th className="py-2 text-start font-medium">{t('metricDetail.colNote')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {drilldown.historyEntries.map((row) => (
                    <tr key={row.log.id} className="hover:bg-muted/30">
                      <td className="py-2.5 text-xs tabular-nums">
                        <Link
                          to={`/log/${row.log.date}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {row.displayDate}
                        </Link>
                      </td>
                      <td className="py-2.5 font-medium tabular-nums">{row.formattedValue}</td>
                      <td className="py-2.5">
                        <Badge
                          variant={
                            row.status === 'achieved'
                              ? 'success'
                              : row.status === 'warning'
                                ? 'warning'
                                : 'destructive'
                          }
                          className="tabular-nums"
                        >
                          {fmtPct(row.achievementPercent)}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-xs text-muted-foreground">
                        {row.log.note ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
