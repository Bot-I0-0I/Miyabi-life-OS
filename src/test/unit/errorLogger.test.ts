/**
 * @module test/unit/errorLogger
 * Unit tests for centralized diagnostics ring buffer, error normalization,
 * localStorage critical-error persistence, and JSON report generation.
 */

import { describe, expect, it } from 'vitest';
import {
  buildDiagnosticsReport,
  clearErrorLogs,
  getErrorLogsSnapshot,
  logError,
  logEvent,
  subscribeErrorLogs,
} from '../../core';

describe('core/errorLogger', () => {
  it('notifies subscribers, normalizes Error objects, and builds JSON reports', () => {
    let notifications = 0;
    const unsub = subscribeErrorLogs(() => {
      notifications += 1;
    });

    logEvent('info', 'unit.test', 'Initialized diagnostic test');
    logError('unit.test', new Error('Simulated crash'), { tab: 'study' });

    const snap = getErrorLogsSnapshot();
    expect(snap).toHaveLength(2);
    expect(snap[1].level).toBe('error');
    expect(snap[1].message).toBe('Simulated crash');
    expect(snap[1].details).toEqual({ tab: 'study' });
    expect(notifications).toBe(2);

    const report = JSON.parse(buildDiagnosticsReport({ mode: 'cyber-manga' }));
    expect(report.logCount).toBe(2);
    expect(report.extraContext).toEqual({ mode: 'cyber-manga' });

    unsub();
    clearErrorLogs();
    expect(getErrorLogsSnapshot()).toHaveLength(0);
  });

  it('caps the ring buffer at 250 entries', () => {
    for (let i = 0; i < 275; i++) {
      logEvent('info', 'flood', `Event ${i}`);
    }
    const snap = getErrorLogsSnapshot();
    expect(snap).toHaveLength(250);
    expect(snap[0].message).toBe('Event 25');
    expect(snap[249].message).toBe('Event 274');
  });
});
