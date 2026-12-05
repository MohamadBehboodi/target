import { describe, expect, it } from 'vitest';
import { evaluateGoal, evaluateMetric } from './evaluator';
import type { DailyLogEntry, MetricDefinition } from '@/core/types/models';

const baseOpts = {
  referenceDate: '2026-12-05', // Saturday 14 Azar 1405
  calendar: 'jalali' as const,
  language: 'fa' as const,
  persianDigits: false,
};

function makeMetric(partial: Partial<MetricDefinition> & Pick<MetricDefinition, 'id' | 'key' | 'title' | 'type'>): MetricDefinition {
  return {
    goalId: 'g-health',
    window: 'daily',
    weight: 1,
    rule: {},
    order: 0,
    active: true,
    createdAt: '2026-11-01T00:00:00Z',
    ...partial,
  };
}

function makeLog(metricId: string, date: string, value: DailyLogEntry['value']): DailyLogEntry {
  return {
    id: `log-${metricId}-${date}`,
    goalId: 'g-health',
    metricId,
    date,
    value,
    loggedAt: `${date}T21:00:00Z`,
  };
}

describe('Evaluation Engine — all 8 metric types', () => {
  it('1. numeric_min: computes daily and multi-day cumulative sleep deficit', () => {
    const sleepMetric = makeMetric({
      id: 'm-sleep',
      key: 'daily_sleep',
      title: 'حداقل خواب روزانه',
      type: 'numeric_min',
      window: 'daily',
      weight: 3,
      rule: { minValue: 7.5, unit: 'ساعت', step: 0.5 },
    });

    // Single day: 6.5h vs 7.5h -> -1.0h deficit, 86.67% (warning)
    const singleDay = evaluateMetric(sleepMetric, [makeLog('m-sleep', '2026-12-05', 6.5)], baseOpts);
    expect(singleDay.achievementPercent).toBeCloseTo(86.67, 1);
    expect(singleDay.gapValue).toBe(-1);
    expect(singleDay.status).toBe('warning');

    // Multi-day range (4 days): 6.5 (-1), 6.0 (-1.5), 8.0 (0), 6.5 (-1) -> total deficit = -3.5h
    const multiLogs = [
      makeLog('m-sleep', '2026-12-05', 6.5),
      makeLog('m-sleep', '2026-12-06', 6.0),
      makeLog('m-sleep', '2026-12-07', 8.0),
      makeLog('m-sleep', '2026-12-08', 6.5),
    ];
    const multiDay = evaluateMetric(sleepMetric, multiLogs, {
      ...baseOpts,
      referenceDate: '2026-12-08',
      windowOverride: { start: '2026-12-05', end: '2026-12-08' },
    });
    expect(multiDay.totalDeficit).toBe(-3.5);
    expect(multiDay.gapValue).toBe(-3.5);
    expect(multiDay.gapLabel).toContain('3.5');
    expect(multiDay.status).toBe('warning');
  });

  it('2. numeric_max: tracks monthly eating-out quota AND fast-food sub-limit breach', () => {
    const eatingOutMetric = makeMetric({
      id: 'm-eat-out',
      key: 'eating_out_monthly',
      title: 'غذای بیرون در ماه',
      type: 'numeric_max',
      window: 'monthly',
      weight: 2,
      rule: {
        maxValue: 2,
        unit: 'بار',
        subLimits: [{ id: 'fast_food', label: 'فست‌فود', maxAllowed: 1 }],
      },
    });

    // 1 of 2 used (0 fast food) -> green, 1 remaining
    const oneUsed = evaluateMetric(
      eatingOutMetric,
      [makeLog('m-eat-out', '2026-11-25', { total: 1, subCounts: { fast_food: 0 } })],
      baseOpts,
    );
    expect(oneUsed.status).toBe('achieved');
    expect(oneUsed.achievementPercent).toBe(100);
    expect(oneUsed.gapValue).toBe(1);
    expect(oneUsed.subLimitStatuses?.[0]?.exceeded).toBe(false);

    // 2 of 2 used, BOTH fast food -> total within cap, BUT fast_food sub-limit exceeded (2 > 1) -> missed!
    const subLimitBreach = evaluateMetric(
      eatingOutMetric,
      [
        makeLog('m-eat-out', '2026-11-25', { total: 1, subCounts: { fast_food: 1 } }),
        makeLog('m-eat-out', '2026-12-02', { total: 1, subCounts: { fast_food: 1 } }),
      ],
      baseOpts,
    );
    expect(subLimitBreach.status).toBe('missed');
    expect(subLimitBreach.achievementPercent).toBeLessThan(100);
    expect(subLimitBreach.subLimitStatuses?.[0]).toMatchObject({
      id: 'fast_food',
      used: 2,
      max: 1,
      exceeded: true,
    });

    // 3 of 2 used -> over main cap -> 50%, gapValue = -1, missed
    const overCap = evaluateMetric(
      eatingOutMetric,
      [
        makeLog('m-eat-out', '2026-11-25', 1),
        makeLog('m-eat-out', '2026-12-01', 1),
        makeLog('m-eat-out', '2026-12-04', 1),
      ],
      baseOpts,
    );
    expect(overCap.status).toBe('missed');
    expect(overCap.achievementPercent).toBe(50);
    expect(overCap.gapValue).toBe(-1);
  });

  it('3. numeric_range: scores inside range, warning (<=10% deviation), and missed (>10%)', () => {
    const calorieMetric = makeMetric({
      id: 'm-cal',
      key: 'daily_calories',
      title: 'کالری روزانه',
      type: 'numeric_range',
      rule: { minValue: 1800, maxValue: 2200, unit: 'کیلوکالری' },
    });

    expect(evaluateMetric(calorieMetric, [makeLog('m-cal', '2026-12-05', 2000)], baseOpts).status).toBe('achieved');

    const slightOver = evaluateMetric(calorieMetric, [makeLog('m-cal', '2026-12-05', 2350)], baseOpts);
    expect(slightOver.status).toBe('warning'); // 150 / 2200 = 6.8% <= 10%
    expect(slightOver.gapValue).toBe(150);

    const farUnder = evaluateMetric(calorieMetric, [makeLog('m-cal', '2026-12-05', 1500)], baseOpts);
    expect(farUnder.status).toBe('missed'); // 300 / 1800 = 16.7% > 10%
    expect(farUnder.gapValue).toBe(-300);
  });

  it('4. whitelist: extracts out-of-list dinner items with exact dates and calculates compliance', () => {
    const dinnerMetric = makeMetric({
      id: 'm-dinner',
      key: 'weekly_dinner_plan',
      title: 'انطباق شام با برنامه سالم',
      type: 'whitelist',
      window: 'daily',
      weight: 2,
      rule: {
        items: ['عدسی', 'پنیر و گردو', 'فیله مرغ'],
        allowCustomEntry: true,
      },
    });

    // Single day with out-of-list item -> 0% missed
    const badDay = evaluateMetric(
      dinnerMetric,
      [makeLog('m-dinner', '2026-12-05', { selected: [], customOutOfList: ['پیتزا پپرونی'] })],
      baseOpts,
    );
    expect(badDay.achievementPercent).toBe(0);
    expect(badDay.status).toBe('missed');
    expect(badDay.outOfListItems).toEqual([{ date: '2026-12-05', item: 'پیتزا پپرونی' }]);

    // Multi-day (10 days: 9 allowed, 1 out-of-list = 10% violation -> warning!)
    const tenDayLogs: DailyLogEntry[] = [
      makeLog('m-dinner', '2026-12-01', { selected: ['عدسی'], customOutOfList: [] }),
      makeLog('m-dinner', '2026-12-02', { selected: ['فیله مرغ'], customOutOfList: [] }),
      makeLog('m-dinner', '2026-12-03', { selected: ['پنیر و گردو'], customOutOfList: [] }),
      makeLog('m-dinner', '2026-12-04', { selected: [], customOutOfList: ['برگر بیرون'] }),
      makeLog('m-dinner', '2026-12-05', { selected: ['عدسی'], customOutOfList: [] }),
      makeLog('m-dinner', '2026-12-06', { selected: ['فیله مرغ'], customOutOfList: [] }),
      makeLog('m-dinner', '2026-12-07', { selected: ['عدسی'], customOutOfList: [] }),
      makeLog('m-dinner', '2026-12-08', { selected: ['پنیر و گردو'], customOutOfList: [] }),
      makeLog('m-dinner', '2026-12-09', { selected: ['فیله مرغ'], customOutOfList: [] }),
      makeLog('m-dinner', '2026-12-10', { selected: ['عدسی'], customOutOfList: [] }),
    ];

    const multi = evaluateMetric(dinnerMetric, tenDayLogs, {
      ...baseOpts,
      referenceDate: '2026-12-10',
      windowOverride: { start: '2026-12-01', end: '2026-12-10' },
    });
    expect(multi.achievementPercent).toBe(90);
    expect(multi.status).toBe('warning');
    expect(multi.outOfListItems).toEqual([{ date: '2026-12-04', item: 'برگر بیرون' }]);
  });

  it('5. blacklist: tracks clean day streak and violation frequency', () => {
    const sugarMetric = makeMetric({
      id: 'm-sugar',
      key: 'no_soda',
      title: 'مواد غذایی ممنوعه',
      type: 'blacklist',
      rule: { items: ['نوشابه', 'شیرینی صنعتی'] },
    });

    const logs = [
      makeLog('m-sugar', '2026-12-01', { selected: ['نوشابه'], customOutOfList: [] }),
      makeLog('m-sugar', '2026-12-02', { selected: [], customOutOfList: [] }),
      makeLog('m-sugar', '2026-12-03', { selected: [], customOutOfList: [] }),
      makeLog('m-sugar', '2026-12-04', { selected: [], customOutOfList: [] }),
    ];

    const res = evaluateMetric(sugarMetric, logs, {
      ...baseOpts,
      referenceDate: '2026-12-04',
      windowOverride: { start: '2026-12-01', end: '2026-12-04' },
    });
    expect(res.achievementPercent).toBe(75);
    expect(res.cleanStreakDays).toBe(3);
    expect(res.violationCounts).toEqual({ نوشابه: 1 });
    expect(res.status).toBe('missed');
  });

  it('6. composite_checklist: computes weighted completion and identifies most skipped sub-item', () => {
    const workoutMetric = makeMetric({
      id: 'm-workout',
      key: 'daily_workout',
      title: 'ورزش روزانه',
      type: 'composite_checklist',
      weight: 3,
      rule: {
        subItems: [
          { id: 'warmup', label: 'گرم کردن (۵ دقیقه)', weight: 1 },
          { id: 'main_set', label: 'تمرین اصلی (۲۰ دقیقه)', weight: 4 },
          { id: 'cooldown', label: 'سرد کردن (۵ دقیقه)', weight: 1 },
        ],
      },
    });

    // Warmup (1) + Main set (4) completed, Cooldown (1) skipped -> 5/6 = 83.33% (warning)
    const single = evaluateMetric(
      workoutMetric,
      [makeLog('m-workout', '2026-12-05', { completedIds: ['warmup', 'main_set'] })],
      baseOpts,
    );
    expect(single.achievementPercent).toBeCloseTo(83.33, 1);
    expect(single.status).toBe('warning');
    expect(single.compositeMisses?.[0]?.id).toBe('cooldown');

    // Multi-day: cooldown skipped 3 times, warmup skipped 1 time
    const multi = evaluateMetric(
      workoutMetric,
      [
        makeLog('m-workout', '2026-12-05', { completedIds: ['warmup', 'main_set'] }),
        makeLog('m-workout', '2026-12-06', { completedIds: ['main_set'] }),
        makeLog('m-workout', '2026-12-07', { completedIds: ['warmup', 'main_set'] }),
      ],
      {
        ...baseOpts,
        referenceDate: '2026-12-07',
        windowOverride: { start: '2026-12-05', end: '2026-12-07' },
      },
    );
    expect(multi.compositeMisses?.[0]).toMatchObject({ id: 'cooldown', missedCount: 3 });
    expect(multi.compositeMisses?.[1]).toMatchObject({ id: 'warmup', missedCount: 1 });
  });

  it('7. boolean: handles weekly target count in-progress vs ended', () => {
    const walkMetric = makeMetric({
      id: 'm-walk',
      key: 'weekly_walk',
      title: 'پیاده‌روی هفتگی',
      type: 'boolean',
      window: 'weekly',
      isOptional: true,
      rule: { targetCountPerWindow: 2 },
    });

    // 1 of 2 done mid-week (window not ended) -> 50% warning
    const inProgress = evaluateMetric(
      walkMetric,
      [makeLog('m-walk', '2026-12-05', true)],
      { ...baseOpts, referenceDate: '2026-12-07' }, // Monday inside Sat..Fri Jalali week
    );
    expect(inProgress.achievementPercent).toBe(50);
    expect(inProgress.status).toBe('warning');
    expect(inProgress.gapValue).toBe(-1);

    // Same 1 of 2 after window ended -> missed
    const ended = evaluateMetric(
      walkMetric,
      [makeLog('m-walk', '2026-12-05', true)],
      { ...baseOpts, referenceDate: '2026-12-07', isWindowEnded: true },
    );
    expect(ended.status).toBe('missed');
  });

  it('8. formula & evaluateGoal: evaluates safe formula + weighted score excluding optional/inactive weekdays', () => {
    const sleepMetric = makeMetric({
      id: 'm-sleep',
      key: 'daily_sleep',
      title: 'خواب',
      type: 'numeric_min',
      weight: 3,
      rule: { minValue: 8, unit: 'ساعت' },
    });
    const workoutMetric = makeMetric({
      id: 'm-workout',
      key: 'daily_workout',
      title: 'ورزش',
      type: 'composite_checklist',
      weight: 3,
      rule: {
        subItems: [
          { id: 'a', label: 'A', weight: 1 },
          { id: 'b', label: 'B', weight: 1 },
        ],
      },
    });
    const combinedFormula = makeMetric({
      id: 'm-formula',
      key: 'wellness_index',
      title: 'شاخص ترکیبی سلامت',
      type: 'formula',
      weight: 2,
      rule: {
        expression: '(daily_sleep / 8) * 50 + (daily_workout_pct * 0.5)',
        targetThreshold: 80,
        formulaOperator: '>=',
      },
    });
    const optionalWalk = makeMetric({
      id: 'm-walk',
      key: 'weekly_walk',
      title: 'پیاده‌روی اختیاری',
      type: 'boolean',
      window: 'weekly',
      weight: 1,
      isOptional: true,
      rule: { targetCountPerWindow: 1 },
    });
    const thursdayLunch = makeMetric({
      id: 'm-thu',
      key: 'thursday_lunch',
      title: 'ناهار پنج‌شنبه',
      type: 'whitelist',
      window: 'weekly',
      activeWeekdays: [4],
      weight: 2,
      rule: { items: ['چلو جوجه کبابی'] },
    });

    // Saturday 2026-12-05:
    // - daily_sleep = 6 / 8 -> 75% (weight 3)
    // - daily_workout = 2/2 -> 100% (weight 3)
    // - formula = (6/8)*50 + 100*0.5 = 37.5 + 50 = 87.5 >= 80 -> 100% (weight 2)
    // - optionalWalk = not done -> excluded from denominator!
    // - thursdayLunch = inactive on Saturday -> excluded from denominator!
    // Expected weighted score = (75*3 + 100*3 + 100*2) / (3+3+2) = 725 / 8 = 90.625 -> 90.63
    const summary = evaluateGoal(
      'g-health',
      [sleepMetric, workoutMetric, combinedFormula, optionalWalk, thursdayLunch],
      [
        makeLog('m-sleep', '2026-12-05', 6),
        makeLog('m-workout', '2026-12-05', { completedIds: ['a', 'b'] }),
      ],
      baseOpts,
    );

    const formulaRes = summary.metricResults.find((r) => r.metricId === 'm-formula');
    expect(formulaRes?.numericValue).toBeCloseTo(87.5, 2);
    expect(formulaRes?.status).toBe('achieved');

    expect(summary.totalWeight).toBe(8);
    expect(summary.overallScore).toBeCloseTo(90.63, 1);
    expect(summary.topGap?.metricId).toBe('m-sleep');
  });
});
