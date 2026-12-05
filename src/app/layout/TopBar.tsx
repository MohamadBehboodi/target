import { useTranslation } from 'react-i18next';
import { Languages, Moon, Sun, Monitor, Target } from 'lucide-react';
import { Button, Badge } from '@/shared/ui';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import type { ThemeMode } from '@/core/types/models';

const THEME_CYCLE: ThemeMode[] = ['light', 'dark', 'system'];

export function TopBar() {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);

  const cycleTheme = () => {
    const currentIndex = THEME_CYCLE.indexOf(theme);
    const nextTheme = THEME_CYCLE[(currentIndex + 1) % THEME_CYCLE.length] ?? 'system';
    setTheme(nextTheme);
  };

  const toggleLanguage = () => {
    setLanguage(language === 'fa' ? 'en' : 'fa');
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-card/85 px-4 backdrop-blur-md md:px-6">
      {/* Mobile brand */}
      <div className="flex items-center gap-2.5 md:hidden">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Target className="h-4 w-4" />
        </div>
        <span className="text-base font-bold">{t('app.name')}</span>
      </div>

      {/* Desktop phase badge */}
      <div className="hidden items-center gap-2 md:flex">
        <Badge variant="default">{t('app.phaseBadge')}</Badge>
      </div>

      {/* Quick actions */}
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={toggleLanguage}
          aria-label={t('language.label')}
        >
          <Languages className="h-4 w-4" />
          <span className="text-xs font-semibold">{language === 'fa' ? 'EN' : 'فا'}</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={cycleTheme}
          aria-label={t('theme.label')}
          title={t(`theme.${theme}`)}
        >
          <ThemeIcon className="h-4 w-4" />
          <span className="hidden text-xs sm:inline">{t(`theme.${theme}`)}</span>
        </Button>
      </div>
    </header>
  );
}
