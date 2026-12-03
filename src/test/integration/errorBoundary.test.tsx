/**
 * @module test/integration/errorBoundary
 * Integration tests verifying React ErrorBoundary crash recovery UI,
 * centralized error logging capture, and Settings DiagnosticsPanel controls.
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  ErrorBoundary,
  getErrorLogsSnapshot,
  logError,
  seedDatabase,
} from '../../core';
import { CompanionProvider } from '../../features/companion/CompanionContext';
import { DiagnosticsPanel } from '../../features/settings/DiagnosticsPanel';

function CrashChild({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Intentional test crash in workspace widget');
  }
  return <div>Workspace healthy</div>;
}

describe('ErrorBoundary & DiagnosticsPanel integration', () => {
  it('catches render errors, records them into errorLogger, and recovers UI preferences', async () => {
    await seedDatabase();
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    let shouldThrow = true;
    const { rerender } = render(
      <ErrorBoundary>
        <CrashChild shouldThrow={shouldThrow} />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Workspace Recovery Mode')).toBeInTheDocument();
    expect(
      screen.getByText('Intentional test crash in workspace widget')
    ).toBeInTheDocument();

    const logs = getErrorLogsSnapshot();
    expect(
      logs.some(
        (entry) =>
          entry.level === 'error' &&
          entry.source === 'React.ErrorBoundary' &&
          entry.message.includes('Intentional test crash')
      )
    ).toBe(true);

    // Fix the child condition then tap Reset Safe UI Preferences
    shouldThrow = false;
    rerender(
      <ErrorBoundary>
        <CrashChild shouldThrow={shouldThrow} />
      </ErrorBoundary>
    );
    fireEvent.click(screen.getByText('Reset Safe UI Preferences'));

    await waitFor(() => {
      expect(screen.getByText('Workspace healthy')).toBeInTheDocument();
    });

    consoleErrSpy.mockRestore();
  });

  it('runs cross-mode sync audit and filters live logs inside DiagnosticsPanel', async () => {
    await seedDatabase();
    logError('test.module', new Error('Sample diagnostic warning error'));

    render(
      <CompanionProvider>
        <DiagnosticsPanel />
      </CompanionProvider>
    );

    expect(screen.getByText('Diagnostics & Live Debugger')).toBeInTheDocument();
    expect(
      screen.getByText('Sample diagnostic warning error')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('Run Cross-Mode Sync Audit'));

    await waitFor(() => {
      expect(screen.getByText(/Cross-Mode Sync Audit \(PASS\)/)).toBeInTheDocument();
      expect(
        screen.getByText('Canonical UserSettings row (id=1)')
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'error' }));
    expect(
      screen.getByText('Sample diagnostic warning error')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Clear/i }));
    await waitFor(() => {
      expect(
        screen.getByText('No diagnostic events match the current filter.')
      ).toBeInTheDocument();
    });
  });
});
