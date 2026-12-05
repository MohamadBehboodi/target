import { validateFormulaExpression } from '@/core/engine';
import type {
  AppLanguage,
  EvaluationWindow,
  IsoWeekday,
  MetricDefinition,
  MetricRuleConfig,
  MetricType,
} from '@/core/types/models';
import { formatNumber } from '@/shared/utils/formatters';

export interface MetricDraft {
  title: string;
  key: string;
  description: string;
  type: MetricType;
  window: EvaluationWindow;
  customWindowDays: number;
  activeWeekdays: IsoWeekday[];
  weight: number;
  isOptional: boolean;
  active: boolean;
  rule: MetricRuleConfig;
}

export interface MetricValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export const ALL_METRIC_TYPES: MetricType[] = [
  'numeric_min',
  'numeric_max',
  'numeric_range',
  'whitelist',
  'blacklist',
  'composite_checklist',
  'boolean',
  'formula',
];

export const ALL_WINDOWS: EvaluationWindow[] = [
  'daily',
  'weekly',
  'monthly',
  'custom_days',
];

// Saturday-first ordering for Persian calendar, Monday-first for Gregorian
export const JALALI_WEEKDAY_ORDER: IsoWeekday[] = [6, 7, 1, 2, 3, 4, 5];
export const GREGORIAN_WEEKDAY_ORDER: IsoWeekday[] = [1, 2, 3, 4, 5, 6, 7];

export function createDefaultRuleForType(type: MetricType): MetricRuleConfig {
  switch (type) {
    case 'numeric_min':
      return { minValue: 1, unit: '', step: 0.5, defaultValue: 1 };
    case 'numeric_max':
      return { maxValue: 2, unit: '', step: 1, defaultValue: 0, subLimits: [] };
    case 'numeric_range':
      return { minValue: 10, maxValue: 20, unit: '', step: 1, defaultValue: 15 };
    case 'whitelist':
      return { items: [], allowCustomEntry: true, multiSelect: false };
    case 'blacklist':
      return { items: [], allowCustomEntry: true, multiSelect: true };
    case 'composite_checklist':
      return {
        subItems: [
          { id: 'step_1', label: '', targetValue: undefined, unit: '', weight: 1 },
        ],
      };
    case 'boolean':
      return { targetCountPerWindow: 1 };
    case 'formula':
      return { expression: '', targetThreshold: 80, formulaOperator: '>=', unit: '' };
  }
}

export function createEmptyMetricDraft(type: MetricType = 'numeric_min'): MetricDraft {
  return {
    title: '',
    key: '',
    description: '',
    type,
    window: 'daily',
    customWindowDays: 14,
    activeWeekdays: [],
    weight: 2,
    isOptional: false,
    active: true,
    rule: createDefaultRuleForType(type),
  };
}

export function metricToDraft(metric: MetricDefinition): MetricDraft {
  return {
    title: metric.title,
    key: metric.key,
    description: metric.description ?? '',
    type: metric.type,
    window: metric.window,
    customWindowDays: metric.customWindowDays ?? 14,
    activeWeekdays: metric.activeWeekdays ? [...metric.activeWeekdays] : [],
    weight: metric.weight,
    isOptional: Boolean(metric.isOptional),
    active: metric.active,
    rule: JSON.parse(JSON.stringify(metric.rule)) as MetricRuleConfig,
  };
}

/**
 * Generates a formula-safe ASCII key (e.g. "sleep_hours" or "metric_3") from title.
 */
export function generateMetricKey(title: string, existingKeys: string[]): string {
  const existingSet = new Set(existingKeys);
  const asciiSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^([0-9])/, 'm_$1');

  const base = asciiSlug.length >= 2 ? asciiSlug : 'metric';
  if (!existingSet.has(base)) return base;

  let index = 2;
  while (existingSet.has(`${base}_${index}`)) {
    index += 1;
  }
  return `${base}_${index}`;
}

