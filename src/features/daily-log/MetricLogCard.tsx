import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCheck,
  MessageSquare,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge, Button, Card, CardContent, Input } from '@/shared/ui';
import type {
  DailyLogEntry,
  EvaluationResult,
  MetricDefinition,
  MetricLogValue,
} from '@/core/types/models';
import { formatNumber, formatPercent } from '@/shared/utils/formatters';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import {
  applySubLimitDelta,
  getCompositeLogShape,
  getListLogShape,
  getNumericLogShape,
  getNumericSliderBounds,
} from './dailyLogUtils';

interface MetricLogCardProps {
  metric: MetricDefinition;
  log?: DailyLogEntry;
  evaluation: EvaluationResult;
  onSaveValue: (value: MetricLogValue, note?: string) => Promise<void>;
  onClearLog: () => Promise<void>;
}

const STATUS_BORDER: Record<EvaluationResult['status'], string> = {
  achieved: 'border-success/55 bg-success/[0.04]',
  warning: 'border-warning/65 bg-warning/[0.05]',
  missed: 'border-destructive/55 bg-destructive/[0.04]',
  pending: 'border-border bg-card',
};

const STATUS_BADGE_VARIANT: Record<
  EvaluationResult['status'],
  'success' | 'warning' | 'destructive' | 'secondary'
> = {
  achieved: 'success',
  warning: 'warning',
  missed: 'destructive',
  pending: 'secondary',
};

