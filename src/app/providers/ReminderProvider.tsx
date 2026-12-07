import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getTodayIso } from '@/core/calendar';
import { detectPlatform, platformBridge } from '@/core/platform/platformBridge';
import { useSettingsStore } from '@/features/settings/useSettingsStore';

const LAST_FIRED_STORAGE_KEY = 'target-reminder-last-fired-date';
export const DAILY_REMINDER_NOTIFICATION_ID = 1001;

interface ReminderProviderProps {
  children: ReactNode;
}

/**
 * Keeps daily local reminders synced on native mobile (Capacitor) and fires
 * in-app scheduled notifications on Web/PWA and Tauri Desktop when the reminder time arrives.
 */
export function ReminderProvider({ children }: ReminderProviderProps) {
  const { t } = useTranslation();
  const reminderEnabled = useSettingsStore((s) => s.reminderEnabled);
  const reminderTime = useSettingsStore((s) => s.reminderTime);

  useEffect(() => {
    if (!reminderEnabled) {
      void platformBridge.cancelReminder(DAILY_REMINDER_NOTIFICATION_ID);
      return;
    }

    if (detectPlatform() === 'capacitor') {
      void platformBridge.scheduleReminder(
        DAILY_REMINDER_NOTIFICATION_ID,
        t('settings.reminder.notifTitle'),
        t('settings.reminder.notifBody'),
        reminderTime,
      );
      return;
    }

    const checkReminder = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentHHmm = `${hh}:${mm}`;
      if (currentHHmm !== reminderTime) return;

      const todayIso = getTodayIso(now);
      try {
        if (localStorage.getItem(LAST_FIRED_STORAGE_KEY) === todayIso) return;
        localStorage.setItem(LAST_FIRED_STORAGE_KEY, todayIso);
      } catch {
        // Ignore storage restrictions
      }

      void platformBridge.sendImmediateNotification(
        t('settings.reminder.notifTitle'),
        t('settings.reminder.notifBody'),
      );
    };

    checkReminder();
    const timer = window.setInterval(checkReminder, 30_000);
    return () => window.clearInterval(timer);
  }, [reminderEnabled, reminderTime, t]);

  return <>{children}</>;
}
