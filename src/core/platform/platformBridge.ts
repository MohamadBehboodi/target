// Unified Platform Bridge Abstraction (Web/PWA, Capacitor Android/iOS, Tauri v2 Win/macOS)
// Keeps UI code 100% decoupled from native runtime APIs and avoids hard build coupling.

export type RuntimePlatform = 'web' | 'capacitor' | 'tauri';

interface TauriGlobalBridge {
  dialog?: {
    save?: (options: {
      defaultPath?: string;
      filters?: Array<{ name: string; extensions: string[] }>;
    }) => Promise<string | null>;
  };
  fs?: {
    writeTextFile?: (path: string, contents: string) => Promise<void>;
  };
  notification?: {
    isPermissionGranted?: () => Promise<boolean>;
    requestPermission?: () => Promise<'granted' | 'denied' | 'default'>;
    sendNotification?: (options: { title: string; body: string }) => void;
  };
}

interface CapacitorPluginsBridge {
  Filesystem?: {
    writeFile?: (options: {
      path: string;
      data: string;
      directory: string;
      encoding: string;
    }) => Promise<{ uri: string }>;
  };
  Share?: {
    share?: (options: {
      title?: string;
      text?: string;
      url?: string;
      dialogTitle?: string;
    }) => Promise<void>;
  };
  LocalNotifications?: {
    requestPermissions?: () => Promise<{ display: string }>;
    cancel?: (options: { notifications: Array<{ id: number }> }) => Promise<void>;
    schedule?: (options: {
      notifications: Array<{
        id: number;
        title: string;
        body: string;
        schedule: {
          on?: { hour: number; minute: number };
          at?: Date;
          repeats?: boolean;
          allowWhileIdle?: boolean;
        };
      }>;
    }) => Promise<void>;
  };
  Haptics?: {
    impact?: (options: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
    notification?: (options: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
  };
}

declare global {
  interface Window {
    __TAURI__?: TauriGlobalBridge;
    __TAURI_INTERNALS__?: unknown;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
      Plugins?: CapacitorPluginsBridge;
    };
  }
}

export function detectPlatform(): RuntimePlatform {
  if (typeof window === 'undefined') return 'web';
  if (window.__TAURI__ || window.__TAURI_INTERNALS__) return 'tauri';
  if (window.Capacitor?.isNativePlatform?.()) return 'capacitor';
  return 'web';
}

export const isTauri = (): boolean => detectPlatform() === 'tauri';
export const isCapacitor = (): boolean => detectPlatform() === 'capacitor';
export const isWeb = (): boolean => detectPlatform() === 'web';

export function parseTimeHHmm(timeHHmm: string): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeHHmm.trim());
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export interface PlatformBridge {
  readonly platform: RuntimePlatform;
  exportFile(filename: string, content: string, mimeType: string): Promise<boolean>;
  scheduleReminder(id: number, title: string, body: string, timeHHmm: string): Promise<boolean>;
  cancelReminder(id: number): Promise<void>;
  sendImmediateNotification(title: string, body: string): Promise<boolean>;
  triggerHaptic(type?: 'light' | 'medium' | 'success'): Promise<void>;
}

function triggerWebBlobDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

class AdaptivePlatformBridge implements PlatformBridge {
  get platform(): RuntimePlatform {
    return detectPlatform();
  }

  async exportFile(filename: string, content: string, mimeType: string): Promise<boolean> {
    const runtime = detectPlatform();

    // 1. Tauri v2 Desktop: Native Save Dialog + Filesystem plugin
    if (runtime === 'tauri') {
      const tauri = window.__TAURI__;
      if (tauri?.dialog?.save && tauri?.fs?.writeTextFile) {
        const ext = filename.includes('.') ? filename.split('.').pop() ?? 'txt' : 'txt';
        const targetPath = await tauri.dialog.save({
          defaultPath: filename,
          filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
        });
        if (!targetPath) return false;
        await tauri.fs.writeTextFile(targetPath, content);
        return true;
      }
    }

    // 2. Capacitor Mobile (Android / iOS): Write to Cache + OS Share Sheet
    if (runtime === 'capacitor') {
      const plugins = window.Capacitor?.Plugins;
      if (plugins?.Filesystem?.writeFile && plugins?.Share?.share) {
        try {
          const result = await plugins.Filesystem.writeFile({
            path: filename,
            data: content,
            directory: 'CACHE',
            encoding: 'utf8',
          });
          await plugins.Share.share({
            title: filename,
            url: result.uri,
            dialogTitle: filename,
          });
          return true;
        } catch {
          // Fall through to web blob download if unavailable
        }
      }
    }

    // 3. Web / PWA fallback
    triggerWebBlobDownload(filename, content, mimeType);
    return true;
  }

