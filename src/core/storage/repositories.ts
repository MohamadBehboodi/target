import type { DailyLogEntry, Goal, MetricDefinition } from '@/core/types/models';
import type {
  CreateGoalInput,
  CreateMetricInput,
  GoalRepository,
  LogRepository,
  MetricRepository,
  TargetRepositories,
  UpdateGoalInput,
  UpdateMetricInput,
  UpsertLogInput,
} from '@/core/types/storage';
import { db, type TargetDatabase } from './db';

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback RFC4122-like UUID for older environments
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createRepositories(database: TargetDatabase = db): TargetRepositories {
  const goals: GoalRepository = {
    async getAll(includeArchived = false): Promise<Goal[]> {
      const all = await database.goals.orderBy('order').toArray();
      return includeArchived ? all : all.filter((g) => !g.archived);
    },

    async getById(id: string): Promise<Goal | undefined> {
      return database.goals.get(id);
    },

    async create(input: CreateGoalInput): Promise<Goal> {
      const now = new Date().toISOString();
      const existingCount = await database.goals.count();
      const goal: Goal = {
        id: generateId(),
        title: input.title.trim(),
        description: input.description?.trim(),
        icon: input.icon,
        color: input.color,
        archived: input.archived ?? false,
        order: input.order ?? existingCount,
        createdAt: now,
        updatedAt: now,
      };
      await database.goals.add(goal);
      return goal;
    },

    async update(id: string, patch: UpdateGoalInput): Promise<Goal> {
      const existing = await database.goals.get(id);
      if (!existing) {
        throw new Error(`Goal not found: ${id}`);
      }
      const updated: Goal = {
        ...existing,
        ...patch,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
        description:
          patch.description !== undefined ? patch.description.trim() : existing.description,
        updatedAt: new Date().toISOString(),
      };
      await database.goals.put(updated);
      return updated;
    },

    async archive(id: string, archived: boolean): Promise<Goal> {
      return goals.update(id, { archived });
    },

    async reorder(orderedIds: string[]): Promise<void> {
      const now = new Date().toISOString();
      await database.transaction('rw', database.goals, async () => {
        for (let i = 0; i < orderedIds.length; i += 1) {
          const id = orderedIds[i];
          if (!id) continue;
          await database.goals.update(id, { order: i, updatedAt: now });
        }
      });
    },

    async delete(id: string): Promise<void> {
      await database.transaction('rw', [database.goals, database.metrics, database.logs], async () => {
        await database.logs.where('goalId').equals(id).delete();
        await database.metrics.where('goalId').equals(id).delete();
        await database.goals.delete(id);
      });
    },
  };

  const metrics: MetricRepository = {
    async getByGoalId(goalId: string, includeInactive = false): Promise<MetricDefinition[]> {
      const list = await database.metrics.where('goalId').equals(goalId).sortBy('order');
      return includeInactive ? list : list.filter((m) => m.active);
    },

    async getById(id: string): Promise<MetricDefinition | undefined> {
      return database.metrics.get(id);
    },

    async getByKey(goalId: string, key: string): Promise<MetricDefinition | undefined> {
      return database.metrics.where('[goalId+key]').equals([goalId, key]).first();
    },

    async create(input: CreateMetricInput): Promise<MetricDefinition> {
      const normalizedKey = input.key.trim();
      const duplicate = await metrics.getByKey(input.goalId, normalizedKey);
      if (duplicate) {
        throw new Error(`Metric key "${normalizedKey}" already exists in this goal`);
      }

      const existingCount = await database.metrics.where('goalId').equals(input.goalId).count();
      const metric: MetricDefinition = {
        id: generateId(),
        goalId: input.goalId,
        key: normalizedKey,
        title: input.title.trim(),
        description: input.description?.trim(),
        type: input.type,
        window: input.window,
        customWindowDays: input.customWindowDays,
        activeWeekdays: input.activeWeekdays,
        weight: input.weight,
        isOptional: input.isOptional,
        rule: input.rule,
        order: input.order ?? existingCount,
        active: input.active ?? true,
        createdAt: new Date().toISOString(),
      };
      await database.metrics.add(metric);
      return metric;
    },

    async update(id: string, patch: UpdateMetricInput): Promise<MetricDefinition> {
      const existing = await database.metrics.get(id);
      if (!existing) {
        throw new Error(`Metric not found: ${id}`);
      }
      if (patch.key !== undefined && patch.key.trim() !== existing.key) {
        const duplicate = await metrics.getByKey(existing.goalId, patch.key.trim());
        if (duplicate && duplicate.id !== id) {
          throw new Error(`Metric key "${patch.key.trim()}" already exists in this goal`);
        }
      }
      const updated: MetricDefinition = {
        ...existing,
        ...patch,
        key: patch.key !== undefined ? patch.key.trim() : existing.key,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
        description:
          patch.description !== undefined ? patch.description.trim() : existing.description,
      };
      await database.metrics.put(updated);
      return updated;
    },

    async reorder(goalId: string, orderedIds: string[]): Promise<void> {
      await database.transaction('rw', database.metrics, async () => {
        for (let i = 0; i < orderedIds.length; i += 1) {
          const id = orderedIds[i];
          if (!id) continue;
          const existing = await database.metrics.get(id);
          if (existing && existing.goalId === goalId) {
            await database.metrics.update(id, { order: i });
          }
        }
      });
    },

    async delete(id: string): Promise<void> {
      await database.transaction('rw', [database.metrics, database.logs], async () => {
        await database.logs.where('metricId').equals(id).delete();
        await database.metrics.delete(id);
      });
    },
  };

  const logs: LogRepository = {
    async getByGoalAndDate(goalId: string, date: string): Promise<DailyLogEntry[]> {
      return database.logs.where('[goalId+date]').equals([goalId, date]).toArray();
    },

    async getByGoalAndDateRange(
      goalId: string,
      startDate: string,
      endDate: string,
    ): Promise<DailyLogEntry[]> {
      return database.logs
        .where('[goalId+date]')
        .between([goalId, startDate], [goalId, endDate], true, true)
        .toArray();
    },

    async getByMetricAndDate(metricId: string, date: string): Promise<DailyLogEntry | undefined> {
      return database.logs.where('[metricId+date]').equals([metricId, date]).first();
    },

    async getByMetricAndDateRange(
      metricId: string,
      startDate: string,
      endDate: string,
    ): Promise<DailyLogEntry[]> {
      return database.logs
        .where('[metricId+date]')
        .between([metricId, startDate], [metricId, endDate], true, true)
        .toArray();
    },

    async upsert(input: UpsertLogInput): Promise<DailyLogEntry> {
      const now = new Date().toISOString();
      return database.transaction('rw', database.logs, async () => {
        const existing = await database.logs
          .where('[metricId+date]')
          .equals([input.metricId, input.date])
          .first();

        if (existing) {
          const updated: DailyLogEntry = {
            ...existing,
            value: input.value,
            note: input.note,
            loggedAt: now,
          };
          await database.logs.put(updated);
          return updated;
        }

        const created: DailyLogEntry = {
          id: generateId(),
          goalId: input.goalId,
          metricId: input.metricId,
          date: input.date,
          value: input.value,
          note: input.note,
          loggedAt: now,
        };
        await database.logs.add(created);
        return created;
      });
    },

    async delete(id: string): Promise<void> {
      await database.logs.delete(id);
    },

    async deleteByMetricAndDate(metricId: string, date: string): Promise<void> {
      await database.logs.where('[metricId+date]').equals([metricId, date]).delete();
    },
  };

  return { goals, metrics, logs };
}

export const repositories = createRepositories(db);
export const goalRepository = repositories.goals;
export const metricRepository = repositories.metrics;
export const logRepository = repositories.logs;
