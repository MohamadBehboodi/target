import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { TargetDatabase } from '@/core/storage/db';
import { createRepositories } from '@/core/storage/repositories';
import { seedHealthyLifestyleDemoLogs } from '@/core/seeds';
import {
  buildDashboardAnalytics,
  buildMetricDrilldown,
  resolveAnalyticsRange,
} from './analyticsEngine';

describe('Dashboard & Metric Drill-Down Analytics Engine', () => {
  let testDb: TargetDatabase;

  beforeEach(async () => {
    testDb = new TargetDatabase();
    await testDb.delete();
    await testDb.open();
  });

  it('resolves Jalali current_month and previous month boundaries accurately', () => {
    // 2026-12-05 is 14 Azar 1405 -> Azar started 2026-11-22 (1 Azar)
    // Aban 1405 was 2026-10-23 (1 Aban) -> 2026-11-21 (30 Aban)
    const resolved = resolveAnalyticsRange('current_month', 'jalali', '2026-12-05');
    expect(resolved.current).toEqual({ start: '2026-11-22', end: '2026-12-05' });
    expect(resolved.previous).toEqual({ start: '2026-10-23', end: '2026-11-21' });
    expect(resolved.dayCount).toBe(14);
  });

  it('produces complete Dashboard Analytics (KPIs, Gaps, Trend, Heatmap, Radar) from 14-day demo logs', async () => {
    const repos = createRepositories(testDb);
    const refDate = '2026-12-05'; // Saturday 14 Azar 1405

    const seeded = await seedHealthyLifestyleDemoLogs({
      repos,
      referenceDate: refDate,
      days: 14,
    });
    expect(seeded.logsInserted).toBeGreaterThan(30);

    const [goals, metrics, logs] = await Promise.all([
      testDb.goals.toArray(),
      testDb.metrics.toArray(),
      testDb.logs.toArray(),
    ]);

    const bundle = buildDashboardAnalytics({
      goals,
      metrics,
      logs,
      selectedGoalId: seeded.goalId,
      preset: '7d',
      calendar: 'jalali',
      language: 'fa',
      persianDigits: false,
      todayIso: refDate,
    });

    expect(bundle.overallScore).toBeGreaterThan(0);
    expect(bundle.overallScore).toBeLessThanOrEqual(100);
    expect(bundle.previousScore).not.toBeNull();
    expect(bundle.scoreDelta).not.toBeNull();
    expect(bundle.trendSeries).toHaveLength(7);
    expect(bundle.heatmapWeeks).toHaveLength(8);
    expect(bundle.gapBarData.length).toBeGreaterThan(0);
    expect(bundle.radarData.length).toBeGreaterThan(0);

    // Sleep metric card should detect real cumulative deficit
    const sleepCard = bundle.metricCards.find((c) => c.metric.key === 'daily_sleep');
    expect(sleepCard?.result.totalDeficit).toBeLessThan(0);

    // Dinner whitelist over 30d should extract both out-of-list items
    const monthBundle = buildDashboardAnalytics({
      goals,
      metrics,
      logs,
      selectedGoalId: seeded.goalId,
      preset: '30d',
      calendar: 'jalali',
      language: 'fa',
      persianDigits: false,
      todayIso: refDate,
    });
    const dinnerCard = monthBundle.metricCards.find((c) => c.metric.key === 'weekly_dinner_plan');
    expect(dinnerCard?.result.outOfListItems?.length).toBe(2);
  });

  it('computes Metric Drill-Down series, best/worst days, and log history', async () => {
    const repos = createRepositories(testDb);
    const refDate = '2026-12-05';
    await seedHealthyLifestyleDemoLogs({ repos, referenceDate: refDate, days: 14 });

    const [metrics, logs] = await Promise.all([
      testDb.metrics.toArray(),
      testDb.logs.toArray(),
    ]);
    const sleepMetric = metrics.find((m) => m.key === 'daily_sleep');
    expect(sleepMetric).toBeDefined();
    if (!sleepMetric) return;

    const drilldown = buildMetricDrilldown({
      metric: sleepMetric,
      goalMetrics: metrics,
      goalLogs: logs,
      preset: '30d',
      calendar: 'jalali',
      language: 'fa',
      persianDigits: false,
      todayIso: refDate,
    });

    expect(drilldown.loggedDaysCount).toBe(14);
    expect(drilldown.bestDay?.numericValue).toBe(8);
    expect(drilldown.worstDay?.numericValue).toBe(6);
    expect(drilldown.historyEntries).toHaveLength(14);
    expect(drilldown.summary.totalDeficit).toBeLessThan(0);
  });
});
