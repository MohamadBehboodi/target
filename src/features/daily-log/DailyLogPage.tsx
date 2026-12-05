import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardCheck } from 'lucide-react';
import { Card, CardContent, Button, Badge } from '@/shared/ui';

export function DailyLogPage() {
  const { t } = useTranslation();
  const { date } = useParams<{ date?: string }>();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">{t('dailyLog.title')}</h1>
          {date && <Badge variant="outline">{date}</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">{t('dailyLog.subtitle')}</p>
      </div>

      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-4 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <ClipboardCheck className="h-7 w-7" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h2 className="text-lg font-semibold">{t('dailyLog.placeholderTitle')}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t('dailyLog.placeholderDesc')}
            </p>
          </div>
          <Button variant="outline" asChild>
            <Link to="/settings">{t('dailyLog.goToSettings')}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
