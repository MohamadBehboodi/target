import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  AlertCircle,
  Database,
  Languages,
  Calendar,
  Layers,
  ShieldCheck,
  FolderKanban,
  ClipboardCheck,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Badge, Button } from '@/shared/ui';
import { useDatabaseHealth } from '@/core/storage/healthCheck';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { detectPlatform } from '@/core/platform/platformBridge';
import { formatDisplayDate, getTodayIso } from '@/core/calendar';
import { formatNumber } from '@/shared/utils/formatters';

export function DashboardPage() {
  const { t } = useTranslation();
  const { health } = useDatabaseHealth();
  const language = useSettingsStore((s) => s.language);
  const calendar = useSettingsStore((s) => s.calendar);
  const persianDigits = useSettingsStore((s) => s.persianDigits);
  const platform = detectPlatform();

  const todayIso = getTodayIso();
  const todayFormatted = formatDisplayDate(todayIso, calendar, language, {
    usePersianDigits: persianDigits,
    includeWeekday: true,
  });

  const platformLabel =
    platform === 'tauri'
      ? t('settings.platformTauri')
      : platform === 'capacitor'
        ? t('settings.platformCapacitor')
        : t('settings.platformWeb');

  const roadmapItems = [
    { key: 'p1', status: 'done' as const },
    { key: 'p2', status: 'done' as const },
    { key: 'p3', status: 'done' as const },
    { key: 'p4', status: 'done' as const },
    { key: 'p5', status: 'next' as const },
    { key: 'p6', status: 'planned' as const },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('dashboard.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('dashboard.subtitle')}</p>
        </div>
        <Badge variant="outline" className="px-3 py-1 text-xs">
          {todayFormatted}
        </Badge>
      </div>

      {/* Phase 4 Banner */}
      <Card className="border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold">{t('dashboard.infraReadyTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t('dashboard.infraReadyDesc')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button asChild>
              <Link to="/log">
                <ClipboardCheck className="h-4 w-4" />
                <span>{t('nav.dailyLog')}</span>
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/goals">
                <FolderKanban className="h-4 w-4" />
                <span>{t('nav.goals')}</span>
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* KPI Status Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>{t('dashboard.cards.dbStatus')}</CardDescription>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              {health.ready ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-success" />
                  <span className="text-base font-bold text-success">
                    {t('dashboard.cards.dbReady')}
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-5 w-5 text-destructive" />
                  <span className="text-base font-bold text-destructive">
                    {t('dashboard.cards.dbError')}
                  </span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
              {health.dbName} (v{formatNumber(health.version, { usePersianDigits: persianDigits })})
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>{t('dashboard.cards.direction')}</CardDescription>
            <Languages className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-base font-bold">
              {language === 'fa' ? t('language.fa') : t('language.en')}
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">Vazirmatn (Offline Bundled)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>{t('dashboard.cards.calendarMode')}</CardDescription>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-base font-bold">
              {calendar === 'jalali' ? t('calendar.jalali') : t('calendar.gregorian')}
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">{todayFormatted}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>{t('dashboard.cards.platform')}</CardDescription>
            <Layers className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-base font-bold">{platformLabel}</p>
            <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
              {t('dashboard.cards.goalsCount')}:{' '}
              {formatNumber(health.counts.goals, { usePersianDigits: persianDigits })} |{' '}
              {t('dashboard.cards.logsCount')}:{' '}
              {formatNumber(health.counts.logs, { usePersianDigits: persianDigits })}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Roadmap Tracker */}
      <Card>
        <CardHeader>
          <CardTitle>{t('dashboard.roadmapTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {roadmapItems.map((item) => (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-4 py-3"
              >
                <span className="text-sm font-medium">{t(`dashboard.phases.${item.key}`)}</span>
                <Badge
                  variant={
                    item.status === 'done'
                      ? 'success'
                      : item.status === 'next'
                        ? 'default'
                        : 'secondary'
                  }
                >
                  {item.status === 'done'
                    ? t('dashboard.statusDone')
                    : item.status === 'next'
                      ? t('dashboard.statusNext')
                      : t('dashboard.statusPlanned')}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
