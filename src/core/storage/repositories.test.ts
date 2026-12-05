import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { TargetDatabase } from './db';
import { createRepositories } from './repositories';
import { exportGoalTemplate, loadHealthyLifestyleSeed } from '@/core/seeds/seedLoader';

describe('Dexie Repositories & Healthy Lifestyle Seed Loader', () => {
  let testDb: TargetDatabase;

  beforeEach(async () => {
    testDb = new TargetDatabase();
    await testDb.delete();
    await testDb.open();
  });

  it('performs Goal & Metric CRUD, atomic log upsert, and cascade delete', async () => {
    const repos = createRepositories(testDb);

    const goal = await repos.goals.create({
      title: 'مدیریت مالی',
      description: 'پس‌انداز ماهانه',
      icon: 'Wallet',
      color: '#2563EB',
    });

    const metric = await repos.metrics.create({
      goalId: goal.id,
      key: 'monthly_savings',
      title: 'پس‌انداز ماهانه',
      type: 'numeric_min',
      window: 'monthly',
      weight: 3,
      rule: { minValue: 10000000, unit: 'تومان' },
    });

    // Upsert twice on same [metricId+date] updates existing row instead of duplicating
    const firstLog = await repos.logs.upsert({
      goalId: goal.id,
      metricId: metric.id,
      date: '2026-12-05',
      value: 5000000,
    });
    const updatedLog = await repos.logs.upsert({
      goalId: goal.id,
      metricId: metric.id,
      date: '2026-12-05',
      value: 8000000,
      note: 'افزایش پس‌انداز',
    });

    expect(updatedLog.id).toBe(firstLog.id);
    expect(updatedLog.value).toBe(8000000);
    expect(await testDb.logs.count()).toBe(1);

    // Cascade delete goal cleans up metrics and logs
    await repos.goals.delete(goal.id);
    expect(await testDb.goals.count()).toBe(0);
    expect(await testDb.metrics.count()).toBe(0);
    expect(await testDb.logs.count()).toBe(0);
  });

  it('loads Healthy Lifestyle seed template cleanly and round-trips via exportGoalTemplate', async () => {
    const repos = createRepositories(testDb);

    const imported = await loadHealthyLifestyleSeed({ repos });
    expect(imported.skippedExisting).toBe(false);
    expect(imported.goal.title).toBe('سبک زندگی سالم');
    expect(imported.metrics).toHaveLength(8);

    // Calling again with skipIfTitleExists=true does not duplicate
    const secondAttempt = await loadHealthyLifestyleSeed({ repos, skipIfTitleExists: true });
    expect(secondAttempt.skippedExisting).toBe(true);
    expect(await testDb.goals.count()).toBe(1);

    // Export template back without internal IDs
    const exported = await exportGoalTemplate(imported.goal.id, repos);
    expect(exported.goal.title).toBe('سبک زندگی سالم');
    expect(exported.metrics.map((m) => m.key)).toEqual([
      'daily_sleep',
      'daily_workout',
      'eating_out_monthly',
      'weekly_dinner_plan',
      'fatigue_relief',
      'weekly_walk',
      'thursday_lunch',
      'friday_lunch',
    ]);
  });
});
