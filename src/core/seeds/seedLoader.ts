import { repositories as defaultRepositories } from '@/core/storage/repositories';
import type { Goal, MetricDefinition } from '@/core/types/models';
import type { GoalTemplate, TargetRepositories } from '@/core/types/storage';
import healthyLifestyleRaw from './healthyLifestyleSeed.json';

export const healthyLifestyleTemplate = healthyLifestyleRaw as unknown as GoalTemplate;

export interface ImportTemplateResult {
  goal: Goal;
  metrics: MetricDefinition[];
  skippedExisting: boolean;
}

export function validateGoalTemplate(input: unknown): input is GoalTemplate {
  if (typeof input !== 'object' || input === null) return false;
  const candidate = input as Partial<GoalTemplate>;
  if (!candidate.goal || typeof candidate.goal.title !== 'string' || !candidate.goal.title.trim()) {
    return false;
  }
  if (!Array.isArray(candidate.metrics)) return false;
  return candidate.metrics.every(
    (m) =>
      typeof m === 'object' &&
      m !== null &&
      typeof m.key === 'string' &&
      m.key.trim().length > 0 &&
      typeof m.title === 'string' &&
      m.title.trim().length > 0 &&
      typeof m.type === 'string' &&
      typeof m.window === 'string' &&
      typeof m.weight === 'number',
  );
}

/**
 * Generic schema-driven importer for ANY GoalTemplate JSON (built-in seed or shared template).
 */
export async function importGoalTemplate(
  template: GoalTemplate,
  options?: {
    repos?: TargetRepositories;
    skipIfTitleExists?: boolean;
  },
): Promise<ImportTemplateResult> {
  if (!validateGoalTemplate(template)) {
    throw new Error('Invalid GoalTemplate JSON structure');
  }

  const repos = options?.repos ?? defaultRepositories;

  if (options?.skipIfTitleExists) {
    const existingGoals = await repos.goals.getAll(true);
    const match = existingGoals.find(
      (g) => g.title.trim() === template.goal.title.trim(),
    );
    if (match) {
      const existingMetrics = await repos.metrics.getByGoalId(match.id, true);
      return { goal: match, metrics: existingMetrics, skippedExisting: true };
    }
  }

  const goal = await repos.goals.create({
    title: template.goal.title,
    description: template.goal.description,
    icon: template.goal.icon || 'Target',
    color: template.goal.color || '#0D9488',
  });

  const createdMetrics: MetricDefinition[] = [];
  for (let i = 0; i < template.metrics.length; i += 1) {
    const m = template.metrics[i];
    if (!m) continue;
    const created = await repos.metrics.create({
      goalId: goal.id,
      key: m.key,
      title: m.title,
      description: m.description,
      type: m.type,
      window: m.window,
      customWindowDays: m.customWindowDays,
      activeWeekdays: m.activeWeekdays,
      weight: m.weight,
      isOptional: m.isOptional,
      rule: m.rule,
      order: i,
      active: true,
    });
    createdMetrics.push(created);
  }

  return { goal, metrics: createdMetrics, skippedExisting: false };
}

/**
 * Loads the built-in Healthy Lifestyle seed template (Section 7).
 */
export async function loadHealthyLifestyleSeed(
  options?: { repos?: TargetRepositories; skipIfTitleExists?: boolean },
): Promise<ImportTemplateResult> {
  return importGoalTemplate(healthyLifestyleTemplate, {
    repos: options?.repos,
    skipIfTitleExists: options?.skipIfTitleExists ?? true,
  });
}

/**
 * Exports a Goal and its MetricDefinitions as a clean shareable GoalTemplate JSON
 * (without personal logs or internal UUIDs).
 */
export async function exportGoalTemplate(
  goalId: string,
  repos: TargetRepositories = defaultRepositories,
): Promise<GoalTemplate> {
  const goal = await repos.goals.getById(goalId);
  if (!goal) {
    throw new Error(`Goal not found: ${goalId}`);
  }
  const metrics = await repos.metrics.getByGoalId(goalId, false);
  return {
    goal: {
      title: goal.title,
      description: goal.description,
      icon: goal.icon,
      color: goal.color,
    },
    metrics: metrics.map((m) => ({
      key: m.key,
      title: m.title,
      description: m.description,
      type: m.type,
      window: m.window,
      customWindowDays: m.customWindowDays,
      activeWeekdays: m.activeWeekdays,
      weight: m.weight,
      isOptional: m.isOptional,
      rule: m.rule,
    })),
  };
}
