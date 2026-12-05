import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui';
import { formatPercent } from '@/shared/utils/formatters';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import type { HeatmapCell, HeatmapWeekColumn } from './analyticsEngine';

interface ActivityHeatmapProps {
  weeks: HeatmapWeekColumn[];
}

const LEVEL_CLASSES: Record<HeatmapCell['level'], string> = {
  0: 'bg-muted/70 border-border/50',
  1: 'bg-destructive/45 border-destructive/40',
  2: 'bg-warning/60 border-warning/50',
  3: 'bg-primary/60 border-primary/50',
  4: 'bg-success border-success',
};

const WEEKDAY_LABELS_FA = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
const WEEKDAY_LABELS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function ActivityHeatmap({ weeks }: ActivityHeatmapProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const calendar = useSettingsStore((s) => s.calendar);
  const persianDigits = useSettingsStore((s) => s.persianDigits);
  const [hovered, setHovered] = useState<HeatmapCell | null>(null);

  const weekdayLabels = calendar === 'jalali' ? WEEKDAY_LABELS_FA : WEEKDAY_LABELS_EN;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>{t('dashboard.charts.heatmapTitle')}</CardTitle>
            <CardDescription>{t('dashboard.charts.heatmapDesc')}</CardDescription>
          </div>
          {hovered && (
            <div className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs">
              <span className="font-semibold">{hovered.displayDate}: </span>
              <span className="tabular-nums">
                {hovered.hasLogs && hovered.score !== null
                  ? formatPercent(hovered.score, { usePersianDigits: persianDigits })
                  : t('dailyLog.status.pending')}
              </span>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex items-start gap-2">
            {/* Weekday labels column */}
            <div className="grid grid-rows-7 gap-1.5 pt-0.5 text-[10px] font-medium text-muted-foreground">
              {weekdayLabels.map((lbl, idx) => (
                <span key={idx} className="flex h-5 items-center justify-center">
                  {lbl}
                </span>
              ))}
            </div>

            {/* Week columns */}
            <div className="flex gap-1.5">
              {weeks.map((week) => (
                <div key={week.weekStart} className="grid grid-rows-7 gap-1.5">
                  {week.days.map((cell) => (
                    <button
                      key={cell.isoDate}
                      type="button"
                      disabled={cell.isFuture}
                      onMouseEnter={() => setHovered(cell)}
                      onFocus={() => setHovered(cell)}
                      onClick={() => navigate(`/log/${cell.isoDate}`)}
                      title={`${cell.displayDate} — ${
                        cell.hasLogs && cell.score !== null ? `${Math.round(cell.score)}%` : '—'
                      }`}
                      className={`h-5 w-5 rounded-[5px] border transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        cell.isFuture ? 'cursor-default opacity-25' : 'cursor-pointer'
                      } ${LEVEL_CLASSES[cell.level]}`}
                      aria-label={cell.displayDate}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>{t('dashboard.charts.heatmapHint')}</span>
          <div className="flex items-center gap-1.5">
            <span>{t('dashboard.charts.less')}</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span key={lvl} className={`h-3.5 w-3.5 rounded-[4px] border ${LEVEL_CLASSES[lvl]}`} />
            ))}
            <span>{t('dashboard.charts.more')}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
