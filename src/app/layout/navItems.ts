import {
  LayoutDashboard,
  ClipboardCheck,
  FolderKanban,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export interface NavItemConfig {
  path: string;
  labelKey: string;
  icon: LucideIcon;
  end?: boolean;
}

export const NAV_ITEMS: NavItemConfig[] = [
  {
    path: '/',
    labelKey: 'nav.dashboard',
    icon: LayoutDashboard,
    end: true,
  },
  {
    path: '/log',
    labelKey: 'nav.dailyLog',
    icon: ClipboardCheck,
  },
  {
    path: '/goals',
    labelKey: 'nav.goals',
    icon: FolderKanban,
  },
  {
    path: '/settings',
    labelKey: 'nav.settings',
    icon: Settings,
  },
];
