/**
 * @module core/lockScreenWidget
 * Lock-screen Media Session widget + Screen Wake Lock helper.
 * Uses a gentle non-silent lo-fi sine carrier so Android/Chromium/iOS keep
 * lock-screen & notification-tray controls active when enabled.
 */

import { logEvent } from './errorLogger';
import { assetUrl } from './paths';

export type LockScreenStatus = 'off' | 'active' | 'needs-gesture';

function createCarrierWavDataUrl(): string {
  const sampleRate = 11025;
  const durationSec = 4;
  const numSamples = sampleRate * durationSec;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const breathe = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.25 * t);
    const tone =
      0.55 * Math.sin(2 * Math.PI * 110 * t) +
      0.3 * Math.sin(2 * Math.PI * 165 * t) +
      0.15 * Math.sin(2 * Math.PI * 220 * t);
    const val = Math.round(tone * breathe * 2600);
    view.setInt16(
      44 + i * 2,
      Math.max(-32767, Math.min(32767, val)),
      true
    );
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function resolveAbsoluteAssetUrl(relativePath: string): string {
  const rel = assetUrl(relativePath);
  if (typeof window === 'undefined') return rel;
  try {
    return new URL(rel, window.location.href).href;
  } catch {
    return rel;
  }
}

export interface LockScreenPayload {
  title: string;
  subtitle: string;
  statusLine: string;
  isPlaying?: boolean;
}

export interface LockScreenHandlers {
  onToggle?: () => void;
  onCheer?: () => void;
  onQuickWater?: () => void;
}

class LockScreenWidgetManager {
  private audio: HTMLAudioElement | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private active = false;
  private status: LockScreenStatus = 'off';
  private lastPayload: LockScreenPayload | null = null;
  private handlers: LockScreenHandlers = {};
  private listeners = new Set<(status: LockScreenStatus) => void>();

  private setStatus(next: LockScreenStatus) {
    this.status = next;
    this.listeners.forEach((fn) => fn(next));
  }

  getStatus(): LockScreenStatus {
    return this.status;
  }

  subscribeStatus(fn: (status: LockScreenStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => {
      this.listeners.delete(fn);
    };
  }

  isSessionActive(): boolean {
    return this.active && this.status === 'active';
  }

  private ensureAudio() {
    if (this.audio || typeof Audio === 'undefined') return;
    const el = new Audio(createCarrierWavDataUrl());
    el.loop = true;
    el.volume = 0.14;
    el.setAttribute('playsinline', 'true');
    this.audio = el;
  }

  setHandlers(handlers: LockScreenHandlers) {
    this.handlers = handlers;
    this.bindMediaActions();
  }

  private bindMediaActions() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    const safeBind = (action: MediaSessionAction, fn: () => void) => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        // unsupported key on this browser
      }
    };

    safeBind('play', () => {
      this.audio?.play().catch(() => {});
      ms.playbackState = 'playing';
      this.setStatus('active');
      this.handlers.onToggle?.();
    });
    safeBind('pause', () => {
      this.audio?.pause();
      ms.playbackState = 'paused';
      this.handlers.onToggle?.();
    });
    safeBind('stop', () => {
      this.disable();
    });
    safeBind('nexttrack', () => {
      this.handlers.onCheer?.();
    });
    safeBind('seekforward', () => {
      this.handlers.onCheer?.();
    });
    safeBind('previoustrack', () => {
      this.handlers.onQuickWater?.();
    });
    safeBind('seekbackward', () => {
      this.handlers.onQuickWater?.();
    });
  }

  async enable(payload: LockScreenPayload): Promise<boolean> {
    this.ensureAudio();
    this.active = true;
    this.lastPayload = payload;
    this.bindMediaActions();
    this.applyMetadata(payload);

    if (this.audio) {
      try {
        await this.audio.play();
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState =
            payload.isPlaying === false ? 'paused' : 'playing';
          if (typeof navigator.mediaSession.setPositionState === 'function') {
            try {
              navigator.mediaSession.setPositionState({
                duration: 120,
                playbackRate: 1,
                position: 0,
              });
            } catch {
              // ignore
            }
          }
        }
        this.setStatus('active');
        return true;
      } catch {
        this.setStatus('needs-gesture');
        logEvent(
          'info',
          'core/lockScreenWidget',
          'MediaSession audio awaiting first user gesture'
        );
        return false;
      }
    }
    this.setStatus('needs-gesture');
    return false;
  }

  async rearmIfNeeded(payload?: LockScreenPayload): Promise<boolean> {
    const p = payload ?? this.lastPayload;
    if (!p) return false;
    return this.enable(p);
  }

  disable() {
    this.active = false;
    this.setStatus('off');
    if (this.audio) {
      this.audio.pause();
    }
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'none';
      } catch {
        // ignore
      }
    }
    this.releaseWakeLock().catch(() => {});
  }

  private applyMetadata(payload: LockScreenPayload) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: payload.title,
        artist: payload.subtitle,
        album: payload.statusLine,
        artwork: [
          {
            src: resolveAbsoluteAssetUrl('pwa-192x192.png'),
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: resolveAbsoluteAssetUrl('pwa-512x512.png'),
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      });
      navigator.mediaSession.playbackState =
        payload.isPlaying === false ? 'paused' : 'playing';
    } catch {
      // ignore
    }
  }

  updateMetadata(payload: LockScreenPayload) {
    this.lastPayload = payload;
    if (!this.active) return;
    this.applyMetadata(payload);
  }

  async requestWakeLock(): Promise<boolean> {
    try {
      if ('wakeLock' in navigator) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  async releaseWakeLock() {
    try {
      if (this.wakeLock) {
        await this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch {
      // ignore
    }
  }
}

export const lockScreenWidget = new LockScreenWidgetManager();