const VALID_KEY_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function validateMetricDraft(
  draft: MetricDraft,
  options: {
    existingKeys: string[];
    availableFormulaVars?: string[];
    language?: AppLanguage;
  },
): MetricValidationResult {
  const lang = options.language ?? 'fa';
  const errors: Record<string, string> = {};

  if (!draft.title.trim()) {
    errors.title = lang === 'fa' ? 'عنوان پارامتر الزامی است.' : 'Metric title is required.';
  }

  const trimmedKey = draft.key.trim();
  if (!trimmedKey) {
    errors.key = lang === 'fa' ? 'کلید یکتای پارامتر الزامی است.' : 'Metric key is required.';
  } else if (!VALID_KEY_PATTERN.test(trimmedKey)) {
    errors.key =
      lang === 'fa'
        ? 'کلید باید با حرف انگلیسی یا _ شروع شود و فقط شامل حروف انگلیسی، عدد و _ باشد.'
        : 'Key must start with a letter or underscore and contain only letters, digits, and _.';
  } else if (options.existingKeys.includes(trimmedKey)) {
    errors.key =
      lang === 'fa'
        ? 'این کلید قبلاً برای پارامتر دیگری در همین هدف استفاده شده است.'
        : 'This key is already used by another metric in this goal.';
  }

  if (draft.window === 'custom_days' && (!Number.isFinite(draft.customWindowDays) || draft.customWindowDays < 2)) {
    errors.customWindowDays =
      lang === 'fa' ? 'بازه سفارشی باید حداقل ۲ روز باشد.' : 'Custom window must be at least 2 days.';
  }

  if (draft.weight < 0 || draft.weight > 10) {
    errors.weight = lang === 'fa' ? 'وزن باید بین ۰ تا ۱۰ باشد.' : 'Weight must be between 0 and 10.';
  }

  const { rule } = draft;
  switch (draft.type) {
    case 'numeric_min':
      if (rule.minValue === undefined || !Number.isFinite(rule.minValue) || rule.minValue < 0) {
        errors.rule =
          lang === 'fa' ? 'مقدار حداقل استاندارد معتبر وارد کنید.' : 'Enter a valid minimum target value.';
      }
      break;
    case 'numeric_max':
      if (rule.maxValue === undefined || !Number.isFinite(rule.maxValue) || rule.maxValue < 0) {
        errors.rule =
          lang === 'fa' ? 'سقف مجاز معتبر وارد کنید.' : 'Enter a valid maximum allowed value.';
      }
      if (rule.subLimits?.some((s) => !s.label.trim() || s.maxAllowed < 0)) {
        errors.subLimits =
          lang === 'fa'
            ? 'نام و سقف مجاز همه زیرسقف‌ها را کامل کنید.'
            : 'Complete label and max value for all sub-limits.';
      }
      break;
    case 'numeric_range':
      if (
        rule.minValue === undefined ||
        rule.maxValue === undefined ||
        !Number.isFinite(rule.minValue) ||
        !Number.isFinite(rule.maxValue)
      ) {
        errors.rule =
          lang === 'fa' ? 'حد پایین و حد بالای بازه را وارد کنید.' : 'Enter both min and max bounds.';
      } else if (rule.minValue >= rule.maxValue) {
        errors.rule =
          lang === 'fa'
            ? 'حد پایین بازه باید کمتر از حد بالا باشد.'
            : 'Minimum bound must be strictly less than maximum bound.';
      }
      break;
    case 'whitelist':
    case 'blacklist': {
      const validItems = (rule.items ?? []).filter((i) => i.trim().length > 0);
      if (validItems.length === 0) {
        errors.rule =
          lang === 'fa'
            ? 'حداقل یک مورد به لیست اضافه کنید.'
            : 'Add at least one item to the list.';
      }
      break;
    }
    case 'composite_checklist': {
      const subs = rule.subItems ?? [];
      if (subs.length === 0) {
        errors.rule =
          lang === 'fa' ? 'حداقل یک زیربخش اضافه کنید.' : 'Add at least one checklist sub-item.';
      } else if (subs.some((s) => !s.label.trim() || s.weight <= 0)) {
        errors.rule =
          lang === 'fa'
            ? 'عنوان و وزن (بیشتر از صفر) همه زیربخش‌ها را تکمیل کنید.'
            : 'All sub-items require a title and weight > 0.';
      }
      break;
    }
    case 'boolean':
      if (
        draft.window !== 'daily' &&
        (rule.targetCountPerWindow === undefined || rule.targetCountPerWindow < 1)
      ) {
        errors.rule =
          lang === 'fa'
            ? 'تعداد دفعات هدف در بازه باید حداقل ۱ باشد.'
            : 'Target count per window must be at least 1.';
      }
      break;
    case 'formula': {
      const expr = rule.expression ?? '';
      const check = validateFormulaExpression(expr, options.availableFormulaVars);
      if (!check.valid) {
        errors.expression = check.error ?? (lang === 'fa' ? 'عبارت فرمول معتبر نیست.' : 'Invalid formula expression.');
      }
      if (rule.targetThreshold === undefined || !Number.isFinite(rule.targetThreshold)) {
        errors.rule =
          lang === 'fa' ? 'آستانه هدف فرمول را وارد کنید.' : 'Enter a valid target threshold.';
      }
      break;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function formatRuleSummary(
  metric: Pick<MetricDefinition, 'type' | 'window' | 'rule'>,
  language: AppLanguage,
  usePersianDigits: boolean,
): string {
  const fmt = (n: number) => formatNumber(n, { usePersianDigits, maxFractionDigits: 2 });
  const unit = metric.rule.unit ? ` ${metric.rule.unit}` : '';

  switch (metric.type) {
    case 'numeric_min':
      return language === 'fa'
        ? `حداقل ${fmt(metric.rule.minValue ?? 0)}${unit}`
        : `Min ${fmt(metric.rule.minValue ?? 0)}${unit}`;
    case 'numeric_max': {
      const subCount = metric.rule.subLimits?.length ?? 0;
      const base =
        language === 'fa'
          ? `حداکثر ${fmt(metric.rule.maxValue ?? 0)}${unit}`
          : `Max ${fmt(metric.rule.maxValue ?? 0)}${unit}`;
      if (subCount === 0) return base;
      return language === 'fa'
        ? `${base} (+ ${fmt(subCount)} زیرسقف)`
        : `${base} (+ ${subCount} sub-limit${subCount > 1 ? 's' : ''})`;
    }
    case 'numeric_range':
      return language === 'fa'
        ? `بازه ${fmt(metric.rule.minValue ?? 0)} تا ${fmt(metric.rule.maxValue ?? 0)}${unit}`
        : `Range ${fmt(metric.rule.minValue ?? 0)}–${fmt(metric.rule.maxValue ?? 0)}${unit}`;
    case 'whitelist': {
      const count = metric.rule.items?.length ?? 0;
      return language === 'fa' ? `${fmt(count)} گزینه مجاز` : `${count} allowed options`;
    }
    case 'blacklist': {
      const count = metric.rule.items?.length ?? 0;
      return language === 'fa' ? `${fmt(count)} مورد ممنوعه` : `${count} prohibited items`;
    }
    case 'composite_checklist': {
      const count = metric.rule.subItems?.length ?? 0;
      return language === 'fa' ? `چک‌لیست ${fmt(count)} بخشی` : `${count}-part checklist`;
    }
    case 'boolean': {
      const count = metric.rule.targetCountPerWindow ?? 1;
      if (metric.window === 'daily') {
        return language === 'fa' ? 'انجام روزانه (بله/خیر)' : 'Daily yes/no';
      }
      return language === 'fa'
        ? `حداقل ${fmt(count)} بار در بازه`
        : `At least ${count}x per window`;
    }
    case 'formula': {
      const op = metric.rule.formulaOperator ?? '>=';
      const th = fmt(metric.rule.targetThreshold ?? 0);
      return `${op} ${th}${unit}`;
    }
  }
}
