import { playSuccessChime } from './sfx';
import { assetUrl } from './paths';

export interface InAppToast {
  id: number;
  title: string;
  body: string;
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

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendAppNotification(title: string, body: string) {
  emitInAppToast(title, body);
  playSuccessChime();

  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: assetUrl('pwa-192x192.png'),
          badge: assetUrl('pwa-192x192.png'),
          tag: `lifeos-${Date.now()}`,
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: assetUrl('pwa-192x192.png'),
    });
    return true;
  } catch {
    return false;
  }
}
