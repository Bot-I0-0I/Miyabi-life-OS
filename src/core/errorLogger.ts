/**
 * @module core/errorLogger
 * Centralized ring-buffer diagnostics & error logging service.
 * Captures global runtime errors, unhandled promise rejections, React ErrorBoundary
 * crashes, and explicit module warnings/events for the Settings Diagnostics panel.
 */

export type LogLevel = 'error' | 'warn' | 'info';

export interface DiagnosticLogEntry {
  id: number;
  timestamp: number;
  isoTime: string;
  level: LogLevel;
  source: string;
  message: string;
  stack?: string;
  details?: Record<string, unknown>;
}

const MAX_LOG_ENTRIES = 250;
const CRITICAL_STORAGE_KEY = 'lifeos_recent_critical_errors_v1';
const MAX_PERSISTED_ERRORS = 20;

let nextId = 1;
let entries: DiagnosticLogEntry[] = loadPersistedCriticalErrors();
const listeners = new Set<() => void>();
let handlersInstalled = false;

/**
 * Restores up to MAX_PERSISTED_ERRORS recent critical errors from localStorage
 * so crash context survives a page reload without bloating IndexedDB.
 */
function loadPersistedCriticalErrors(): DiagnosticLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CRITICAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed
      .filter(
        (item): item is DiagnosticLogEntry =>
          Boolean(item) &&
          typeof item.timestamp === 'number' &&
          typeof item.message === 'string' &&
          typeof item.source === 'string'
      )
      .slice(-MAX_PERSISTED_ERRORS);
    const maxExistingId = valid.reduce((m, e) => Math.max(m, Number(e.id) || 0), 0);
    nextId = maxExistingId + 1;
    return valid;
  } catch {
    return [];
  }
}

function persistCriticalErrors(list: DiagnosticLogEntry[]) {
  if (typeof window === 'undefined') return;
  try {
    const critical = list
      .filter((e) => e.level === 'error')
      .slice(-MAX_PERSISTED_ERRORS);
    window.localStorage.setItem(CRITICAL_STORAGE_KEY, JSON.stringify(critical));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function notify() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Never allow a failing subscriber to break logging
    }
  });
}

function safeSerializeDetails(
  details?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!details) return undefined;
  try {
    return JSON.parse(JSON.stringify(details)) as Record<string, unknown>;
  } catch {
    return { note: 'Non-serializable diagnostic payload omitted' };
  }
}

/**
 * Appends a structured diagnostic entry into the in-memory ring buffer.
 */
export function logEvent(
  level: LogLevel,
  source: string,
  message: string,
  details?: Record<string, unknown>,
  stack?: string
): DiagnosticLogEntry {
  const now = Date.now();
  const entry: DiagnosticLogEntry = {
    id: nextId++,
    timestamp: now,
    isoTime: new Date(now).toISOString(),
    level,
    source,
    message: message.slice(0, 800),
    stack: stack ? stack.slice(0, 2400) : undefined,
    details: safeSerializeDetails(details),
  };

  // Maintain immutable snapshot references for React useSyncExternalStore
  entries = [...entries.slice(-(MAX_LOG_ENTRIES - 1)), entry];
  if (level === 'error') {
    persistCriticalErrors(entries);
  }
  notify();
  return entry;
}

/**
 * Normalizes unknown thrown values (Error instances, strings, objects)
 * and records them at the `'error'` level.
 */
export function logError(
  source: string,
  err: unknown,
  details?: Record<string, unknown>
): DiagnosticLogEntry {
  if (err instanceof Error) {
    return logEvent('error', source, err.message || err.name || 'Error', details, err.stack);
  }
  const msg = typeof err === 'string' ? err : JSON.stringify(err) || 'Unknown error';
  return logEvent('error', source, msg, details);
}

/**
 * Clears the diagnostic log buffer and persisted critical-error cache.
 */
export function clearErrorLogs(): void {
  entries = [];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(CRITICAL_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  notify();
}

/**
 * Subscribes a listener for React `useSyncExternalStore`.
 */
export function subscribeErrorLogs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Returns the current immutable array snapshot of diagnostic entries (oldest -> newest).
 */
export function getErrorLogsSnapshot(): DiagnosticLogEntry[] {
  return entries;
}

/**
 * Attaches idempotent global `error` and `unhandledrejection` listeners on `window`
 * so silent background failures show up inside Settings -> Diagnostics.
 */
export function installGlobalErrorHandlers(): void {
  if (typeof window === 'undefined' || handlersInstalled) return;
  handlersInstalled = true;

  window.addEventListener('error', (event) => {
    // Filter noisy ResizeObserver loop notifications in Chromium
    if (
      typeof event.message === 'string' &&
      event.message.includes('ResizeObserver loop')
    ) {
      return;
    }
    logError('window.error', event.error ?? event.message, {
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    logError('window.unhandledrejection', event.reason);
  });

  logEvent('info', 'core/errorLogger', 'Global error handlers initialized');
}

/**
 * Builds a sanitized JSON diagnostic report combining runtime metadata,
 * optional app snapshot state, and the current ring-buffer logs.
 */
export function buildDiagnosticsReport(extraContext?: Record<string, unknown>): string {
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'node/test',
      url: typeof window !== 'undefined' ? window.location.href : 'ssr/test',
      logCount: entries.length,
      extraContext: safeSerializeDetails(extraContext),
      logs: entries,
    },
    null,
    2
  );
}
