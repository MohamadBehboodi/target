import { useTranslation } from 'react-i18next';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui';
import { formatPercent } from '@/shared/utils/formatters';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import type { DailyTrendPoint, GapBarDatum, RadarDatum } from './analyticsEngine';

interface DashboardChartsProps {
  trendSeries: DailyTrendPoint[];
  gapBarData: GapBarDatum[];
  radarData: RadarDatum[];
  accentColor: string;
  isAllGoalsMode: boolean;
}

interface CustomTooltipPayloadItem<T> {
  value?: number;
  payload?: T;
}

interface CustomTooltipProps<T> {
  active?: boolean;
  payload?: Array<CustomTooltipPayloadItem<T>>;
}

function TrendTooltip({ active, payload }: CustomTooltipProps<DailyTrendPoint>) {
  const { t } = useTranslation();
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
      <p className="mt-1 text-primary font-semibold tabular-nums">
        {t('dashboard.charts.achievement')}:{' '}
        {formatPercent(point.score, { usePersianDigits: persianDigits })}
      </p>
    </div>
  );
}

function GapTooltip({ active, payload }: CustomTooltipProps<GapBarDatum>) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const persianDigits = useSettingsStore((s) => s.persianDigits);
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  return (
    <div
      dir={language === 'fa' ? 'rtl' : 'ltr'}
      className="max-w-[240px] rounded-xl border border-border bg-card/95 p-3 text-xs shadow-lg backdrop-blur-sm"
    >
      <p className="font-bold">{item.title}</p>
      <p className="mt-1 font-semibold tabular-nums">
        {t('dashboard.charts.achievement')}:{' '}
        {formatPercent(item.achievementPercent, { usePersianDigits: persianDigits })}
      </p>
      <p className="mt-0.5 text-muted-foreground">{item.gapLabel}</p>
    </div>
  );
}

function RadarTooltip({ active, payload }: CustomTooltipProps<RadarDatum>) {
  const language = useSettingsStore((s) => s.language);
  const persianDigits = useSettingsStore((s) => s.persianDigits);
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  return (
    <div
      dir={language === 'fa' ? 'rtl' : 'ltr'}
      className="rounded-xl border border-border bg-card/95 p-2.5 text-xs shadow-lg backdrop-blur-sm"
    >
      <p className="font-bold">{item.label}</p>
      <p className="mt-0.5 font-semibold text-primary tabular-nums">
        {formatPercent(item.score, { usePersianDigits: persianDigits })}
      </p>
    </div>
  );
}

export function DashboardCharts({
  trendSeries,
  gapBarData,
  radarData,
  accentColor,
  isAllGoalsMode,
}: DashboardChartsProps) {
  const { t } = useTranslation();
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* 1. Area/Line Trend Chart */}
      <Card className="lg:col-span-7">
        <CardHeader className="pb-2">
          <CardTitle>{t('dashboard.charts.trendTitle')}</CardTitle>
          <CardDescription>{t('dashboard.charts.trendDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div dir="ltr" className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendSeries} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="targetScoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={accentColor} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={accentColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) =>
                    formatPercent(v, { usePersianDigits: persianDigits })
                  }
                />
                <Tooltip content={<TrendTooltip />} />
                <ReferenceLine
                  y={80}
                  stroke="hsl(var(--success))"
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke={accentColor}
                  strokeWidth={2.5}
                  fill="url(#targetScoreGrad)"
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* 2. Radar Comparison Chart */}
      <Card className="lg:col-span-5">
        <CardHeader className="pb-2">
          <CardTitle>
            {isAllGoalsMode
              ? t('dashboard.charts.radarGoalsTitle')
              : t('dashboard.charts.radarMetricsTitle')}
          </CardTitle>
          <CardDescription>{t('dashboard.charts.radarDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          {radarData.length < 3 ? (
            <div className="flex h-[260px] items-center justify-center text-center text-xs text-muted-foreground">
              {t('dashboard.charts.radarNeedMore')}
            </div>
          ) : (
            <div dir="ltr" className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="70%">
                  <PolarGrid stroke="hsl(var(--border))" />
                  <PolarAngleAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  />
                  <PolarRadiusAxis
                    angle={90}
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  />
                  <Tooltip content={<RadarTooltip />} />
                  <Radar
                    dataKey="score"
                    stroke={accentColor}
                    fill={accentColor}
                    fillOpacity={0.28}
                    strokeWidth={2}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Diverging Gap Bar Chart (Above / Below Zero Line) */}
      <Card className="lg:col-span-12">
        <CardHeader className="pb-2">
          <CardTitle>{t('dashboard.charts.gapBarTitle')}</CardTitle>
          <CardDescription>{t('dashboard.charts.gapBarDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          {gapBarData.length === 0 ? (
            <div className="flex h-[220px] items-center justify-center text-xs text-muted-foreground">
              {t('dashboard.charts.noData')}
            </div>
          ) : (
            <div dir="ltr" className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={gapBarData}
                  margin={{ top: 10, right: 16, left: -8, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="shortTitle"
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                  />
                  <YAxis
                    domain={[-100, 30]}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) =>
                      `${v > 0 ? '+' : ''}${formatPercent(v, { usePersianDigits: persianDigits })}`
                    }
                  />
                  <Tooltip content={<GapTooltip />} />
                  <ReferenceLine y={0} stroke="hsl(var(--foreground))" strokeOpacity={0.5} />
                  <Bar dataKey="deviationPercent" radius={[6, 6, 6, 6]} maxBarSize={44}>
                    {gapBarData.map((entry) => (
                      <Cell
                        key={entry.metricId}
                        fill={
                          entry.status === 'achieved'
                            ? '#10B981'
                            : entry.status === 'warning'
                              ? '#F59E0B'
                              : entry.status === 'missed'
                                ? '#EF4444'
                                : '#94A3B8'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
