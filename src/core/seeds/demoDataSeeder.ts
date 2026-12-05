import { addDays, getIsoWeekday, getTodayIso } from '@/core/calendar';
import { repositories as defaultRepositories } from '@/core/storage/repositories';
import type { MetricLogValue } from '@/core/types/models';
import type { TargetRepositories } from '@/core/types/storage';
import { loadHealthyLifestyleSeed } from './seedLoader';

export interface DemoSeedResult {
  goalId: string;
  logsInserted: number;
  daysGenerated: number;
}

/**
 * Populates 14 days of realistic sample logs for the Healthy Lifestyle template
 * so users can immediately explore Gap Analysis, charts, heatmap, and drill-down views.
 * Purely optional — uses standard repositories and never hardcodes core logic.
 */
export async function seedHealthyLifestyleDemoLogs(
  options?: {
    repos?: TargetRepositories;
    referenceDate?: string;
    days?: number;
  },
): Promise<DemoSeedResult> {
  const repos = options?.repos ?? defaultRepositories;
  const todayIso = options?.referenceDate ?? getTodayIso();
  const days = Math.max(7, options?.days ?? 14);

  const { goal, metrics } = await loadHealthyLifestyleSeed({
    repos,
    skipIfTitleExists: true,
  });

  const metricByKey = new Map(metrics.map((m) => [m.key, m]));
  let logsInserted = 0;

  const sleepPattern = [7.5, 6.5, 7.0, 8.0, 6.0, 7.5, 7.5, 6.5, 8.0, 7.0, 6.5, 7.5, 8.0, 7.0];
  const dinnerAllowed = [
    'عدسی',
    'پنیر و گردو (یا با خیار و گوجه)',
    'فیله مرغ (با برنج یا نان کم)',
    'کتلت یا کوکو سیب‌زمینی',
    'تخم‌مرغ آب‌پز',
    'سیب‌زمینی یا تخم‌مرغ آب‌پز',
  ];

  const upsertIfPresent = async (key: string, date: string, value: MetricLogValue, note?: string) => {
    const metric = metricByKey.get(key);
    if (!metric) return;
    await repos.logs.upsert({
      goalId: goal.id,
      metricId: metric.id,
      date,
      value,
      note,
    });
    logsInserted += 1;
  };

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = addDays(todayIso, -offset);
    const idx = days - 1 - offset;
    const weekday = getIsoWeekday(date);

    // 1. Daily sleep (some days under 7.5h to produce realistic sleep deficit)
    const sleepHours = sleepPattern[idx % sleepPattern.length] ?? 7.5;
    await upsertIfPresent(
      'daily_sleep',
      date,
      sleepHours,
      sleepHours < 7 ? 'دیر خوابیدن' : undefined,
    );

    // 2. Daily workout composite checklist (occasional missed cooldown or rest day)
    if (idx % 6 === 3) {
      await upsertIfPresent('daily_workout', date, { completedIds: ['warmup', 'main_set'] });
    } else if (idx % 5 === 2) {
      await upsertIfPresent('daily_workout', date, { completedIds: ['main_set'] });
    } else if (idx % 7 === 0) {
      await upsertIfPresent('daily_workout', date, { completedIds: [] }, 'روز استراحت');
    } else {
      await upsertIfPresent('daily_workout', date, {
        completedIds: ['warmup', 'main_set', 'cooldown'],
      });
    }

    // 3. Eating out monthly quota (log 2 entries across recent days, 1 of them fast food)
    if (offset === 9) {
      await upsertIfPresent(
        'eating_out_monthly',
        date,
        { total: 1, subCounts: { fast_food: 1 } },
        'پیتزا با دوستان',
      );
    } else if (offset === 3) {
      await upsertIfPresent(
        'eating_out_monthly',
        date,
        { total: 1, subCounts: { fast_food: 0 } },
        'رستوران سنتی',
      );
    }

    // 4. Dinner whitelist (2 out-of-list entries so Gap Panel shows exact dishes & dates)
    if (offset === 9) {
      await upsertIfPresent('weekly_dinner_plan', date, {
        selected: [],
        customOutOfList: ['پیتزا پپرونی'],
      });
    } else if (offset === 4) {
      await upsertIfPresent('weekly_dinner_plan', date, {
        selected: [],
        customOutOfList: ['برگر ذغالی بیرون'],
      });
    } else {
      const meal = dinnerAllowed[idx % dinnerAllowed.length] ?? 'عدسی';
      await upsertIfPresent('weekly_dinner_plan', date, {
        selected: [meal],
        customOutOfList: [],
      });
    }

    // 5. Optional healthy fatigue relief on select days
    if (idx % 3 === 0) {
      await upsertIfPresent('fatigue_relief', date, {
        selected: ['قهوه بدون قند'],
        customOutOfList: [],
      });
    }

    // 6. Optional weekly walk on Fridays
    if (weekday === 5) {
      await upsertIfPresent('weekly_walk', date, true, 'پیاده‌روی ۴۵ دقیقه‌ای');
    }

    // 7. Thursday lunch (only on Thursdays!)
    if (weekday === 4) {
      await upsertIfPresent('thursday_lunch', date, {
        selected: ['چلو جوجه کبابی'],
        customOutOfList: [],
      });
    }

    // 8. Friday lunch (only on Fridays!)
    if (weekday === 5) {
      await upsertIfPresent('friday_lunch', date, {
        selected: [offset < 7 ? 'همبرگر خانگی' : 'چلوگوشت'],
        customOutOfList: [],
      });
    }
  }

  return {
    goalId: goal.id,
    logsInserted,
    daysGenerated: days,
  };
}
