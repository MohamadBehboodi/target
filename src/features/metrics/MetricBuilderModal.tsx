import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowUpDown,
  Calculator,
  CheckSquare,
  ListChecks,
  ListX,
  Scale,
  ToggleLeft,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Badge, Button, Input, Modal, Switch, Textarea } from '@/shared/ui';
import { getWeekdayName } from '@/core/calendar';
import type { IsoWeekday, MetricDefinition, MetricType } from '@/core/types/models';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { formatNumber } from '@/shared/utils/formatters';
import {
  ALL_METRIC_TYPES,
  ALL_WINDOWS,
  GREGORIAN_WEEKDAY_ORDER,
  JALALI_WEEKDAY_ORDER,
  createDefaultRuleForType,
  createEmptyMetricDraft,
  generateMetricKey,
  metricToDraft,
  validateMetricDraft,
  type MetricDraft,
} from './metricSchema';
import { RuleConfigFields } from './RuleConfigFields';
import { MetricLivePreview } from './MetricLivePreview';

interface MetricBuilderModalProps {
  open: boolean;
  onClose: () => void;
  existingMetrics: MetricDefinition[];
  editingMetric?: MetricDefinition | null;
  onSave: (draft: MetricDraft) => Promise<void>;
}

const TYPE_ICONS: Record<MetricType, typeof TrendingUp> = {
  numeric_min: TrendingUp,
  numeric_max: TrendingDown,
  numeric_range: ArrowUpDown,
  whitelist: ListChecks,
  blacklist: ListX,
  composite_checklist: CheckSquare,
  boolean: ToggleLeft,
  formula: Calculator,
};

type WizardStep = 1 | 2 | 3;

