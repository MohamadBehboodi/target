import type {
  DailyLogEntry,
  EvaluationWindow,
  Goal,
  IsoWeekday,
  MetricDefinition,
  MetricLogValue,
  MetricRuleConfig,
  MetricType,
} from './models';

export interface CreateGoalInput {
  title: string;
  description?: string;
  icon: string;
  color: string;
  archived?: boolean;
  order?: number;
}

export interface UpdateGoalInput {
  title?: string;
  description?: string;
  icon?: string;
  color?: string;
  archived?: boolean;
  order?: number;
}

export interface CreateMetricInput {
  goalId: string;
  key: string;
  title: string;
  description?: string;
  type: MetricType;
  window: EvaluationWindow;
  customWindowDays?: number;
  activeWeekdays?: IsoWeekday[];
  weight: number;
  isOptional?: boolean;
  rule: MetricRuleConfig;
  order?: number;
  active?: boolean;
}

export interface UpdateMetricInput {
  key?: string;
  title?: string;
  description?: string;
  type?: MetricType;
  window?: EvaluationWindow;
  customWindowDays?: number;
  activeWeekdays?: IsoWeekday[];
  weight?: number;
  isOptional?: boolean;
  rule?: MetricRuleConfig;
  order?: number;
  active?: boolean;
}

export interface UpsertLogInput {
  goalId: string;
  metricId: string;
  date: string; // Canonical YYYY-MM-DD
  value: MetricLogValue;
  note?: string;
}

export interface GoalTemplateMetric {
  key: string;
  title: string;
  description?: string;
  type: MetricType;
  window: EvaluationWindow;
  customWindowDays?: number;
  activeWeekdays?: IsoWeekday[];
  weight: number;
  isOptional?: boolean;
  rule: MetricRuleConfig;
}

export interface GoalTemplate {
  goal: {
    title: string;
    description?: string;
    icon: string;
    color: string;
  };
  metrics: GoalTemplateMetric[];
}

export interface GoalRepository {
  getAll(includeArchived?: boolean): Promise<Goal[]>;
  getById(id: string): Promise<Goal | undefined>;
  create(input: CreateGoalInput): Promise<Goal>;
  update(id: string, patch: UpdateGoalInput): Promise<Goal>;
  archive(id: string, archived: boolean): Promise<Goal>;
  reorder(orderedIds: string[]): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface MetricRepository {
  getByGoalId(goalId: string, includeInactive?: boolean): Promise<MetricDefinition[]>;
  getById(id: string): Promise<MetricDefinition | undefined>;
  getByKey(goalId: string, key: string): Promise<MetricDefinition | undefined>;
  create(input: CreateMetricInput): Promise<MetricDefinition>;
  update(id: string, patch: UpdateMetricInput): Promise<MetricDefinition>;
  reorder(goalId: string, orderedIds: string[]): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface LogRepository {
  getByGoalAndDate(goalId: string, date: string): Promise<DailyLogEntry[]>;
  getByGoalAndDateRange(goalId: string, startDate: string, endDate: string): Promise<DailyLogEntry[]>;
  getByMetricAndDate(metricId: string, date: string): Promise<DailyLogEntry | undefined>;
  getByMetricAndDateRange(metricId: string, startDate: string, endDate: string): Promise<DailyLogEntry[]>;
  upsert(input: UpsertLogInput): Promise<DailyLogEntry>;
  delete(id: string): Promise<void>;
  deleteByMetricAndDate(metricId: string, date: string): Promise<void>;
}

export interface TargetRepositories {
  goals: GoalRepository;
  metrics: MetricRepository;
  logs: LogRepository;
}

export interface FullBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  goals: Goal[];
  metrics: MetricDefinition[];
  logs: DailyLogEntry[];
}
