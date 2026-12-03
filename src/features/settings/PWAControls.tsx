/**
 * @module features/settings/PWAControls
 * Progressive Web App install guide, service-worker update prompt, and offline status banner.
 * Automatically disables browser-only install guides and SW reload banners when running
 * inside Capacitor native Android containers while keeping hooks in unconditional order.
 */

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, RefreshCw, Smartphone, WifiOff, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { isNativeCapacitor } from '../../core';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * Listens for Chromium `beforeinstallprompt` and `appinstalled` lifecycle events.
 */
export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(Boolean(isStandalone));

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  // Inside native Android APK shell, hide web PWA install instructions
  if (isNativeCapacitor()) {
    return compact ? null : (
      <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        Running inside Android App Shell
      </div>
    );
  }

  if (isInstalled) {
    return compact ? null : (
      <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        Installed as Standalone Mobile App
      </div>
    );
  }

  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl neon-btn px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          {compact ? 'Install' : 'Install Mobile App'}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#E4E1D8] dark:border-slate-700 bg-[#FBF9F6] dark:bg-[#0D0E1A] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-blue-600 transition-colors whitespace-nowrap shrink-0"
        >
          <Smartphone className="h-3.5 w-3.5 text-blue-700 dark:text-sky-300" />
          {compact ? 'Mobile App' : isIOS ? 'Install on iPhone' : 'Mobile Install Guide'}
        </button>
      )}

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto"
            onClick={() => setShowGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
          >
            <div
              className="w-full max-w-md max-h-[90dvh] overflow-y-auto anime-card p-5 shadow-2xl space-y-4 my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3
                  id="pwa-install-guide-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-50"
                >
                  Install Life OS on Your Phone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3">
                  <div className="font-bold text-blue-700 dark:text-sky-300 mb-1">
                    1. Open Directly in Mobile Browser
                  </div>
                  Open the app link directly in <strong>Chrome (Android)</strong> or{' '}
                  <strong>Safari (iPhone)</strong> outside any preview frame.
                </div>

                <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3">
                  <div className="font-bold text-slate-900 dark:text-slate-100 mb-1">
                    2. Android (Chrome / Edge / Samsung)
                  </div>
                  Tap the <strong>⋮ menu</strong> (top-right) →{' '}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </div>

                <div className="rounded-xl border border-[#E4E1D8] dark:border-slate-800 bg-[#FBF9F6] dark:bg-[#0D0E1A] p-3">
                  <div className="font-bold text-slate-900 dark:text-slate-100 mb-1">
                    3. iPhone / iPad (Safari)
                  </div>
                  Tap the <strong>Share</strong> button (bottom bar) →{' '}
                  <strong>Add to Home Screen</strong>.
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] rounded-xl neon-btn font-bold text-sm"
              >
                Got It
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function PWAUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  // Never show SW update reload prompt inside native Android Capacitor container
  if (isNativeCapacitor() || !needRefresh) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 lg:left-auto lg:w-80 z-50 flex items-center gap-3 anime-card neon-frame p-3.5 shadow-2xl">
      <RefreshCw className="h-4 w-4 text-blue-700 dark:text-sky-300 shrink-0" />
      <p className="flex-1 text-xs text-slate-700 dark:text-slate-200">
        A fresh update is ready for Life OS.
      </p>
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="rounded-lg neon-btn px-3 py-1.5 text-xs font-bold whitespace-nowrap"
      >
        Update
      </button>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed top-16 right-4 z-40 inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/90 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200 shadow-lg">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline Mode — Local data active</span>
    </div>
  );
}
