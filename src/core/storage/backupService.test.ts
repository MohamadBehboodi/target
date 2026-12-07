import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { TargetDatabase } from './db';
import { createRepositories } from './repositories';
import { seedHealthyLifestyleDemoLogs } from '@/core/seeds';
import {
  UTF8_BOM,
  escapeCsvCell,
  exportFullBackup,
  exportLogsToCsv,
  importFullBackup,
  validateFullBackup,
} from './backupService';

describe('Full JSON Backup/Restore & Excel UTF-8 BOM CSV Export', () => {
  let dbA: TargetDatabase;

  beforeEach(async () => {
    dbA = new TargetDatabase();
    await dbA.delete();
    await dbA.open();
  });

  it('exports and restores full database cleanly in both replace and merge modes', async () => {
    const reposA = createRepositories(dbA);
    await seedHealthyLifestyleDemoLogs({ repos: reposA, referenceDate: '2026-12-05', days: 7 });

    const backup = await exportFullBackup(dbA);
    expect(validateFullBackup(backup)).toBe(true);
    expect(backup.goals).toHaveLength(1);
    expect(backup.metrics).toHaveLength(8);
    expect(backup.logs.length).toBeGreaterThan(15);

    // Reject malformed backup payloads
    expect(validateFullBackup({})).toBe(false);
    expect(validateFullBackup({ schemaVersion: 1, goals: 'bad', metrics: [], logs: [] })).toBe(
      false,
    );

    // Add an extra goal, then replace restore should wipe the extra goal
    await reposA.goals.create({
      title: 'هدف موقت',
      icon: 'Target',
      color: '#2563EB',
    });
    expect(await dbA.goals.count()).toBe(2);

    const replaceSummary = await importFullBackup(backup, 'replace', dbA);
    expect(replaceSummary.goals).toBe(1);
    expect(await dbA.goals.count()).toBe(1);

    // Add another goal, then merge restore should preserve BOTH
    await reposA.goals.create({
      title: 'پس‌انداز',
      icon: 'Wallet',
      color: '#059669',
    });
    const mergeSummary = await importFullBackup(backup, 'merge', dbA);
    expect(mergeSummary.mode).toBe('merge');
    expect(await dbA.goals.count()).toBe(2);
  });

  it('exports Persian CSV starting with UTF-8 BOM and properly escaped cells', async () => {
    expect(escapeCsvCell('ساده')).toBe('ساده');
    expect(escapeCsvCell('عدسی, "گرم"')).toBe('"عدسی, ""گرم"""');

    const repos = createRepositories(dbA);
    await seedHealthyLifestyleDemoLogs({ repos, referenceDate: '2026-12-05', days: 7 });

    const { csv, rowCount } = await exportLogsToCsv(
      { calendar: 'jalali', language: 'fa' },
      dbA,
    );

    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(rowCount).toBeGreaterThan(15);
    expect(csv).toContain('تاریخ شمسی,تاریخ میلادی,هدف,پارامتر');
    expect(csv).toContain('سبک زندگی سالم');
    expect(csv).toContain('1405/09/14');
  });
});
