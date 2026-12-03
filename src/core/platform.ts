/**
 * @module core/platform
 * Runtime environment detection for Web PWA vs Capacitor native Android WebView.
 * Keeps PWA service-worker prompts disabled inside native APK containers while
 * preserving full offline IndexedDB and Web Audio behavior.
 */

export interface RuntimeInfo {
  isNativeCapacitor: boolean;
  platform: 'android' | 'ios' | 'web';
  isStandalonePWA: boolean;
  isOnline: boolean;
  hasServiceWorker: boolean;
  hasNotificationApi: boolean;
  hasMediaSession: boolean;
}

interface CapacitorBridgeWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
  };
}

/**
 * Returns `true` when running inside a Capacitor native shell (e.g., Android APK).
 */
export function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as CapacitorBridgeWindow).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function') {
    try {
      return Boolean(cap.isNativePlatform());
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Returns `'android' | 'ios' | 'web'` for display in Diagnostics & runtime branching.
 */
export function getRuntimePlatform(): 'android' | 'ios' | 'web' {
  if (typeof window === 'undefined') return 'web';
  const cap = (window as unknown as CapacitorBridgeWindow).Capacitor;
  if (cap && typeof cap.getPlatform === 'function') {
    try {
      const p = cap.getPlatform();
      if (p === 'android' || p === 'ios') return p;
    } catch {
      // fall through
    }
  }
  return 'web';
}

/**
 * Collects live capability flags for the Settings -> Diagnostics panel.
 */
export function getRuntimeDiagnostics(): RuntimeInfo {
  if (typeof window === 'undefined') {
    return {
      isNativeCapacitor: false,
      platform: 'web',
      isStandalonePWA: false,
      isOnline: true,
      hasServiceWorker: false,
      hasNotificationApi: false,
      hasMediaSession: false,
    };
  }

  const native = isNativeCapacitor();
  const isStandalonePWA =
    !native &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  return {
    isNativeCapacitor: native,
    platform: getRuntimePlatform(),
    isStandalonePWA,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    hasServiceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    hasNotificationApi: 'Notification' in window,
    hasMediaSession: typeof navigator !== 'undefined' && 'mediaSession' in navigator,
  };
}
