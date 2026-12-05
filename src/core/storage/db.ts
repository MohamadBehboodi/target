import Dexie, { type Table } from 'dexie';
import type { Goal, MetricDefinition, DailyLogEntry } from '@/core/types/models';

export class TargetDatabase extends Dexie {
  goals!: Table<Goal, string>;
  metrics!: Table<MetricDefinition, string>;
  logs!: Table<DailyLogEntry, string>;

  constructor() {
    super('TargetPersonalKPIDB');
    this.version(1).stores({
      goals: 'id, archived, order, createdAt',
      metrics: 'id, goalId, [goalId+key], active, order',
      logs: 'id, goalId, metricId, date, [goalId+date], [metricId+date]',
    });
  }
}

export const db = new TargetDatabase();
