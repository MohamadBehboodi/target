import { useTranslation } from 'react-i18next';
import { FolderKanban } from 'lucide-react';
import { Card, CardContent, Badge } from '@/shared/ui';
import type { MetricType } from '@/core/types/models';

const METRIC_TYPES: MetricType[] = [
  'numeric_min',
  'numeric_max',
  'numeric_range',
  'whitelist',
  'blacklist',
  'composite_checklist',
  'boolean',
  'formula',
];

export function GoalsPage() {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{t('goals.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('goals.subtitle')}</p>
      </div>

      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-4 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <FolderKanban className="h-7 w-7" />
          </div>
          <div className="max-w-lg space-y-1.5">
            <h2 className="text-lg font-semibold">{t('goals.placeholderTitle')}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t('goals.placeholderDesc')}
            </p>
          </div>

          <div className="mt-2 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{t('goals.supportedTypes')}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {METRIC_TYPES.map((type) => (
                <Badge key={type} variant="secondary" className="font-mono text-[11px]">
                  {type}
                </Badge>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
