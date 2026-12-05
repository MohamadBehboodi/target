import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Target, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui';
import { useSettingsStore } from '@/features/settings/useSettingsStore';
import { NAV_ITEMS } from './navItems';

export function Sidebar() {
  const { t } = useTranslation();
  const collapsed = useSettingsStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useSettingsStore((s) => s.toggleSidebar);

  return (
    <aside
      className={cn(
        'hidden md:flex md:flex-col border-e border-border bg-card transition-[width] duration-200 shrink-0',
        collapsed ? 'w-[76px]' : 'w-64',
      )}
    >
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-border px-4">
        <div className={cn('flex items-center gap-3 overflow-hidden', collapsed && 'justify-center w-full')}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Target className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-base font-bold leading-tight">{t('app.name')}</p>
              <p className="truncate text-[11px] text-muted-foreground">Personal KPI Engine</p>
            </div>
          )}
        </div>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 space-y-1.5 p-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              title={collapsed ? t(item.labelKey) : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  collapsed && 'justify-center px-0',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Collapse toggle */}
      <div className="border-t border-border p-3">
        <Button
          variant="ghost"
          size={collapsed ? 'icon' : 'default'}
          onClick={toggleSidebar}
          className={cn('w-full', !collapsed && 'justify-start')}
          aria-label={collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
        >
          {collapsed ? (
            <PanelRightOpen className="h-4 w-4" />
          ) : (
            <>
              <PanelRightClose className="h-4 w-4" />
              <span className="text-xs">{t('nav.collapseSidebar')}</span>
            </>
          )}
        </Button>
      </div>
    </aside>
  );
}
