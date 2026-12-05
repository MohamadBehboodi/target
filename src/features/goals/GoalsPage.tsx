import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  GripVertical,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge, Button, Card, CardContent, GoalIcon } from '@/shared/ui';
import { db, goalRepository } from '@/core/storage';
import {
  exportGoalTemplate,
  importGoalTemplate,
  loadHealthyLifestyleSeed,
  validateGoalTemplate,
} from '@/core/seeds';
import { platformBridge } from '@/core/platform/platformBridge';
import type { Goal } from '@/core/types/models';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { formatNumber } from '@/shared/utils/formatters';
import { GoalFormModal, type GoalFormValues } from './GoalFormModal';

export function GoalsPage() {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const persianDigits = useSettingsStore((s) => s.persianDigits);

  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const data = useLiveQuery(async () => {
    const [allGoals, allMetrics] = await Promise.all([
      db.goals.orderBy('order').toArray(),
      db.metrics.toArray(),
    ]);
    const metricCounts: Record<string, number> = {};
    for (const m of allMetrics) {
      if (m.active) {
        metricCounts[m.goalId] = (metricCounts[m.goalId] ?? 0) + 1;
      }
    }
    return { allGoals, metricCounts };
  }, []);

  const allGoals = data?.allGoals ?? [];
  const metricCounts = data?.metricCounts ?? {};
  const visibleGoals = allGoals.filter((g) => (tab === 'archived' ? g.archived : !g.archived));
  const activeCount = allGoals.filter((g) => !g.archived).length;
  const archivedCount = allGoals.filter((g) => g.archived).length;

  const fmt = (n: number) => formatNumber(n, { usePersianDigits: persianDigits });
  const DetailArrow = language === 'fa' ? ChevronLeft : ChevronRight;

  const openCreateModal = () => {
    setEditingGoal(null);
    setModalOpen(true);
  };

  const openEditModal = (goal: Goal) => {
    setEditingGoal(goal);
    setModalOpen(true);
  };

  const handleSaveGoal = async (values: GoalFormValues) => {
    if (editingGoal) {
      await goalRepository.update(editingGoal.id, values);
      setFeedback({ type: 'success', text: t('goals.feedback.updated') });
    } else {
      await goalRepository.create(values);
      setFeedback({ type: 'success', text: t('goals.feedback.created') });
    }
  };

  const handleLoadSeed = async () => {
    try {
      const res = await loadHealthyLifestyleSeed({ skipIfTitleExists: true });
      setFeedback({
        type: 'success',
        text: res.skippedExisting
          ? t('settings.seedAlreadyExistsMsg')
          : t('settings.seedLoadedMsg'),
      });
      setTab('active');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Seed failed',
      });
    }
  };

  const handleExportTemplate = async (goal: Goal) => {
    try {
      const template = await exportGoalTemplate(goal.id);
      const safeFilename = `${goal.title.replace(/[^\p{L}\p{N}_-]+/gu, '_')}_template.json`;
      await platformBridge.exportFile(
        safeFilename,
        JSON.stringify(template, null, 2),
        'application/json;charset=utf-8',
      );
      setFeedback({ type: 'success', text: t('goals.feedback.exported') });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Export failed',
      });
    }
  };

  const handleImportTemplateFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!validateGoalTemplate(parsed)) {
        throw new Error(t('goals.feedback.invalidTemplate'));
      }
      await importGoalTemplate(parsed, { skipIfTitleExists: false });
      setFeedback({ type: 'success', text: t('goals.feedback.imported') });
      setTab('active');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : t('goals.feedback.invalidTemplate'),
      });
    }
  };

  const handleArchiveToggle = async (goal: Goal) => {
    await goalRepository.archive(goal.id, !goal.archived);
  };

  const handleDelete = async (goal: Goal) => {
    const confirmed = window.confirm(
      t('goals.confirmDelete', { title: goal.title }),
    );
    if (!confirmed) return;
    await goalRepository.delete(goal.id);
    setFeedback({ type: 'success', text: t('goals.feedback.deleted') });
  };

  const moveGoalByIndex = async (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= visibleGoals.length || fromIdx === toIdx) return;
    const reorderedVisible = [...visibleGoals];
    const [moved] = reorderedVisible.splice(fromIdx, 1);
    if (!moved) return;
    reorderedVisible.splice(toIdx, 0, moved);

    const others = allGoals.filter((g) => (tab === 'archived' ? !g.archived : g.archived));
    const finalOrderIds =
      tab === 'active'
        ? [...reorderedVisible.map((g) => g.id), ...others.map((g) => g.id)]
        : [...others.map((g) => g.id), ...reorderedVisible.map((g) => g.id)];

    await goalRepository.reorder(finalOrderIds);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t('goals.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('goals.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportTemplateFile(e)}
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            <span>{t('goals.actions.importJson')}</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleLoadSeed()}>
            <Sparkles className="h-4 w-4" />
            <span>{t('goals.actions.loadSeed')}</span>
          </Button>
          <Button type="button" size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            <span>{t('goals.actions.newGoal')}</span>
          </Button>
        </div>
      </div>

      {/* Feedback banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-success/40 bg-success/10 text-success'
              : 'border-destructive/40 bg-destructive/10 text-destructive'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold opacity-75 hover:opacity-100"
          >
            ×
          </button>
        </div>
      )}

      {/* Active / Archived Tabs */}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === 'active' ? 'default' : 'outline'}
          onClick={() => setTab('active')}
        >
          {t('goals.tabs.active')} ({fmt(activeCount)})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'archived' ? 'default' : 'outline'}
          onClick={() => setTab('archived')}
        >
          {t('goals.tabs.archived')} ({fmt(archivedCount)})
        </Button>
      </div>

      {/* Goals list or Empty State */}
      {visibleGoals.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-4 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Sparkles className="h-7 w-7" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h2 className="text-lg font-semibold">
                {tab === 'archived' ? t('goals.emptyArchivedTitle') : t('goals.emptyActiveTitle')}
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {tab === 'archived' ? t('goals.emptyArchivedDesc') : t('goals.emptyActiveDesc')}
              </p>
            </div>
            {tab === 'active' && (
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" onClick={() => void handleLoadSeed()}>
                  <Sparkles className="h-4 w-4" />
                  <span>{t('goals.actions.loadSeed')}</span>
                </Button>
                <Button type="button" variant="outline" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  <span>{t('goals.actions.newGoal')}</span>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleGoals.map((goal, idx) => {
            const mCount = metricCounts[goal.id] ?? 0;
            return (
              <Card
                key={goal.id}
                draggable
                onDragStart={() => setDraggingId(goal.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (!draggingId || draggingId === goal.id) return;
                  const fromIdx = visibleGoals.findIndex((g) => g.id === draggingId);
                  if (fromIdx !== -1) void moveGoalByIndex(fromIdx, idx);
                  setDraggingId(null);
                }}
                onDragEnd={() => setDraggingId(null)}
                className={`overflow-hidden transition-shadow hover:shadow-md ${
                  draggingId === goal.id ? 'opacity-60 ring-2 ring-primary' : ''
                }`}
              >
                {/* Top theme color strip */}
                <div className="h-1.5 w-full" style={{ backgroundColor: goal.color }} />

                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-1 hidden cursor-grab text-muted-foreground/60 sm:block">
                        <GripVertical className="h-4 w-4" />
                      </div>
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                        style={{ backgroundColor: goal.color }}
                      >
                        <GoalIcon name={goal.icon} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <Link
                          to={`/goals/${goal.id}`}
                          className="block truncate text-base font-bold hover:text-primary"
                        >
                          {goal.title}
                        </Link>
                        {goal.description && (
                          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                            {goal.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <Badge variant="secondary" className="shrink-0 tabular-nums">
                      {t('goals.metricsBadge', { total: fmt(mCount) })}
                    </Badge>
                  </div>

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === 0}
                        onClick={() => void moveGoalByIndex(idx, idx - 1)}
                        title={t('common.moveUp')}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={idx === visibleGoals.length - 1}
                        onClick={() => void moveGoalByIndex(idx, idx + 1)}
                        title={t('common.moveDown')}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditModal(goal)}
                        title={t('common.edit')}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleExportTemplate(goal)}
                        title={t('goals.actions.exportJson')}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleArchiveToggle(goal)}
                        title={goal.archived ? t('goals.actions.restore') : t('goals.actions.archive')}
                      >
                        {goal.archived ? (
                          <ArchiveRestore className="h-4 w-4" />
                        ) : (
                          <Archive className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleDelete(goal)}
                        title={t('common.delete')}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/goals/${goal.id}`}>
                        <span>{t('goals.actions.manageMetrics')}</span>
                        <DetailArrow className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <GoalFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingGoal={editingGoal}
        onSave={handleSaveGoal}
      />
    </div>
  );
}
