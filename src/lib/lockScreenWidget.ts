// Lock-screen Media Session widget + Screen Wake Lock helper
import { assetUrl } from './paths';

function createSilentWavDataUrl(): string {
  // 1-second silent 8kHz mono PCM WAV
  const sampleRate = 8000;
  const numSamples = sampleRate;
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

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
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
  private handlers: LockScreenHandlers = {};

  private ensureAudio() {
    if (this.audio || typeof Audio === 'undefined') return;
    const el = new Audio(createSilentWavDataUrl());
    el.loop = true;
    el.volume = 0.001;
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
    try {
      ms.setActionHandler('play', () => {
        this.audio?.play().catch(() => {});
        ms.playbackState = 'playing';
        this.handlers.onToggle?.();
      });
      ms.setActionHandler('pause', () => {
        ms.playbackState = 'paused';
        this.handlers.onToggle?.();
      });
      ms.setActionHandler('nexttrack', () => {
        this.handlers.onCheer?.();
      });
      ms.setActionHandler('previoustrack', () => {
        this.handlers.onQuickWater?.();
      });
    } catch {
      // Some browsers restrict specific action keys
    }
  }

  async enable(payload: LockScreenPayload): Promise<boolean> {
    this.ensureAudio();
    this.active = true;
    this.updateMetadata(payload);
    this.bindMediaActions();

    if (this.audio) {
      try {
        await this.audio.play();
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState =
            payload.isPlaying === false ? 'paused' : 'playing';
        }
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  disable() {
    this.active = false;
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

  updateMetadata(payload: LockScreenPayload) {
    if (!this.active) return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: payload.title,
        artist: payload.subtitle,
        album: payload.statusLine,
        artwork: [
          { src: assetUrl('pwa-192x192.png'), sizes: '192x192', type: 'image/png' },
          { src: assetUrl('pwa-512x512.png'), sizes: '512x512', type: 'image/png' },
        ],
      });
      navigator.mediaSession.playbackState =
        payload.isPlaying === false ? 'paused' : 'playing';
    } catch {
      // ignore
    }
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
