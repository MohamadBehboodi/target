import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, Badge } from '@/shared/ui';

export function MetricDetailPage() {
  const { t } = useTranslation();
  const { goalId, metricId } = useParams<{ goalId: string; metricId: string }>();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{t('metricDetail.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('metricDetail.subtitle')}</p>
      </div>

      <Card>
        <CardContent className="space-y-3 py-10 text-center">
          <div className="flex justify-center gap-2">
            <Badge variant="outline">Goal: {goalId}</Badge>
            <Badge variant="outline">Metric: {metricId}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{t('metricDetail.placeholderDesc')}</p>
        </CardContent>
      </Card>
    </div>
  );
}
