import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Download,
  GripVertical,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge, Button, Card, CardContent, GoalIcon, Switch } from '@/shared/ui';
import { db, goalRepository, metricRepository } from '@/core/storage';
import { exportGoalTemplate } from '@/core/seeds';
import { platformBridge } from '@/core/platform/platformBridge';
import { getWeekdayName } from '@/core/calendar';
import type { MetricDefinition } from '@/core/types/models';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { formatNumber } from '@/shared/utils/formatters';
import { GoalFormModal, type GoalFormValues } from './GoalFormModal';
import { MetricBuilderModal } from '@/features/metrics/MetricBuilderModal';
import { formatRuleSummary, type MetricDraft } from '@/features/metrics/metricSchema';

export function GoalDetailPage() {
  const { goalId } = useParams<{ goalId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [metricModalOpen, setMetricModalOpen] = useState(false);
  const [editingMetric, setEditingMetric] = useState<MetricDefinition | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const data = useLiveQuery(async () => {
    if (!goalId) return null;
    const goal = await db.goals.get(goalId);
    if (!goal) return { goal: undefined, metrics: [] as MetricDefinition[] };
    const metrics = await db.metrics.where('goalId').equals(goalId).sortBy('order');
    return { goal, metrics };
  }, [goalId]);

  const BackIcon = language === 'fa' ? ArrowRight : ArrowLeft;
  const fmt = (n: number) => formatNumber(n, { usePersianDigits: persianDigits });

  if (data === undefined) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">{t('common.loading')}</div>
    );
  }

  if (!data || !data.goal) {
    return (
      <Card>
        <CardContent className="space-y-4 py-12 text-center">
          <p className="text-base font-semibold">{t('goals.notFound')}</p>
          <Button variant="outline" onClick={() => navigate('/goals')}>
            <BackIcon className="h-4 w-4" />
            <span>{t('goals.backToGoals')}</span>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { goal, metrics } = data;

  const handleSaveGoal = async (values: GoalFormValues) => {
    await goalRepository.update(goal.id, values);
  };

  const handleExportTemplate = async () => {
    const template = await exportGoalTemplate(goal.id);
    const safeFilename = `${goal.title.replace(/[^\p{L}\p{N}_-]+/gu, '_')}_template.json`;
    await platformBridge.exportFile(
      safeFilename,
      JSON.stringify(template, null, 2),
      'application/json;charset=utf-8',
    );
  };

  const handleSaveMetric = async (draft: MetricDraft) => {
    const cleanedRule = {
      ...draft.rule,
      items: draft.rule.items?.map((i) => i.trim()).filter(Boolean),
      subLimits: draft.rule.subLimits?.map((s) => ({ ...s, label: s.label.trim() })),
      subItems: draft.rule.subItems?.map((s) => ({ ...s, label: s.label.trim() })),
    };

    const payload = {
      key: draft.key.trim(),
      title: draft.title.trim(),
      description: draft.description.trim() || undefined,
      type: draft.type,
      window: draft.window,
      customWindowDays: draft.window === 'custom_days' ? draft.customWindowDays : undefined,
      activeWeekdays: draft.activeWeekdays.length > 0 ? draft.activeWeekdays : undefined,
      weight: draft.weight,
      isOptional: draft.isOptional,
      active: draft.active,
      rule: cleanedRule,
    };

    if (editingMetric) {
      await metricRepository.update(editingMetric.id, payload);
    } else {
      await metricRepository.create({
        goalId: goal.id,
        ...payload,
      });
    }
  };

  const handleToggleMetricActive = async (metric: MetricDefinition, active: boolean) => {
    await metricRepository.update(metric.id, { active });
  };

  const handleDeleteMetric = async (metric: MetricDefinition) => {
    const confirmed = window.confirm(
      t('metricBuilder.confirmDelete', { title: metric.title }),
    );
    if (!confirmed) return;
    await metricRepository.delete(metric.id);
  };

  const moveMetricByIndex = async (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= metrics.length || fromIdx === toIdx) return;
    const next = [...metrics];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    await metricRepository.reorder(
      goal.id,
      next.map((m) => m.id),
    );
  };

  return (
    <div className="space-y-6">
      {/* Back navigation */}
      <div>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/goals">
            <BackIcon className="h-4 w-4" />
            <span>{t('goals.backToGoals')}</span>
          </Link>
        </Button>
      </div>

      {/* Goal Banner Card */}
      <Card className="overflow-hidden">
        <div className="h-2 w-full" style={{ backgroundColor: goal.color }} />
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
              style={{ backgroundColor: goal.color }}
            >
              <GoalIcon name={goal.icon} className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold">{goal.title}</h1>
                {goal.archived && <Badge variant="secondary">{t('goals.tabs.archived')}</Badge>}
              </div>
              {goal.description && (
                <p className="text-sm text-muted-foreground">{goal.description}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleExportTemplate()}
            >
              <Download className="h-4 w-4" />
              <span>{t('goals.actions.exportJson')}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setGoalModalOpen(true)}
            >
              <Pencil className="h-4 w-4" />
              <span>{t('common.edit')}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingMetric(null);
                setMetricModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              <span>{t('metricBuilder.addMetricButton')}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Metrics List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">
            {t('goals.metricsListTitle')} ({fmt(metrics.length)})
          </h2>
        </div>

        {metrics.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <p className="text-base font-semibold">{t('goals.emptyMetricsTitle')}</p>
              <p className="max-w-md text-sm text-muted-foreground">
                {t('goals.emptyMetricsDesc')}
              </p>
              <Button
                type="button"
                onClick={() => {
                  setEditingMetric(null);
                  setMetricModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                <span>{t('metricBuilder.addMetricButton')}</span>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {metrics.map((metric, idx) => {
              const summary = formatRuleSummary(metric, language, persianDigits);
              return (
                <Card
                  key={metric.id}
                  draggable
                  onDragStart={() => setDraggingId(metric.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!draggingId || draggingId === metric.id) return;
                    const fromIdx = metrics.findIndex((m) => m.id === draggingId);
                    if (fromIdx !== -1) void moveMetricByIndex(fromIdx, idx);
                    setDraggingId(null);
                  }}
                  onDragEnd={() => setDraggingId(null)}
                  className={`transition-opacity ${!metric.active ? 'opacity-60' : ''} ${
                    draggingId === metric.id ? 'ring-2 ring-primary' : ''
                  }`}
                >
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-1 hidden cursor-grab text-muted-foreground/60 sm:block">
                        <GripVertical className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold">{metric.title}</span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {metric.key}
                          </Badge>
                          <Badge variant="secondary" className="text-[11px]">
                            {t(`metricBuilder.types.${metric.type}.label`)}
                          </Badge>
                          <Badge variant="outline" className="text-[11px]">
                            {t(`metricBuilder.windows.${metric.window}`)}
                          </Badge>
                          {metric.isOptional ? (
                            <Badge variant="default" className="text-[11px]">
                              <Sparkles className="h-3 w-3" />
                              {t('metricBuilder.bonusBadge')}
                            </Badge>
                          ) : (
                            <Badge variant="default" className="text-[11px] tabular-nums">
                              {t('metricBuilder.weightShort', { value: fmt(metric.weight) })}
                            </Badge>
                          )}
                        </div>

                        <p className="text-xs text-muted-foreground">{summary}</p>

                        {metric.activeWeekdays && metric.activeWeekdays.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            {metric.activeWeekdays.map((day) => (
                              <Badge key={day} variant="secondary" className="text-[10px]">
                                {getWeekdayName(day, language)}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Row Controls */}
                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border pt-2.5 sm:border-t-0 sm:pt-0">
                      <Switch
                        checked={metric.active}
                        onCheckedChange={(v) => void handleToggleMetricActive(metric, v)}
                        ariaLabel={t('metricBuilder.fields.active')}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === 0}
                        onClick={() => void moveMetricByIndex(idx, idx - 1)}
                        title={t('common.moveUp')}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === metrics.length - 1}
                        onClick={() => void moveMetricByIndex(idx, idx + 1)}
                        title={t('common.moveDown')}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        asChild
                        title={t('metricDetail.title')}
                      >
                        <Link to={`/goals/${goal.id}/metrics/${metric.id}`}>
                          <BarChart3 className="h-4 w-4" />
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingMetric(metric);
                          setMetricModalOpen(true);
                        }}
                        title={t('common.edit')}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleDeleteMetric(metric)}
                        title={t('common.delete')}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <GoalFormModal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        editingGoal={goal}
        onSave={handleSaveGoal}
      />

      <MetricBuilderModal
        open={metricModalOpen}
        onClose={() => setMetricModalOpen(false)}
        existingMetrics={metrics}
        editingMetric={editingMetric}
        onSave={handleSaveMetric}
      />
    </div>
  );
}
