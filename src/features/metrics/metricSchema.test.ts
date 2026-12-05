import { describe, expect, it } from 'vitest';
import {
  createEmptyMetricDraft,
  formatRuleSummary,
  generateMetricKey,
  validateMetricDraft,
} from './metricSchema';

describe('metricSchema utilities & validation', () => {
  it('generates clean, unique ASCII keys from English or Persian titles', () => {
    expect(generateMetricKey('Daily Sleep Hours', [])).toBe('daily_sleep_hours');
    expect(generateMetricKey('Daily Sleep Hours', ['daily_sleep_hours'])).toBe(
      'daily_sleep_hours_2',
    );
    expect(generateMetricKey('حداقل خواب روزانه', [])).toBe('metric');
    expect(generateMetricKey('حداقل خواب روزانه', ['metric', 'metric_2'])).toBe('metric_3');
  });

  it('validates numeric_range bounds strictly', () => {
    const draft = createEmptyMetricDraft('numeric_range');
    draft.title = 'کالری روزانه';
    draft.key = 'daily_calories';
    draft.rule = { minValue: 2200, maxValue: 1800, unit: 'کیلوکالری' };

    const invalid = validateMetricDraft(draft, { existingKeys: [] });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.rule).toBeDefined();

    draft.rule = { minValue: 1800, maxValue: 2200, unit: 'کیلوکالری' };
    expect(validateMetricDraft(draft, { existingKeys: [] }).valid).toBe(true);
  });

  it('validates formula expressions against sibling metric keys', () => {
    const draft = createEmptyMetricDraft('formula');
    draft.title = 'شاخص ترکیبی';
    draft.key = 'wellness_score';
    draft.rule = {
      expression: '(daily_sleep / 7.5) * 100',
      targetThreshold: 80,
      formulaOperator: '>=',
    };

    const valid = validateMetricDraft(draft, {
      existingKeys: ['daily_sleep'],
      availableFormulaVars: ['daily_sleep', 'daily_sleep_pct'],
    });
    expect(valid.valid).toBe(true);

    const invalidVar = validateMetricDraft(draft, {
      existingKeys: ['daily_sleep'],
      availableFormulaVars: ['other_metric'],
    });
    expect(invalidVar.valid).toBe(false);
    expect(invalidVar.errors.expression).toContain('daily_sleep');
  });

  it('produces readable rule summaries in Persian and English', () => {
    const summaryFa = formatRuleSummary(
      {
        type: 'numeric_max',
        window: 'monthly',
        rule: {
          maxValue: 2,
          unit: 'بار',
          subLimits: [{ id: 'ff', label: 'فست‌فود', maxAllowed: 1 }],
        },
      },
      'fa',
      true,
    );
    expect(summaryFa).toBe('حداکثر ۲ بار (+ ۱ زیرسقف)');

    const summaryEn = formatRuleSummary(
      {
        type: 'numeric_min',
        window: 'daily',
        rule: { minValue: 7.5, unit: 'hrs' },
      },
      'en',
      false,
    );
    expect(summaryEn).toBe('Min 7.5 hrs');
  });
});
