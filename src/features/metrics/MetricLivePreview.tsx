import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Eye, Minus, Plus, Sparkles } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/shared/ui';
import { evaluateFormulaExpression } from '@/core/engine';
import { getWeekdayName } from '@/core/calendar';
import { formatNumber } from '@/shared/utils/formatters';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { formatRuleSummary, type MetricDraft } from './metricSchema';

interface MetricLivePreviewProps {
  draft: MetricDraft;
  availableFormulaVars: string[];
}

export function MetricLivePreview({ draft, availableFormulaVars }: MetricLivePreviewProps) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const [sampleNumber, setSampleNumber] = useState<number>(
    draft.rule.defaultValue ?? draft.rule.minValue ?? draft.rule.maxValue ?? 0,
  );
  const [sampleSelected, setSampleSelected] = useState<string[]>([]);
  const [sampleChecked, setSampleChecked] = useState<string[]>([]);
  const [sampleBool, setSampleBool] = useState<boolean>(false);

  // Keep sample default aligned when switching type or defaultValue
  useEffect(() => {
    setSampleNumber(draft.rule.defaultValue ?? draft.rule.minValue ?? draft.rule.maxValue ?? 0);
    setSampleSelected([]);
    setSampleChecked([]);
    setSampleBool(false);
  }, [draft.type, draft.rule.defaultValue]);

  const step = draft.rule.step && draft.rule.step > 0 ? draft.rule.step : 1;
  const fmt = (n: number) => formatNumber(n, { usePersianDigits: persianDigits, maxFractionDigits: 2 });

  const ruleSummary = formatRuleSummary(
    { type: draft.type, window: draft.window, rule: draft.rule },
    language,
    persianDigits,
  );

  // Sample evaluation for formula preview
  const sampleFormulaScope: Record<string, number> = {};
  for (const v of availableFormulaVars) {
    sampleFormulaScope[v] = v.endsWith('_pct') ? 85 : 8;
  }
  const formulaPreviewResult =
    draft.type === 'formula' && draft.rule.expression?.trim()
      ? evaluateFormulaExpression(draft.rule.expression, sampleFormulaScope)
      : null;

  return (
    <Card className="border-primary/25 bg-muted/20">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Eye className="h-4 w-4 text-primary" />
            {t('metricBuilder.preview.title')}
          </CardTitle>
          <Badge variant="outline" className="text-[11px]">
            {t(`metricBuilder.windows.${draft.window}`)}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">{t('metricBuilder.preview.subtitle')}</p>
      </CardHeader>

      <CardContent>
        <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm">
          {/* Card top meta */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold">
                {draft.title.trim() || t('metricBuilder.preview.untitled')}
              </p>
              <p className="text-xs text-muted-foreground">{ruleSummary}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {draft.isOptional ? (
                <Badge variant="secondary">
                  <Sparkles className="h-3 w-3" />
                  {t('metricBuilder.bonusBadge')}
                </Badge>
              ) : (
                <Badge variant="default" className="tabular-nums">
                  {t('metricBuilder.weightShort', {
                    value: fmt(draft.weight),
                  })}
                </Badge>
              )}
            </div>
          </div>

          {/* Interactive widget preview per metric type */}
          {(draft.type === 'numeric_min' ||
            draft.type === 'numeric_max' ||
            draft.type === 'numeric_range') && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background p-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setSampleNumber((prev) => Math.max(0, Number((prev - step).toFixed(2))))}
                  aria-label="-"
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <div className="text-center">
                  <span className="text-lg font-bold tabular-nums">{fmt(sampleNumber)}</span>
                  {draft.rule.unit && (
                    <span className="ms-1 text-xs text-muted-foreground">{draft.rule.unit}</span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setSampleNumber((prev) => Number((prev + step).toFixed(2)))}
                  aria-label="+"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>

              {draft.type === 'numeric_max' && (draft.rule.subLimits?.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {draft.rule.subLimits?.map((sub) => (
                    <Badge key={sub.id} variant="warning" className="text-[11px] tabular-nums">
                      {sub.label || '—'}: ≤ {fmt(sub.maxAllowed)}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}

          {(draft.type === 'whitelist' || draft.type === 'blacklist') && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {(draft.rule.items ?? []).length === 0 ? (
                  <p className="text-xs italic text-muted-foreground">
                    {t('metricBuilder.preview.emptyList')}
                  </p>
                ) : (
                  (draft.rule.items ?? []).map((item) => {
                    const active = sampleSelected.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() =>
                          setSampleSelected((prev) => {
                            if (active) return prev.filter((x) => x !== item);
                            return draft.rule.multiSelect ? [...prev, item] : [item];
                          })
                        }
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          active
                            ? draft.type === 'blacklist'
                              ? 'border-destructive bg-destructive text-destructive-foreground'
                              : 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:bg-accent'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })
                )}
              </div>
              {draft.rule.allowCustomEntry && (
                <Input
                  readOnly
                  placeholder={t('metricBuilder.preview.customEntryPlaceholder')}
                  className="h-8 text-xs"
                />
              )}
            </div>
          )}

          {draft.type === 'composite_checklist' && (
            <div className="space-y-2">
              {(draft.rule.subItems ?? []).length === 0 ? (
                <p className="text-xs italic text-muted-foreground">
                  {t('metricBuilder.preview.emptyChecklist')}
                </p>
              ) : (
                (draft.rule.subItems ?? []).map((sub) => {
                  const checked = sampleChecked.includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() =>
                        setSampleChecked((prev) =>
                          checked ? prev.filter((id) => id !== sub.id) : [...prev, sub.id],
                        )
                      }
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start text-xs transition-colors ${
                        checked
                          ? 'border-success/50 bg-success/10 text-foreground'
                          : 'border-border bg-background hover:bg-accent/50'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? 'border-success bg-success text-success-foreground'
                              : 'border-muted-foreground/40'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <span>{sub.label || t('metricBuilder.preview.unnamedStep')}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                        {t('metricBuilder.weightShort', { value: fmt(sub.weight) })}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {draft.type === 'boolean' && (
            <Button
              type="button"
              variant={sampleBool ? 'default' : 'outline'}
              className="w-full"
              onClick={() => setSampleBool((prev) => !prev)}
            >
              <Check className="h-4 w-4" />
              <span>
                {sampleBool
                  ? t('metricBuilder.preview.boolDone')
                  : t('metricBuilder.preview.boolMarkDone')}
              </span>
            </Button>
          )}

          {draft.type === 'formula' && (
            <div className="space-y-2 rounded-lg border border-border bg-background p-3">
              <p className="font-mono text-xs text-muted-foreground break-all" dir="ltr">
                {draft.rule.expression?.trim() || '—'}
              </p>
              {formulaPreviewResult && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{t('metricBuilder.preview.sampleCalc')}</span>
                  {formulaPreviewResult.ok ? (
                    <Badge variant="success" className="tabular-nums">
                      {fmt(formulaPreviewResult.value)} {draft.rule.unit ?? ''}
                    </Badge>
                  ) : (
                    <Badge variant="destructive">{formulaPreviewResult.error}</Badge>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Active weekdays footer */}
          {draft.activeWeekdays.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 border-t border-border pt-2.5">
              <span className="text-[11px] text-muted-foreground">
                {t('metricBuilder.preview.onlyOnDays')}:
              </span>
              {draft.activeWeekdays.map((day) => (
                <Badge key={day} variant="secondary" className="text-[10px]">
                  {getWeekdayName(day, language)}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
