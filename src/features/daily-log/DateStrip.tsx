import { useTranslation } from 'react-i18next';
import { CalendarDays, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { formatDisplayDate, formatMonthHeader, getTodayIso } from '@/core/calendar';
import { Button, Card, CardContent } from '@/shared/ui';
import { formatNumber } from '@/shared/utils/formatters';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { buildWeekDateStrip, shiftWeekDate } from './dailyLogUtils';

interface DateStripProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  loggedDates: Set<string>;
}

export function DateStrip({ selectedDate, onSelectDate, loggedDates }: DateStripProps) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const calendar = useSettingsStore((s) => s.calendar);
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const todayIso = getTodayIso();
  const days = buildWeekDateStrip(selectedDate, calendar, language, todayIso);
  const monthHeader = formatMonthHeader(selectedDate, calendar, language, persianDigits);
  const selectedFullDate = formatDisplayDate(selectedDate, calendar, language, {
    usePersianDigits: persianDigits,
    includeWeekday: true,
  });

  // In RTL, "previous week" arrow visually points right; in LTR it points left
  const PrevIcon = language === 'fa' ? ChevronRight : ChevronLeft;
  const NextIcon = language === 'fa' ? ChevronLeft : ChevronRight;
  const fmt = (n: number) => formatNumber(n, { usePersianDigits: persianDigits });

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        {/* Top bar: Month header + Prev/Next Week + Today + Native Date Jump */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-sm font-bold">{selectedFullDate}</p>
            <p className="text-xs text-muted-foreground">{monthHeader}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectedDate !== todayIso && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onSelectDate(todayIso)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('dailyLog.today')}</span>
              </Button>
            )}

            <label
              className="relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-card px-2.5 text-xs font-medium hover:bg-accent"
              title={t('dailyLog.pickDate')}
            >
              <CalendarDays className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">{t('dailyLog.pickDate')}</span>
              <input
                type="date"
                value={selectedDate}
                max={todayIso}
                onChange={(e) => {
                  if (e.target.value) onSelectDate(e.target.value);
                }}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label={t('dailyLog.pickDate')}
              />
            </label>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => onSelectDate(shiftWeekDate(selectedDate, -1))}
              aria-label={t('dailyLog.prevWeek')}
              title={t('dailyLog.prevWeek')}
            >
              <PrevIcon className="h-4 w-4" />
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => onSelectDate(shiftWeekDate(selectedDate, 1))}
              aria-label={t('dailyLog.nextWeek')}
              title={t('dailyLog.nextWeek')}
            >
              <NextIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* 7-day horizontal strip */}
        <div className="grid grid-cols-7 gap-1.5">
          {days.map((day) => {
            const hasLogs = loggedDates.has(day.isoDate);
            return (
              <button
                key={day.isoDate}
                type="button"
                onClick={() => onSelectDate(day.isoDate)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-center transition-all ${
                  day.isSelected
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                    : day.isToday
                      ? 'border-primary/50 bg-primary/10 text-foreground hover:bg-primary/15'
                      : day.isFuture
                        ? 'border-border/60 bg-muted/30 text-muted-foreground/70 hover:bg-accent/50'
                        : 'border-border bg-background text-foreground hover:bg-accent'
                }`}
              >
                <span className="text-[11px] font-medium opacity-80">{day.shortWeekday}</span>
                <span className="text-sm font-bold tabular-nums">{fmt(day.dayNumber)}</span>
                <span
                  className={`h-1.5 w-1.5 rounded-full transition-opacity ${
                    hasLogs
                      ? day.isSelected
                        ? 'bg-primary-foreground'
                        : 'bg-success'
                      : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