  async scheduleReminder(
    id: number,
    title: string,
    body: string,
    timeHHmm: string,
  ): Promise<boolean> {
    const parsed = parseTimeHHmm(timeHHmm);
    if (!parsed) return false;

    const runtime = detectPlatform();

    // 1. Capacitor Native Local Notifications (Android / iOS)
    if (runtime === 'capacitor') {
      const localNotif = window.Capacitor?.Plugins?.LocalNotifications;
      if (localNotif?.requestPermissions && localNotif?.schedule) {
        const perm = await localNotif.requestPermissions();
        if (perm.display !== 'granted') return false;
        await localNotif.cancel?.({ notifications: [{ id }] });
        await localNotif.schedule({
          notifications: [
            {
              id,
              title,
              body,
              schedule: {
                on: { hour: parsed.hour, minute: parsed.minute },
                repeats: true,
                allowWhileIdle: true,
              },
            },
          ],
        });
        return true;
      }
    }

    // 2. Tauri v2 Desktop Notification Permission (paired with in-app ReminderProvider)
    if (runtime === 'tauri') {
      const tauriNotif = window.__TAURI__?.notification;
      if (tauriNotif?.isPermissionGranted) {
        let granted = await tauriNotif.isPermissionGranted();
        if (!granted && tauriNotif.requestPermission) {
          granted = (await tauriNotif.requestPermission()) === 'granted';
        }
        return granted;
      }
    }

    // 3. Web / PWA Notification Permission (paired with ReminderProvider while app is open)
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        const permission = await Notification.requestPermission();
        return permission === 'granted';
      }
      return Notification.permission === 'granted';
    }

    return false;
  }

  async cancelReminder(id: number): Promise<void> {
    if (detectPlatform() === 'capacitor') {
      await window.Capacitor?.Plugins?.LocalNotifications?.cancel?.({
        notifications: [{ id }],
      });
    }
  }

  async sendImmediateNotification(title: string, body: string): Promise<boolean> {
    const runtime = detectPlatform();

    if (runtime === 'tauri') {
      const tauriNotif = window.__TAURI__?.notification;
      if (tauriNotif?.sendNotification) {
        let granted = (await tauriNotif.isPermissionGranted?.()) ?? false;
        if (!granted && tauriNotif.requestPermission) {
          granted = (await tauriNotif.requestPermission()) === 'granted';
        }
        if (granted) {
          tauriNotif.sendNotification({ title, body });
          return true;
        }
      }
    }

    if (runtime === 'capacitor') {
      const localNotif = window.Capacitor?.Plugins?.LocalNotifications;
      if (localNotif?.requestPermissions && localNotif?.schedule) {
        const perm = await localNotif.requestPermissions();
        if (perm.display === 'granted') {
          await localNotif.schedule({
            notifications: [
              {
                id: 9999,
                title,
                body,
                schedule: { at: new Date(Date.now() + 1000) },
              },
            ],
          });
          return true;
        }
      }
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      let permission = Notification.permission;
      if (permission === 'default') {
        permission = await Notification.requestPermission();
      }
      if (permission === 'granted') {
        new Notification(title, {
          body,
          icon: '/icons/icon-192.png',
        });
        return true;
      }
    }

    return false;
  }

  async triggerHaptic(type: 'light' | 'medium' | 'success' = 'light'): Promise<void> {
    if (detectPlatform() === 'capacitor') {
      const haptics = window.Capacitor?.Plugins?.Haptics;
      if (haptics) {
        if (type === 'success' && haptics.notification) {
          await haptics.notification({ type: 'SUCCESS' });
          return;
        }
        if (haptics.impact) {
          await haptics.impact({ style: type === 'medium' ? 'MEDIUM' : 'LIGHT' });
          return;
        }
      }
    }

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const pattern = type === 'success' ? [15, 30, 15] : type === 'medium' ? 20 : 10;
      navigator.vibrate(pattern);
    }
  }
}

export const platformBridge: PlatformBridge = new AdaptivePlatformBridge();
