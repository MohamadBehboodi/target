import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Languages,
  Calendar,
  Sun,
  Moon,
  Monitor,
  Database,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Badge } from '@/shared/ui';
import { useSettingsStore } from './useSettingsStore';
import { useDatabaseHealth } from '@/core/storage/healthCheck';
import { loadHealthyLifestyleSeed, seedHealthyLifestyleDemoLogs } from '@/core/seeds';
import { formatNumber } from '@/shared/utils/formatters';
import type { AppLanguage, CalendarSystem, ThemeMode } from '@/core/types/models';

export function SettingsPage() {
  const { t } = useTranslation();
  const {
    language,
    calendar,
    theme,
    persianDigits,
    setLanguage,
    setCalendar,
    setTheme,
    setPersianDigits,
  } = useSettingsStore();
  const { health, loading, refresh } = useDatabaseHealth();
  const [seedBusy, setSeedBusy] = useState(false);
  const [seedFeedback, setSeedFeedback] = useState<string | null>(null);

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

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{t('settings.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('settings.subtitle')}</p>
      </div>

      {/* Appearance & Localization */}
      <Card>
        <CardHeader>
          <CardTitle>{t('settings.appearanceTitle')}</CardTitle>
          <CardDescription>{t('settings.appearanceDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Language */}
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

          {/* Calendar */}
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

          {/* Theme */}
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

          {/* Persian digits toggle */}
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

      {/* Starter Seed Template */}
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

      {/* IndexedDB Health */}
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
                v{formatNumber(health.version, { usePersianDigits: persianDigits })}
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg border border-border p-3">
              <p className="text-lg font-bold tabular-nums">
                {formatNumber(health.counts.goals, { usePersianDigits: persianDigits })}
              </p>
              <p className="text-xs text-muted-foreground">{t('dashboard.cards.goalsCount')}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-lg font-bold tabular-nums">
                {formatNumber(health.counts.metrics, { usePersianDigits: persianDigits })}
              </p>
              <p className="text-xs text-muted-foreground">{t('dashboard.cards.metricsCount')}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-lg font-bold tabular-nums">
                {formatNumber(health.counts.logs, { usePersianDigits: persianDigits })}
              </p>
              <p className="text-xs text-muted-foreground">{t('dashboard.cards.logsCount')}</p>
            </div>
          </div>

          {health.error && (
            <p className="mt-3 text-xs text-destructive">{health.error}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
