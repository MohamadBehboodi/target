// Platform Bridge Abstraction (Web / PWA / Capacitor / Tauri)
// Keeps UI code completely decoupled from native runtime checks.

export type RuntimePlatform = 'web' | 'capacitor' | 'tauri';

declare global {
  interface Window {
    __TAURI__?: unknown;
    __TAURI_INTERNALS__?: unknown;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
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

export interface PlatformBridge {
  readonly platform: RuntimePlatform;
  exportFile(filename: string, content: string, mimeType: string): Promise<void>;
  scheduleReminder(id: number, title: string, body: string, timeHHmm: string): Promise<boolean>;
  triggerHaptic(type?: 'light' | 'medium' | 'success'): Promise<void>;
}

class WebPlatformBridge implements PlatformBridge {
  get platform(): RuntimePlatform {
    return detectPlatform();
  }

  async exportFile(filename: string, content: string, mimeType: string): Promise<void> {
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

  async scheduleReminder(
    _id: number,
    _title: string,
    _body: string,
    _timeHHmm: string,
  ): Promise<boolean> {
    // Native scheduling will be connected in Phase 6 (Capacitor Local Notifications & Tauri)
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        const permission = await Notification.requestPermission();
        return permission === 'granted';
      }
      return Notification.permission === 'granted';
    }
    return false;
  }

  async triggerHaptic(type: 'light' | 'medium' | 'success' = 'light'): Promise<void> {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const pattern = type === 'success' ? [15, 30, 15] : type === 'medium' ? 20 : 10;
      navigator.vibrate(pattern);
    }
  }
}

export const platformBridge: PlatformBridge = new WebPlatformBridge();
