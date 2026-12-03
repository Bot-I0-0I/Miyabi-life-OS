/**
 * @module core/notifications
 * Multi-channel notification dispatcher supporting in-app toast banners,
 * Service Worker notifications (PWA / mobile tray), and standard Web Notifications.
 */

import { logEvent } from './errorLogger';
import { assetUrl } from './paths';
import { playSuccessChime } from './sfx';

export interface InAppToast {
  id: number;
  title: string;
  body: string;
}

export interface NotificationDiagnostics {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  inIframe: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  hasServiceWorker: boolean;
}

type ToastListener = (toast: InAppToast) => void;
const listeners = new Set<ToastListener>();

export function subscribeInAppToasts(fn: ToastListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitInAppToast(title: string, body: string) {
  const toast: InAppToast = { id: Date.now() + Math.random(), title, body };
  listeners.forEach((fn) => fn(toast));
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

/**
 * Inspects permission, iframe embedding, iOS standalone state, and Service Worker support.
 */
export function getNotificationDiagnostics(): NotificationDiagnostics {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      inIframe: false,
      isStandalone: false,
      isIOS: false,
      hasServiceWorker: false,
    };
  }
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const isIOS = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());

  return {
    supported: isNotificationSupported(),
    permission: getNotificationPermission(),
    inIframe,
    isStandalone,
    isIOS,
    hasServiceWorker: 'serviceWorker' in navigator,
  };
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch (err) {
    logEvent(
      'warn',
      'core/notifications',
      err instanceof Error ? err.message : 'Notification permission request failed'
    );
    return Notification.permission;
  }
}

/**
 * Fires an in-app toast + chime immediately and attempts OS tray delivery via
 * PWA Service Worker first, then Window Notification fallback.
 */
export async function sendAppNotification(
  title: string,
  body: string,
  options?: { url?: string }
): Promise<{ deliveredOS: boolean; channel: 'service-worker' | 'window' | 'in-app-only' }> {
  emitInAppToast(title, body);
  playSuccessChime();

  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return { deliveredOS: false, channel: 'in-app-only' };
  }

  const iconUrl = assetUrl('pwa-192x192.png');
  const targetUrl = options?.url ?? './?tab=progress';

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: iconUrl,
          badge: iconUrl,
          tag: `lifeos-${Date.now()}`,
          data: { url: targetUrl },
        });
        return { deliveredOS: true, channel: 'service-worker' };
      }
    }
  } catch (err) {
    logEvent(
      'warn',
      'core/notifications',
      err instanceof Error ? err.message : 'Service Worker notification fallback triggered'
    );
  }

  try {
    const notif = new Notification(title, {
      body,
      icon: iconUrl,
      tag: `lifeos-${Date.now()}`,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      notif.close();
    };
    return { deliveredOS: true, channel: 'window' };
  } catch {
    return { deliveredOS: false, channel: 'in-app-only' };
  }
}

export async function sendTestNotification(): Promise<{
  deliveredOS: boolean;
  channel: 'service-worker' | 'window' | 'in-app-only';
  message: string;
}> {
  const diag = getNotificationDiagnostics();
  if (diag.supported && diag.permission === 'default') {
    await requestNotificationPermission();
  }

  const res = await sendAppNotification(
    'Life OS Alert Test',
    'Miyabi says: Alerts & chime are active on this session!'
  );

  if (res.deliveredOS) {
    return {
      ...res,
      message:
        res.channel === 'service-worker'
          ? 'OS notification delivered via PWA Service Worker!'
          : 'OS notification delivered via Browser Notification API!',
    };
  }

  const after = getNotificationDiagnostics();
  if (after.inIframe) {
    return {
      ...res,
      message:
        'In-app toast shown! Embedded preview frames block OS notifications — open your GitHub Pages URL directly or install as PWA for tray alerts.',
    };
  }
  if (after.isIOS && !after.isStandalone) {
    return {
      ...res,
      message:
        'In-app toast shown! On iPhone/iPad, tap Share -> Add to Home Screen first for OS notifications.',
    };
  }
  if (after.permission === 'denied') {
    return {
      ...res,
      message:
        'In-app toast shown! Browser notifications are blocked in site settings — enable Notifications in site permissions for OS alerts.',
    };
  }
  return {
    ...res,
    message:
      'In-app toast & chime triggered! Grant browser alert permission to show system tray banners.',
  };
}
