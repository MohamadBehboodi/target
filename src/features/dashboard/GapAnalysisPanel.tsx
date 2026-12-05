import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui';
import { formatDisplayDate } from '@/core/calendar';
import type { EvaluationResult, Goal, MetricDefinition } from '@/core/types/models';
import { formatNumber, formatPercent } from '@/shared/utils/formatters';
import { useSettingsStore } from '@/features/settings/useSettingsStore';

interface GapAnalysisPanelProps {
  metricCards: Array<{
    goal: Goal;
    metric: MetricDefinition;
    result: EvaluationResult;
  }>;
  showGoalBadge: boolean;
}

const STATUS_BADGE: Record<
  EvaluationResult['status'],
  'success' | 'warning' | 'destructive' | 'secondary'
> = {
  achieved: 'success',
  warning: 'warning',
  missed: 'destructive',
  pending: 'secondary',
};

export function GapAnalysisPanel({ metricCards, showGoalBadge }: GapAnalysisPanelProps) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const calendar = useSettingsStore((s) => s.calendar);
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const DrillArrow = language === 'fa' ? ChevronLeft : ChevronRight;
  const fmt = (n: number) => formatNumber(n, { usePersianDigits: persianDigits });
  const fmtPct = (n: number) => formatPercent(n, { usePersianDigits: persianDigits });

  // Sort cards so biggest gaps appear first for immediate actionability
  const sorted = [...metricCards].sort((a, b) => {
    const aBonus = a.result.isBonus ? 1 : 0;
    const bBonus = b.result.isBonus ? 1 : 0;
    if (aBonus !== bBonus) return aBonus - bBonus;
    return a.result.achievementPercent - b.result.achievementPercent;
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('dashboard.gapPanel.title')}</CardTitle>
        <CardDescription>{t('dashboard.gapPanel.subtitle')}</CardDescription>
      </CardHeader>

      <CardContent>
        {sorted.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t('dashboard.gapPanel.empty')}
          </p>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {sorted.map(({ goal, metric, result }) => {
              const StatusIcon =
                result.status === 'achieved'
                  ? CheckCircle2
                  : result.status === 'warning'
                    ? AlertTriangle
                    : result.status === 'missed'
                      ? XCircle
                      : Clock;

              const barColor =
                result.status === 'achieved'
                  ? 'bg-success'
                  : result.status === 'warning'
                    ? 'bg-warning'
                    : result.status === 'missed'
                      ? 'bg-destructive'
                      : 'bg-muted-foreground/40';

              return (
                <Link
                  key={metric.id}
                  to={`/goals/${goal.id}/metrics/${metric.id}`}
                  className="group block rounded-xl border border-border bg-background/70 p-4 transition-all hover:border-primary/50 hover:shadow-sm"
                >
                  <div className="space-y-3">
                    {/* Top row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold group-hover:text-primary">
                            {metric.title}
                          </span>
                          {showGoalBadge && (
                            <Badge variant="outline" className="text-[10px]">
                              {goal.title}
                            </Badge>
                          )}
                          {result.isBonus && (
                            <Badge variant="secondary" className="text-[10px]">
                              <Sparkles className="h-3 w-3" />
                              {t('metricBuilder.bonusBadge')}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {result.actualSummary} • {result.targetSummary}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Badge variant={STATUS_BADGE[result.status]} className="tabular-nums">
                          <StatusIcon className="h-3 w-3" />
                          <span>{fmtPct(result.achievementPercent)}</span>
                        </Badge>
                        <DrillArrow className="h-4 w-4 text-muted-foreground transition-transform group-hover:ltr:translate-x-0.5 group-hover:rtl:-translate-x-0.5" />
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, result.achievementPercent))}%`,
                        }}
                      />
                    </div>

                    {/* Actionable Gap Message */}
                    <p
                      className={`text-xs font-medium ${
                        result.status === 'missed'
                          ? 'text-destructive'
                          : result.status === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : result.status === 'achieved'
                              ? 'text-success'
                              : 'text-muted-foreground'
                      }`}
                    >
                      {result.gapLabel}
                    </p>

                    {/* Sub-limits breakdown (e.g. Fast Food 1/1) */}
                    {result.subLimitStatuses && result.subLimitStatuses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {result.subLimitStatuses.map((sub) => (
                          <Badge
                            key={sub.id}
                            variant={sub.exceeded ? 'destructive' : 'secondary'}
                            className="text-[11px] tabular-nums"
                          >
                            {sub.label}: {fmt(sub.used)} / {fmt(sub.max)}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {/* Out-of-list items preview (exact dish + Jalali/Gregorian date) */}
                    {result.outOfListItems && result.outOfListItems.length > 0 && (
                      <div className="space-y-1 rounded-lg border border-destructive/25 bg-destructive/5 p-2.5">
                        <p className="text-[11px] font-semibold text-destructive">
                          {t('dashboard.gapPanel.outOfListHeading')}:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {result.outOfListItems.slice(0, 4).map((entry, idx) => (
                            <span
                              key={`${entry.date}-${entry.item}-${idx}`}
                              className="inline-flex items-center gap-1 rounded-md bg-card px-2 py-0.5 text-[11px] text-foreground shadow-sm"
                            >
                              <span className="font-medium">{entry.item}</span>
                              <span className="text-muted-foreground tabular-nums">
                                (
                                {formatDisplayDate(entry.date, calendar, language, {
                                  usePersianDigits: persianDigits,
                                  numericOnly: true,
                                })}
                                )
                              </span>
                            </span>
                          ))}
                          {result.outOfListItems.length > 4 && (
                            <span className="text-[11px] text-muted-foreground">
                              +{fmt(result.outOfListItems.length - 4)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Composite checklist missed sub-items */}
                    {result.compositeMisses && result.compositeMisses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {result.compositeMisses.slice(0, 3).map((miss) => (
                          <Badge key={miss.id} variant="outline" className="text-[11px] tabular-nums">
                            {miss.label}: {fmt(miss.missedCount)} {t('dashboard.gapPanel.timesMissed')}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
