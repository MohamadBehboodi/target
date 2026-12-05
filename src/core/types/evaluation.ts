import type { AppLanguage, CalendarSystem, EvaluationResult } from './models';

export interface DateRange {
  start: string; // Canonical YYYY-MM-DD
  end: string;   // Canonical YYYY-MM-DD
}

export interface EvaluationOptions {
  referenceDate: string;          // Canonical YYYY-MM-DD
  calendar: CalendarSystem;
  language?: AppLanguage;
  persianDigits?: boolean;
  windowOverride?: DateRange;     // Optional custom analysis range (e.g. 7d / 30d dashboard filter)
  isWindowEnded?: boolean;        // Explicit override for boolean window completion status
}

export interface GoalEvaluationSummary {
  goalId: string;
  referenceDate: string;
  overallScore: number;           // 0..100 weighted average of active, non-optional metrics
  totalWeight: number;
  achievedCount: number;
  warningCount: number;
  missedCount: number;
  pendingCount: number;
  bonusAchievedCount: number;
  metricResults: EvaluationResult[];
  topGap: EvaluationResult | null;
}

export interface FormulaValidationResult {
  valid: boolean;
  variables: string[];
  error?: string;
}

export interface FormulaEvaluationResult {
  ok: boolean;
  value: number;
  error?: string;
}
