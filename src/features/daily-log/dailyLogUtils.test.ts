import { describe, expect, it } from 'vitest';
import { evaluateGoal } from '@/core/engine';
import { healthyLifestyleTemplate } from '@/core/seeds';
import type { DailyLogEntry, MetricDefinition } from '@/core/types/models';
import {
  applySubLimitDelta,
  buildWeekDateStrip,
  getRequiredLogFetchRange,
  partitionMetricsForDate,
  resolveValidDateOrToday,
} from './dailyLogUtils';

const seedMetrics: MetricDefinition[] = healthyLifestyleTemplate.metrics.map((m, idx) => ({
  id: `m-${m.key}`,
  goalId: 'g-health',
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
  order: idx,
  active: true,
  createdAt: '2026-11-01T00:00:00Z',
}));

describe('dailyLogUtils — Schema-Driven Daily Form & Date Strip', () => {
  it('shows Thursday lunch ONLY on Thursday and Friday lunch ONLY on Friday', () => {
    // Saturday 2026-12-05 -> neither Thursday nor Friday lunch should appear
    const saturday = partitionMetricsForDate(seedMetrics, '2026-12-05');
    const satCoreKeys = saturday.coreInputMetrics.map((m) => m.key);
    expect(satCoreKeys).not.toContain('thursday_lunch');
    expect(satCoreKeys).not.toContain('friday_lunch');
    expect(saturday.scheduledOtherDaysMetrics.map((m) => m.key)).toEqual([
      'thursday_lunch',
      'friday_lunch',
    ]);
    expect(saturday.optionalInputMetrics.map((m) => m.key)).toEqual([
      'fatigue_relief',
      'weekly_walk',
    ]);

    // Thursday 2026-12-10 -> thursday_lunch appears, friday_lunch does NOT
    const thursday = partitionMetricsForDate(seedMetrics, '2026-12-10');
    expect(thursday.coreInputMetrics.map((m) => m.key)).toContain('thursday_lunch');
    expect(thursday.coreInputMetrics.map((m) => m.key)).not.toContain('friday_lunch');
    expect(thursday.scheduledOtherDaysMetrics.map((m) => m.key)).toEqual(['friday_lunch']);

    // Friday 2026-12-11 -> friday_lunch appears, thursday_lunch does NOT
    const friday = partitionMetricsForDate(seedMetrics, '2026-12-11');
    expect(friday.coreInputMetrics.map((m) => m.key)).toContain('friday_lunch');
    expect(friday.coreInputMetrics.map((m) => m.key)).not.toContain('thursday_lunch');
    expect(friday.scheduledOtherDaysMetrics.map((m) => m.key)).toEqual(['thursday_lunch']);
  });

  it('builds Saturday-to-Friday Jalali date strip and Monday-to-Sunday Gregorian strip', () => {
    // 2026-12-09 is Wednesday (18 Azar 1405)
    const jalaliStrip = buildWeekDateStrip('2026-12-09', 'jalali', 'fa', '2026-12-09');
    expect(jalaliStrip).toHaveLength(7);
    expect(jalaliStrip[0]?.isoDate).toBe('2026-12-05'); // Saturday 14 Azar
    expect(jalaliStrip[0]?.dayNumber).toBe(14);
    expect(jalaliStrip[6]?.isoDate).toBe('2026-12-11'); // Friday 20 Azar
    expect(jalaliStrip[4]?.isSelected).toBe(true);
    expect(jalaliStrip[4]?.isToday).toBe(true);

    const gregStrip = buildWeekDateStrip('2026-12-09', 'gregorian', 'en', '2026-12-09');
    expect(gregStrip).toHaveLength(7);
    expect(gregStrip[0]?.isoDate).toBe('2026-12-07'); // Monday
    expect(gregStrip[6]?.isoDate).toBe('2026-12-13'); // Sunday
  });

  it('computes full required fetch window spanning monthly Jalali bounds', () => {
    // 2026-12-05 is 14 Azar 1405 -> Azar spans 2026-11-22 to 2026-12-21
    const range = getRequiredLogFetchRange(seedMetrics, '2026-12-05', 'jalali');
    expect(range).toEqual({ start: '2026-11-22', end: '2026-12-21' });
  });

  it('updates sub-limit counts while keeping total >= sum(subCounts)', () => {
    const step1 = applySubLimitDelta({ total: 0, subCounts: {} }, 'fast_food', 1);
    expect(step1).toEqual({ total: 1, subCounts: { fast_food: 1 } });

    const step2 = applySubLimitDelta(step1, 'fast_food', 1);
    expect(step2).toEqual({ total: 2, subCounts: { fast_food: 2 } });

    const step3 = applySubLimitDelta(step2, 'fast_food', -1);
    expect(step3).toEqual({ total: 1, subCounts: { fast_food: 1 } });
  });

  it('validates route date params safely and recalculates live goal score', () => {
    expect(resolveValidDateOrToday('2026-12-05', '2026-12-09')).toBe('2026-12-05');
    expect(resolveValidDateOrToday('invalid-date', '2026-12-09')).toBe('2026-12-09');

    const logs: DailyLogEntry[] = [
      {
        id: '1',
        goalId: 'g-health',
        metricId: 'm-daily_sleep',
        date: '2026-12-05',
        value: 7.5,
        loggedAt: '2026-12-05T21:00:00Z',
      },
      {
        id: '2',
        goalId: 'g-health',
        metricId: 'm-daily_workout',
        date: '2026-12-05',
        value: { completedIds: ['warmup', 'main_set', 'cooldown'] },
        loggedAt: '2026-12-05T21:00:00Z',
      },
      {
        id: '3',
        goalId: 'g-health',
        metricId: 'm-weekly_dinner_plan',
        date: '2026-12-05',
        value: { selected: ['عدسی'], customOutOfList: [] },
        loggedAt: '2026-12-05T21:00:00Z',
      },
    ];

    const summary = evaluateGoal('g-health', seedMetrics, logs, {
      referenceDate: '2026-12-05',
      calendar: 'jalali',
      language: 'fa',
    });
    // All 4 core Saturday metrics (sleep 100%, workout 100%, eating_out 0/2 = 100%, dinner 100%) -> 100%
    expect(summary.overallScore).toBe(100);
    expect(summary.missedCount).toBe(0);
  });
});