export function MetricLogCard({
  metric,
  log,
  evaluation,
  onSaveValue,
  onClearLog,
}: MetricLogCardProps) {
  const { t } = useTranslation();
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const [customInput, setCustomInput] = useState('');
  const [noteOpen, setNoteOpen] = useState(Boolean(log?.note));
  const [noteDraft, setNoteDraft] = useState(log?.note ?? '');

  useEffect(() => {
    setNoteDraft(log?.note ?? '');
    setNoteOpen(Boolean(log?.note));
  }, [log?.id, log?.date, log?.note]);

  const fmt = (n: number) =>
    formatNumber(n, { usePersianDigits: persianDigits, maxFractionDigits: 2 });
  const fmtPct = (n: number) => formatPercent(n, { usePersianDigits: persianDigits });

  const isLogged = log !== undefined;
  const currentNote = noteDraft.trim() || undefined;

  const commitValue = (nextValue: MetricLogValue) => {
    void onSaveValue(nextValue, currentNote);
  };

  const commitNoteBlur = () => {
    if (!log) return;
    const trimmed = noteDraft.trim() || undefined;
    if (trimmed !== log.note) {
      void onSaveValue(log.value, trimmed);
    }
  };

  // --- Render Widget by MetricType ---
  const renderInputWidget = () => {
    if (metric.type === 'numeric_min' || metric.type === 'numeric_range') {
      const fallbackVal =
        metric.rule.defaultValue ?? metric.rule.minValue ?? 0;
      const shape = getNumericLogShape(log?.value, fallbackVal);
      const displayedVal = isLogged ? shape.total : fallbackVal;
      const slider = getNumericSliderBounds(metric);

      const adjust = (delta: number) => {
        const base = isLogged ? shape.total : fallbackVal;
        const next = Math.max(0, Number((base + delta).toFixed(2)));
        commitValue(next);
      };

      const targetQuickVal =
        metric.type === 'numeric_min'
          ? (metric.rule.minValue ?? fallbackVal)
          : Number(
              (((metric.rule.minValue ?? 0) + (metric.rule.maxValue ?? 0)) / 2).toFixed(2),
            );

      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => adjust(-slider.step)}
              aria-label="-"
            >
              <Minus className="h-4 w-4" />
            </Button>

            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step={slider.step}
                min={0}
                value={isLogged ? shape.total : ''}
                placeholder={String(fallbackVal)}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  if (e.target.value.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
                    commitValue(parsed);
                  }
                }}
                className="w-24 rounded-md border border-transparent bg-transparent text-center text-xl font-bold tabular-nums focus:border-input focus:outline-none"
                aria-label={metric.title}
              />
              {metric.rule.unit && (
                <span className="text-xs font-medium text-muted-foreground">
                  {metric.rule.unit}
                </span>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => adjust(slider.step)}
              aria-label="+"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min={slider.min}
              max={slider.max}
              step={slider.step}
              value={Math.min(slider.max, Math.max(slider.min, displayedVal))}
              onChange={(e) => commitValue(Number(e.target.value))}
              className="flex-1 accent-primary"
              aria-label={metric.title}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => commitValue(targetQuickVal)}
              className="shrink-0 text-xs tabular-nums"
            >
              {t('dailyLog.widgets.setTarget', { value: fmt(targetQuickVal) })}
            </Button>
          </div>
        </div>
      );
    }

    if (metric.type === 'numeric_max') {
      const shape = getNumericLogShape(log?.value, 0);
      const step = metric.rule.step && metric.rule.step > 0 ? metric.rule.step : 1;
      const subLimits = metric.rule.subLimits ?? [];
      const hasSubLimits = subLimits.length > 0;

      const adjustTotal = (delta: number) => {
        const subSum = Object.values(shape.subCounts ?? {}).reduce(
          (acc, n) => acc + (Number.isFinite(n) ? n : 0),
          0,
        );
        const nextTotal = Math.max(
          subSum,
          Math.max(0, Number((shape.total + delta).toFixed(2))),
        );
        if (hasSubLimits) {
          commitValue({ total: nextTotal, subCounts: shape.subCounts });
        } else {
          commitValue(nextTotal);
        }
      };

      const adjustSub = (subId: string, delta: number) => {
        const nextShape = applySubLimitDelta(shape, subId, delta);
        commitValue(nextShape);
      };

      return (
        <div className="space-y-3">
          {/* Today's entry counter */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => adjustTotal(-step)}
              disabled={shape.total <= 0}
              aria-label="-"
            >
              <Minus className="h-4 w-4" />
            </Button>

            <div className="text-center">
              <p className="text-[11px] text-muted-foreground">
                {t('dailyLog.widgets.todayEntry')}
              </p>
              <span className="text-xl font-bold tabular-nums">{fmt(shape.total)}</span>
              {metric.rule.unit && (
                <span className="ms-1 text-xs text-muted-foreground">{metric.rule.unit}</span>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => adjustTotal(step)}
              aria-label="+"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          {/* Sub-limit steppers (e.g. Fast Food <= 1) */}
          {hasSubLimits && (
            <div className="space-y-2 rounded-xl border border-border/80 bg-muted/25 p-3">
              <p className="text-[11px] font-semibold text-muted-foreground">
                {t('dailyLog.widgets.subLimitsToday')}
              </p>
              {subLimits.map((sub) => {
                const todaySubVal = shape.subCounts?.[sub.id] ?? 0;
                const windowStatus = evaluation.subLimitStatuses?.find((s) => s.id === sub.id);
                return (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold">{sub.label}</p>
                      {windowStatus && (
                        <p
                          className={`text-[11px] tabular-nums ${
                            windowStatus.exceeded ? 'font-semibold text-destructive' : 'text-muted-foreground'
                          }`}
                        >
                          {t('dailyLog.widgets.windowUsed', {
                            used: fmt(windowStatus.used),
                            max: fmt(windowStatus.max),
                          })}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        disabled={todaySubVal <= 0}
                        onClick={() => adjustSub(sub.id, -1)}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-6 text-center text-sm font-bold tabular-nums">
                        {fmt(todaySubVal)}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => adjustSub(sub.id, 1)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Window quota progress bar */}
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t('dailyLog.widgets.windowQuota')}</span>
            <span className="font-semibold text-foreground tabular-nums">
              {evaluation.actualSummary}
            </span>
          </div>
        </div>
      );
    }

    if (metric.type === 'whitelist' || metric.type === 'blacklist') {
      const shape = getListLogShape(log?.value);
      const items = metric.rule.items ?? [];
      const isBlacklist = metric.type === 'blacklist';
      const isCleanLogged =
        isBlacklist &&
        isLogged &&
        shape.selected.length === 0 &&
        shape.customOutOfList.length === 0;

      const toggleChip = (item: string) => {
        const exists = shape.selected.includes(item);
        let nextSelected: string[];
        if (exists) {
          nextSelected = shape.selected.filter((x) => x !== item);
        } else if (metric.rule.multiSelect || isBlacklist) {
          nextSelected = [...shape.selected, item];
        } else {
          // Single-select whitelist clears previous selection and custom out-of-list for clean 1-tap UX
          nextSelected = [item];
        }

        const nextCustom =
          !isBlacklist && !metric.rule.multiSelect && !exists ? [] : shape.customOutOfList;
        commitValue({ selected: nextSelected, customOutOfList: nextCustom });
      };

      const addCustomEntry = () => {
        const trimmed = customInput.trim();
        if (!trimmed) return;
        const nextCustom = shape.customOutOfList.includes(trimmed)
          ? shape.customOutOfList
          : [...shape.customOutOfList, trimmed];
        const nextSelected =
          !isBlacklist && !metric.rule.multiSelect ? [] : shape.selected;
        commitValue({ selected: nextSelected, customOutOfList: nextCustom });
        setCustomInput('');
      };

      const removeCustomEntry = (item: string) => {
        commitValue({
          selected: shape.selected,
          customOutOfList: shape.customOutOfList.filter((x) => x !== item),
        });
      };

      return (
        <div className="space-y-3">
          {/* Quick 1-tap Clean Day button for Blacklist metrics */}
          {isBlacklist && (
            <Button
              type="button"
              variant={isCleanLogged ? 'default' : 'outline'}
              size="sm"
              className="w-full"
              onClick={() => commitValue({ selected: [], customOutOfList: [] })}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {isCleanLogged
                  ? t('dailyLog.widgets.cleanDayConfirmed')
                  : t('dailyLog.widgets.markCleanDay')}
              </span>
            </Button>
          )}

          {/* One-tap chips */}
          <div className="flex flex-wrap gap-2">
            {items.map((item) => {
              const selected = shape.selected.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleChip(item)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all active:scale-95 ${
                    selected
                      ? isBlacklist
                        ? 'border-destructive bg-destructive text-destructive-foreground shadow-sm'
                        : 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-background text-foreground hover:bg-accent'
                  }`}
                >
                  {selected &&
                    (isBlacklist ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    ))}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>

          {/* Logged custom out-of-list items */}
          {shape.customOutOfList.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {shape.customOutOfList.map((item) => (
                <Badge key={item} variant="destructive" className="gap-1.5 py-1 pe-2 ps-3">
                  <AlertTriangle className="h-3 w-3" />
                  <span>{item}</span>
                  <button
                    type="button"
                    onClick={() => removeCustomEntry(item)}
                    className="rounded-full p-0.5 hover:bg-black/15"
                    aria-label={`Remove ${item}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}

          {/* + Out-of-list quick input */}
          {metric.rule.allowCustomEntry && (
            <div className="flex gap-2">
              <Input
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomEntry();
                  }
                }}
                placeholder={t('dailyLog.widgets.customOutOfListPlaceholder')}
                className="h-9 text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addCustomEntry}
                disabled={!customInput.trim()}
                className="shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('common.add')}</span>
              </Button>
            </div>
          )}
        </div>
      );
    }

    if (metric.type === 'composite_checklist') {
      const shape = getCompositeLogShape(log?.value);
      const subItems = metric.rule.subItems ?? [];
      const allCompleted =
        subItems.length > 0 && subItems.every((s) => shape.completedIds.includes(s.id));

      const toggleSub = (id: string) => {
        const exists = shape.completedIds.includes(id);
        const nextIds = exists
          ? shape.completedIds.filter((x) => x !== id)
          : [...shape.completedIds, id];
        commitValue({ completedIds: nextIds });
      };

      const toggleAll = () => {
        commitValue({
          completedIds: allCompleted ? [] : subItems.map((s) => s.id),
        });
      };

      return (
        <div className="space-y-2.5">
          <div className="flex justify-end">
            <Button type="button" variant="secondary" size="sm" onClick={toggleAll}>
              <CheckCheck className="h-3.5 w-3.5" />
              <span>
                {allCompleted
                  ? t('dailyLog.widgets.uncheckAll')
                  : t('dailyLog.widgets.checkAll')}
              </span>
            </Button>
          </div>

          <div className="space-y-2">
            {subItems.map((sub) => {
              const checked = shape.completedIds.includes(sub.id);
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => toggleSub(sub.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-start text-sm transition-all active:scale-[0.99] ${
                    checked
                      ? 'border-success/50 bg-success/10 text-foreground'
                      : 'border-border bg-background hover:bg-accent/50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked
                          ? 'border-success bg-success text-success-foreground'
                          : 'border-muted-foreground/40 bg-card'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span className={checked ? 'font-medium' : ''}>{sub.label}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                    {t('metricBuilder.weightShort', { value: fmt(sub.weight) })}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (metric.type === 'boolean') {
      const doneToday = log?.value === true;
      const explicitlyFalse = log?.value === false;

      return (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={doneToday ? 'default' : 'outline'}
              onClick={() => commitValue(true)}
              className={doneToday ? 'bg-success text-success-foreground hover:bg-success/90' : ''}
            >
              <Check className="h-4 w-4" />
              <span>{t('dailyLog.widgets.yesDone')}</span>
            </Button>
            <Button
              type="button"
              variant={explicitlyFalse ? 'destructive' : 'outline'}
              onClick={() => commitValue(false)}
            >
              <X className="h-4 w-4" />
              <span>{t('dailyLog.widgets.noSkipped')}</span>
            </Button>
          </div>
          {metric.window !== 'daily' && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {t('dailyLog.widgets.windowProgress')}: {evaluation.actualSummary}
            </p>
          )}
        </div>
      );
    }

    // Formula metric (read-only live computed card)
    return (
      <div className="space-y-2 rounded-xl border border-border bg-background/80 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Calculator className="h-4 w-4 text-primary" />
            {t('dailyLog.widgets.autoFormula')}
          </span>
          <span className="text-base font-bold tabular-nums">{evaluation.actualSummary}</span>
        </div>
        {metric.rule.expression && (
          <p className="font-mono text-[11px] text-muted-foreground break-all" dir="ltr">
            {metric.rule.expression}
          </p>
        )}
      </div>
    );
  };

  return (
    <Card className={`transition-colors duration-200 ${STATUS_BORDER[evaluation.status]}`}>
      <CardContent className="space-y-3.5 p-4 sm:p-5">
        {/* Card Header: Title + Target + Live Status Badge */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-bold sm:text-base">{metric.title}</h3>
              {metric.isOptional && (
                <Badge variant="secondary" className="text-[10px]">
                  <Sparkles className="h-3 w-3" />
                  {t('metricBuilder.bonusBadge')}
                </Badge>
              )}
              {metric.window !== 'daily' && (
                <Badge variant="outline" className="text-[10px]">
                  {t(`metricBuilder.windows.${metric.window}`)}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {evaluation.targetSummary}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <Badge
              variant={STATUS_BADGE_VARIANT[evaluation.status]}
              className="text-xs font-semibold tabular-nums"
            >
              {evaluation.status === 'pending'
                ? t('dailyLog.status.pending')
                : fmtPct(evaluation.achievementPercent)}
            </Badge>
          </div>
        </div>

        {/* Dynamic Input Widget */}
        {renderInputWidget()}

        {/* Live Gap Feedback + Note / Clear controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
          <p className="text-xs font-medium text-muted-foreground">{evaluation.gapLabel}</p>

          {metric.type !== 'formula' && (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => setNoteOpen((prev) => !prev)}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>{t('dailyLog.widgets.note')}</span>
              </Button>
              {isLogged && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={() => void onClearLog()}
                  title={t('dailyLog.widgets.clearEntry')}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Optional expandable per-metric note */}
        {noteOpen && metric.type !== 'formula' && (
          <div className="pt-1">
            <Input
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={commitNoteBlur}
              placeholder={t('dailyLog.widgets.notePlaceholder')}
              className="h-8 text-xs"
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
