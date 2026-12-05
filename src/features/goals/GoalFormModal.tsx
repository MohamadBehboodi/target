import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, GoalIcon, GOAL_ICON_NAMES, Input, Modal, Textarea } from '@/shared/ui';
import type { Goal } from '@/core/types/models';
import { GOAL_COLORS } from './goalConstants';

export interface GoalFormValues {
  title: string;
  description: string;
  icon: string;
  color: string;
}

interface GoalFormModalProps {
  open: boolean;
  onClose: () => void;
  editingGoal?: Goal | null;
  onSave: (values: GoalFormValues) => Promise<void>;
}

export function GoalFormModal({ open, onClose, editingGoal, onSave }: GoalFormModalProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('Target');
  const [color, setColor] = useState<string>(GOAL_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingGoal) {
      setTitle(editingGoal.title);
      setDescription(editingGoal.description ?? '');
      setIcon(editingGoal.icon);
      setColor(editingGoal.color);
    } else {
      setTitle('');
      setDescription('');
      setIcon('Target');
      setColor(GOAL_COLORS[0]);
    }
    setError(null);
  }, [open, editingGoal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t('goals.form.titleRequired'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        icon,
        color,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save goal');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={editingGoal ? t('goals.form.editTitle') : t('goals.form.createTitle')}
      description={t('goals.form.subtitle')}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="goal-editor-form" disabled={saving}>
            {saving ? t('common.saving') : t('common.save')}
          </Button>
        </>
      }
    >
      <form id="goal-editor-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        {/* Live Goal Card Header Preview */}
        <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/25 p-3.5">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
            style={{ backgroundColor: color }}
          >
            <GoalIcon name={icon} className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">
              {title.trim() || t('goals.form.previewTitle')}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {description.trim() || t('goals.form.previewDesc')}
            </p>
          </div>
        </div>

        {/* Title */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium">{t('goals.form.titleLabel')}</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('goals.form.titlePlaceholder')}
            autoFocus
          />
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium">{t('goals.form.descLabel')}</label>
          <Textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('goals.form.descPlaceholder')}
          />
        </div>

        {/* Color picker */}
        <div className="space-y-2">
          <label className="text-xs font-medium">{t('goals.form.colorLabel')}</label>
          <div className="flex flex-wrap gap-2">
            {GOAL_COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                aria-label={swatch}
                className={`h-8 w-8 rounded-full transition-transform ${
                  color === swatch
                    ? 'scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-card'
                    : 'hover:scale-105'
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        </div>

        {/* Icon picker */}
        <div className="space-y-2">
          <label className="text-xs font-medium">{t('goals.form.iconLabel')}</label>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
            {GOAL_ICON_NAMES.map((iconName) => {
              const active = icon === iconName;
              return (
                <button
                  key={iconName}
                  type="button"
                  onClick={() => setIcon(iconName)}
                  title={iconName}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                    active
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground'
                  }`}
                >
                  <GoalIcon name={iconName} className="h-4 w-4" />
                </button>
              );
            })}
          </div>
        </div>
      </form>
    </Modal>
  );
}
