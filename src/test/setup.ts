/**
 * @module test/setup
 * Global Vitest environment bootstrap:
 * 1. Polyfills IndexedDB via fake-indexeddb BEFORE Dexie modules load.
 * 2. Registers @testing-library/jest-dom matchers and browser API stubs.
 * 3. Resets Dexie tables, localStorage, and ring-buffer logs between test cases.
 */

import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { clearErrorLogs, db } from '../core';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}));

if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  }

  if (typeof window.ResizeObserver === 'undefined') {
    window.ResizeObserver = class ResizeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    };
  }

  if (typeof HTMLCanvasElement !== 'undefined') {
    HTMLCanvasElement.prototype.getContext = vi.fn(
      () =>
        ({
          clearRect: vi.fn(),
          drawImage: vi.fn(),
          fillRect: vi.fn(),
          getImageData: vi.fn(() => ({
            data: new Uint8ClampedArray(16),
            width: 2,
            height: 2,
          })),
          putImageData: vi.fn(),
        }) as unknown as CanvasRenderingContext2D
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  }

  if (typeof HTMLMediaElement !== 'undefined') {
    HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
    HTMLMediaElement.prototype.pause = vi.fn();
  }

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn(() => Promise.resolve()),
        readText: vi.fn(() => Promise.resolve('')),
      },
    });
  }
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  if (typeof window !== 'undefined') {
    window.localStorage.clear();
  }
  clearErrorLogs();
});

afterEach(() => {
  cleanup();
});
