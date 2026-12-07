import { formatDisplayDate } from '@/core/calendar';
import type {
  AppLanguage,
  CalendarSystem,
  DailyLogEntry,
  Goal,
  MetricDefinition,
  MetricLogValue,
} from '@/core/types/models';
import type { FullBackupPayload } from '@/core/types/storage';
import { formatNumber } from '@/shared/utils/formatters';
import { db, type TargetDatabase } from './db';

export const BACKUP_SCHEMA_VERSION = 1;
export const UTF8_BOM = '\uFEFF';

export type BackupRestoreMode = 'replace' | 'merge';

export interface RestoreSummary {
  goals: number;
  metrics: number;
  logs: number;
  mode: BackupRestoreMode;
}

export async function exportFullBackup(
  database: TargetDatabase = db,
): Promise<FullBackupPayload> {
  const [goals, metrics, logs] = await Promise.all([
    database.goals.orderBy('order').toArray(),
    database.metrics.toArray(),
    database.logs.toArray(),
  ]);

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    goals,
    metrics,
    logs,
  };
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function validateFullBackup(input: unknown): input is FullBackupPayload {
  if (!isObjectRecord(input)) return false;
  if (typeof input.schemaVersion !== 'number' || input.schemaVersion < 1) return false;
  if (!Array.isArray(input.goals) || !Array.isArray(input.metrics) || !Array.isArray(input.logs)) {
    return false;
  }

  const goalsOk = input.goals.every(
    (g) => isObjectRecord(g) && typeof g.id === 'string' && typeof g.title === 'string',
  );
  const metricsOk = input.metrics.every(
    (m) =>
      isObjectRecord(m) &&
      typeof m.id === 'string' &&
      typeof m.goalId === 'string' &&
      typeof m.key === 'string' &&
      typeof m.title === 'string' &&
      typeof m.type === 'string',
  );
  const logsOk = input.logs.every(
    (l) =>
      isObjectRecord(l) &&
      typeof l.id === 'string' &&
      typeof l.goalId === 'string' &&
      typeof l.metricId === 'string' &&
      typeof l.date === 'string',
  );

  return goalsOk && metricsOk && logsOk;
}

export async function importFullBackup(
  payload: FullBackupPayload,
  mode: BackupRestoreMode = 'replace',
  database: TargetDatabase = db,
): Promise<RestoreSummary> {
  if (!validateFullBackup(payload)) {
    throw new Error('Invalid Target backup JSON payload');
  }

  await database.transaction('rw', [database.goals, database.metrics, database.logs], async () => {
    if (mode === 'replace') {
      await database.logs.clear();
      await database.metrics.clear();
      await database.goals.clear();
    }

    if (payload.goals.length > 0) {
      await database.goals.bulkPut(payload.goals);
    }
    if (payload.metrics.length > 0) {
      await database.metrics.bulkPut(payload.metrics);
    }
    if (payload.logs.length > 0) {
      await database.logs.bulkPut(payload.logs);
    }
  });

  return {
    goals: payload.goals.length,
    metrics: payload.metrics.length,
    logs: payload.logs.length,
    mode,
  };
}

export function escapeCsvCell(raw: string): string {
  const needsQuotes = /[",\r\n]/.test(raw);
  const escaped = raw.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

function formatLogValueForCsv(
  metric: MetricDefinition | undefined,
  value: MetricLogValue,
  language: AppLanguage,
): string {
  const fmt = (n: number) => formatNumber(n, { usePersianDigits: false, maxFractionDigits: 2 });
  const unit = metric?.rule.unit ? ` ${metric.rule.unit}` : '';

  if (typeof value === 'number') {
    return `${fmt(value)}${unit}`;
  }
  if (typeof value === 'boolean') {
    return value
      ? language === 'fa'
        ? 'بله'
        : 'Yes'
      : language === 'fa'
        ? 'خیر'
        : 'No';
  }
  if (typeof value === 'object' && value !== null) {
    if ('total' in value && typeof value.total === 'number') {
      const subParts = Object.entries(value.subCounts ?? {})
        .filter(([, count]) => count > 0)
        .map(([subId, count]) => {
          const label = metric?.rule.subLimits?.find((s) => s.id === subId)?.label ?? subId;
          return `${label}: ${fmt(count)}`;
        });
      const base = `${fmt(value.total)}${unit}`;
      return subParts.length > 0 ? `${base} (${subParts.join(' | ')})` : base;
    }
    if ('selected' in value && Array.isArray(value.selected)) {
      const selected = value.selected;
      const custom = value.customOutOfList ?? [];
      const parts: string[] = [...selected];
      for (const item of custom) {
        parts.push(language === 'fa' ? `[خارج از لیست] ${item}` : `[Out-of-list] ${item}`);
      }
      return parts.length > 0 ? parts.join(' | ') : language === 'fa' ? 'پاک' : 'Clean';
    }
    if ('completedIds' in value && Array.isArray(value.completedIds)) {
      const labels = value.completedIds.map(
        (id) => metric?.rule.subItems?.find((s) => s.id === id)?.label ?? id,
      );
      return labels.length > 0 ? labels.join(' | ') : '0';
    }
  }
  return String(value ?? '');
}

export interface CsvExportOptions {
  calendar: CalendarSystem;
  language: AppLanguage;
}

/**
 * Exports all DailyLogEntries into an Excel-compatible UTF-8 BOM CSV string.
 * Includes both Jalali and Gregorian dates so analysts can pivot cleanly in Excel.
 */
export async function exportLogsToCsv(
  options: CsvExportOptions,
  database: TargetDatabase = db,
): Promise<{ csv: string; rowCount: number }> {
  const [goals, metrics, logs] = await Promise.all([
    database.goals.toArray(),
    database.metrics.toArray(),
    database.logs.toArray(),
  ]);

  const goalById = new Map<string, Goal>(goals.map((g) => [g.id, g]));
  const metricById = new Map<string, MetricDefinition>(metrics.map((m) => [m.id, m]));

  const sortedLogs: DailyLogEntry[] = [...logs].sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) return dateCmp;
    return a.goalId.localeCompare(b.goalId);
  });

  const headers =
    options.language === 'fa'
      ? [
          'تاریخ شمسی',
          'تاریخ میلادی',
          'هدف',
          'پارامتر',
          'کلید پارامتر',
          'نوع پارامتر',
          'مقدار ثبت‌شده',
          'یادداشت',
          'زمان ثبت',
        ]
      : [
          'Jalali Date',
          'Gregorian Date',
          'Goal',
          'Metric',
          'Metric Key',
          'Metric Type',
          'Logged Value',
          'Note',
          'Logged At',
        ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const entry of sortedLogs) {
    const goal = goalById.get(entry.goalId);
    const metric = metricById.get(entry.metricId);
    const jalaliDate = formatDisplayDate(entry.date, 'jalali', options.language, {
      usePersianDigits: false,
      numericOnly: true,
    });

    const cells = [
      jalaliDate,
      entry.date,
      goal?.title ?? entry.goalId,
      metric?.title ?? entry.metricId,
      metric?.key ?? '',
      metric?.type ?? '',
      formatLogValueForCsv(metric, entry.value, options.language),
      entry.note ?? '',
      entry.loggedAt,
    ];

    rows.push(cells.map(escapeCsvCell).join(','));
  }

  return {
    csv: `${UTF8_BOM}${rows.join('\r\n')}\r\n`,
    rowCount: sortedLogs.length,
  };
}
