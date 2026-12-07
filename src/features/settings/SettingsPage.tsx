import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  Bell,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  HardDriveUpload,
  Languages,
  Monitor,
  Moon,
  RefreshCw,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Switch,
} from '@/shared/ui';
import { getTodayIso } from '@/core/calendar';
import { detectPlatform, platformBridge } from '@/core/platform/platformBridge';
import { loadHealthyLifestyleSeed, seedHealthyLifestyleDemoLogs } from '@/core/seeds';
import {
  exportFullBackup,
  exportLogsToCsv,
  importFullBackup,
  useDatabaseHealth,
  validateFullBackup,
  type BackupRestoreMode,
} from '@/core/storage';
import type { AppLanguage, CalendarSystem, ThemeMode } from '@/core/types/models';
import { DAILY_REMINDER_NOTIFICATION_ID } from '@/app/providers/ReminderProvider';
import { usePwaInstall } from '@/app/providers/usePwaInstall';
import { formatNumber } from '@/shared/utils/formatters';
import { useSettingsStore } from './useSettingsStore';

export function SettingsPage() {
  const { t } = useTranslation();
  const {
    language,
    calendar,
    theme,
    persianDigits,
    reminderEnabled,
    reminderTime,
    setLanguage,
    setCalendar,
    setTheme,
    setPersianDigits,
    setReminder,
  } = useSettingsStore();

  const { health, loading, refresh } = useDatabaseHealth();
  const pwa = usePwaInstall();
  const runtimePlatform = detectPlatform();

  const [seedBusy, setSeedBusy] = useState(false);
  const [seedFeedback, setSeedFeedback] = useState<string | null>(null);

  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreMode, setRestoreMode] = useState<BackupRestoreMode>('replace');
  const [backupFeedback, setBackupFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);

  const fmt = (n: number) => formatNumber(n, { usePersianDigits: persianDigits });

  const handleLoadSeed = async () => {
    setSeedBusy(true);
    setSeedFeedback(null);
    try {
      const result = await loadHealthyLifestyleSeed({ skipIfTitleExists: true });
      setSeedFeedback(
        result.skippedExisting
          ? t('settings.seedAlreadyExistsMsg')
          : t('settings.seedLoadedMsg'),
      );
      await refresh();
    } catch (err) {
      setSeedFeedback(err instanceof Error ? err.message : 'Seed import failed');
    } finally {
      setSeedBusy(false);
    }
  };

  const handleLoadDemoData = async () => {
    setSeedBusy(true);
    setSeedFeedback(null);
    try {
      await seedHealthyLifestyleDemoLogs({ days: 14 });
      setSeedFeedback(t('settings.demoLoadedMsg'));
      await refresh();
    } catch (err) {
      setSeedFeedback(err instanceof Error ? err.message : 'Demo seed failed');
    } finally {
      setSeedBusy(false);
    }
  };

  const handleExportJsonBackup = async () => {
    setBackupBusy(true);
    setBackupFeedback(null);
    try {
      const payload = await exportFullBackup();
      const filename = `target-backup-${getTodayIso()}.json`;
      const exported = await platformBridge.exportFile(
        filename,
        JSON.stringify(payload, null, 2),
        'application/json;charset=utf-8',
      );
      if (exported) {
        setBackupFeedback({
          type: 'success',
          text: t('settings.backup.exportJsonSuccess', {
            goals: fmt(payload.goals.length),
            logs: fmt(payload.logs.length),
          }),
        });
      }
    } catch (err) {
      setBackupFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Backup export failed',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportJsonBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupBusy(true);
    setBackupFeedback(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!validateFullBackup(parsed)) {
        throw new Error(t('settings.backup.invalidFile'));
      }

      if (restoreMode === 'replace') {
        const ok = window.confirm(t('settings.backup.confirmReplace'));
        if (!ok) return;
      }

      const summary = await importFullBackup(parsed, restoreMode);
      await refresh();
      setBackupFeedback({
        type: 'success',
        text: t('settings.backup.importSuccess', {
          goals: fmt(summary.goals),
          metrics: fmt(summary.metrics),
          logs: fmt(summary.logs),
        }),
      });
    } catch (err) {
      setBackupFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : t('settings.backup.invalidFile'),
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportCsv = async () => {
    setBackupBusy(true);
    setBackupFeedback(null);
    try {
      const { csv, rowCount } = await exportLogsToCsv({ calendar, language });
      const filename = `target-logs-${getTodayIso()}.csv`;
      const exported = await platformBridge.exportFile(
        filename,
        csv,
        'text/csv;charset=utf-8',
      );
      if (exported) {
        setBackupFeedback({
          type: 'success',
          text: t('settings.backup.exportCsvSuccess', { rows: fmt(rowCount) }),
        });
      }
    } catch (err) {
      setBackupFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'CSV export failed',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleToggleReminder = async (enabled: boolean) => {
    setReminderFeedback(null);
    if (!enabled) {
      setReminder(false);
      await platformBridge.cancelReminder(DAILY_REMINDER_NOTIFICATION_ID);
      setReminderFeedback(t('settings.reminder.disabledMsg'));
      return;
    }

    const granted = await platformBridge.scheduleReminder(
      DAILY_REMINDER_NOTIFICATION_ID,
      t('settings.reminder.notifTitle'),
      t('settings.reminder.notifBody'),
      reminderTime,
    );
    setReminder(true);
    setReminderFeedback(
      granted
        ? t('settings.reminder.scheduledMsg', { time: reminderTime })
        : t('settings.reminder.permissionDenied'),
    );
  };

  const handleTimeChange = async (nextTime: string) => {
    setReminder(reminderEnabled, nextTime);
    if (reminderEnabled) {
      await platformBridge.scheduleReminder(
        DAILY_REMINDER_NOTIFICATION_ID,
        t('settings.reminder.notifTitle'),
        t('settings.reminder.notifBody'),
        nextTime,
      );
      setReminderFeedback(t('settings.reminder.scheduledMsg', { time: nextTime }));
    }
  };

  const handleTestReminder = async () => {
    const sent = await platformBridge.sendImmediateNotification(
      t('settings.reminder.notifTitle'),
      t('settings.reminder.notifBody'),
    );
    setReminderFeedback(
      sent ? t('settings.reminder.testSent') : t('settings.reminder.permissionDenied'),
    );
  };

  const languages: Array<{ value: AppLanguage; label: string }> = [
    { value: 'fa', label: t('language.fa') },
    { value: 'en', label: t('language.en') },
  ];

  const calendars: Array<{ value: CalendarSystem; label: string }> = [
    { value: 'jalali', label: t('calendar.jalali') },
    { value: 'gregorian', label: t('calendar.gregorian') },
  ];

  const themes: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
    { value: 'light', label: t('theme.light'), icon: Sun },
    { value: 'dark', label: t('theme.dark'), icon: Moon },
    { value: 'system', label: t('theme.system'), icon: Monitor },
  ];

  const platformLabel =
    runtimePlatform === 'tauri'
      ? t('settings.platformTauri')
      : runtimePlatform === 'capacitor'
        ? t('settings.platformCapacitor')
        : t('settings.platformWeb');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{t('settings.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('settings.subtitle')}</p>
      </div>

      {/* 1. Appearance & Localization */}
      <Card>
        <CardHeader>
          <CardTitle>{t('settings.appearanceTitle')}</CardTitle>
          <CardDescription>{t('settings.appearanceDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2.5">
            <label className="flex items-center gap-2 text-sm font-medium">
              <Languages className="h-4 w-4 text-primary" />
              {t('language.label')}
            </label>
            <div className="grid grid-cols-2 gap-2 sm:max-w-md">
              {languages.map((item) => (
                <Button
                  key={item.value}
                  variant={language === item.value ? 'default' : 'outline'}
                  onClick={() => setLanguage(item.value)}
                  className="justify-center"
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="flex items-center gap-2 text-sm font-medium">
              <Calendar className="h-4 w-4 text-primary" />
              {t('calendar.label')}
            </label>
            <div className="grid grid-cols-2 gap-2 sm:max-w-md">
              {calendars.map((item) => (
                <Button
                  key={item.value}
                  variant={calendar === item.value ? 'default' : 'outline'}
                  onClick={() => setCalendar(item.value)}
                  className="justify-center"
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="text-sm font-medium">{t('theme.label')}</label>
            <div className="grid grid-cols-3 gap-2 sm:max-w-md">
              {themes.map((item) => {
                const Icon = item.icon;
                return (
                  <Button
                    key={item.value}
                    variant={theme === item.value ? 'default' : 'outline'}
                    onClick={() => setTheme(item.value)}
                    className="justify-center"
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-background/50 p-4 sm:max-w-md">
            <div className="space-y-0.5">
              <p className="text-sm font-medium">{t('settings.persianDigitsLabel')}</p>
              <p className="text-xs text-muted-foreground">{t('settings.persianDigitsDesc')}</p>
            </div>
            <Button
              variant={persianDigits ? 'default' : 'outline'}
              size="sm"
              onClick={() => setPersianDigits(!persianDigits)}
            >
              {persianDigits ? '۱۲۳' : '123'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 2. Daily Local Reminders */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            {t('settings.reminder.title')}
          </CardTitle>
          <CardDescription>{t('settings.reminder.desc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-background/60 p-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">{t('settings.reminder.enableLabel')}</p>
              <p className="text-xs text-muted-foreground">{t('settings.reminder.enableDesc')}</p>
            </div>
            <Switch
              checked={reminderEnabled}
              onCheckedChange={(v) => void handleToggleReminder(v)}
              ariaLabel={t('settings.reminder.enableLabel')}
            />
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="w-40 space-y-1.5">
              <label className="text-xs font-medium">{t('settings.reminder.timeLabel')}</label>
              <Input
                type="time"
                value={reminderTime}
                onChange={(e) => void handleTimeChange(e.target.value)}
                dir="ltr"
              />
            </div>

            <Button type="button" variant="outline" onClick={() => void handleTestReminder()}>
              <Bell className="h-4 w-4" />
              <span>{t('settings.reminder.testButton')}</span>
            </Button>
          </div>

          {reminderFeedback && (
            <p className="text-xs font-medium text-primary">{reminderFeedback}</p>
          )}
        </CardContent>
      </Card>

      {/* 3. Full JSON Backup/Restore & Excel CSV Export */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HardDriveDownload className="h-4 w-4 text-primary" />
            {t('settings.backup.title')}
          </CardTitle>
          <CardDescription>{t('settings.backup.desc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              onClick={() => void handleExportJsonBackup()}
              disabled={backupBusy}
            >
              <HardDriveDownload className="h-4 w-4" />
              <span>{t('settings.backup.exportJsonButton')}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => void handleExportCsv()}
              disabled={backupBusy}
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>{t('settings.backup.exportCsvButton')}</span>
            </Button>
          </div>

          {/* Restore JSON sub-panel */}
          <div className="space-y-3 rounded-xl border border-border bg-muted/25 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold">{t('settings.backup.restoreTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('settings.backup.restoreDesc')}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={restoreMode === 'replace' ? 'default' : 'outline'}
                onClick={() => setRestoreMode('replace')}
              >
                {t('settings.backup.modeReplace')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={restoreMode === 'merge' ? 'default' : 'outline'}
                onClick={() => setRestoreMode('merge')}
              >
                {t('settings.backup.modeMerge')}
              </Button>

              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportJsonBackup(e)}
                className="hidden"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={backupBusy}
                onClick={() => restoreInputRef.current?.click()}
              >
                <HardDriveUpload className="h-4 w-4" />
                <span>{t('settings.backup.importJsonButton')}</span>
              </Button>
            </div>
          </div>

          {backupFeedback && (
            <p
              className={`text-xs font-medium ${
                backupFeedback.type === 'success' ? 'text-success' : 'text-destructive'
              }`}
            >
              {backupFeedback.text}
            </p>
          )}
        </CardContent>
      </Card>

      {/* 4. PWA & Platform Install Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-primary" />
            {t('settings.pwa.title')}
          </CardTitle>
          <CardDescription>{t('settings.pwa.desc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{platformLabel}</Badge>
            {pwa.isStandalone && (
              <Badge variant="success">{t('settings.pwa.installedBadge')}</Badge>
            )}
          </div>

          {pwa.canInstall && (
            <Button type="button" onClick={() => void pwa.promptInstall()}>
              <Download className="h-4 w-4" />
              <span>{t('settings.pwa.installButton')}</span>
            </Button>
          )}

          {runtimePlatform === 'web' && !pwa.isStandalone && (
            <div className="rounded-xl border border-border bg-background/60 p-3.5 text-xs leading-relaxed text-muted-foreground">
              <p className="font-semibold text-foreground">{t('settings.pwa.iosTitle')}</p>
              <p className="mt-1">
                {pwa.isIosSafari ? t('settings.pwa.iosSafariHint') : t('settings.pwa.generalHint')}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 5. Starter Seed & Demo Data */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            {t('settings.seedTitle')}
          </CardTitle>
          <CardDescription>{t('settings.seedDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void handleLoadSeed()} disabled={seedBusy}>
              <Sparkles className="h-4 w-4" />
              <span>{t('settings.seedLoadButton')}</span>
            </Button>
            <Button variant="outline" onClick={() => void handleLoadDemoData()} disabled={seedBusy}>
              <Sparkles className="h-4 w-4" />
              <span>{t('dashboard.loadDemoButton')}</span>
            </Button>
          </div>
          {seedFeedback && (
            <p className="text-sm font-medium text-primary">{seedFeedback}</p>
          )}
        </CardContent>
      </Card>

      {/* 6. IndexedDB Health */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Database className="h-4 w-4 text-primary" />
              {t('settings.dbTitle')}
            </CardTitle>
            <CardDescription>{t('settings.dbDesc')}</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('settings.dbRefresh')}</span>
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-background/60 p-3.5">
              <p className="text-xs text-muted-foreground">{t('settings.dbState')}</p>
              <div className="mt-1.5 flex items-center gap-1.5">
                {health.ready ? (
                  <Badge variant="success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t('dashboard.cards.dbReady')}
                  </Badge>
                ) : (
                  <Badge variant="destructive">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {t('dashboard.cards.dbError')}
                  </Badge>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-background/60 p-3.5">
              <p className="text-xs text-muted-foreground">{t('settings.dbName')}</p>
              <p className="mt-1.5 font-mono text-sm font-semibold">{health.dbName}</p>
            </div>

            <div className="rounded-lg border border-border bg-background/60 p-3.5">
              <p className="text-xs text-muted-foreground">{t('settings.dbVersion')}</p>
              <p className="mt-1.5 text-sm font-semibold tabular-nums">
                v{fmt(health.version)}
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg border border-border p-3">
              <p className="text-lg font-bold tabular-nums">{fmt(health.counts.goals)}</p>
              <p className="text-xs text-muted-foreground">{t('dashboard.cards.goalsCount')}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-lg font-bold tabular-nums">{fmt(health.counts.metrics)}</p>
              <p className="text-xs text-muted-foreground">{t('dashboard.cards.metricsCount')}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-lg font-bold tabular-nums">{fmt(health.counts.logs)}</p>
              <p className="text-xs text-muted-foreground">{t('dashboard.cards.logsCount')}</p>
            </div>
          </div>

          {health.error && <p className="mt-3 text-xs text-destructive">{health.error}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