export function MetricBuilderModal({
  open,
  onClose,
  existingMetrics,
  editingMetric,
  onSave,
}: MetricBuilderModalProps) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const calendar = useSettingsStore((s) => s.calendar);
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const [step, setStep] = useState<WizardStep>(1);
  const [draft, setDraft] = useState<MetricDraft>(() => createEmptyMetricDraft('numeric_min'));
  const [keyManuallyEdited, setKeyManuallyEdited] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const siblingMetrics = useMemo(
    () => existingMetrics.filter((m) => m.id !== editingMetric?.id),
    [existingMetrics, editingMetric?.id],
  );

  const existingKeys = useMemo(() => siblingMetrics.map((m) => m.key), [siblingMetrics]);

  const availableFormulaVars = useMemo(() => {
    const vars: string[] = [];
    for (const m of siblingMetrics) {
      if (m.type === 'formula') continue;
      vars.push(m.key);
      vars.push(`${m.key}_pct`);
    }
    return vars;
  }, [siblingMetrics]);

  useEffect(() => {
    if (!open) return;
    if (editingMetric) {
      setDraft(metricToDraft(editingMetric));
      setKeyManuallyEdited(true);
    } else {
      const initial = createEmptyMetricDraft('numeric_min');
      initial.key = generateMetricKey('', existingKeys);
      setDraft(initial);
      setKeyManuallyEdited(false);
    }
    setStep(1);
    setErrors({});
  }, [open, editingMetric, existingKeys]);

  const handleTitleChange = (title: string) => {
    setDraft((prev) => ({
      ...prev,
      title,
      key: keyManuallyEdited ? prev.key : generateMetricKey(title, existingKeys),
    }));
  };

  const handleTypeSelect = (nextType: MetricType) => {
    setDraft((prev) => ({
      ...prev,
      type: nextType,
      rule: prev.type === nextType ? prev.rule : createDefaultRuleForType(nextType),
    }));
    setErrors({});
  };

  const toggleWeekday = (day: IsoWeekday) => {
    setDraft((prev) => {
      const exists = prev.activeWeekdays.includes(day);
      return {
        ...prev,
        activeWeekdays: exists
          ? prev.activeWeekdays.filter((d) => d !== day)
          : [...prev.activeWeekdays, day],
      };
    });
  };

  const handleSubmit = async () => {
    const validation = validateMetricDraft(draft, {
      existingKeys,
      availableFormulaVars,
      language,
    });
    setErrors(validation.errors);

    if (!validation.valid) {
      if (validation.errors.title || validation.errors.key) setStep(1);
      else if (validation.errors.rule || validation.errors.expression || validation.errors.subLimits) {
        setStep(2);
      } else {
        setStep(3);
      }
      return;
    }

    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } catch (err) {
      setErrors({
        submit: err instanceof Error ? err.message : 'Failed to save metric',
      });
    } finally {
      setSaving(false);
    }
  };

  const weekdayOrder = calendar === 'jalali' ? JALALI_WEEKDAY_ORDER : GREGORIAN_WEEKDAY_ORDER;
  const fmt = (n: number) => formatNumber(n, { usePersianDigits: persianDigits });

  const steps: Array<{ num: WizardStep; label: string }> = [
    { num: 1, label: t('metricBuilder.steps.basics') },
    { num: 2, label: t('metricBuilder.steps.rule') },
    { num: 3, label: t('metricBuilder.steps.schedule') },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={
        editingMetric ? t('metricBuilder.editTitle') : t('metricBuilder.createTitle')
      }
      description={t('metricBuilder.subtitle')}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              >
                {t('common.previous')}
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            {step < 3 ? (
              <Button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              >
                {t('common.next')}
              </Button>
            ) : (
              <Button type="button" onClick={() => void handleSubmit()} disabled={saving}>
                {saving ? t('common.saving') : t('common.save')}
              </Button>
            )}
          </div>
        </div>
      }
    >
      {/* Wizard step navigation */}
      <div className="mb-5 grid grid-cols-3 gap-2">
        {steps.map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => setStep(s.num)}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              step === s.num
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border bg-background text-muted-foreground hover:bg-accent'
            }`}
          >
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] tabular-nums ${step === s.num ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              {fmt(s.num)}
            </span>
            <span className="truncate">{s.label}</span>
          </button>
        ))}
      </div>

      {/* Main content + Live Preview side-by-side on desktop */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          {step === 1 && (
            <div className="space-y-5">
              {/* Type grid */}
              <div className="space-y-2">
                <label className="text-xs font-semibold">
                  {t('metricBuilder.fields.selectType')}
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ALL_METRIC_TYPES.map((type) => {
                    const Icon = TYPE_ICONS[type];
                    const selected = draft.type === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => handleTypeSelect(type)}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-start transition-all ${
                          selected
                            ? 'border-primary bg-primary/10 shadow-sm'
                            : 'border-border bg-background hover:bg-accent/50'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            selected
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-semibold">
                            {t(`metricBuilder.types.${type}.label`)}
                          </p>
                          <p className="text-[11px] leading-snug text-muted-foreground">
                            {t(`metricBuilder.types.${type}.hint`)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title + Key + Description */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('metricBuilder.fields.title')}</label>
                  <Input
                    value={draft.title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder={t('metricBuilder.placeholders.title')}
                  />
                  {errors.title && <p className="text-xs text-destructive">{errors.title}</p>}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('metricBuilder.fields.key')}</label>
                  <Input
                    dir="ltr"
                    className="font-mono text-xs"
                    value={draft.key}
                    onChange={(e) => {
                      setKeyManuallyEdited(true);
                      setDraft((prev) => ({ ...prev, key: e.target.value }));
                    }}
                    placeholder="daily_sleep"
                  />
                  {errors.key && <p className="text-xs text-destructive">{errors.key}</p>}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">{t('metricBuilder.fields.description')}</label>
                <Textarea
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder={t('metricBuilder.placeholders.description')}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3.5 py-2.5">
                <span className="text-xs font-semibold">
                  {t(`metricBuilder.types.${draft.type}.label`)}
                </span>
                <Badge variant="outline" className="font-mono text-[11px]">
                  {draft.type}
                </Badge>
              </div>
              <RuleConfigFields
                draft={draft}
                onChangeRule={(nextRule) => setDraft((prev) => ({ ...prev, rule: nextRule }))}
                availableFormulaVars={availableFormulaVars}
                errors={errors}
              />
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              {/* Evaluation Window */}
              <div className="space-y-2">
                <label className="text-xs font-semibold">{t('metricBuilder.fields.window')}</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {ALL_WINDOWS.map((win) => (
                    <Button
                      key={win}
                      type="button"
                      variant={draft.window === win ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setDraft((prev) => ({ ...prev, window: win }))}
                    >
                      {t(`metricBuilder.windows.${win}`)}
                    </Button>
                  ))}
                </div>
                {draft.window === 'custom_days' && (
                  <div className="mt-2 max-w-xs space-y-1">
                    <label className="text-xs font-medium">
                      {t('metricBuilder.fields.customWindowDays')}
                    </label>
                    <Input
                      type="number"
                      min="2"
                      max="365"
                      value={draft.customWindowDays}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          customWindowDays: Number(e.target.value) || 14,
                        }))
                      }
                    />
                    {errors.customWindowDays && (
                      <p className="text-xs text-destructive">{errors.customWindowDays}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Day-of-Week Schedule */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold">
                    {t('metricBuilder.fields.weekdays')}
                  </label>
                  {draft.activeWeekdays.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, activeWeekdays: [] }))}
                      className="text-xs text-primary hover:underline"
                    >
                      {t('metricBuilder.fields.everyDay')}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {t('metricBuilder.fields.weekdaysHint')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {weekdayOrder.map((day) => {
                    const selected = draft.activeWeekdays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleWeekday(day)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background hover:bg-accent'
                        }`}
                      >
                        {getWeekdayName(day, language)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Weight & Optional / Active flags */}
              <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-semibold">
                    <Scale className="h-4 w-4 text-primary" />
                    {t('metricBuilder.fields.weight')}
                  </label>
                  <Badge variant="default" className="tabular-nums">
                    {fmt(draft.weight)} / {fmt(10)}
                  </Badge>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={draft.weight}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, weight: Number(e.target.value) }))
                  }
                  className="w-full accent-primary"
                />
                {errors.weight && <p className="text-xs text-destructive">{errors.weight}</p>}

                <div className="grid gap-3 pt-2 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
                    <div>
                      <p className="text-xs font-medium">{t('metricBuilder.fields.isOptional')}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {t('metricBuilder.fields.isOptionalDesc')}
                      </p>
                    </div>
                    <Switch
                      checked={draft.isOptional}
                      onCheckedChange={(v) => setDraft((prev) => ({ ...prev, isOptional: v }))}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
                    <div>
                      <p className="text-xs font-medium">{t('metricBuilder.fields.active')}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {t('metricBuilder.fields.activeDesc')}
                      </p>
                    </div>
                    <Switch
                      checked={draft.active}
                      onCheckedChange={(v) => setDraft((prev) => ({ ...prev, active: v }))}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {errors.submit && <p className="text-xs text-destructive">{errors.submit}</p>}
        </div>

        {/* Live preview column */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-0">
            <MetricLivePreview draft={draft} availableFormulaVars={availableFormulaVars} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
