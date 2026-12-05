// Core domain models per Target Architecture Section 5

export type MetricType =
  | 'numeric_min'
  | 'numeric_max'
  | 'numeric_range'
  | 'whitelist'
  | 'blacklist'
  | 'composite_checklist'
  | 'boolean'
  | 'formula';

export type EvaluationWindow = 'daily' | 'weekly' | 'monthly' | 'custom_days';

// Standard ISO weekday 1..7 (1=Mon ... 4=Thu, 5=Fri, 6=Sat, 7=Sun)
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type AppLanguage = 'fa' | 'en';
export type CalendarSystem = 'jalali' | 'gregorian';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface Goal {
  id: string;                 // UUID
  title: string;              // e.g. "سبک زندگی سالم"
  description?: string;
  icon: string;               // Lucide icon name e.g. "HeartPulse"
  color: string;              // Hex color e.g. "#0D9488"
  archived: boolean;
  order: number;
  createdAt: string;          // ISO-8601
  updatedAt: string;          // ISO-8601
}

export interface SubLimitRule {
  id: string;
  label: string;              // e.g. "فست‌فود"
  maxAllowed: number;         // e.g. 1
}

export interface CompositeSubItem {
  id: string;
  label: string;              // e.g. "گرم کردن"
  targetValue?: number;       // e.g. 5 (minutes)
  unit?: string;              // e.g. "دقیقه"
  weight: number;             // Relative contribution to composite completion
}

export interface MetricRuleConfig {
  // For numeric_min / numeric_max / numeric_range
  minValue?: number;          // e.g. 7.5
  maxValue?: number;          // e.g. 2
  unit?: string;              // e.g. "ساعت", "بار", "دقیقه", "تومان"
  step?: number;              // UI stepper increment e.g. 0.5
  defaultValue?: number;      // Smart default in daily form
  subLimits?: SubLimitRule[]; // Optional nested caps (e.g. fast food <= 1 within eating out <= 2)

  // For whitelist / blacklist
  items?: string[];           // Allowed or disallowed items
  allowCustomEntry?: boolean; // Allow user to type out-of-list items
  multiSelect?: boolean;      // Can select multiple items per day

  // For composite_checklist
  subItems?: CompositeSubItem[];

  // For boolean (weekly/monthly target count)
  targetCountPerWindow?: number; // e.g. 1 day/week walking

  // For formula
  expression?: string;        // Safe expression e.g. "(sleep_hours / 7.5) * 50 + (workout_pct * 0.5)"
  targetThreshold?: number;   // Target value for formula result e.g. 80
  formulaOperator?: '>=' | '<=' | '==';
}

export interface MetricDefinition {
  id: string;
  goalId: string;
  key: string;                // Unique slug within goal for formulas (e.g. "sleep_hours")
  title: string;              // Display name (e.g. "حداقل ساعت خواب روزانه")
  description?: string;
  type: MetricType;
  window: EvaluationWindow;
  customWindowDays?: number;  // Used when window === 'custom_days'
  activeWeekdays?: IsoWeekday[]; // If set, only appears on those weekdays (e.g. [4] for Thursday)
  weight: number;             // 0..10 (0 for purely informational/bonus metrics)
  isOptional?: boolean;       // Bonus metric (does not penalize overall score if skipped)
  rule: MetricRuleConfig;
  order: number;
  active: boolean;
  createdAt: string;
}

export interface NumericSubCountValue {
  total: number;
  subCounts?: Record<string, number>;
}

export interface ListLogValue {
  selected: string[];
  customOutOfList: string[];
}

export interface CompositeLogValue {
  completedIds: string[];
  values?: Record<string, number>;
}

export type MetricLogValue =
  | number
  | NumericSubCountValue
  | ListLogValue
  | CompositeLogValue
  | boolean;

export interface DailyLogEntry {
  id: string;                 // UUID
  goalId: string;
  metricId: string;
  date: string;               // Canonical Gregorian key "YYYY-MM-DD" (for exact indexing & sorting)
  value: MetricLogValue;
  note?: string;
  loggedAt: string;           // ISO-8601 timestamp
}

export interface SubItemMissStat {
  id: string;
  label: string;
  missedCount: number;
  totalLoggedDays: number;
}

export interface EvaluationResult {
  metricId: string;
  metricKey?: string;
  metricTitle?: string;
  metricType?: MetricType;
  weight?: number;
  isBonus?: boolean;
  isActiveOnDate?: boolean;
  windowStart: string;        // YYYY-MM-DD
  windowEnd: string;          // YYYY-MM-DD
  achievementPercent: number; // 0..100 (capped at 100 for scoring, rawPercent preserved)
  rawPercent: number;         // Can exceed 100 for overachievement tracking
  numericValue?: number;      // Numeric representation exposed to formula metrics
  status: 'achieved' | 'warning' | 'missed' | 'pending';
  actualSummary: string;      // Human-readable actual e.g. "6.5 ساعت"
  targetSummary: string;      // Human-readable target e.g. "حداقل 7.5 ساعت"
  gapValue: number;           // Signed deviation (e.g. -1.0 hour deficit, or +1 remaining quota)
  totalDeficit?: number;      // Cumulative deficit across multi-day window (<= 0)
  gapLabel: string;           // e.g. "1 ساعت کسری" or "1 بار سهمیه باقی‌مانده"
  outOfListItems?: Array<{ date: string; item: string }>;
  subLimitStatuses?: Array<{ id: string; label: string; used: number; max: number; exceeded: boolean }>;
  compositeMisses?: SubItemMissStat[];
  cleanStreakDays?: number;
  violationCounts?: Record<string, number>;
}

export interface AppSettings {
  language: AppLanguage;
  calendar: CalendarSystem;
  theme: ThemeMode;
  persianDigits: boolean;
  reminderEnabled: boolean;
  reminderTime: string;       // "HH:mm" e.g. "22:00"
  sidebarCollapsed: boolean;
}
