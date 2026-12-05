import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AppLanguage, AppSettings, CalendarSystem, ThemeMode } from '@/core/types/models';

interface SettingsState extends AppSettings {
  setLanguage: (language: AppLanguage) => void;
  setCalendar: (calendar: CalendarSystem) => void;
  setTheme: (theme: ThemeMode) => void;
  setPersianDigits: (enabled: boolean) => void;
  setReminder: (enabled: boolean, time?: string) => void;
  toggleSidebar: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      language: 'fa',
      calendar: 'jalali',
      theme: 'system',
      persianDigits: true,
      reminderEnabled: false,
      reminderTime: '22:00',
      sidebarCollapsed: false,

      setLanguage: (language) =>
        set({
          language,
          // Default calendar follows language choice smoothly, while remaining independently switchable
          calendar: language === 'fa' ? 'jalali' : 'gregorian',
          persianDigits: language === 'fa',
        }),
      setCalendar: (calendar) => set({ calendar }),
      setTheme: (theme) => set({ theme }),
      setPersianDigits: (persianDigits) => set({ persianDigits }),
      setReminder: (reminderEnabled, time) =>
        set((state) => ({
          reminderEnabled,
          reminderTime: time ?? state.reminderTime,
        })),
      toggleSidebar: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
    }),
    {
      name: 'target-settings-v1',
    },
  ),
);
