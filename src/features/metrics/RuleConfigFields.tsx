import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { Badge, Button, Input, Switch } from '@/shared/ui';
import { validateFormulaExpression } from '@/core/engine';
import type { CompositeSubItem, MetricRuleConfig, SubLimitRule } from '@/core/types/models';
import type { MetricDraft } from './metricSchema';

interface RuleConfigFieldsProps {
  draft: MetricDraft;
  onChangeRule: (nextRule: MetricRuleConfig) => void;
  availableFormulaVars: string[];
  errors: Record<string, string>;
}

function parseNumericInput(raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function RuleConfigFields({
  draft,
  onChangeRule,
  availableFormulaVars,
  errors,
}: RuleConfigFieldsProps) {
  const { t } = useTranslation();
  const [newListItem, setNewListItem] = useState('');

  const { rule } = draft;

  const updateRule = (patch: Partial<MetricRuleConfig>) => {
    onChangeRule({ ...rule, ...patch });
  };

  // Whitelist / Blacklist item addition
  const handleAddListItem = () => {
    const trimmed = newListItem.trim();
    if (!trimmed) return;
    const current = rule.items ?? [];
    if (!current.includes(trimmed)) {
      updateRule({ items: [...current, trimmed] });
    }
    setNewListItem('');
  };

  const handleRemoveListItem = (itemToRemove: string) => {
    updateRule({ items: (rule.items ?? []).filter((item) => item !== itemToRemove) });
  };

  // Sub-limits for numeric_max
  const handleAddSubLimit = () => {
    const nextList: SubLimitRule[] = [
      ...(rule.subLimits ?? []),
      { id: `sub_${Date.now()}`, label: '', maxAllowed: 1 },
    ];
    updateRule({ subLimits: nextList });
  };

  const handleUpdateSubLimit = (id: string, patch: Partial<SubLimitRule>) => {
    const nextList = (rule.subLimits ?? []).map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    );
    updateRule({ subLimits: nextList });
  };

  const handleRemoveSubLimit = (id: string) => {
    updateRule({ subLimits: (rule.subLimits ?? []).filter((item) => item.id !== id) });
  };

  // Composite checklist sub-items
  const handleAddCompositeItem = () => {
    const nextSubs: CompositeSubItem[] = [
      ...(rule.subItems ?? []),
      { id: `item_${Date.now()}`, label: '', targetValue: undefined, unit: '', weight: 1 },
    ];
    updateRule({ subItems: nextSubs });
  };

  const handleUpdateCompositeItem = (id: string, patch: Partial<CompositeSubItem>) => {
    const nextSubs = (rule.subItems ?? []).map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    );
    updateRule({ subItems: nextSubs });
  };

  const handleRemoveCompositeItem = (id: string) => {
    updateRule({ subItems: (rule.subItems ?? []).filter((item) => item.id !== id) });
  };

  if (draft.type === 'numeric_min') {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.minValue')}</label>
            <Input
              type="number"
              step="any"
              value={rule.minValue ?? ''}
              onChange={(e) => updateRule({ minValue: parseNumericInput(e.target.value) })}
              placeholder="7.5"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.unit')}</label>
            <Input
              value={rule.unit ?? ''}
              onChange={(e) => updateRule({ unit: e.target.value })}
              placeholder={t('metricBuilder.placeholders.unitSleep')}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.step')}</label>
            <Input
              type="number"
              step="any"
              min="0.01"
              value={rule.step ?? ''}
              onChange={(e) => updateRule({ step: parseNumericInput(e.target.value) })}
              placeholder="0.5"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.defaultValue')}</label>
            <Input
              type="number"
              step="any"
              value={rule.defaultValue ?? ''}
              onChange={(e) => updateRule({ defaultValue: parseNumericInput(e.target.value) })}
              placeholder="7.5"
            />
          </div>
        </div>
        {errors.rule && <p className="text-xs text-destructive">{errors.rule}</p>}
      </div>
    );
  }

  if (draft.type === 'numeric_max') {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.maxValue')}</label>
            <Input
              type="number"
              step="any"
              min="0"
              value={rule.maxValue ?? ''}
              onChange={(e) => updateRule({ maxValue: parseNumericInput(e.target.value) })}
              placeholder="2"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.unit')}</label>
            <Input
              value={rule.unit ?? ''}
              onChange={(e) => updateRule({ unit: e.target.value })}
              placeholder={t('metricBuilder.placeholders.unitCount')}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.step')}</label>
            <Input
              type="number"
              step="any"
              min="0.01"
              value={rule.step ?? ''}
              onChange={(e) => updateRule({ step: parseNumericInput(e.target.value) })}
              placeholder="1"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.defaultValue')}</label>
            <Input
              type="number"
              step="any"
              min="0"
              value={rule.defaultValue ?? ''}
              onChange={(e) => updateRule({ defaultValue: parseNumericInput(e.target.value) })}
              placeholder="0"
            />
          </div>
        </div>

        {/* Sub-limits section (e.g. Fast Food <= 1 inside Eating Out <= 2) */}
        <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold">{t('metricBuilder.fields.subLimitsTitle')}</p>
              <p className="text-[11px] text-muted-foreground">
                {t('metricBuilder.fields.subLimitsDesc')}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleAddSubLimit}>
              <Plus className="h-3.5 w-3.5" />
              <span>{t('metricBuilder.fields.addSubLimit')}</span>
            </Button>
          </div>

          {(rule.subLimits ?? []).map((sub) => (
            <div key={sub.id} className="flex items-center gap-2">
              <Input
                value={sub.label}
                onChange={(e) => handleUpdateSubLimit(sub.id, { label: e.target.value })}
                placeholder={t('metricBuilder.placeholders.subLimitLabel')}
                className="flex-1"
              />
              <Input
                type="number"
                min="0"
                step="1"
                value={sub.maxAllowed}
                onChange={(e) =>
                  handleUpdateSubLimit(sub.id, { maxAllowed: parseNumericInput(e.target.value) ?? 0 })
                }
                className="w-24"
                aria-label={t('metricBuilder.fields.maxValue')}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => handleRemoveSubLimit(sub.id)}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {errors.subLimits && <p className="text-xs text-destructive">{errors.subLimits}</p>}
        </div>

        {errors.rule && <p className="text-xs text-destructive">{errors.rule}</p>}
      </div>
    );
  }

  if (draft.type === 'numeric_range') {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.rangeMin')}</label>
            <Input
              type="number"
              step="any"
              value={rule.minValue ?? ''}
              onChange={(e) => updateRule({ minValue: parseNumericInput(e.target.value) })}
              placeholder="1800"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.rangeMax')}</label>
            <Input
              type="number"
              step="any"
              value={rule.maxValue ?? ''}
              onChange={(e) => updateRule({ maxValue: parseNumericInput(e.target.value) })}
              placeholder="2200"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.unit')}</label>
            <Input
              value={rule.unit ?? ''}
              onChange={(e) => updateRule({ unit: e.target.value })}
              placeholder={t('metricBuilder.placeholders.unitCalorie')}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">{t('metricBuilder.fields.step')}</label>
            <Input
              type="number"
              step="any"
              min="0.01"
              value={rule.step ?? ''}
              onChange={(e) => updateRule({ step: parseNumericInput(e.target.value) })}
              placeholder="50"
            />
          </div>
        </div>
        {errors.rule && <p className="text-xs text-destructive">{errors.rule}</p>}
      </div>
    );
  }

  if (draft.type === 'whitelist' || draft.type === 'blacklist') {
    const items = rule.items ?? [];
    return (
      <div className="space-y-4">
        <div className="space-y-2">
          <label className="text-xs font-medium">
            {draft.type === 'whitelist'
              ? t('metricBuilder.fields.allowedItems')
              : t('metricBuilder.fields.disallowedItems')}
          </label>
          <div className="flex gap-2">
            <Input
              value={newListItem}
              onChange={(e) => setNewListItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddListItem();
                }
              }}
              placeholder={
                draft.type === 'whitelist'
                  ? t('metricBuilder.placeholders.whitelistItem')
                  : t('metricBuilder.placeholders.blacklistItem')
              }
            />
            <Button type="button" onClick={handleAddListItem} className="shrink-0">
              <Plus className="h-4 w-4" />
              <span>{t('common.add')}</span>
            </Button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {items.map((item) => (
              <Badge
                key={item}
                variant={draft.type === 'blacklist' ? 'destructive' : 'secondary'}
                className="gap-1.5 py-1 pe-2 ps-3"
              >
                <span>{item}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveListItem(item)}
                  className="rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                  aria-label={`Remove ${item}`}
                >
                  ×
                </button>
              </Badge>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div>
              <p className="text-xs font-medium">{t('metricBuilder.fields.allowCustomEntry')}</p>
              <p className="text-[11px] text-muted-foreground">
                {t('metricBuilder.fields.allowCustomEntryDesc')}
              </p>
            </div>
            <Switch
              checked={Boolean(rule.allowCustomEntry)}
              onCheckedChange={(v) => updateRule({ allowCustomEntry: v })}
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div>
              <p className="text-xs font-medium">{t('metricBuilder.fields.multiSelect')}</p>
              <p className="text-[11px] text-muted-foreground">
                {t('metricBuilder.fields.multiSelectDesc')}
              </p>
            </div>
            <Switch
              checked={Boolean(rule.multiSelect)}
              onCheckedChange={(v) => updateRule({ multiSelect: v })}
            />
          </div>
        </div>

        {errors.rule && <p className="text-xs text-destructive">{errors.rule}</p>}
      </div>
    );
  }

  if (draft.type === 'composite_checklist') {
    const subItems = rule.subItems ?? [];
    const totalWeight = subItems.reduce((acc, s) => acc + Math.max(0, s.weight), 0);

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold">{t('metricBuilder.fields.compositeTitle')}</p>
            <p className="text-[11px] text-muted-foreground">
              {t('metricBuilder.fields.compositeDesc')}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleAddCompositeItem}>
            <Plus className="h-3.5 w-3.5" />
            <span>{t('metricBuilder.fields.addSubItem')}</span>
          </Button>
        </div>

        <div className="space-y-2.5">
          {subItems.map((sub, idx) => {
            const sharePct =
              totalWeight > 0 ? Math.round((Math.max(0, sub.weight) / totalWeight) * 100) : 0;
            return (
              <div
                key={sub.id}
                className="grid gap-2 rounded-xl border border-border bg-muted/20 p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-6">
                  <Input
                    value={sub.label}
                    onChange={(e) => handleUpdateCompositeItem(sub.id, { label: e.target.value })}
                    placeholder={t('metricBuilder.placeholders.subItemLabel', { index: idx + 1 })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    value={sub.targetValue ?? ''}
                    onChange={(e) =>
                      handleUpdateCompositeItem(sub.id, {
                        targetValue: parseNumericInput(e.target.value),
                      })
                    }
                    placeholder={t('metricBuilder.fields.targetShort')}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    min="1"
                    max="10"
                    step="1"
                    value={sub.weight}
                    onChange={(e) =>
                      handleUpdateCompositeItem(sub.id, {
                        weight: parseNumericInput(e.target.value) ?? 1,
                      })
                    }
                    placeholder={t('metricBuilder.fields.weight')}
                  />
                </div>
                <div className="flex items-center justify-between gap-1 sm:col-span-2 sm:justify-end">
                  <Badge variant="secondary" className="text-[11px] tabular-nums">
                    {sharePct}%
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemoveCompositeItem(sub.id)}
                    disabled={subItems.length <= 1}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        {errors.rule && <p className="text-xs text-destructive">{errors.rule}</p>}
      </div>
    );
  }

  if (draft.type === 'boolean') {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-border bg-muted/20 p-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {draft.window === 'daily'
              ? t('metricBuilder.fields.booleanDailyHint')
              : t('metricBuilder.fields.booleanWindowHint')}
          </p>
        </div>

        {draft.window !== 'daily' && (
          <div className="max-w-xs space-y-1.5">
            <label className="text-xs font-medium">
              {t('metricBuilder.fields.targetCountPerWindow')}
            </label>
            <Input
              type="number"
              min="1"
              step="1"
              value={rule.targetCountPerWindow ?? 1}
              onChange={(e) =>
                updateRule({ targetCountPerWindow: parseNumericInput(e.target.value) ?? 1 })
              }
            />
          </div>
        )}
        {errors.rule && <p className="text-xs text-destructive">{errors.rule}</p>}
      </div>
    );
  }

  // Formula metric
  const formulaCheck = rule.expression?.trim()
    ? validateFormulaExpression(rule.expression, availableFormulaVars)
    : null;

  const appendVariable = (variable: string) => {
    const current = rule.expression ?? '';
    const sep = current.length > 0 && !current.endsWith(' ') && !current.endsWith('(') ? ' ' : '';
    updateRule({ expression: `${current}${sep}${variable}` });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="text-xs font-medium">{t('metricBuilder.fields.formulaExpression')}</label>
        <Input
          dir="ltr"
          className="font-mono text-xs"
          value={rule.expression ?? ''}
          onChange={(e) => updateRule({ expression: e.target.value })}
          placeholder="(daily_sleep / 7.5) * 50 + (daily_workout_pct * 0.5)"
        />
        {formulaCheck && (
          <div className="flex items-center gap-1.5 text-xs">
            {formulaCheck.valid ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                <span className="text-success">{t('metricBuilder.fields.formulaValid')}</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-3.5 w-3.5 text-destructive" />
                <span className="text-destructive">{formulaCheck.error}</span>
              </>
            )}
          </div>
        )}
        {errors.expression && <p className="text-xs text-destructive">{errors.expression}</p>}
      </div>

      {/* Clickable available sibling variables */}
      <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
        <p className="text-xs font-medium">{t('metricBuilder.fields.availableVars')}</p>
        {availableFormulaVars.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            {t('metricBuilder.fields.noAvailableVars')}
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {availableFormulaVars.map((variable) => (
              <button
                key={variable}
                type="button"
                dir="ltr"
                onClick={() => appendVariable(variable)}
                className="rounded-md border border-border bg-card px-2 py-1 font-mono text-[11px] hover:border-primary hover:text-primary"
              >
                {variable}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium">{t('metricBuilder.fields.formulaOperator')}</label>
          <div className="grid grid-cols-3 gap-1">
            {(['>=', '<=', '=='] as const).map((op) => (
              <Button
                key={op}
                type="button"
                size="sm"
                variant={(rule.formulaOperator ?? '>=') === op ? 'default' : 'outline'}
                onClick={() => updateRule({ formulaOperator: op })}
                dir="ltr"
              >
                {op}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium">{t('metricBuilder.fields.targetThreshold')}</label>
          <Input
            type="number"
            step="any"
            value={rule.targetThreshold ?? ''}
            onChange={(e) => updateRule({ targetThreshold: parseNumericInput(e.target.value) })}
            placeholder="80"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium">{t('metricBuilder.fields.unit')}</label>
          <Input
            value={rule.unit ?? ''}
            onChange={(e) => updateRule({ unit: e.target.value })}
            placeholder="%"
          />
        </div>
      </div>

      {errors.rule && <p className="text-xs text-destructive">{errors.rule}</p>}
    </div>
  );
}
